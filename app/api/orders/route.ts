export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { verifySameOrigin } from '@/lib/utils/csrf';
import { getOrderById, convertGuestToAccount } from '@/lib/actions/checkout';
import { reconcileCustomerOrderPayment } from '@/lib/actions/payments';
import {
  submitCustomerOrderReview,
  submitCustomerReturnRequest,
  requestCustomerOrderCancellation,
  trackOrderPublic,
} from '@/lib/actions/customer-orders';

/**
 * GET /api/orders?orderId=...&receiptToken=...
 *
 * Edge-compatible order receipt lookup used by /order-success without
 * relying on Next.js Server Action RPC deserialization.
 */
export async function GET(request: NextRequest) {
  try {
    const orderId = request.nextUrl.searchParams.get('orderId')?.trim();
    const receiptToken = request.nextUrl.searchParams.get('receiptToken')?.trim() || null;

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
    }

    const order = await getOrderById(orderId, receiptToken);
    if (!order) {
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, order });
  } catch (err: any) {
    console.error('[/api/orders GET] Error:', err);
    return NextResponse.json({ success: false, error: 'Failed to load order' }, { status: 500 });
  }
}

/**
 * POST /api/orders
 *
 * Edge-compatible REST mutations for customer order workflows:
 * - reconcile_payment
 * - convert_guest
 * - track_public
 * - submit_review
 * - submit_return
 * - request_cancel / cancel_order (request-only; requires admin approval)
 */
export async function POST(request: NextRequest) {
  const sameOrigin = verifySameOrigin(request);
  if (!sameOrigin.ok) {
    return NextResponse.json({ success: false, error: sameOrigin.reason || 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request payload' }, { status: 400 });
    }

    const action = String((body as any).action || '').trim();

    switch (action) {
      case 'reconcile_payment': {
        const { orderId, receiptToken } = body as { orderId?: string; receiptToken?: string | null };
        if (!orderId) {
          return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
        }
        const res = await reconcileCustomerOrderPayment(orderId, receiptToken ?? null);
        return NextResponse.json(res, { status: res.success ? 200 : 400 });
      }

      case 'convert_guest': {
        const { orderId, email, password, receiptToken } = body as {
          orderId?: string;
          email?: string;
          password?: string;
          receiptToken?: string | null;
        };
        if (!orderId || !email || !password) {
          return NextResponse.json({ success: false, error: 'Missing required registration details' }, { status: 400 });
        }
        const res = await convertGuestToAccount({
          orderId,
          email,
          password,
          receiptToken: receiptToken ?? null,
        });
        return NextResponse.json(res, { status: res.success ? 200 : 400 });
      }

      case 'track_public': {
        const { orderNumber, contact, receiptToken } = body as {
          orderNumber?: string;
          contact?: string;
          receiptToken?: string;
        };
        const res = await trackOrderPublic({
          orderNumber: orderNumber || '',
          contact,
          receiptToken,
        });
        return NextResponse.json(res, { status: res.success ? 200 : 404 });
      }

      case 'submit_review': {
        const payload = body as any;
        const res = await submitCustomerOrderReview({
          orderId: payload.orderId,
          orderItemId: payload.orderItemId,
          productId: payload.productId,
          productName: payload.productName,
          rating: Number(payload.rating),
          title: payload.title || '',
          body: payload.body || '',
          reviewerName: payload.reviewerName,
          qualityRating: payload.qualityRating ? Number(payload.qualityRating) : undefined,
          fitRating: payload.fitRating ? Number(payload.fitRating) : undefined,
          receiptToken: payload.receiptToken ?? null,
        });
        return NextResponse.json(res, { status: res.success ? 200 : 400 });
      }

      case 'submit_return': {
        const payload = body as any;
        const res = await submitCustomerReturnRequest({
          orderId: payload.orderId,
          orderItemId: payload.orderItemId,
          type: payload.type,
          reason: payload.reason,
          reasonDetail: payload.reasonDetail,
          pickupAddress: payload.pickupAddress,
          exchangeSize: payload.exchangeSize,
          refundAmount: payload.refundAmount,
        });
        return NextResponse.json(res, { status: res.success ? 200 : 400 });
      }

      case 'request_cancel':
      case 'cancel_order': {
        const { orderId, reason } = body as { orderId?: string; reason?: string };
        if (!orderId) {
          return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
        }
        const res = await requestCustomerOrderCancellation(orderId, reason);
        return NextResponse.json(res, { status: res.success ? 200 : 400 });
      }

      default:
        return NextResponse.json({ success: false, error: 'Unsupported order action' }, { status: 400 });
    }
  } catch (err: any) {
    console.error('[/api/orders POST] Error:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Order request failed' }, { status: 500 });
  }
}
