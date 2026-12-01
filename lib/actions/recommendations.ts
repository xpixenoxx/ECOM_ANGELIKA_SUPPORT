'use server';

import { UUID_REGEX } from '@/lib/validators/commerce';
import { sortProductImages } from '@/lib/utils/product-images';
import type { Database } from '@/types/database';

type ProductImageRow = Database['public']['Tables']['product_images']['Row'];
type CategoryRow = Database['public']['Tables']['categories']['Row'];

export interface ProductCardData {
  id: string;
  slug: string;
  name: string;
  price: number;
  compare_at_price: number | null;
  images: ProductImageRow[];
  category: CategoryRow | null;
  discount: number;
  is_vidyas_pick?: boolean;
  is_featured?: boolean;
  rating?: number;
  review_count?: number;
}

async function getSupabaseClient() {
  const { createPublicClient } = await import('@/lib/supabase/server');
  return createPublicClient();
}

/**
 * Intelligent recommendation engine for Product Detail Pages (PDP)
 * Scores items based on category affinity, fabric match, craftsmanship tags, and Vidhya's picks.
 * Guarantees a minimum of `limit` products using complementary fallback.
 */
export async function getRelatedProducts(
  productId: string,
  categoryId: string | null,
  limit = 4,
  tags: string[] = [],
  fabric: any = null
): Promise<ProductCardData[]> {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(Number(limit) || 4)));
  const supabase = await getSupabaseClient();

  // 1. Fetch active products in the same category (excluding current product)
  let query = supabase
    .from('products')
    .select(
      `
      id,
      slug,
      name,
      fabric,
      tags,
      occasion,
      is_featured,
      is_vidyas_pick,
      created_at,
      category_id,
      category:categories!products_category_id_fkey(id, name, slug),
      product_images!product_images_product_id_fkey(id, url, alt_text, sort_order, is_primary),
      product_variants!product_variants_product_id_fkey(id, size, price, compare_at_price, inventory_quantity),
      reviews!reviews_product_id_fkey(rating, is_published)
    `
    )
    .eq('is_active', true)
    .neq('id', productId);

  if (categoryId && UUID_REGEX.test(categoryId)) {
    query = query.eq('category_id', categoryId);
  }

  const { data: primaryData } = await query.order('created_at', { ascending: false }).limit(safeLimit * 2);

  let candidates: any[] = primaryData || [];

  // 2. If fewer than limit, fetch complementary active products
  if (candidates.length < safeLimit) {
    const existingIds = [productId, ...candidates.map((p) => p.id)].filter((id) => UUID_REGEX.test(String(id || '')));
    let fallbackQuery = supabase
      .from('products')
      .select(
        `
        id,
        slug,
        name,
        fabric,
        tags,
        occasion,
        is_featured,
        is_vidyas_pick,
        created_at,
        category_id,
        category:categories!products_category_id_fkey(id, name, slug),
        product_images!product_images_product_id_fkey(id, url, alt_text, sort_order, is_primary),
        product_variants!product_variants_product_id_fkey(id, size, price, compare_at_price, inventory_quantity),
        reviews!reviews_product_id_fkey(rating, is_published)
      `
      )
      .eq('is_active', true);

    if (existingIds.length > 0) {
      fallbackQuery = fallbackQuery.not('id', 'in', `(${existingIds.join(',')})`);
    }

    const { data: fallbackData } = await fallbackQuery
      .order('is_vidyas_pick', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit - candidates.length);

    if (fallbackData && fallbackData.length > 0) {
      candidates = [...candidates, ...fallbackData];
    }
  }

  // 3. Relevance scoring: shared category, shared fabric, shared tags
  const currentTags = (tags || []).map((t) => t.toLowerCase());
  const currentFabricStr = JSON.stringify(fabric || '').toLowerCase();

  const scored = candidates.map((p: any) => {
    let score = 0;
    // Same category gets base priority
    if (categoryId && p.category_id === categoryId) score += 6;

    // Shared tags
    const pTags = (p.tags || []).map((t: string) => t.toLowerCase());
    const sharedTagCount = pTags.filter((t: string) => currentTags.includes(t)).length;
    score += sharedTagCount * 3;

    // Fabric affinity
    const pFabricStr = JSON.stringify(p.fabric || '').toLowerCase();
    if (currentFabricStr && pFabricStr) {
      ['silk', 'velvet', 'georgette', 'organza', 'cotton', 'chiffon', 'chanderi'].forEach((f) => {
        if (currentFabricStr.includes(f) && pFabricStr.includes(f)) score += 4;
      });
    }

    if (p.is_vidyas_pick) score += 2;

    return { product: p, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected = scored.slice(0, limit).map((s) => s.product);

  const computeReviewMetrics = (p: any) => {
    const pub = Array.isArray(p.reviews)
      ? p.reviews.filter((r: any) => r?.is_published === true && typeof r?.rating === 'number')
      : [];
    const count = pub.length;
    const avg = count > 0 ? Number((pub.reduce((s: number, r: any) => s + Number(r.rating), 0) / count).toFixed(1)) : 0;
    return { rating: avg, review_count: count };
  };

  return selected.map((p: any) => {
    const variants = p.product_variants || [];
    const defaultVariant = variants[0];
    const price = defaultVariant ? defaultVariant.price : 2999;
    const compareAtPrice = defaultVariant ? defaultVariant.compare_at_price : null;
    const discount = compareAtPrice && compareAtPrice > price
      ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
      : 0;
    const { rating, review_count } = computeReviewMetrics(p);

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      price,
      compare_at_price: compareAtPrice,
      images: sortProductImages(p.product_images || []),
      category: p.category,
      discount,
      is_vidyas_pick: Boolean(p.is_vidyas_pick),
      is_featured: Boolean(p.is_featured),
      rating,
      review_count,
    };
  });
}

/**
 * Curated recommendations for Cart / Shopping Bag
 * Excludes products currently in the bag and prioritizes Vidhya's Picks and featured items.
 */
export async function getCartRecommendations(excludeIds: string[] = [], limit = 4): Promise<ProductCardData[]> {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(Number(limit) || 4)));
  const safeExcludeIds = (excludeIds || []).filter((id) => UUID_REGEX.test(String(id || '')));
  const supabase = await getSupabaseClient();

  let query = supabase
    .from('products')
    .select(
      `
      id,
      slug,
      name,
      fabric,
      tags,
      occasion,
      is_featured,
      is_vidyas_pick,
      created_at,
      category_id,
      category:categories!products_category_id_fkey(id, name, slug),
      product_images!product_images_product_id_fkey(id, url, alt_text, sort_order, is_primary),
      product_variants!product_variants_product_id_fkey(id, size, price, compare_at_price, inventory_quantity),
      reviews!reviews_product_id_fkey(rating, is_published)
    `
    )
    .eq('is_active', true);

  if (safeExcludeIds.length > 0) {
    query = query.not('id', 'in', `(${safeExcludeIds.join(',')})`);
  }

  const { data, error } = await query
    .order('is_vidyas_pick', { ascending: false })
    .order('is_featured', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error || !data) return [];

  return data.map((p: any) => {
    const variants = p.product_variants || [];
    const defaultVariant = variants[0];
    const price = defaultVariant ? defaultVariant.price : 2999;
    const compareAtPrice = defaultVariant ? defaultVariant.compare_at_price : null;
    const discount = compareAtPrice && compareAtPrice > price
      ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
      : 0;
    const pub = Array.isArray(p.reviews)
      ? p.reviews.filter((r: any) => r?.is_published === true && typeof r?.rating === 'number')
      : [];
    const review_count = pub.length;
    const rating = review_count > 0 ? Number((pub.reduce((s: number, r: any) => s + Number(r.rating), 0) / review_count).toFixed(1)) : 0;

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      price,
      compare_at_price: compareAtPrice,
      images: sortProductImages(p.product_images || []),
      category: p.category,
      discount,
      is_vidyas_pick: Boolean(p.is_vidyas_pick),
      is_featured: Boolean(p.is_featured),
      rating,
      review_count,
    };
  });
}
