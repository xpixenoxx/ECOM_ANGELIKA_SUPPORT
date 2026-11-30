export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { createOrder, type OrderData } from '@/lib/actions/checkout';

/**
 * POST /api/checkout/create-order
 *
 * Edge-compatible REST endpoint for atomic order creation & Razorpay order generation.
 * Bypasses fragile Next.js Server Action RPC serialization on Cloudflare Workers edge.
 */
export async function POST(request: NextRequest) {
  try {
    const body: OrderData = await request.json();

    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Your shopping bag is empty.' },
        { status: 400 }
      );
    }

    const result = await createOrder(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to create order' },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[/api/checkout/create-order] Edge handler error:', err);
    return NextResponse.json(
      {
        success: false,
        error:
          err?.message ||
          'Could not complete order initialization. Please check your details and try again.',
      },
      { status: 500 }
    );
  }
}
