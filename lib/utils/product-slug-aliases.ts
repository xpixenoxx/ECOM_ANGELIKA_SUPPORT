/**
 * Canonical slug aliases mapping legacy, homepage, or editorial lookbook slugs
 * to their authoritative Supabase `products.slug`.
 */
export const PRODUCT_SLUG_ALIASES: Record<string, string> = {
  'royal-crimson-zari-bridal-lehenga-set': 'royal-crimson-bridal-zardozi-lehenga',
  'royal-crimson-zari-bridal-lehenga': 'royal-crimson-bridal-zardozi-lehenga',
  'royal-crimson-bridal-lehenga': 'royal-crimson-bridal-zardozi-lehenga',
  'handcrafted-velvet-zardosi-couture-ensemble': 'velvet-kurti-set',
  'handcrafted-velvet-zardosi-kurti-ensemble': 'velvet-kurti-set',
  'velvet-kurti-set-with-cigarette-pants': 'velvet-kurti-set',
  'banarasi-silk-brocade-palazzo-churidar-set': 'silk-palazzo-set',
  'banarasi-silk-brocade-palazzo-and-churidar-set': 'silk-palazzo-set',
  'hand-block-printed-chanderi-cotton-kurti': 'hand-block-printed-kurti',
  'chanderi-cotton-kurti': 'chanderi-cotton-kurti',
  'mirror-work-festive-lehenga': 'mirror-work-lehenga',
  'jaipur-gota-patti-festive-kurta': 'gota-patti-kurta',
  'silk-blend-palazzo-set': 'silk-palazzo-set',
  'lucknow-chikankari-sharara-set': 'sharara-set-navy',
  'banarasi-katan-silk-zari-dupatta': 'royal-gold-banarasi-katan-silk-dupatta',
};

export function toProductSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function resolveAliasedSlug(slugOrName: string): string {
  const normalized = toProductSlug(slugOrName);
  return PRODUCT_SLUG_ALIASES[normalized] || normalized;
}

export interface ResolvableVariantLike {
  id: string;
  size?: string | null;
  inventory_quantity?: number | null;
  is_active?: boolean | null;
  sort_order?: number | null;
}

/**
 * Selects the best matching active variant for a requested size, prioritizing
 * exact size + in-stock availability before graceful Free Size / first-variant fallback.
 */
export function pickBestVariant<T extends ResolvableVariantLike>(
  variants: T[],
  requestedSize?: string | null
): T | null {
  if (!Array.isArray(variants) || variants.length === 0) return null;

  const active = variants.filter((v) => v.is_active !== false);
  const pool = active.length > 0 ? active : variants;

  const normalizedReq = (requestedSize || '').trim().toLowerCase();
  if (normalizedReq) {
    const exactMatches = pool.filter(
      (v) => (v.size || '').trim().toLowerCase() === normalizedReq
    );
    if (exactMatches.length > 0) {
      return (
        exactMatches.find((v) => Number(v.inventory_quantity ?? 0) > 0) ||
        exactMatches[0] ||
        null
      );
    }
  }

  // Prefer in-stock active variants when Quick-Added as "Free Size" or "Default"
  return (
    pool.find((v) => Number(v.inventory_quantity ?? 0) > 0) ||
    pool[0] ||
    null
  );
}
