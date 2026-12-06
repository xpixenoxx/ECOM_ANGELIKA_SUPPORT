'use server';

import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  CONTENT_ADMIN_ROLES,
  OPS_ADMIN_ROLES,
  getAdminClient,
  logAdminAction,
} from '@/lib/supabase/admin-auth';
import { safeRevalidatePath } from '@/lib/utils/revalidate';
import { syncDbCategoryToCmsSection, syncLooksToSiteContent } from './product-cms-sync';

async function syncCategoriesForIds(
  supabase: any,
  categoryIds: Array<string | null | undefined>
) {
  const uniqueIds = Array.from(
    new Set(categoryIds.filter((id): id is string => Boolean(id)))
  );
  if (uniqueIds.length === 0) return;

  const { data: cats } = await supabase
    .from('categories')
    .select('id, slug')
    .in('id', uniqueIds);

  for (const cat of cats || []) {
    if (cat?.slug) {
      await syncDbCategoryToCmsSection(cat.slug);
    }
  }
}

export interface AdminProduct {
  id: string;
  sku: string | null;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  is_active: boolean;
  is_featured: boolean;
  is_vidyas_pick: boolean;
  images: string[];
  tags: string[] | null;
  return_window_days?: number;
  variant_count: number;
  total_inventory: number;
  created_at: string;
  updated_at: string;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  product_count?: number;
  created_at?: string;
}

export interface AdminCollection {
  id: string;
  name: string;
  lifestyle_image_url: string | null;
  lifestyle_image_alt: string | null;
  is_active: boolean;
  display_order: number;
  created_at?: string;
  hotspots_count?: number;
}

export interface ProductFilters {
  search?: string;
  category?: string;
  status?: string;
  sortBy?: 'newest' | 'name' | 'price-low' | 'price-high' | 'stock' | 'oldest';
  pageSize?: number;
}

