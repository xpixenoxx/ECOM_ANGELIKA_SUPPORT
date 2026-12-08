export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { OPS_ADMIN_ROLES, requireAdminApi } from '@/lib/supabase/admin-auth';
import { verifySameOrigin } from '@/lib/utils/csrf';
import {
  getOrders,
  getOrderById,
  updateOrderStatus,
  updatePaymentStatus,
  updateShipmentFulfillment,
  updateVidyasNote,
  autoDispatchShipmentAwb,
  scheduleOrderPickup,
  generateOrderShippingLabel,
  generateOrderManifest,
  syncOrderShipmentTracking,
  cancelOrderShipment,
  checkOrderCourierServiceability,
  approveCancellationRequest,
  rejectCancellationRequest,
} from '@/lib/actions/admin-orders';
import { processRefund, reconcileRazorpayOrder } from '@/lib/actions/payments';

/**
 * GET /api/admin/orders
 * List orders (?status=...&search=...) or fetch single order detail (?orderId=...).
 */
export async function GET(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const orderId = request.nextUrl.searchParams.get('orderId')?.trim();
    if (orderId) {
      const detail = await getOrderById(orderId);
      if (!detail.order) {
        return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        data: detail,
      });
    }

    const status = request.nextUrl.searchParams.get('status') || undefined;
    const search = request.nextUrl.searchParams.get('search') || undefined;
    const orders = await getOrders({ status, search });
    return NextResponse.json({ success: true, data: orders, count: orders.length });
  } catch (err: any) {
    console.error('[/api/admin/orders GET] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load orders' },
      { status: 500 }
    );
  }
}

async function handleOrderMutation(request: NextRequest) {
  const sameOrigin = verifySameOrigin(request);
  if (!sameOrigin.ok) {
    return NextResponse.json(
      { success: false, error: sameOrigin.reason || 'Forbidden' },
      { status: 403 }
    );
  }

  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
    }

    const payload = body as Record<string, any>;
    const action = String(payload['action'] || '').trim();
    const orderId = String(payload['orderId'] || payload['id'] || '').trim();

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
    }

    switch (action) {
      case 'update_status': {
        const res = await updateOrderStatus(
          orderId,
          String(payload['status'] || ''),
          payload['trackingNumber'] !== undefined ? String(payload['trackingNumber']) : undefined,
          payload['courierPartner'] !== undefined ? String(payload['courierPartner']) : undefined
        );
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'update_payment': {
        const res = await updatePaymentStatus(orderId, String(payload['paymentStatus'] || ''));
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'update_fulfillment': {
        const res = await updateShipmentFulfillment(orderId, {
          courierPartner: String(payload['courierPartner'] || ''),
          trackingNumber: String(payload['trackingNumber'] || ''),
          trackingUrl: payload['trackingUrl'],
          status: payload['status'],
        });
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'update_note': {
        const res = await updateVidyasNote(orderId, String(payload['note'] || ''));
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'check_serviceability': {
        const res = await checkOrderCourierServiceability(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'auto_dispatch': {
        const courierId =
          payload['courierCompanyId'] !== undefined &&
          payload['courierCompanyId'] !== null &&
          payload['courierCompanyId'] !== ''
            ? Number(payload['courierCompanyId'])
            : null;
        const res = await autoDispatchShipmentAwb(
          orderId,
          Number.isFinite(courierId) ? courierId : null
        );
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'schedule_pickup': {
        const res = await scheduleOrderPickup(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'generate_label': {
        const res = await generateOrderShippingLabel(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'generate_manifest': {
        const res = await generateOrderManifest(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'sync_tracking': {
        const res = await syncOrderShipmentTracking(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'cancel_shipment': {
        const res = await cancelOrderShipment(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'reconcile_razorpay': {
        const res = await reconcileRazorpayOrder(orderId);
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'process_refund': {
        const amount =
          payload['amount'] !== undefined && payload['amount'] !== null && payload['amount'] !== ''
            ? Number(payload['amount'])
            : undefined;
        const res = await processRefund(orderId, amount, payload['reason'], {
          restoreInventory: Boolean(payload['restoreInventory']),
        });
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'approve_cancellation': {
        const res = await approveCancellationRequest(
          orderId,
          payload['adminNote'] !== undefined ? String(payload['adminNote']) : undefined
        );
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      case 'reject_cancellation': {
        const res = await rejectCancellationRequest(
          orderId,
          payload['adminNote'] !== undefined ? String(payload['adminNote']) : undefined
        );
        return NextResponse.json(
          { success: res.success, data: res, error: res.error },
          { status: res.success ? 200 : 400 }
        );
      }

      default:
        return NextResponse.json(
          { success: false, error: `Unsupported admin order action: ${action}` },
          { status: 400 }
        );
    }
  } catch (err: any) {
    console.error('[/api/admin/orders mutation] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Admin order operation failed' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return handleOrderMutation(request);
}

export async function PATCH(request: NextRequest) {
  return handleOrderMutation(request);
}
