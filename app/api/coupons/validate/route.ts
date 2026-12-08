export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { hasValidSupabaseConfig } from '@/lib/env';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { calculateCouponDiscount } from '@/lib/pricing';
import {
  isCouponAccessibleToUser,
  normalizeCouponVisibility,
} from '@/lib/utils/coupon-access';
import {
  getCouponVisibilityRegistry,
  hydrateCouponVisibility,
} from '@/lib/services/coupon-visibility-store';
import { resolveSessionCouponUserIdentity } from '@/lib/utils/resolve-coupon-user';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const cleanCode = String(body?.['code'] || '').trim().toUpperCase();
    const rawSubtotal = Number(body?.['subtotal'] ?? 0);
    const subtotal = Number.isFinite(rawSubtotal) && rawSubtotal >= 0 ? rawSubtotal : 0;

    if (!cleanCode) {
      return NextResponse.json(
        { valid: false, error: 'Please enter a coupon code' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (!hasValidSupabaseConfig()) {
      return NextResponse.json(
        { valid: false, error: 'Coupon verification service is not configured' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [userIdentity, couponRes] = await Promise.all([
      resolveSessionCouponUserIdentity(),
      supabaseAdmin
        .from('coupons')
        .select('*')
        .eq('code', cleanCode)
        .maybeSingle(),
    ]);

    const rawCoupon = couponRes.data as Record<string, any> | null;
    if (couponRes.error || !rawCoupon) {
      return NextResponse.json(
        { valid: false, error: 'Invalid or expired coupon code' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const coupon = hydrateCouponVisibility(rawCoupon, await getCouponVisibilityRegistry());

    if (!coupon['is_active']) {
      return NextResponse.json(
        { valid: false, error: `Coupon ${coupon['code']} is currently inactive` },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Enforce Public vs Private visibility strictly on the server
    if (!isCouponAccessibleToUser(coupon as any, userIdentity)) {
      return NextResponse.json(
        { valid: false, error: 'Invalid or unavailable coupon code' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const now = new Date();
    if (coupon['valid_from'] && new Date(coupon['valid_from']) > now) {
      return NextResponse.json(
        { valid: false, error: `Coupon ${coupon['code']} is not active yet` },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (coupon['valid_until'] && new Date(coupon['valid_until']) < now) {
      return NextResponse.json(
        { valid: false, error: `Coupon ${coupon['code']} has expired` },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const usageLimit =
      coupon['usage_limit'] != null ? Number(coupon['usage_limit']) : null;
    const usageCount = Number(coupon['usage_count'] ?? 0);
    if (usageLimit !== null && usageLimit > 0 && usageCount >= usageLimit) {
      return NextResponse.json(
        { valid: false, error: `Coupon ${coupon['code']} usage limit reached` },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const minOrderAmount = Number(coupon['min_order_amount'] || 0);
    if (minOrderAmount > 0 && subtotal < minOrderAmount) {
      return NextResponse.json(
        {
          valid: false,
          error: `Minimum order of ₹${minOrderAmount.toLocaleString('en-IN')} required for ${coupon['code']}`,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const userLimit =
      coupon['user_limit'] != null ? Number(coupon['user_limit']) : null;
    if (userIdentity?.id && userLimit !== null && userLimit > 0) {
      const { count } = await supabaseAdmin
        .from('coupon_redemptions')
        .select('id', { count: 'exact', head: true })
        .eq('coupon_id', coupon['id'])
        .in('status', ['reserved', 'confirmed'])
        .eq('user_id', userIdentity.id);

      if (typeof count === 'number' && count >= userLimit) {
        return NextResponse.json(
          {
            valid: false,
            error: 'You have already used this coupon the maximum number of times',
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    if (userIdentity?.id && Boolean(coupon['first_order_only'])) {
      const { count } = await supabaseAdmin
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userIdentity.id)
        .neq('status', 'cancelled');

      if (typeof count === 'number' && count > 0) {
        return NextResponse.json(
          {
            valid: false,
            error: 'This coupon is valid only on your first order',
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const discountAmount = calculateCouponDiscount({
      subtotal,
      coupon: {
        code: String(coupon['code']),
        type: String(coupon['type']),
        value: Number(coupon['value'] || 0),
        maxDiscountAmount:
          coupon['max_discount_amount'] != null
            ? Number(coupon['max_discount_amount'])
            : null,
      },
    });

    return NextResponse.json(
      {
        valid: true,
        coupon: {
          code: String(coupon['code']),
          name: String(coupon['name'] || coupon['code']),
          type: String(coupon['type']),
          value: Number(coupon['value'] || 0),
          discountAmount,
          visibility: normalizeCouponVisibility(coupon['visibility']),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { valid: false, error: err?.message || 'Could not verify coupon code right now' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
