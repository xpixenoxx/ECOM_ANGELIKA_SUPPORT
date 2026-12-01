export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import {
  CONTENT_ADMIN_ROLES,
  OPS_ADMIN_ROLES,
  requireAdminApi,
} from '@/lib/supabase/admin-auth';
import {
  bulkCreateProducts,
  bulkDeleteProducts,
  bulkUpdateProducts,
  createProduct,
  deleteProduct,
  duplicateProduct,
  generateBulkDemoProducts,
  toggleProductActive,
  toggleProductFeatured,
  toggleProductVidyasPick,
  updateProduct,
} from '@/lib/actions/admin-products';

/**
 * POST /api/admin/products
 * - default: createProduct(body)
 * - action: 'duplicate' -> duplicateProduct(body.id)
 * - action: 'bulkCreate' -> bulkCreateProducts(body.products)
 * - action: 'generateDemo' -> generateBulkDemoProducts(body.count, body.categoryId)
 */
export async function POST(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();

    if (body?.action === 'duplicate') {
      if (!body.id) {
        return NextResponse.json({ success: false, error: 'Product ID is required' }, { status: 400 });
      }
      const res = await duplicateProduct(body.id);
      if (res?.error || !res?.data) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to duplicate product' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, data: res.data, error: null });
    }

    if (body?.action === 'bulkCreate') {
      const res = await bulkCreateProducts(body.products || []);
      if (!res?.success) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to import products' },
          { status: 400 }
        );
      }
      return NextResponse.json(res);
    }

    if (body?.action === 'generateDemo') {
      const res = await generateBulkDemoProducts(Number(body.count) || 50, body.categoryId);
      if (!res?.success) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to generate products' },
          { status: 400 }
        );
      }
      return NextResponse.json(res);
    }

    const res = await createProduct(body);
    if (!res?.success) {
      return NextResponse.json(
        { success: false, error: res?.error || 'Failed to create product' },
        { status: 400 }
      );
    }
    return NextResponse.json(res);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to process product request' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/products
 * - action: 'toggleActive'     -> toggleProductActive(id, is_active)
 * - action: 'toggleFeatured'   -> toggleProductFeatured(id, is_featured)
 * - action: 'toggleVidyasPick' -> toggleProductVidyasPick(id, is_vidyas_pick)
 * - action: 'bulkUpdate'       -> bulkUpdateProducts(ids, updates)
 * - default (with id)          -> updateProduct(id, updates)
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body?.action as string | undefined;

    if (action === 'toggleFeatured' || action === 'toggleVidyasPick') {
      const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
      if (!guard.ok) return guard.response;

      if (!body?.id) {
        return NextResponse.json({ success: false, error: 'Product ID is required' }, { status: 400 });
      }
      const res =
        action === 'toggleFeatured'
          ? await toggleProductFeatured(body.id, Boolean(body.is_featured))
          : await toggleProductVidyasPick(body.id, Boolean(body.is_vidyas_pick));

      if (res?.error) {
        return NextResponse.json({ success: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, error: null });
    }

    const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
    if (!guard.ok) return guard.response;

    if (action === 'toggleActive') {
      if (!body?.id) {
        return NextResponse.json({ success: false, error: 'Product ID is required' }, { status: 400 });
      }
      const res = await toggleProductActive(body.id, Boolean(body.is_active));
      if (res?.error) {
        return NextResponse.json({ success: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ success: true, error: null });
    }

    if (action === 'bulkUpdate') {
      const res = await bulkUpdateProducts(body?.ids || [], body?.updates || {});
      if (!res?.success || res?.error) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to bulk update products' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, count: res.count, error: null });
    }

    if (!body?.id) {
      return NextResponse.json({ success: false, error: 'Product ID is required' }, { status: 400 });
    }
    const { id, action: _ignored, ...updates } = body;
    const res = await updateProduct(id, updates);
    if (!res?.success) {
      return NextResponse.json(
        { success: false, error: res?.error || 'Failed to update product' },
        { status: 400 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update product' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/products
 * - ?id=<uuid>          -> deleteProduct(id)
 * - JSON { ids: [...] } -> bulkDeleteProducts(ids)
 */
export async function DELETE(request: NextRequest) {
  const guard = await requireAdminApi(request, OPS_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (id) {
      const res = await deleteProduct(id);
      if (!res?.success || res?.error) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to delete product' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, error: null });
    }

    const body = await request.json().catch(() => ({}));
    if (Array.isArray(body?.ids) && body.ids.length > 0) {
      const res = await bulkDeleteProducts(body.ids);
      if (!res?.success || res?.error) {
        return NextResponse.json(
          { success: false, error: res?.error || 'Failed to delete selected products' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, count: res.count, error: null });
    }

    return NextResponse.json({ success: false, error: 'Product ID is required' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete product' },
      { status: 500 }
    );
  }
}