export async function getAdminProducts(filters?: {
  search?: string;
  category?: string;
  status?: string;
}) {
  const { supabase, isAdmin, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) {
    return { products: [], error: authError || 'Unauthorized' };
  }

  const { data: rawProducts, error } = await supabase
    .from('products')
    .select(`
      id, sku, name, slug, description,
      category_id, is_active, is_featured, is_vidyas_pick, tags,
      created_at, updated_at,
      categories:categories!products_category_id_fkey ( name, slug ),
      product_variants ( id, size, price, compare_at_price, inventory_quantity ),
      product_images ( url, is_primary, sort_order )
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('getAdminProducts error:', error);
    return { products: [], error: error.message };
  }

  let result: AdminProduct[] = (rawProducts || []).map((p: any) => {
    const variants = p.product_variants || [];
    const images = (p.product_images || [])
      .sort((a: any, b: any) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || a.sort_order - b.sort_order)
      .map((img: any) => img.url)
      .filter(Boolean);

    // Calculate minimum price among active variants
    const validPrices = variants.map((v: any) => Number(v.price)).filter((n: number) => !isNaN(n) && n > 0);
    const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : 0;

    const comparePrices = variants.map((v: any) => Number(v.compare_at_price)).filter((n: number) => !isNaN(n) && n > 0);
    const comparePrice = comparePrices.length > 0 ? Math.min(...comparePrices) : null;

    const totalInventory = variants.reduce((sum: number, v: any) => sum + Number(v.inventory_quantity || 0), 0);

    return {
      id: p.id,
      sku: p.sku || null,
      name: p.name,
      slug: p.slug,
      description: p.description,
      price: minPrice,
      compare_at_price: comparePrice,
      category_id: p.category_id,
      category_name: p.categories?.name || 'Uncategorized',
      category_slug: p.categories?.slug || null,
      is_active: Boolean(p.is_active),
      is_featured: Boolean(p.is_featured),
      is_vidyas_pick: Boolean(p.is_vidyas_pick),
      images: images.length > 0 ? images : ['/images/placeholder.jpg'],
      tags: p.tags || [],
      return_window_days: (() => {
        const tag = (p.tags || []).find((t: string) => typeof t === 'string' && t.startsWith('return-days:'));
        if (tag) {
          const val = parseInt(tag.replace('return-days:', ''), 10);
          return isNaN(val) ? 7 : val;
        }
        return 7;
      })(),
      variant_count: variants.length,
      total_inventory: totalInventory,
      created_at: p.created_at,
      updated_at: p.updated_at,
    };
  });

  if (filters?.search) {
    const q = filters.search.toLowerCase();
    result = result.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q)
    );
  }

  if (filters?.category && filters.category !== 'all') {
    result = result.filter((p) => p.category_id === filters.category);
  }

  if (filters?.status === 'active') result = result.filter((p) => p.is_active);
  if (filters?.status === 'inactive') result = result.filter((p) => !p.is_active);
  if (filters?.status === 'featured') result = result.filter((p) => p.is_featured);
  if (filters?.status === 'vidyas_pick') result = result.filter((p) => p.is_vidyas_pick);
  if (filters?.status === 'low_stock') result = result.filter((p) => p.total_inventory <= 5);

  return { products: result, error: null };
}

export async function getProductById(id: string) {
  const { supabase, isAdmin, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) {
    return { product: null, error: authError || 'Unauthorized' };
  }
  const { data: product, error } = await supabase
    .from('products')
    .select(`
      *,
      categories:categories!products_category_id_fkey ( id, name, slug ),
      product_variants ( id, size, price, compare_at_price, cost_price, inventory_quantity, barcode ),
      product_images ( id, url, alt_text, sort_order, is_primary )
    `)
    .eq('id', id)
    .single();

  if (error) {
    console.error('getProductById error:', error, 'ID:', id);
    return { product: null, error: error.message };
  }

  let returnWindowDays = 7;
  const returnTag = (product?.tags || []).find((t: string) => typeof t === 'string' && t.startsWith('return-days:'));
  if (returnTag) {
    const parsed = parseInt(returnTag.replace('return-days:', ''), 10);
    if (!isNaN(parsed)) returnWindowDays = parsed;
  }

  return { product: { ...product, return_window_days: returnWindowDays }, error: null };
}

// Helper to generate SKU
function generateSKU(name: string, _categoryId?: string, extended = false): string {
  const prefix = name
    .split(' ')
    .slice(0, 2)
    .map((w) => w.substring(0, 2).toUpperCase())
    .join('')
    .replace(/[^A-Z]/g, '') || 'GAR';
  if (extended) {
    const ts = Date.now().toString(36).slice(-4).toUpperCase();
    const rand = Math.floor(10 + Math.random() * 90);
    return `AF-${prefix}-${ts}${rand}`;
  }
  const num = Math.floor(1000 + Math.random() * 9000);
  return `AF-${prefix}-${num}`;
}

async function generateUniqueSKU(
  supabase: Awaited<ReturnType<typeof getAdminClient>>['supabase'],
  name: string,
  categoryId?: string
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateSKU(name, categoryId, attempt >= 3);
    const { data: existing } = await supabase
      .from('products')
      .select('id')
      .eq('sku', candidate)
      .maybeSingle();
    if (!existing) return candidate;
  }
  return generateSKU(name, categoryId, true);
}

function formatProductConstraintError(
  err: { code?: string; message?: string },
  context: { sku?: string; slug?: string }
): string {
  const msg = err.message || 'Database error';
  if (err.code === '23505' || msg.toLowerCase().includes('duplicate key')) {
    if (msg.includes('products_sku_key') || msg.toLowerCase().includes('sku')) {
      return context.sku
        ? `SKU "${context.sku}" is already in use by another product. Please enter a unique SKU or click Auto to generate one.`
        : 'This SKU is already in use by another product. Please enter a unique SKU or click Auto to generate one.';
    }
    if (msg.includes('products_slug_key') || msg.toLowerCase().includes('slug')) {
      return context.slug
        ? `URL slug "${context.slug}" is already in use by another product. Please choose a unique slug.`
        : 'This URL slug is already in use by another product. Please choose a unique slug.';
    }
  }
  return msg;
}

export async function createProduct(payload: {
  name: string;
  slug: string;
  sku?: string;
  auto_generated_sku?: boolean;
  category_id: string;
  description?: string;
  price: number;
  compare_at_price?: number;
  inventory_quantity?: number;
  is_active?: boolean;
  is_featured?: boolean;
  is_vidyas_pick?: boolean;
  images?: string[];
  tags?: string[];
  fabric?: string | Record<string, unknown> | null;
  occasion?: string[];
  sizes?: string[];
  return_window_days?: number;
  variants?: Array<{
    id?: string;
    size: string;
    price: number;
    compare_at_price?: number | null;
    inventory_quantity?: number;
    is_active?: boolean;
  }>;
}) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) {
    return { success: false, error: authError || 'Unauthorized' };
  }

  const cleanSlug = payload.slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-').replace(/(^-|-$)/g, '');
  const requestedSku = payload.sku?.trim() || '';
  const isAutoSku = !requestedSku || Boolean(payload.auto_generated_sku);

  let sku = requestedSku;
  if (!sku) {
    sku = await generateUniqueSKU(supabase, payload.name, payload.category_id);
  } else {
    const { data: existingSku } = await supabase
      .from('products')
      .select('id, name')
      .eq('sku', sku)
      .maybeSingle();

    if (existingSku) {
      if (isAutoSku) {
        sku = await generateUniqueSKU(supabase, payload.name, payload.category_id);
      } else {
        return {
          success: false,
          error: `SKU "${sku}" is already in use by "${existingSku.name}". Please enter a unique SKU or click Auto to generate one.`,
        };
      }
    }
  }

  const rawTags = (payload.tags || []).filter((t: string) => !t.startsWith('return-days:'));
  const returnDays = payload.return_window_days !== undefined ? payload.return_window_days : 7;
  const finalTags = [...rawTags, `return-days:${returnDays}`];

  const normalizedFabric =
    payload.fabric === undefined
      ? null
      : typeof payload.fabric === 'string'
      ? (payload.fabric.trim() ? { name: payload.fabric.trim() } : null)
      : payload.fabric;
  const normalizedOccasion = Array.isArray(payload.occasion)
    ? payload.occasion.map((o) => String(o).trim()).filter(Boolean)
    : [];

  const insertProduct = (targetSku: string) =>
    supabase
      .from('products')
      .insert({
        name: payload.name.trim(),
        slug: cleanSlug,
        sku: targetSku,
        category_id: payload.category_id,
        description: payload.description || '',
        is_active: payload.is_active ?? true,
        is_featured: payload.is_featured ?? false,
        is_vidyas_pick: payload.is_vidyas_pick ?? false,
        tags: finalTags,
        fabric: normalizedFabric as any,
        occasion: normalizedOccasion,
      })
      .select()
      .single();

  // 1. Insert product (retry once with a fresh SKU if an auto-generated SKU raced)
  let { data: newProd, error: prodErr } = await insertProduct(sku);
  if (
    prodErr &&
    isAutoSku &&
    (prodErr.code === '23505' || prodErr.message?.includes('products_sku_key'))
  ) {
    sku = await generateUniqueSKU(supabase, payload.name, payload.category_id);
    ({ data: newProd, error: prodErr } = await insertProduct(sku));
  }

  if (prodErr || !newProd) {
    console.error('createProduct error:', prodErr);
    return {
      success: false,
      error: prodErr ? formatProductConstraintError(prodErr, { sku, slug: cleanSlug }) : 'Failed to create product',
    };
  }

  // Also store return policy in content_blocks
  try {
    await supabase.from('content_blocks').upsert(
      {
        key: `product_return_policy_${newProd.id}`,
        type: 'custom',
        title: `Return Policy for ${newProd.name}`,
        content: { return_window_days: returnDays, updated_at: new Date().toISOString() },
        settings: { kind: 'product_return_policy' },
        is_active: true,
      },
      { onConflict: 'key' }
    );
  } catch (cbErr) {
    console.warn('Failed to upsert return policy in content_blocks:', cbErr);
  }

  // 2. Insert variants (support customized price per size or fallback to uniform sizes)
  let variantRecords: any[] = [];
  if (payload.variants && payload.variants.length > 0) {
    variantRecords = payload.variants.map((v, idx) => ({
      product_id: newProd.id,
      size: v.size.trim(),
      price: Number(v.price) || payload.price || 0,
      compare_at_price: v.compare_at_price !== undefined && v.compare_at_price !== null ? Number(v.compare_at_price) : (payload.compare_at_price || null),
      inventory_quantity: v.inventory_quantity !== undefined ? Number(v.inventory_quantity) : 10,
      is_active: v.is_active ?? true,
      sort_order: idx + 1,
    }));
  } else {
    const sizes = payload.sizes && payload.sizes.length > 0 ? payload.sizes : ['Free Size'];
    const totalStock = payload.inventory_quantity ?? 25;
    const stockPerSize = Math.max(1, Math.floor(totalStock / sizes.length));

    variantRecords = sizes.map((size, idx) => ({
      product_id: newProd.id,
      size: size,
      price: payload.price,
      compare_at_price: payload.compare_at_price || null,
      inventory_quantity: idx === 0 ? totalStock - stockPerSize * (sizes.length - 1) : stockPerSize,
      is_active: true,
      sort_order: idx + 1,
    }));
  }

  const { error: varErr } = await supabase.from('product_variants').insert(variantRecords);
  if (varErr) {
    console.warn('createProduct variant insert error:', varErr);
  }

  // 3. Insert images
  if (payload.images && payload.images.length > 0) {
    const imgRecords = payload.images.filter(Boolean).map((url, i) => ({
      product_id: newProd.id,
      url: url.trim(),
      is_primary: i === 0,
      sort_order: i + 1,
    }));
    if (imgRecords.length > 0) {
      await supabase.from('product_images').insert(imgRecords);
    }
  }

  await logAdminAction({
    actorId: userId,
    action: 'create_product',
    entityType: 'product',
    entityId: newProd.id,
    afterState: { name: newProd.name, slug: newProd.slug, sku: newProd.sku },
  });

  await syncCategoriesForIds(supabase, [newProd.category_id]);

  try {
    const { invalidateStoreShellCache } = await import('./store-settings');
    await invalidateStoreShellCache();
  } catch {
    // Non-fatal
  }

  safeRevalidatePath('/admin/products');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/shop');
  safeRevalidatePath('/', 'layout');
  safeRevalidatePath('/');
  safeRevalidatePath('/new-arrivals');
  safeRevalidatePath('/vidhyas-picks');
  return { success: true, data: newProd };
}

export async function updateProduct(
  id: string,
  payload: {
    name?: string;
    slug?: string;
    sku?: string;
    category_id?: string;
    description?: string;
    price?: number;
    compare_at_price?: number;
    inventory_quantity?: number;
    is_active?: boolean;
    is_featured?: boolean;
    is_vidyas_pick?: boolean;
    images?: string[];
    tags?: string[];
    fabric?: string | Record<string, unknown> | null;
    occasion?: string[];
    sizes?: string[];
    return_window_days?: number;
    variants?: Array<{
      id?: string;
      size: string;
      price: number;
      compare_at_price?: number | null;
      inventory_quantity?: number;
      is_active?: boolean;
    }>;
  }
) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };

  const { data: prevProd } = await supabase
    .from('products')
    .select('category_id')
    .eq('id', id)
    .maybeSingle();

  // 1. Update product table
  const prodUpdates: any = { updated_at: new Date().toISOString() };
  if (payload.name !== undefined) prodUpdates.name = payload.name.trim();
  if (payload.slug !== undefined) prodUpdates.slug = payload.slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');
  if (payload.sku !== undefined && payload.sku.trim()) prodUpdates.sku = payload.sku.trim();
  if (payload.category_id !== undefined) prodUpdates.category_id = payload.category_id;
  if (payload.description !== undefined) prodUpdates.description = payload.description;
  if (payload.is_active !== undefined) prodUpdates.is_active = payload.is_active;
  if (payload.is_featured !== undefined) prodUpdates.is_featured = payload.is_featured;
  if (payload.is_vidyas_pick !== undefined) prodUpdates.is_vidyas_pick = payload.is_vidyas_pick;
  if (payload.fabric !== undefined) {
    prodUpdates.fabric =
      typeof payload.fabric === 'string'
        ? (payload.fabric.trim() ? { name: payload.fabric.trim() } : null)
        : payload.fabric;
  }
  if (payload.occasion !== undefined) {
    prodUpdates.occasion = Array.isArray(payload.occasion)
      ? payload.occasion.map((o) => String(o).trim()).filter(Boolean)
      : [];
  }
  if (payload.tags !== undefined || payload.return_window_days !== undefined) {
    let currentTags = payload.tags;
    if (currentTags === undefined) {
      const { data: currentP } = await supabase.from('products').select('tags').eq('id', id).single();
      currentTags = currentP?.tags || [];
    }
    const cleanTags = (currentTags || []).filter((t: string) => !t.startsWith('return-days:'));
    const returnDays = payload.return_window_days !== undefined
      ? payload.return_window_days
      : (() => {
          const existing = (currentTags || []).find((t: string) => t.startsWith('return-days:'));
          return existing ? parseInt(existing.replace('return-days:', ''), 10) : 7;
        })();
    prodUpdates.tags = [...cleanTags, `return-days:${returnDays}`];

    // Also persist in content_blocks
    try {
      await supabase.from('content_blocks').upsert(
        {
          key: `product_return_policy_${id}`,
          type: 'custom',
          title: `Return Policy for Product ${id}`,
          content: { return_window_days: returnDays, updated_at: new Date().toISOString() },
          settings: { kind: 'product_return_policy' },
          is_active: true,
        },
        { onConflict: 'key' }
      );
    } catch (cbErr) {
      console.warn('Failed to update return policy in content_blocks:', cbErr);
    }
  }

  const { error: prodErr } = await supabase.from('products').update(prodUpdates).eq('id', id);
  if (prodErr) {
    console.error('updateProduct error:', prodErr);
    return {
      success: false,
      error: formatProductConstraintError(prodErr, {
        sku: prodUpdates.sku,
        slug: prodUpdates.slug,
      }),
    };
  }

  // 2. Update variants (customized prices per size or fallback)
  if (payload.variants && payload.variants.length > 0) {
    const { data: existingVariants } = await supabase
      .from('product_variants')
      .select('*')
      .eq('product_id', id);

    const existingMap = new Map((existingVariants || []).map((ev) => [ev.id, ev]));
    const existingSizeMap = new Map((existingVariants || []).map((ev) => [ev.size.toLowerCase().trim(), ev]));
    const preservedIds = new Set<string>();

    for (let idx = 0; idx < payload.variants.length; idx++) {
      const v = payload.variants[idx];
      if (!v) continue;
      const cleanSize = v.size.trim();
      const vPrice = Number(v.price) || (payload.price ?? 3999);
      const vCompare = v.compare_at_price !== undefined && v.compare_at_price !== null
        ? Number(v.compare_at_price)
        : (payload.compare_at_price || null);
      const vStock = v.inventory_quantity !== undefined ? Number(v.inventory_quantity) : 10;

      // Match by explicit ID or matching size
      const matched = (v.id && existingMap.get(v.id)) || existingSizeMap.get(cleanSize.toLowerCase());

      if (matched) {
        preservedIds.add(matched.id);
        await supabase
          .from('product_variants')
          .update({
            size: cleanSize,
            price: vPrice,
            compare_at_price: vCompare,
            inventory_quantity: vStock,
            is_active: v.is_active ?? true,
            sort_order: idx + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', matched.id);
      } else {
        // Insert new size variant
        const { data: insertedVar } = await supabase
          .from('product_variants')
          .insert({
            product_id: id,
            size: cleanSize,
            price: vPrice,
            compare_at_price: vCompare,
            inventory_quantity: vStock,
            is_active: v.is_active ?? true,
            sort_order: idx + 1,
          })
          .select('id')
          .single();

        if (insertedVar?.id) {
          preservedIds.add(insertedVar.id);
        }
      }
    }

    // Remove any variants that were deselected/removed by the user
    for (const ev of existingVariants || []) {
      if (!preservedIds.has(ev.id)) {
        const { error: delErr } = await supabase.from('product_variants').delete().eq('id', ev.id);
        if (delErr) {
          // If foreign key constraint prevents deletion (e.g., past orders), deactivate it safely
          await supabase.from('product_variants').update({ is_active: false }).eq('id', ev.id);
        }
      }
    }
  } else if (payload.price !== undefined || payload.compare_at_price !== undefined || payload.inventory_quantity !== undefined) {
    const { data: existingVariants } = await supabase.from('product_variants').select('*').eq('product_id', id);

    if (existingVariants && existingVariants.length > 0) {
      const varUpdates: any = { updated_at: new Date().toISOString() };
      if (payload.price !== undefined) varUpdates.price = payload.price;
      if (payload.compare_at_price !== undefined) varUpdates.compare_at_price = payload.compare_at_price || null;

      if (payload.inventory_quantity !== undefined) {
        const stockPerVar = Math.max(0, Math.floor(payload.inventory_quantity / existingVariants.length));
        for (let i = 0; i < existingVariants.length; i++) {
          const v = existingVariants[i];
          if (!v) continue;
          const stock = i === 0 ? payload.inventory_quantity - stockPerVar * (existingVariants.length - 1) : stockPerVar;
          await supabase
            .from('product_variants')
            .update({ ...varUpdates, inventory_quantity: stock })
            .eq('id', v.id);
        }
      } else {
        await supabase.from('product_variants').update(varUpdates).eq('product_id', id);
      }
    } else {
      await supabase.from('product_variants').insert({
        product_id: id,
        size: 'Free Size',
        price: payload.price ?? 3999,
        compare_at_price: payload.compare_at_price || null,
        inventory_quantity: payload.inventory_quantity ?? 10,
        is_active: true,
      });
    }
  }

  // 3. Sync images
  if (payload.images !== undefined) {
    // Delete existing product images and re-insert new ones
    await supabase.from('product_images').delete().eq('product_id', id);

    const validImages = payload.images.filter(Boolean);
    if (validImages.length > 0) {
      const imgRecords = validImages.map((url, i) => ({
        product_id: id,
        url: url.trim(),
        is_primary: i === 0,
        sort_order: i + 1,
      }));
      await supabase.from('product_images').insert(imgRecords);
    }
  }

  await logAdminAction({
    actorId: userId,
    action: 'update_product',
    entityType: 'product',
    entityId: id,
    afterState: prodUpdates,
  });

  await syncCategoriesForIds(supabase, [prevProd?.category_id, payload.category_id]);

  try {
    const { invalidateStoreShellCache } = await import('./store-settings');
    await invalidateStoreShellCache();
  } catch {
    // Non-fatal
  }

  safeRevalidatePath('/admin/products');
  safeRevalidatePath(`/admin/products/${id}/edit`);
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/shop');
  safeRevalidatePath('/', 'layout');
  safeRevalidatePath('/');
  safeRevalidatePath('/new-arrivals');
  safeRevalidatePath('/vidhyas-picks');
  return { success: true };
}

export async function toggleProductActive(id: string, is_active: boolean) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  const { data: updatedRow, error } = await supabase
    .from('products')
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('category_id')
    .maybeSingle();
  if (error) {
    console.error('toggleProductActive error:', error);
    return { error: error.message };
  }
  await logAdminAction({ actorId: userId, action: 'toggle_product_active', entityType: 'product', entityId: id, afterState: { is_active } });
  await syncCategoriesForIds(supabase, [updatedRow?.category_id]);
  safeRevalidatePath('/admin/products');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/shop');
  safeRevalidatePath('/');
  safeRevalidatePath('/new-arrivals');
  safeRevalidatePath('/vidhyas-picks');
  return { error: null };
}

export async function toggleProductFeatured(id: string, is_featured: boolean) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  const { data: updatedRow, error } = await supabase
    .from('products')
    .update({ is_featured, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('category_id')
    .maybeSingle();
  if (error) {
    console.error('toggleProductFeatured error:', error);
    return { error: error.message };
  }
  await logAdminAction({ actorId: userId, action: 'toggle_product_featured', entityType: 'product', entityId: id, afterState: { is_featured } });
  await syncCategoriesForIds(supabase, [updatedRow?.category_id]);
  safeRevalidatePath('/admin/products');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/shop');
  safeRevalidatePath('/');
  safeRevalidatePath('/new-arrivals');
  return { error: null };
}

export async function toggleProductVidyasPick(id: string, is_vidyas_pick: boolean) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  const { data: updatedRow, error } = await supabase
    .from('products')
    .update({ is_vidyas_pick, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('category_id')
    .maybeSingle();
  if (error) {
    console.error('toggleProductVidyasPick error:', error);
    return { error: error.message };
  }
  await logAdminAction({ actorId: userId, action: 'toggle_product_vidyas_pick', entityType: 'product', entityId: id, afterState: { is_vidyas_pick } });
  await syncCategoriesForIds(supabase, [updatedRow?.category_id]);
  safeRevalidatePath('/admin/products');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/shop');
  safeRevalidatePath('/');
  safeRevalidatePath('/vidhyas-picks');
  return { error: null };
}

export async function deleteProduct(id: string) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };
  try {
    const { data: existingProd } = await supabase
      .from('products')
      .select('category_id')
      .eq('id', id)
      .maybeSingle();

    await supabase.from('product_variants').delete().eq('product_id', id);
    await supabase.from('product_images').delete().eq('product_id', id);
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) throw error;

    await logAdminAction({ actorId: userId, action: 'delete_product', entityType: 'product', entityId: id });
    await syncCategoriesForIds(supabase, [existingProd?.category_id]);
    safeRevalidatePath('/admin/products');
    safeRevalidatePath('/admin/content');
    safeRevalidatePath('/shop');
    safeRevalidatePath('/');
    safeRevalidatePath('/new-arrivals');
    safeRevalidatePath('/vidhyas-picks');
    return { success: true, error: null };
  } catch (err: any) {
    console.error('deleteProduct error:', err);
    return { success: false, error: err.message };
  }
}

export async function bulkDeleteProducts(ids: string[]) {
  if (!ids || ids.length === 0) return { success: true, count: 0 };
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };
  try {
    const { data: affectedRows } = await supabase
      .from('products')
      .select('category_id')
      .in('id', ids);

    await supabase.from('product_variants').delete().in('product_id', ids);
    await supabase.from('product_images').delete().in('product_id', ids);
    const { error } = await supabase.from('products').delete().in('id', ids);
    if (error) throw error;

    await logAdminAction({ actorId: userId, action: 'bulk_delete_products', entityType: 'product', afterState: { ids, count: ids.length } });
    await syncCategoriesForIds(supabase, (affectedRows || []).map((r: any) => r.category_id));
    safeRevalidatePath('/admin/products');
    safeRevalidatePath('/admin/content');
    safeRevalidatePath('/shop');
    safeRevalidatePath('/');
    safeRevalidatePath('/new-arrivals');
    safeRevalidatePath('/vidhyas-picks');
    return { success: true, count: ids.length };
  } catch (err: any) {
    console.error('bulkDeleteProducts error:', err);
    return { success: false, error: err.message };
  }
}

export async function bulkUpdateProducts(
  ids: string[],
  updates: { is_active?: boolean; is_featured?: boolean; is_vidyas_pick?: boolean }
) {
  if (!ids || ids.length === 0) return { success: true, count: 0 };
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };
  try {
    const payload: any = { updated_at: new Date().toISOString() };
    if (updates.is_active !== undefined) payload.is_active = updates.is_active;
    if (updates.is_featured !== undefined) payload.is_featured = updates.is_featured;
    if (updates.is_vidyas_pick !== undefined) payload.is_vidyas_pick = updates.is_vidyas_pick;

    const { data: updatedRows, error } = await supabase
      .from('products')
      .update(payload)
      .in('id', ids)
      .select('category_id');
    if (error) throw error;

    await logAdminAction({ actorId: userId, action: 'bulk_update_products', entityType: 'product', afterState: { ids, updates } });
    await syncCategoriesForIds(supabase, (updatedRows || []).map((r: any) => r.category_id));
    safeRevalidatePath('/admin/products');
    safeRevalidatePath('/admin/content');
    safeRevalidatePath('/shop');
    safeRevalidatePath('/');
    safeRevalidatePath('/new-arrivals');
    safeRevalidatePath('/vidhyas-picks');
    return { success: true, count: ids.length };
  } catch (err: any) {
    console.error('bulkUpdateProducts error:', err);
    return { success: false, error: err.message };
  }
}

export async function duplicateProduct(id: string) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };
  try {
    const { product } = await getProductById(id);
    if (!product) throw new Error('Original product not found');

    const newSlug = `${product.slug}-copy-${Date.now().toString().slice(-4)}`;
    const newSku = `${product.sku || 'AF-COPY'}-${Math.floor(100 + Math.random() * 900)}`;

    const { data: newProd, error: pErr } = await supabase
      .from('products')
      .insert({
        name: `${product.name} (Copy)`,
        slug: newSlug,
        sku: newSku,
        category_id: product.category_id,
        description: product.description,
        is_active: false,
        is_featured: false,
        is_vidyas_pick: false,
        tags: product.tags || [],
      })
      .select()
      .single();

    if (pErr) throw pErr;

    // Duplicate variants
    if (product.product_variants && product.product_variants.length > 0) {
      const vars = product.product_variants.map((v: any) => ({
        product_id: newProd.id,
        size: v.size,
        price: v.price,
        compare_at_price: v.compare_at_price,
        inventory_quantity: v.inventory_quantity,
        is_active: v.is_active,
      }));
      await supabase.from('product_variants').insert(vars);
    }

    // Duplicate images
    if (product.product_images && product.product_images.length > 0) {
      const imgs = product.product_images.map((img: any) => ({
        product_id: newProd.id,
        url: img.url,
        is_primary: img.is_primary,
        sort_order: img.sort_order,
      }));
      await supabase.from('product_images').insert(imgs);
    }

    await logAdminAction({
      actorId: userId,
      action: 'duplicate_product',
      entityType: 'product',
      entityId: newProd.id,
      metadata: { sourceProductId: id },
    });

    await syncCategoriesForIds(supabase, [newProd.category_id]);
    safeRevalidatePath('/admin/products');
    safeRevalidatePath('/admin/content');
    return { success: true, data: newProd };
  } catch (err: any) {
    console.error('duplicateProduct error:', err);
    return { success: false, error: err.message };
  }
}

export interface BulkProductInput {
  name: string;
  slug?: string;
  sku?: string;
  category_id?: string;
  category_name?: string;
  description?: string;
  price: number;
  compare_at_price?: number;
  inventory_quantity?: number;
  is_active?: boolean;
  is_featured?: boolean;
  is_vidyas_pick?: boolean;
  images?: string[];
  tags?: string[];
  fabric?: string | Record<string, unknown> | null;
  occasion?: string[];
  sizes?: string[];
}

// Bulk insert products (efficient batching for 50, 100, 500+ items)
export async function bulkCreateProducts(products: BulkProductInput[]) {
  if (!products || products.length === 0) return { success: true, count: 0 };
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };

  try {
    // 1. Fetch categories map
    const { data: allCategories } = await supabase.from('categories').select('id, name, slug');
    const defaultCategoryId = allCategories?.[0]?.id || null;
    const catNameToId: Record<string, string> = {};
    (allCategories || []).forEach((c) => {
      catNameToId[c.name.toLowerCase()] = c.id;
      catNameToId[c.slug.toLowerCase()] = c.id;
    });

    let totalInserted = 0;
    const insertedCatIds = new Set<string>();
    const BATCH_SIZE = 50;

    for (let i = 0; i < products.length; i += BATCH_SIZE) {
      const batch = products.slice(i, i + BATCH_SIZE);

      const productsToInsert = batch.map((p, idx) => {
        let catId: string | null | undefined = p.category_id;
        if (!catId && p.category_name) {
          catId = catNameToId[p.category_name.toLowerCase()] || defaultCategoryId;
        }
        if (!catId) catId = defaultCategoryId;
        if (catId) insertedCatIds.add(catId);

        const baseSlug = (p.slug || p.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}-${i + idx}`;
        const sku = p.sku || `AF-${p.name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X')}-${1000 + i + idx}`;

        return {
          name: p.name.trim(),
          slug: uniqueSlug,
          sku: sku,
          category_id: catId,
          description: p.description || '',
          is_active: p.is_active ?? true,
          is_featured: p.is_featured ?? false,
          is_vidyas_pick: p.is_vidyas_pick ?? false,
          tags: p.tags || ['ethnic-wear', 'handcrafted'],
        };
      });

      const { data: insertedProds, error: pErr } = await supabase
        .from('products')
        .insert(productsToInsert)
        .select('id, sku');

      if (pErr) throw pErr;

      // Prepare variants and images for inserted batch
      const variantRows: any[] = [];
      const imageRows: any[] = [];

      (insertedProds || []).forEach((newP, bIdx) => {
        const orig = batch[bIdx];
        if (!orig) return;
        const sizes = orig.sizes && orig.sizes.length > 0 ? orig.sizes : ['S', 'M', 'L', 'XL'];
        const stock = orig.inventory_quantity ?? 20;
        const stockPerSize = Math.max(1, Math.floor(stock / sizes.length));

        sizes.forEach((sz, sIdx) => {
          variantRows.push({
            product_id: newP.id,
            size: sz,
            price: orig.price,
            compare_at_price: orig.compare_at_price || null,
            inventory_quantity: sIdx === 0 ? stock - stockPerSize * (sizes.length - 1) : stockPerSize,
            is_active: true,
            sort_order: sIdx + 1,
          });
        });

        const imgs = orig.images && orig.images.length > 0 ? orig.images : ['/images/placeholder.jpg'];
        imgs.forEach((url, imgIdx) => {
          imageRows.push({
            product_id: newP.id,
            url: url.trim(),
            is_primary: imgIdx === 0,
            sort_order: imgIdx + 1,
          });
        });
      });

      if (variantRows.length > 0) {
        await supabase.from('product_variants').insert(variantRows);
      }
      if (imageRows.length > 0) {
        await supabase.from('product_images').insert(imageRows);
      }

      totalInserted += (insertedProds || []).length;
    }

    await syncCategoriesForIds(supabase, Array.from(insertedCatIds));
    safeRevalidatePath('/admin/products');
    safeRevalidatePath('/admin/content');
    safeRevalidatePath('/shop');
    safeRevalidatePath('/');
    safeRevalidatePath('/new-arrivals');
    safeRevalidatePath('/vidhyas-picks');
    return { success: true, count: totalInserted };
  } catch (err: any) {
    console.error('bulkCreateProducts error:', err);
    return { success: false, error: err.message };
  }
}

