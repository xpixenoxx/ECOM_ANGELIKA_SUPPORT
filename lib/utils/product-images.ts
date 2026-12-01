/**
 * Sorts product_images rows so the primary cover image (`is_primary = true`,
 * lowest `sort_order`) always appears first across admin forms, cards, and PDPs.
 */
export function sortProductImages<
  T extends { is_primary?: boolean | null; sort_order?: number | null }
>(images: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(images) || images.length === 0) return [];
  return [...images].sort((a, b) => {
    const primaryDiff = (b?.is_primary ? 1 : 0) - (a?.is_primary ? 1 : 0);
    if (primaryDiff !== 0) return primaryDiff;
    return (a?.sort_order ?? 0) - (b?.sort_order ?? 0);
  });
}
