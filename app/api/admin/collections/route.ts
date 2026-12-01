export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import {
  CONTENT_ADMIN_ROLES,
  OPS_ADMIN_ROLES,
  requireAdminApi,
} from '@/lib/supabase/admin-auth';
import {
  deleteCollection,
  toggleCollectionActive,
  updateCollectionDetails,
} from '@/lib/actions/admin-products';

export async function PATCH(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    if (!body?.id) {
      return NextResponse.json({ success: false, error: 'Collection ID is required' }, { status: 400 });
    }

    if (body.action === 'toggle') {
      const res = await toggleCollectionActive(body.id, Boolean(body.is_active));
      if (res?.error) {
        return NextResponse.json({ success: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, error: null });
    }

    const { id, action: _ignored, ...updates } = body;
    const res = await updateCollectionDetails(id, updates);
    if (!res?.success) {
      return NextResponse.json(
        { success: false, error: res?.error || 'Failed to update collection' },
        { status: 400 }
      );
    }
    return NextResponse.json(res);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update collection' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json({ success: false, error: 'Collection ID is required' }, { status: 400 });
    }
    const res = await deleteCollection(id);
    if (res?.error) {
      return NextResponse.json({ success: false, error: res.error }, { status: 400 });
    }
    return NextResponse.json({ success: true, error: null });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete collection' },
      { status: 500 }
    );
  }
}