// ---------------- 1-CLICK BULK CATALOG GENERATOR (500+ Garments) ----------------
const MOCK_FABRICS = ['Banarasi Silk', 'Chanderi Zari', 'Lucknowi Chikankari', 'Kanjivaram Silk', 'Pure Raw Silk', 'Georgette Gota', 'Organza Embroidered', 'Velvet Zardozi', 'Bandhani Silk', 'Modal Silk Ajrakh', 'Chiffon Handpainted'];
const MOCK_COLORS = ['Royal Indigo', 'Crimson Red', 'Emerald Green', 'Pastel Peach', 'Ivory & Gold', 'Mustard Yellow', 'Powder Blue', 'Rani Pink', 'Terracotta Rust', 'Plum Wine', 'Mint Green', 'Deep Ochre'];
const MOCK_TYPES = [
  { name: 'Anarkali Suit Set', cat: 'Salwars', price: 6499, compare: 7999, img: '/images/products/salwar-anarkali-1.jpg' },
  { name: 'Pure Raw Silk Straight Suit', cat: 'Salwars', price: 8999, compare: 10499, img: '/images/products/salwar-rawsilk-1.jpg' },
  { name: 'Chanderi Angrakha Suit', cat: 'Salwars', price: 7499, compare: 8999, img: '/images/products/salwar-angrakha-1.jpg' },
  { name: 'Sharara Set with Zari Embroidery', cat: 'Salwars', price: 9499, compare: 11999, img: '/images/products/salwar-sharara-1.jpg' },
  { name: 'Palazzo Kurta Ensemble', cat: 'Salwars', price: 5999, compare: 7499, img: '/images/products/salwar-palazzo-1.jpg' },
  { name: 'Handcrafted Zari Woven Saree', cat: 'Sarees', price: 14999, compare: 18999, img: '/images/products/saree-banarasi-1.jpg' },
  { name: 'Kanjivaram Pure Silk Saree', cat: 'Sarees', price: 21999, compare: 27999, img: '/images/products/saree-kanjivaram-1.jpg' },
  { name: 'Chanderi Tissue Saree', cat: 'Sarees', price: 8499, compare: 10999, img: '/images/products/saree-chanderi-1.jpg' },
  { name: 'Organza Floral Zari Saree', cat: 'Sarees', price: 9999, compare: 12499, img: '/images/products/saree-organza-1.jpg' },
  { name: 'Lucknowi Shadow Work Chikankari Saree', cat: 'Sarees', price: 12499, compare: 15999, img: '/images/products/saree-chikankari-1.jpg' },
  { name: 'Mulberry Silk Festive Saree', cat: 'Sarees', price: 11499, compare: 14499, img: '/images/products/saree-mulberry-1.jpg' },
  { name: 'Bridal Heritage Zardozi Lehenga', cat: 'Lehengas', price: 34999, compare: 42999, img: '/images/products/lehenga-bridal-1.jpg' },
  { name: 'Sangeet Mirror Work Lehenga', cat: 'Lehengas', price: 24999, compare: 29999, img: '/images/products/lehenga-sangeet-1.jpg' },
  { name: 'Velvet Royal Court Lehenga', cat: 'Lehengas', price: 29999, compare: 36999, img: '/images/products/lehenga-velvet-1.jpg' },
  { name: 'Organza Pastel Floral Lehenga', cat: 'Lehengas', price: 19999, compare: 24999, img: '/images/products/lehenga-organza-1.jpg' },
  { name: 'Lucknowi Chikankari Modal Silk Kurti', cat: 'Kurtis', price: 3999, compare: 4799, img: '/images/products/kurti-lucknowi-1.jpg' },
  { name: 'Kutch Ajrakh Modal Silk Kurti', cat: 'Kurtis', price: 4999, compare: 5999, img: '/images/products/kurti-modal-silk-1.jpg' },
  { name: 'Hand Block Printed Cotton Silk Kurti', cat: 'Kurtis', price: 2499, compare: 3299, img: '/images/products/kurti-block-print-1.jpg' },
  { name: 'Velvet Zari Embroidered Kurti', cat: 'Kurtis', price: 6999, compare: 8499, img: '/images/products/kurti-velvet-1.jpg' },
  { name: 'Chanderi Straight Cut Kurti', cat: 'Kurtis', price: 3499, compare: 4299, img: '/images/products/kurti-chanderi-1.jpg' },
  { name: 'Banarasi Brocade Silk Dupatta', cat: 'Dupattas', price: 4499, compare: 5499, img: '/images/products/dupatta-banarasi-1.jpg' },
  { name: 'Phulkari Hand Embroidered Dupatta', cat: 'Dupattas', price: 3299, compare: 3999, img: '/images/products/dupatta-phulkari-1.jpg' },
  { name: 'Chanderi Gota Patti Dupatta', cat: 'Dupattas', price: 2999, compare: 3799, img: '/images/products/dupatta-chanderi-1.jpg' },
  { name: 'Bandhani Silk Festive Dupatta', cat: 'Dupattas', price: 3499, compare: 4299, img: '/images/products/dupatta-bandhani-1.jpg' },
];

