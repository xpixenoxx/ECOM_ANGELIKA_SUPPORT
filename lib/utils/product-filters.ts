/**
 * Shared Product Filter Taxonomy & MegaMenu Dynamic Discovery Helpers.
 * Single source of truth connecting:
 *  - Admin Product Form (/admin/products/new & /admin/products/[id]/edit)
 *  - Storefront Header MegaMenu (/app/(store)/layout.tsx)
 *  - Shop & Category Filter Matching (/app/(store)/shop/[category]/CategoryPageClient.tsx)
 */

export interface ProductFilterOption {
  slug: string;
  label: string;
}

export interface CategoryFilterPresets {
  typeColumnTitle: string;
  types: ProductFilterOption[];
  lengths?: ProductFilterOption[];
  occasions: ProductFilterOption[];
  fabrics: ProductFilterOption[];
}

export interface DynamicCategoryFilters {
  types: ProductFilterOption[];
  lengths: ProductFilterOption[];
  occasions: ProductFilterOption[];
  fabrics: ProductFilterOption[];
}

export const DEFAULT_OCCASION_PRESETS: ProductFilterOption[] = [
  { slug: 'wedding', label: 'Bridal & Wedding' },
  { slug: 'festive', label: 'Festive Celebrations' },
  { slug: 'party', label: 'Cocktail & Evening Parties' },
  { slug: 'office', label: 'Work & Office Wear' },
  { slug: 'casual', label: 'Everyday & Casual' },
  { slug: 'daily', label: 'Daily Wear' },
];

export const DEFAULT_FABRIC_PRESETS: ProductFilterOption[] = [
  { slug: 'silk', label: 'Pure Mulberry Silk' },
  { slug: 'tissue', label: 'Handwoven Tissue Silk' },
  { slug: 'organza', label: 'Lightweight Organza' },
  { slug: 'cotton', label: 'Hand-Block Cotton' },
  { slug: 'chanderi', label: 'Chanderi Silk-Cotton' },
  { slug: 'velvet', label: 'Royal Velvet' },
  { slug: 'chiffon', label: 'Pure Chiffon' },
  { slug: 'georgette', label: 'Embroidered Georgette' },
  { slug: 'mulmul', label: 'Soft Mulmul Cotton' },
  { slug: 'linen', label: 'Artisanal Linen' },
  { slug: 'rayon', label: 'Breathable Rayon' },
];

