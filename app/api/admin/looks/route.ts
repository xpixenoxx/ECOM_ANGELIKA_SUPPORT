export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { CONTENT_ADMIN_ROLES, requireAdminApi } from '@/lib/supabase/admin-auth';
import {
  createAdminLook,
  deleteAdminLook,
  getAdminLooksWithHotspots,
  reorderAdminLooks,
  updateAdminLook,
} from '@/lib/actions/admin-looks';

export async function GET(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const result = await getAdminLooksWithHotspots();
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to load looks' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load looks' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const result = await createAdminLook(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to create look' },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create look' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();

    if (body?.action === 'reorder') {
      const result = await reorderAdminLooks(body.ids || []);
      if (!result.success) {
        return NextResponse.json(
          { success: false, error: result.error || 'Failed to reorder looks' },
          { status: 400 }
        );
      }
      return NextResponse.json(result);
    }

    if (!body?.id) {
      return NextResponse.json(
        { success: false, error: 'Look ID is required' },
        { status: 400 }
      );
    }
    const result = await updateAdminLook(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to save look' },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to save look' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') || '';
    const result = await deleteAdminLook(id);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to delete look' },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete look' },
      { status: 500 }
    );
  }
}
