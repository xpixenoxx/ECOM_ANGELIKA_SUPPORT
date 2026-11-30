export const runtime = 'edge';

import { NextRequest, NextResponse } from 'next/server';
import { CONTENT_ADMIN_ROLES, logAdminAction, requireAdminApi } from '@/lib/supabase/admin-auth';
import { validateImageBuffer } from '@/lib/utils/file-validation';
import { UUID_REGEX } from '@/lib/validators/commerce';
import { processProductImage, validateImageFile, MAX_FILE_SIZE } from '@/lib/image-processing';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const productId = formData.get('productId') as string;
    const variantId = formData.get('variantId') as string | null;
    const isPrimary = formData.get('isPrimary') === 'true';
    const sortOrder = formData.get('sortOrder') ? Number(formData.get('sortOrder')) : undefined;
    const altText = formData.get('altText') as string | null;
    const type = formData.get('type') as 'lifestyle' | 'detail' | 'flat_lay' | 'model' | 'fabric' | 'video' | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!productId || !UUID_REGEX.test(productId.trim())) {
      return NextResponse.json({ error: 'Valid product ID UUID required' }, { status: 400 });
    }
    if (variantId && !UUID_REGEX.test(variantId.trim())) {
      return NextResponse.json({ error: 'Invalid variant ID UUID' }, { status: 400 });
    }

    const validation = validateImageFile(file);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: `File too large. Max ${MAX_FILE_SIZE / (1024 * 1024)}MB` }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const magicCheck = validateImageBuffer(buffer, MAX_FILE_SIZE);
    if (!magicCheck.valid) {
      return NextResponse.json({ error: magicCheck.error || 'Invalid image content' }, { status: 400 });
    }

    const result = await processProductImage(buffer, file.name, {
      productId,
      variantId: variantId || undefined,
      isPrimary,
      sortOrder,
      altText: altText || undefined,
      type: type || undefined,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    await logAdminAction({
      actorId: guard.auth.userId,
      action: 'upload_processed_product_image',
      entityType: 'product',
      entityId: productId,
      afterState: { isPrimary, variantId },
    });

    return NextResponse.json({
      success: true,
      image: result.variants.find((v) => v.variant === 'large') || result.variants[0],
      allVariants: result.variants,
    });
  } catch (error) {
    console.error('Image upload error:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const { searchParams } = new URL(request.url);
    const imageId = searchParams.get('imageId');

    if (!imageId) {
      return NextResponse.json({ error: 'Image ID required' }, { status: 400 });
    }

    const { deleteProductImage } = await import('@/lib/image-processing');
    const result = await deleteProductImage(imageId);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    await logAdminAction({
      actorId: guard.auth.userId,
      action: 'delete_product_image',
      entityType: 'product_image',
      entityId: imageId,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Image delete error:', error);
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
  }
}
