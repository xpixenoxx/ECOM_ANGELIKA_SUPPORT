export const runtime = 'edge';

import { NextRequest, NextResponse } from 'next/server';
import { getHomepageHeroData, saveHomepageHeroData } from '@/lib/actions/homepage-hero';
import { CONTENT_ADMIN_ROLES, requireAdminApi } from '@/lib/supabase/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const data = await getHomepageHeroData();
    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load homepage hero settings' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Homepage hero payload is required' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const result = await saveHomepageHeroData(body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to save homepage hero settings' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { success: true, data: result.data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Unexpected error while saving homepage hero' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