export const CATEGORY_FILTER_PRESETS: Record<string, CategoryFilterPresets> = {
  kurtis: {
    typeColumnTitle: 'Style & Cut',
    types: [
      { slug: 'anarkali', label: 'Anarkali & Flared' },
      { slug: 'straight', label: 'Straight Cut' },
      { slug: 'gota-patti', label: 'Jaipur Gota Patti Kurta' },
      { slug: 'coord-sets', label: 'Co-ord Sets' },
      { slug: 'a-line', label: 'A-Line Kurta' },
    ],
    lengths: [
      { slug: 'short', label: 'Short (Above Knee)' },
      { slug: 'knee', label: 'Knee Length' },
      { slug: 'calf', label: 'Calf & Ankle Length' },
    ],
    occasions: [
      { slug: 'daily', label: 'Daily & Casual Wear' },
      { slug: 'office', label: 'Work & Office Wear' },
      { slug: 'festive', label: 'Festive Celebrations' },
      { slug: 'party', label: 'Evening & Parties' },
    ],
    fabrics: [
      { slug: 'cotton', label: 'Hand-Block Printed Cotton' },
      { slug: 'chanderi', label: 'Chanderi Silk & Cotton' },
      { slug: 'velvet', label: 'Royal Velvet & Zari' },
      { slug: 'silk', label: 'Modal & Mulberry Silk' },
      { slug: 'mulmul', label: 'Breathable Mulmul' },
    ],
  },
  salwars: {
    typeColumnTitle: 'Style & Silhouette',
    types: [
      { slug: 'palazzo', label: 'Palazzo Suit Sets' },
      { slug: 'churidar', label: 'Classic Churidar Sets' },
      { slug: 'pant', label: 'Straight Pant Suits' },
      { slug: 'sharara', label: 'Flared Sharara Sets' },
      { slug: 'anarkali', label: 'Floor-Length Anarkalis' },
    ],
    occasions: [
      { slug: 'wedding', label: 'Wedding Guest & Mehendi' },
      { slug: 'festive', label: 'Festive Celebrations' },
      { slug: 'office', label: 'Office & Everyday Elegance' },
      { slug: 'party', label: 'Cocktail & Evening Parties' },
    ],
    fabrics: [
      { slug: 'silk', label: 'Mulberry Silk Blend' },
      { slug: 'chiffon', label: 'Flowing Pure Chiffon' },
      { slug: 'georgette', label: 'Embroidered Georgette' },
      { slug: 'chanderi', label: 'Breathable Chanderi' },
      { slug: 'cotton', label: 'Handloom Cotton' },
    ],
  },
  lehengas: {
    typeColumnTitle: 'Style & Craft',
    types: [
      { slug: 'bridal', label: 'Bridal & Wedding Lehengas' },
      { slug: 'festive', label: 'Lightweight Festive Lehengas' },
      { slug: 'mirror-work', label: 'Kutch Mirror Work' },
      { slug: 'zari', label: 'Gold Zari & Zardozi' },
      { slug: 'gota-patti', label: 'Gota Patti Embroidery' },
      { slug: 'resham', label: 'Handcrafted Resham Threadwork' },
    ],
    occasions: [
      { slug: 'wedding', label: 'Reception & Bridal' },
      { slug: 'party', label: 'Sangeet & Cocktail Nights' },
      { slug: 'festive', label: 'Festive Celebrations' },
    ],
    fabrics: [
      { slug: 'silk', label: 'Raw Silk & Brocade' },
      { slug: 'velvet', label: 'Plush Heritage Velvet' },
      { slug: 'organza', label: 'Ethereal Organza' },
      { slug: 'georgette', label: 'Heavy Georgette' },
    ],
  },
  sarees: {
    typeColumnTitle: 'Weave & Heritage',
    types: [
      { slug: 'banarasi', label: 'Banarasi Tissue Sarees' },
      { slug: 'silk', label: 'Pure Mulberry Silk Sarees' },
      { slug: 'organza', label: 'Sheer Floral Organza' },
      { slug: 'kanjivaram', label: 'Kanjivaram Style Weaves' },
      { slug: 'tissue', label: 'Tissue Silk Sarees' },
    ],
    occasions: [
      { slug: 'wedding', label: 'Bridal & Wedding Trousseau' },
      { slug: 'festive', label: 'Festive Puja & Celebrations' },
      { slug: 'party', label: 'Cocktail & Evening Parties' },
      { slug: 'casual', label: 'Everyday Classic Drapes' },
    ],
    fabrics: [
      { slug: 'silk', label: 'Pure Mulberry Silk' },
      { slug: 'tissue', label: 'Handwoven Tissue Silk' },
      { slug: 'organza', label: 'Lightweight Organza' },
      { slug: 'chiffon', label: 'Delicate Chiffon' },
      { slug: 'chanderi', label: 'Chanderi Silk-Cotton' },
    ],
  },
  dupattas: {
    typeColumnTitle: 'Style & Work',
    types: [
      { slug: 'embroidered', label: 'Heavy Embroidered Drapes' },
      { slug: 'gota-patti', label: 'Jaipur Gota Patti Borders' },
      { slug: 'phulkari', label: 'Phulkari & Bandhani Art' },
      { slug: 'block-print', label: 'Hand Block Printed Mulmul' },
      { slug: 'scalloped', label: 'Scalloped Embroidered Borders' },
      { slug: 'zari', label: 'Gold & Silver Zari Lace' },
      { slug: 'tassels', label: 'Handcrafted Tassels & Latkans' },
    ],
    occasions: [
      { slug: 'wedding', label: 'Bridal & Wedding' },
      { slug: 'festive', label: 'Festive Celebrations' },
      { slug: 'casual', label: 'Everyday Drapes' },
    ],
    fabrics: [
      { slug: 'silk', label: 'Pure Silk' },
      { slug: 'chiffon', label: 'Flowing Chiffon' },
      { slug: 'organza', label: 'Sheer Organza' },
      { slug: 'chanderi', label: 'Chanderi Silk-Cotton' },
      { slug: 'cotton', label: 'Mulmul Cotton' },
    ],
  },
};

