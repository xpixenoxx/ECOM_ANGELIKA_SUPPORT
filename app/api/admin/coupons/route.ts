export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { OPS_ADMIN_ROLES, requireAdminApi } from '@/lib/supabase/admin-auth';
import {
  createCoupon,
  updateCoupon,
  deleteCoupon,
  toggleCouponActive,
  getCoupons,
} from '@/lib/actions/admin-dashboard';

/** GET /api/admin/coupons — list all coupons (refresh after mutations) */
export async function GET(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const coupons = await getCoupons();
    return NextResponse.json({ success: true, data: coupons });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch coupons' },
      { status: 500 }
    );
  }
}

/** POST /api/admin/coupons — create a coupon */
export async function POST(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const result = await createCoupon(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to create coupon' },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create coupon' },
      { status: 500 }
    );
  }
}

/** PATCH /api/admin/coupons — update or toggle a coupon
 *  Body with { action: 'toggle', id, is_active } → toggleCouponActive
 *  Body with { id, ...updates }                   → updateCoupon
 */
export async function PATCH(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    if (!body?.id) {
      return NextResponse.json(
        { success: false, error: 'Coupon ID is required' },
        { status: 400 }
      );
    }

    if (body.action === 'toggle') {
      if (typeof body.is_active !== 'boolean') {
        return NextResponse.json(
          { success: false, error: 'is_active (boolean) is required for toggle' },
          { status: 400 }
        );
      }
      const result = await toggleCouponActive(body.id, body.is_active);
      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Failed to toggle coupon' },
          { status: 400 }
        );
      }
      return NextResponse.json(result);
    }

    // Regular update — strip action field
    const { action: _action, id, ...updates } = body;
    const result = await updateCoupon(id, updates);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to update coupon' },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update coupon' },
      { status: 500 }
    );
  }
}

/** DELETE /api/admin/coupons?id=<uuid> — delete a coupon */
export async function DELETE(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Coupon ID is required' },
        { status: 400 }
      );
    }
    const result = await deleteCoupon(id);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to delete coupon' },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete coupon' },
      { status: 500 }
    );
  }
}
