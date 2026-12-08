export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { hasValidSupabaseConfig } from '@/lib/env';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  isCouponAccessibleToUser,
  isCouponActiveNow,
  normalizeCouponVisibility,
} from '@/lib/utils/coupon-access';
import { hydrateCouponListVisibility } from '@/lib/services/coupon-visibility-store';
import { resolveSessionCouponUserIdentity } from '@/lib/utils/resolve-coupon-user';

export async function GET() {
  try {
    if (!hasValidSupabaseConfig()) {
      return NextResponse.json(
        { success: true, coupons: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const [userIdentity, couponsRes] = await Promise.all([
      resolveSessionCouponUserIdentity(),
      supabaseAdmin
        .from('coupons')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
    ]);

    if (couponsRes.error) {
      return NextResponse.json(
        { success: false, coupons: [], error: couponsRes.error.message },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const hydratedRows = await hydrateCouponListVisibility((couponsRes.data as any[]) || []);
    const now = new Date();
    const visibleCoupons = hydratedRows
      .filter((c) => isCouponActiveNow(c, now) && isCouponAccessibleToUser(c, userIdentity))
      .map((c) => ({
        code: String(c['code']),
        name: String(c['name'] || c['code']),
        type: String(c['type']),
        value: Number(c['value'] || 0),
        min_order_amount: c['min_order_amount'] != null ? Number(c['min_order_amount']) : 0,
        max_discount_amount:
          c['max_discount_amount'] != null ? Number(c['max_discount_amount']) : null,
        valid_until: c['valid_until'] || null,
        first_order_only: Boolean(c['first_order_only']),
        is_private: normalizeCouponVisibility(c['visibility']) === 'private',
      }));

    return NextResponse.json(
      { success: true, coupons: visibleCoupons },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, coupons: [], error: err?.message || 'Failed to load coupons' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