export async function generateBulkDemoProducts(count: number = 50, categoryId?: string) {
  const { supabase, isAdmin, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };
  const { data: cats } = await supabase.from('categories').select('id, name');
  const catMap: Record<string, string> = {};
  (cats || []).forEach((c) => {
    catMap[c.name.toLowerCase()] = c.id;
  });

  const generated: BulkProductInput[] = [];

  for (let i = 0; i < count; i++) {
    const template = MOCK_TYPES[i % MOCK_TYPES.length]!;
    const fabric = MOCK_FABRICS[(i * 3) % MOCK_FABRICS.length]!;
    const color = MOCK_COLORS[(i * 7) % MOCK_COLORS.length]!;
    const serial = Math.floor(100 + (i % 900));

    const name = `${color} ${fabric} ${template.name} (Vol. ${serial})`;
    const priceVariance = ((i % 5) - 2) * 200;
    const basePrice = Math.max(1499, template.price + priceVariance);
    const comparePrice = basePrice + 1000 + ((i % 3) * 500);
    const stock = 10 + (i % 40);

    const targetCatId = categoryId || catMap[template.cat.toLowerCase()] || cats?.[0]?.id;

    generated.push({
      name,
      category_id: targetCatId,
      description: `Exquisitely crafted ${name.toLowerCase()}. Handwoven with pure ${fabric} fibers, ornate zari borders, and meticulous hand-embroidery. Designed for weddings, festive galas, and bespoke cultural celebrations.`,
      price: basePrice,
      compare_at_price: comparePrice,
      inventory_quantity: stock,
      is_active: true,
      is_featured: i % 4 === 0,
      is_vidyas_pick: i % 5 === 0,
      images: [template.img, template.img.replace('-1.jpg', '-2.jpg')],
      tags: [template.cat.toLowerCase(), fabric.toLowerCase().split(' ')[0] || 'luxury', 'luxury', 'handcrafted'],
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    });
  }

  return await bulkCreateProducts(generated);
}