export function getPresetsForCategory(categorySlug?: string | null): CategoryFilterPresets {
  const key = (categorySlug || '').toLowerCase().trim();
  if (key && CATEGORY_FILTER_PRESETS[key]) {
    return CATEGORY_FILTER_PRESETS[key]!;
  }
  return {
    typeColumnTitle: 'Style & Type',
    types: [
      { slug: 'handcrafted', label: 'Handcrafted Couture' },
      { slug: 'embroidered', label: 'Embroidered' },
      { slug: 'festive-edit', label: 'Festive Edit' },
      { slug: 'designer', label: 'Designer Signature' },
    ],
    occasions: DEFAULT_OCCASION_PRESETS,
    fabrics: DEFAULT_FABRIC_PRESETS,
  };
}

export function slugifyFilterValue(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function formatFilterLabel(slug: string): string {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

export function isInternalMetaTag(tag: string): boolean {
  return (
    tag.startsWith('return-days:') ||
    tag.startsWith('filter-type:') ||
    tag.startsWith('filter-length:') ||
    tag.startsWith('filter-fabric:') ||
    tag.startsWith('filter-occasion:')
  );
}

function parseMetaEntry(raw: string, prefix: string): ProductFilterOption | null {
  if (!raw.startsWith(prefix)) return null;
  const body = raw.slice(prefix.length).trim();
  if (!body) return null;
  const [slugPart, labelPart] = body.split('|');
  const slug = slugifyFilterValue(slugPart || '');
  if (!slug) return null;
  const label = (labelPart || '').trim() || formatFilterLabel(slug);
  return { slug, label };
}

function dedupeOptions(options: ProductFilterOption[]): ProductFilterOption[] {
  const seen = new Map<string, ProductFilterOption>();
  for (const opt of options) {
    const slug = slugifyFilterValue(opt.slug || opt.label);
    if (!slug) continue;
    if (!seen.has(slug)) {
      seen.set(slug, { slug, label: opt.label.trim() || formatFilterLabel(slug) });
    }
  }
  return Array.from(seen.values());
}

export function extractFabricName(fabric: unknown): string {
  if (!fabric) return '';
  if (typeof fabric === 'string') return fabric.trim();
  if (typeof fabric === 'object' && fabric !== null) {
    const rec = fabric as Record<string, unknown>;
    if (typeof rec['name'] === 'string') return rec['name'].trim();
    const values = Object.values(rec).filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0
    );
    if (values.length > 0) return values.join(', ');
  }
  return '';
}

export function parseProductFilterMeta(
  product?: {
    tags?: string[] | null;
    fabric?: unknown;
    occasion?: string[] | null;
  } | null,
  categorySlug?: string | null
): {
  types: ProductFilterOption[];
  lengths: ProductFilterOption[];
  fabrics: ProductFilterOption[];
  occasions: ProductFilterOption[];
  plainTags: string[];
} {
  const presets = getPresetsForCategory(categorySlug);
  const rawTags = Array.isArray(product?.tags) ? product!.tags!.filter((t): t is string => typeof t === 'string') : [];

  const types: ProductFilterOption[] = [];
  const lengths: ProductFilterOption[] = [];
  const fabrics: ProductFilterOption[] = [];
  const occasions: ProductFilterOption[] = [];
  const plainTags: string[] = [];

  for (const raw of rawTags) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('return-days:')) continue;

    const t = parseMetaEntry(trimmed, 'filter-type:');
    if (t) { types.push(t); continue; }

    const l = parseMetaEntry(trimmed, 'filter-length:');
    if (l) { lengths.push(l); continue; }

    const f = parseMetaEntry(trimmed, 'filter-fabric:');
    if (f) { fabrics.push(f); continue; }

    const o = parseMetaEntry(trimmed, 'filter-occasion:');
    if (o) { occasions.push(o); continue; }

    // Match legacy plain tags against known category presets so existing products populate cleanly
    const lowerSlug = slugifyFilterValue(trimmed);
    const presetType = presets.types.find((p) => p.slug === lowerSlug);
    if (presetType) {
      types.push(presetType);
    }
    const presetLength = (presets.lengths || []).find((p) => p.slug === lowerSlug);
    if (presetLength) {
      lengths.push(presetLength);
    }
    plainTags.push(trimmed);
  }

  // Extract from products.fabric column
  const fabricText = extractFabricName(product?.fabric);
  if (fabricText) {
    for (const part of fabricText.split(',').map((s) => s.trim()).filter(Boolean)) {
      const slug = slugifyFilterValue(part);
      const matched =
        presets.fabrics.find((f) => f.slug === slug || f.label.toLowerCase() === part.toLowerCase()) ||
        DEFAULT_FABRIC_PRESETS.find((f) => f.slug === slug || f.label.toLowerCase() === part.toLowerCase());
      fabrics.push(matched || { slug, label: part });
    }
  }

  // Extract from products.occasion column
  if (Array.isArray(product?.occasion)) {
    for (const rawOcc of product!.occasion!) {
      if (typeof rawOcc !== 'string' || !rawOcc.trim()) continue;
      const slug = slugifyFilterValue(rawOcc);
      const matched =
        presets.occasions.find((o) => o.slug === slug || o.label.toLowerCase() === rawOcc.trim().toLowerCase()) ||
        DEFAULT_OCCASION_PRESETS.find((o) => o.slug === slug || o.label.toLowerCase() === rawOcc.trim().toLowerCase());
      occasions.push(matched || { slug, label: rawOcc.trim() });
    }
  }

  return {
    types: dedupeOptions(types),
    lengths: dedupeOptions(lengths),
    fabrics: dedupeOptions(fabrics),
    occasions: dedupeOptions(occasions),
    plainTags,
  };
}

