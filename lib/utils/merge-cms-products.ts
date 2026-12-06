import type { ShopProductCard } from '@/lib/actions/shop-types';

export interface MergeCmsProductsOptions {
  dbProducts: ShopProductCard[];
  cmsList?: any[] | null;
  sortBy: string;
  syncedAt?: string | null;
  customOnly?: boolean;
  hasActiveFilters?: boolean;
  mapFallbackItem?: (item: any, idx: number) => ShopProductCard;
}

function extractCmsSlug(item: any): string {
  if (item?.slug) return String(item.slug).trim().toLowerCase();
  if (typeof item?.href === 'string' && item.href.includes('/product/')) {
    return item.href.split('/product/')[1].split('?')[0].trim().toLowerCase();
  }
  return '';
}

function isUuid(val: unknown): boolean {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(val);
}

/**
 * Merges live Supabase product records with CMS-curated product ordering and overrides.
 * Preserves real DB product & variant UUIDs for cart/checkout while applying admin edits,
 * additions, removals, and explicit Move Up / Move Down positioning.
 */
export function mergeDbAndCmsProducts({
  dbProducts,
  cmsList,
  sortBy,
  syncedAt,
  customOnly = false,
  hasActiveFilters = false,
  mapFallbackItem,
}: MergeCmsProductsOptions): ShopProductCard[] {
  if (!Array.isArray(cmsList) || cmsList.length === 0) {
    return dbProducts;
  }

  const dbById = new Map<string, ShopProductCard>();
  const dbBySlug = new Map<string, ShopProductCard>();
  for (const p of dbProducts) {
    dbById.set(String(p.id), p);
    if (p.slug) dbBySlug.set(String(p.slug).toLowerCase(), p);
  }

  const matchedDbIds = new Set<string>();
  const ordered: ShopProductCard[] = [];

  for (let idx = 0; idx < cmsList.length; idx++) {
    const cItem = cmsList[idx];
    if (!cItem) continue;

    const rawId = cItem.id ? String(cItem.id) : '';
    const rawSlug = extractCmsSlug(cItem);
    const dbMatch = dbById.get(rawId) || (rawSlug ? dbBySlug.get(rawSlug) : undefined);

    if (dbMatch) {
      matchedDbIds.add(String(dbMatch.id));
      const nextPrice =
        typeof cItem.price === 'number' && cItem.price > 0 ? cItem.price : dbMatch.price;
      const nextCompareAt =
        typeof cItem.originalPrice === 'number' && cItem.originalPrice > nextPrice
          ? cItem.originalPrice
          : dbMatch.compare_at_price;
      const nextDiscount =
        nextCompareAt && nextCompareAt > nextPrice
          ? Math.round(((nextCompareAt - nextPrice) / nextCompareAt) * 100)
          : cItem.discount ?? dbMatch.discount;
      const nextImage = cItem.image && String(cItem.image).trim() ? String(cItem.image).trim() : dbMatch.image;
      const nextImages =
        nextImage !== dbMatch.image
          ? Array.isArray(dbMatch.images) && dbMatch.images.length > 0
            ? dbMatch.images.map((img: any, imgIdx: number) =>
                imgIdx === 0 ? { ...img, url: nextImage } : img
              )
            : ([
                {
                  id: `img-${dbMatch.id}`,
                  product_id: dbMatch.id,
                  url: nextImage,
                  alt_text: cItem.name || dbMatch.name,
                  sort_order: 1,
                  is_primary: true,
                  created_at: '',
                },
              ] as any)
          : dbMatch.images;

      const nextVariants =
        cItem.inStock === false && Array.isArray(dbMatch.variants)
          ? dbMatch.variants.map((v: any) => ({ ...v, inventory_quantity: 0 }))
          : dbMatch.variants;

      ordered.push({
        ...dbMatch,
        name: cItem.name ? String(cItem.name) : dbMatch.name,
        fabric: cItem.fabric !== undefined ? cItem.fabric : dbMatch.fabric,
        is_vidyas_pick:
          cItem.isVidhyasPick !== undefined
            ? Boolean(cItem.isVidhyasPick)
            : dbMatch.is_vidyas_pick,
        price: nextPrice,
        compare_at_price: nextCompareAt,
        discount: nextDiscount,
        image: nextImage,
        images: nextImages,
        variants: nextVariants,
      });
    } else if (!hasActiveFilters && mapFallbackItem && !isUuid(cItem.id)) {
      // Unsynced custom CMS item without a DB record yet
      ordered.push(mapFallbackItem(cItem, idx));
    }
  }

  // Append newly created DB items added outside CMS (after _products_synced_at), or all unmatched if never synced
  if (!customOnly) {
    const syncedTime = syncedAt ? new Date(syncedAt).getTime() : 0;
    const newDbAdditions: ShopProductCard[] = [];
    for (const p of dbProducts) {
      if (matchedDbIds.has(String(p.id))) continue;
      if (!syncedTime || new Date(p.created_at).getTime() > syncedTime) {
        newDbAdditions.push(p);
      }
    }
    if (newDbAdditions.length > 0) {
      ordered.unshift(...newDbAdditions);
    }
  }

  if (sortBy === 'price-asc') {
    ordered.sort((a, b) => (a.price || 0) - (b.price || 0));
  } else if (sortBy === 'price-desc') {
    ordered.sort((a, b) => (b.price || 0) - (a.price || 0));
  } else if (sortBy === 'popularity') {
    ordered.sort((a, b) => (b.review_count || 0) - (a.review_count || 0));
  } else if (sortBy === 'discount') {
    ordered.sort((a, b) => (b.discount || 0) - (a.discount || 0));
  }

  return ordered;
}
