'use server';

import { supabaseAdmin } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { OPS_ADMIN_ROLES, logAdminAction, requireAdminRole } from '@/lib/supabase/admin-auth';
import { verifyOrderReceiptToken } from '@/lib/utils/order-access-token';
import { checkRateLimitAsync } from '@/lib/utils/rate-limit';
import {
  executeGatewayRefundInternal,
  reconcileRazorpayOrderInternal,
  type RefundExecutionOptions,
} from '@/lib/services/payment-lifecycle';

export type { RefundExecutionOptions };

/** Admin reconciliation action (OPS_ADMIN_ROLES). */
export async function reconcileRazorpayOrder(orderId: string) {
  const auth = await requireAdminRole(OPS_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }
  const result = await reconcileRazorpayOrderInternal(orderId);
  if (result.success) {
    await logAdminAction({
      actorId: auth.userId,
      action: 'reconcile_razorpay_order',
      entityType: 'order',
      entityId: orderId,
      afterState: result,
    });
  }
  return result;
}

/**
 * Customer-safe payment reconciliation for the `/order-success` pending-verification state.
 * Requires either logged-in ownership or a valid HMAC receiptToken.
 */
export async function reconcileCustomerOrderPayment(
  orderId: string,
  receiptToken?: string | null
): Promise<{
  success: boolean;
  status?: string;
  paymentStatus?: string;
  reconciled?: boolean;
  duplicatePaymentsFound?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const rl = await checkRateLimitAsync(`reconcile_customer:${orderId}`, 12, 60_000);
    if (!rl.allowed) {
      return { success: false, error: 'Too many verification checks. Please wait a moment.' };
    }

    const { data: order } = await supabaseAdmin
      .from('orders')
      .select('id, user_id, email, payment_method, payment_status, status')
      .eq('id', orderId)
      .maybeSingle();

    if (!order) return { success: false, error: 'Order not found' };

    const serverClient = createServerClient();
    const { data: { user } } = await serverClient.auth.getUser();
    const isOwner = Boolean(
      user &&
      ((order.user_id && order.user_id === user.id) ||
        (user.email && order.email.toLowerCase() === user.email.toLowerCase()))
    );
    const hasToken = Boolean(receiptToken && verifyOrderReceiptToken(order.id, order.email, receiptToken));
    if (!isOwner && !hasToken) {
      return { success: false, error: 'Unauthorized' };
    }

    if (order.payment_status === 'paid' || order.payment_method === 'cod') {
      return { success: true, status: order.status, paymentStatus: order.payment_status, reconciled: false };
    }

    return reconcileRazorpayOrderInternal(order.id);
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unable to check payment status' };
  }
}

/**
 * Restricted Admin-Only Gateway Refund Action (OPS_ADMIN_ROLES).
 * Always binds `actorId` to the authenticated admin user and ignores caller-supplied actor spoofing.
 */
export async function executeGatewayRefund(
  orderId: string,
  amountInr?: number,
  reason?: string,
  options: Omit<RefundExecutionOptions, 'actorId'> = {}
): Promise<{ success: boolean; refundId?: string; status?: string; error?: string }> {
  const adminAuth = await requireAdminRole(OPS_ADMIN_ROLES);
  if (!adminAuth.authorized) {
    return { success: false, error: 'Unauthorized refund request' };
  }

  const safeSpeed = options.speed === 'optimum' ? 'optimum' : 'normal';
  return executeGatewayRefundInternal(orderId, amountInr, reason, {
    restoreInventory: Boolean(options.restoreInventory),
    idempotencyKey: options.idempotencyKey,
    speed: safeSpeed,
    actorId: adminAuth.userId,
  });
}

export async function processRefund(
  orderId: string,
  amount?: number,
  reason?: string,
  options: Omit<RefundExecutionOptions, 'actorId'> = {}
): Promise<{ success: boolean; refundId?: string; status?: string; error?: string }> {
  const auth = await requireAdminRole(OPS_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Unauthorized' };
  }

  const safeSpeed = options.speed === 'optimum' ? 'optimum' : 'normal';
  const res = await executeGatewayRefundInternal(orderId, amount, reason, {
    restoreInventory: Boolean(options.restoreInventory),
    idempotencyKey: options.idempotencyKey,
    speed: safeSpeed,
    actorId: auth.userId,
  });
  if (res.success) {
    await logAdminAction({
      actorId: auth.userId,
      action: 'process_order_refund',
      entityType: 'order',
      entityId: orderId,
      afterState: {
        amountInr: amount,
        reason,
        refundId: res.refundId,
        restoreInventory: Boolean(options.restoreInventory),
      },
    });
  }
  return res;
}
