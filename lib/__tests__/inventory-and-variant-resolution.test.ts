import { describe, it, expect } from 'vitest';
import {
  pickBestVariant,
  resolveAliasedSlug,
  toProductSlug,
} from '@/lib/utils/product-slug-aliases';

describe('Product Slug Aliases & Size-Aware Variant Resolution', () => {
  it('resolves legacy Vidhya pick & catalogue names/slugs to canonical Supabase slugs', () => {
    expect(toProductSlug('Silk Blend Palazzo Set')).toBe('silk-blend-palazzo-set');
    expect(resolveAliasedSlug('Silk Blend Palazzo Set')).toBe('silk-palazzo-set');
    expect(resolveAliasedSlug('silk-blend-palazzo-set')).toBe('silk-palazzo-set');
    expect(resolveAliasedSlug('Banarasi Katan Silk Zari Dupatta')).toBe(
      'royal-gold-banarasi-katan-silk-dupatta'
    );
  });

  it('matches the exact requested garment size and avoids out-of-stock or inactive variants', () => {
    const variants = [
      { id: 'v-s', size: 'S', inventory_quantity: 0, is_active: true, sort_order: 1 },
      { id: 'v-m-inactive', size: 'M', inventory_quantity: 5, is_active: false, sort_order: 2 },
      { id: 'v-m-active', size: 'M', inventory_quantity: 8, is_active: true, sort_order: 3 },
      { id: 'v-xl', size: 'XL', inventory_quantity: 3, is_active: true, sort_order: 4 },
    ];

    expect(pickBestVariant(variants, 'XL')?.id).toBe('v-xl');
    expect(pickBestVariant(variants, 'm')?.id).toBe('v-m-active');
    expect(pickBestVariant(variants, 'Free Size')?.id).toBe('v-m-active');
  });

  it('still returns the matching size when all matching variants are out of stock so caller can surface Out of Stock', () => {
    const variants = [
      { id: 'v-s', size: 'S', inventory_quantity: 0, is_active: true, sort_order: 1 },
      { id: 'v-l', size: 'L', inventory_quantity: 4, is_active: true, sort_order: 2 },
    ];

    expect(pickBestVariant(variants, 'S')?.id).toBe('v-s');
    expect(pickBestVariant(variants, 'S')?.inventory_quantity).toBe(0);
  });
});