export function buildProductFilterPayload(input: {
  types: ProductFilterOption[];
  lengths: ProductFilterOption[];
  fabrics: ProductFilterOption[];
  occasions: ProductFilterOption[];
  plainTags: string[];
}): {
  fabric: { name: string } | null;
  occasion: string[];
  tags: string[];
} {
  const cleanTypes = dedupeOptions(input.types);
  const cleanLengths = dedupeOptions(input.lengths);
  const cleanFabrics = dedupeOptions(input.fabrics);
  const cleanOccasions = dedupeOptions(input.occasions);

  const fabricNames = cleanFabrics.map((f) => f.label).filter(Boolean);
  const fabric = fabricNames.length > 0 ? { name: fabricNames.join(', ') } : null;
  const occasion = cleanOccasions.map((o) => o.label);

  const tagSet = new Set<string>();

  for (const t of input.plainTags) {
    const clean = t.trim();
    if (clean && !isInternalMetaTag(clean)) {
      tagSet.add(clean);
    }
  }

  for (const t of cleanTypes) {
    tagSet.add(`filter-type:${t.slug}|${t.label}`);
    tagSet.add(t.slug);
  }
  for (const l of cleanLengths) {
    tagSet.add(`filter-length:${l.slug}|${l.label}`);
    tagSet.add(l.slug);
  }
  for (const f of cleanFabrics) {
    tagSet.add(`filter-fabric:${f.slug}|${f.label}`);
    tagSet.add(f.slug);
  }
  for (const o of cleanOccasions) {
    tagSet.add(`filter-occasion:${o.slug}|${o.label}`);
    tagSet.add(o.slug);
  }

  return {
    fabric,
    occasion,
    tags: Array.from(tagSet),
  };
}

/**
 * Aggregates live active products' structured filters by category slug so the
 * Storefront MegaMenu and Shop Filters automatically include newly added
 * styles, fabrics, occasions, and lengths.
 */
export function extractDynamicCategoryFilters(
  products: Array<{
    category_id?: string | null;
    fabric?: unknown;
    occasion?: string[] | null;
    tags?: string[] | null;
  }>,
  categories: Array<{ id: string; slug: string }>
): Record<string, DynamicCategoryFilters> {
  const catSlugById = new Map(categories.map((c) => [c.id, c.slug.toLowerCase()]));
  const buckets = new Map<
    string,
    {
      types: ProductFilterOption[];
      lengths: ProductFilterOption[];
      occasions: ProductFilterOption[];
      fabrics: ProductFilterOption[];
    }
  >();

  for (const prod of products) {
    if (!prod.category_id) continue;
    const catSlug = catSlugById.get(prod.category_id);
    if (!catSlug) continue;

    let bucket = buckets.get(catSlug);
    if (!bucket) {
      bucket = { types: [], lengths: [], occasions: [], fabrics: [] };
      buckets.set(catSlug, bucket);
    }

    const parsed = parseProductFilterMeta(prod, catSlug);
    bucket.types.push(...parsed.types);
    bucket.lengths.push(...parsed.lengths);
    bucket.occasions.push(...parsed.occasions);
    bucket.fabrics.push(...parsed.fabrics);
  }

  const out: Record<string, DynamicCategoryFilters> = {};
  buckets.forEach((b, catSlug) => {
    out[catSlug] = {
      types: dedupeOptions(b.types),
      lengths: dedupeOptions(b.lengths),
      occasions: dedupeOptions(b.occasions),
      fabrics: dedupeOptions(b.fabrics),
    };
  });
  return out;
}