// ---------------- CATEGORIES CRUD ----------------
export async function getCategories(): Promise<AdminCategory[]> {
  const { supabase, isAdmin } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return [];
  const { data: categories, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) {
    console.error('getCategories error:', error);
    return [];
  }

  // Count products in each category
  const { data: prods } = await supabase.from('products').select('category_id');
  const countMap: Record<string, number> = {};
  (prods || []).forEach((p) => {
    if (p.category_id) countMap[p.category_id] = (countMap[p.category_id] || 0) + 1;
  });

  return (categories || []).map((c) => ({
    ...c,
    product_count: countMap[c.id] || 0,
  }));
}

export async function createCategory(payload: {
  name: string;
  slug: string;
  description?: string;
  image_url?: string;
  is_active?: boolean;
}) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };
  const slug = payload.slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');

  const { data: existing } = await supabase.from('categories').select('sort_order').order('sort_order', { ascending: false }).limit(1);
  const nextOrder = (existing?.[0]?.sort_order || 0) + 1;

  const { data, error } = await supabase
    .from('categories')
    .insert({
      name: payload.name,
      slug,
      description: payload.description || null,
      image_url: payload.image_url || '/images/collection-kurtis.jpg',
      is_active: payload.is_active ?? true,
      sort_order: nextOrder,
    })
    .select()
    .single();

  if (error) return { success: false, error: error.message };
  await logAdminAction({ actorId: userId, action: 'create_category', entityType: 'category', entityId: data.id, afterState: { name: data.name, slug: data.slug } });
  safeRevalidatePath('/admin/products/categories');
  safeRevalidatePath('/shop');
  safeRevalidatePath(`/shop/${data.slug}`);
  safeRevalidatePath('/shop/[category]', 'page');
  safeRevalidatePath('/');
  return { success: true, data };
}

