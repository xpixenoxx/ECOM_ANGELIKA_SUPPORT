export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { OPS_ADMIN_ROLES, requireAdminApi } from '@/lib/supabase/admin-auth';
import {
  bulkUpdateVariantInventory,
  getInventoryAlerts,
  updateVariantInventory,
} from '@/lib/actions/admin-products';

export async function GET(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  const scopeParam = request.nextUrl.searchParams.get('scope');
  const scope = scopeParam === 'alerts' ? 'alerts' : 'all';
  const { variants, error } = await getInventoryAlerts({ scope });
  if (error) {
    return NextResponse.json({ success: false, error }, { status: 500 });
  }
  return NextResponse.json({ success: true, data: variants });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();

    if (Array.isArray(body?.updates)) {
      const res = await bulkUpdateVariantInventory(body.updates);
      if (!res?.success || res?.error) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to update inventory' },
          { status: 400 }
        );
      }
      return NextResponse.json(res);
    }

    if (!body?.variantId) {
      return NextResponse.json({ success: false, error: 'Variant ID is required' }, { status: 400 });
    }

    const res = await updateVariantInventory(body.variantId, Number(body.quantity));
    if (!res?.success || res?.error) {
      return NextResponse.json(
        { success: false, error: res?.error || 'Failed to update inventory' },
        { status: 400 }
      );
    }
    return NextResponse.json(res);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update inventory' },
      { status: 500 }
    );
  }
}