export async function updateCategory(
  id: string,
  payload: {
    name?: string;
    slug?: string;
    description?: string;
    image_url?: string;
    is_active?: boolean;
  }
) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };

  const { data: existingCat } = await supabase
    .from('categories')
    .select('slug')
    .eq('id', id)
    .maybeSingle();

  const updates: any = { updated_at: new Date().toISOString() };
  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.slug !== undefined) updates.slug = payload.slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');
  if (payload.description !== undefined) updates.description = payload.description;
  if (payload.image_url !== undefined) updates.image_url = payload.image_url;
  if (payload.is_active !== undefined) updates.is_active = payload.is_active;

  const { data: updatedCat, error } = await supabase
    .from('categories')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();
  if (error) return { success: false, error: error.message };
  await logAdminAction({ actorId: userId, action: 'update_category', entityType: 'category', entityId: id, afterState: updates });
  safeRevalidatePath('/admin/products/categories');
  safeRevalidatePath('/shop');
  if (existingCat?.slug) safeRevalidatePath(`/shop/${existingCat.slug}`);
  if (updatedCat?.slug) safeRevalidatePath(`/shop/${updatedCat.slug}`);
  safeRevalidatePath('/shop/[category]', 'page');
  safeRevalidatePath('/');
  return { success: true, data: updatedCat };
}

export async function toggleCategoryActive(id: string, is_active: boolean) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  const { data: toggled, error } = await supabase
    .from('categories')
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('slug')
    .maybeSingle();
  if (error) return { error: error.message };
  await logAdminAction({ actorId: userId, action: 'toggle_category_active', entityType: 'category', entityId: id, afterState: { is_active } });
  safeRevalidatePath('/admin/products/categories');
  safeRevalidatePath('/shop');
  if (toggled?.slug) safeRevalidatePath(`/shop/${toggled.slug}`);
  safeRevalidatePath('/shop/[category]', 'page');
  safeRevalidatePath('/');
  return { error: null };
}

export async function deleteCategory(id: string) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  const { data: existingCat } = await supabase
    .from('categories')
    .select('slug')
    .eq('id', id)
    .maybeSingle();
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) return { error: error.message };
  await logAdminAction({ actorId: userId, action: 'delete_category', entityType: 'category', entityId: id });
  safeRevalidatePath('/admin/products/categories');
  safeRevalidatePath('/shop');
  if (existingCat?.slug) safeRevalidatePath(`/shop/${existingCat.slug}`);
  safeRevalidatePath('/shop/[category]', 'page');
  safeRevalidatePath('/');
  return { error: null };
}

// ---------------- COLLECTIONS / LOOKS CRUD ----------------
export async function getAdminCollections(): Promise<AdminCollection[]> {
  const { supabase, isAdmin } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return [];
  const { data: looks, error } = await supabase
    .from('looks')
    .select('*, look_hotspots!look_hotspots_look_id_fkey(id)')
    .order('display_order', { ascending: true });

  if (error) {
    console.error('getAdminCollections error:', error);
    return [];
  }

  return (looks || []).map((l: any) => ({
    id: l.id,
    name: l.name,
    lifestyle_image_url: l.lifestyle_image_url,
    lifestyle_image_alt: l.lifestyle_image_alt,
    is_active: l.is_active,
    display_order: l.display_order,
    created_at: l.created_at,
    hotspots_count: (l.look_hotspots || []).length,
  }));
}

export async function updateCollectionDetails(
  id: string,
  payload: {
    name?: string;
    lifestyle_image_url?: string;
    lifestyle_image_alt?: string | null;
    is_active?: boolean;
    display_order?: number;
  }
) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };

  const updates: {
    name?: string;
    lifestyle_image_url?: string;
    lifestyle_image_alt?: string | null;
    is_active?: boolean;
    display_order?: number;
    updated_at: string;
  } = { updated_at: new Date().toISOString() };
  if (payload.name !== undefined) updates.name = payload.name.trim();
  if (payload.lifestyle_image_url !== undefined) updates.lifestyle_image_url = payload.lifestyle_image_url.trim();
  if (payload.lifestyle_image_alt !== undefined) updates.lifestyle_image_alt = payload.lifestyle_image_alt?.trim() || null;
  if (payload.is_active !== undefined) updates.is_active = payload.is_active;
  if (payload.display_order !== undefined) updates.display_order = Number(payload.display_order) || 0;

  const { data: updatedLook, error } = await supabase
    .from('looks')
    .update(updates)
    .eq('id', id)
    .select('*, look_hotspots!look_hotspots_look_id_fkey(id)')
    .single();

  if (error) return { success: false, error: error.message };

  await logAdminAction({
    actorId: userId,
    action: 'update_collection_details',
    entityType: 'look',
    entityId: id,
    afterState: updates,
  });

  await syncLooksToSiteContent();
  safeRevalidatePath('/admin/products/collections');
  safeRevalidatePath('/admin/looks');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath(`/admin/looks/${id}/edit`);
  safeRevalidatePath('/');
  return {
    success: true,
    data: {
      id: updatedLook.id,
      name: updatedLook.name,
      lifestyle_image_url: updatedLook.lifestyle_image_url,
      lifestyle_image_alt: updatedLook.lifestyle_image_alt,
      is_active: updatedLook.is_active,
      display_order: updatedLook.display_order,
      created_at: updatedLook.created_at,
      hotspots_count: (updatedLook.look_hotspots || []).length,
    } as AdminCollection,
  };
}

export async function toggleCollectionActive(id: string, is_active: boolean) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(CONTENT_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  const { error } = await supabase
    .from('looks')
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { error: error.message };
  await logAdminAction({ actorId: userId, action: 'toggle_collection_active', entityType: 'look', entityId: id, afterState: { is_active } });
  await syncLooksToSiteContent();
  safeRevalidatePath('/admin/products/collections');
  safeRevalidatePath('/admin/looks');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/');
  return { error: null };
}

export async function deleteCollection(id: string) {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { error: authError || 'Unauthorized' };
  await supabase.from('look_hotspots').delete().eq('look_id', id);
  const { error } = await supabase.from('looks').delete().eq('id', id);
  if (error) return { error: error.message };
  await logAdminAction({ actorId: userId, action: 'delete_collection', entityType: 'look', entityId: id });
  await syncLooksToSiteContent();
  safeRevalidatePath('/admin/products/collections');
  safeRevalidatePath('/admin/looks');
  safeRevalidatePath('/admin/content');
  safeRevalidatePath('/');
  return { error: null };
}

// ---------------- INVENTORY ALERTS & REALTIME MANAGEMENT ----------------
export interface AdminInventoryVariant {
  id: string;
  product_id: string;
  sku: string | null;
  barcode: string | null;
  inventory_quantity: number;
  low_stock_threshold: number;
  size: string | null;
  color: string | null;
  color_hex: string | null;
  price: number | null;
  updated_at: string | null;
  products: {
    id: string;
    name: string;
    sku: string | null;
    slug: string;
    is_active: boolean;
    category_name: string | null;
    images: string[] | null;
  } | null;
}

export async function getInventoryAlerts(options?: { scope?: 'alerts' | 'all' }): Promise<{
  variants: AdminInventoryVariant[];
  error: string | null;
}> {
  const { supabase, isAdmin, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { variants: [], error: authError || 'Unauthorized' };
  let query = supabase
    .from('product_variants')
    .select(`
      id,
      product_id,
      inventory_quantity,
      size,
      price,
      barcode,
      is_active,
      low_stock_threshold,
      updated_at,
      colors:colors!product_variants_color_id_fkey ( id, name, hex ),
      products:products!product_variants_product_id_fkey (
        id,
        name,
        sku,
        slug,
        is_active,
        categories:categories!products_category_id_fkey ( id, name ),
        product_images:product_images!product_images_product_id_fkey ( url, is_primary, sort_order )
      )
    `)
    .eq('is_active', true)
    .order('inventory_quantity', { ascending: true });

  if (options?.scope === 'alerts') {
    query = query.lte('inventory_quantity', 10);
  }

  const { data, error } = await query;

  if (error) {
    console.error('getInventoryAlerts error:', error);
    return { variants: [], error: error.message };
  }

  // Only include variants belonging to active storefront products
  const activeRows = (data || []).filter((v: any) => v.products && v.products.is_active !== false);

  const variants: AdminInventoryVariant[] = activeRows.map((v: any) => {
    const rawImages = v.products?.product_images || [];
    const sortedImages = [...rawImages].sort(
      (a: any, b: any) =>
        (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) ||
        (a.sort_order ?? 0) - (b.sort_order ?? 0)
    );
    const imageUrls = sortedImages.map((img: any) => img.url).filter(Boolean);

    const productSku = v.products?.sku || null;
    const variantBarcode = v.barcode || null;
    const effectiveSku = productSku || variantBarcode || null;

    return {
      id: v.id,
      product_id: v.product_id,
      sku: effectiveSku,
      barcode: variantBarcode,
      inventory_quantity: Number(v.inventory_quantity ?? 0),
      low_stock_threshold: Number(v.low_stock_threshold ?? 10),
      size: v.size || null,
      color: v.colors?.name || null,
      color_hex: v.colors?.hex || null,
      price: v.price != null ? Number(v.price) : null,
      updated_at: v.updated_at || null,
      products: v.products
        ? {
          id: v.products.id,
          name: v.products.name,
          sku: v.products.sku,
          slug: v.products.slug,
          is_active: Boolean(v.products.is_active),
          category_name: v.products.categories?.name || null,
          images: imageUrls.length > 0 ? imageUrls : null,
        }
        : null,
    };
  });

  return { variants, error: null };
}

export async function updateVariantInventory(variantId: string, quantity: number): Promise<{
  success: boolean;
  updated?: { id: string; inventory_quantity: number; updated_at: string } | null;
  error: string | null;
}> {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, error: authError || 'Unauthorized' };

  if (typeof quantity !== 'number' || isNaN(quantity) || quantity < 0) {
    return { success: false, error: 'Quantity must be a valid non-negative number' };
  }

  const cleanQuantity = Math.floor(quantity);

  const { data, error } = await supabase
    .from('product_variants')
    .update({
      inventory_quantity: cleanQuantity,
      updated_at: new Date().toISOString(),
    })
    .eq('id', variantId)
    .select(`
      id,
      product_id,
      inventory_quantity,
      updated_at,
      products:products!product_variants_product_id_fkey (
        id,
        slug,
        category_id,
        categories:categories!products_category_id_fkey ( slug )
      )
    `)
    .single();

  if (error) {
    console.error('updateVariantInventory error:', error);
    return { success: false, error: error.message };
  }

  const parentProduct = (data as any)?.products;
  const categorySlug = parentProduct?.categories?.slug;
  if (parentProduct?.category_id) {
    await syncCategoriesForIds(supabase, [parentProduct.category_id]);
  }

  await logAdminAction({ actorId: userId, action: 'update_variant_inventory', entityType: 'product_variant', entityId: variantId, afterState: { inventory_quantity: cleanQuantity } });
  safeRevalidatePath('/admin/products/inventory');
  safeRevalidatePath('/admin/products');
  safeRevalidatePath('/admin');
  safeRevalidatePath('/shop');
  safeRevalidatePath('/new-arrivals');
  if (categorySlug) safeRevalidatePath(`/shop/${categorySlug}`);
  if (parentProduct?.slug) safeRevalidatePath(`/product/${parentProduct.slug}`);
  safeRevalidatePath('/');

  return {
    success: true,
    updated: {
      id: data.id,
      inventory_quantity: data.inventory_quantity,
      updated_at: data.updated_at,
    },
    error: null,
  };
}

export async function bulkUpdateVariantInventory(
  updates: Array<{ id: string; quantity: number }>
): Promise<{
  success: boolean;
  count: number;
  error: string | null;
}> {
  const { supabase, isAdmin, userId, error: authError } = await getAdminClient(OPS_ADMIN_ROLES);
  if (!isAdmin) return { success: false, count: 0, error: authError || 'Unauthorized' };
  if (!updates || updates.length === 0) return { success: true, count: 0, error: null };

  const validUpdates = updates.filter(
    (u) => typeof u.quantity === 'number' && !isNaN(u.quantity) && u.quantity >= 0
  );

  try {
    const affectedCategoryIds = new Set<string>();
    const affectedSlugs = new Set<string>();

    for (const item of validUpdates) {
      const { data: updatedRow } = await supabase
        .from('product_variants')
        .update({
          inventory_quantity: Math.floor(item.quantity),
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .select('products:products!product_variants_product_id_fkey(slug, category_id)')
        .maybeSingle();

      const parent = (updatedRow as any)?.products;
      if (parent?.category_id) affectedCategoryIds.add(parent.category_id);
      if (parent?.slug) affectedSlugs.add(parent.slug);
    }

    if (affectedCategoryIds.size > 0) {
      await syncCategoriesForIds(supabase, Array.from(affectedCategoryIds));
    }

    await logAdminAction({ actorId: userId, action: 'bulk_update_inventory', entityType: 'product_variant', afterState: { count: validUpdates.length } });

    safeRevalidatePath('/admin/products/inventory');
    safeRevalidatePath('/admin/products');
    safeRevalidatePath('/admin');
    safeRevalidatePath('/shop');
    safeRevalidatePath('/new-arrivals');
    for (const slug of affectedSlugs) {
      safeRevalidatePath(`/product/${slug}`);
    }
    safeRevalidatePath('/');

    return { success: true, count: validUpdates.length, error: null };
  } catch (err: any) {
    console.error('bulkUpdateVariantInventory error:', err);
    return { success: false, count: 0, error: err?.message || 'Failed to bulk update inventory' };
  }
}
