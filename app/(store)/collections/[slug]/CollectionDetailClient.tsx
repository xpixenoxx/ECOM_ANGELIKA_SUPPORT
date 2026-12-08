'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ProductCard } from '@/components/ui/Card';
import { StaggerContainer, StaggerItem } from '@/components/animations/Stagger';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { useCart } from '@/lib/hooks/useCart';
import { useWishlist } from '@/lib/hooks/useWishlist';
import { cn } from '@/lib/utils/cn';
import type { HomepageCollectionProductItem, HomepageCustomCollectionSection } from '@/lib/actions/site-content-types';

interface CollectionDetailClientProps {
  section: HomepageCustomCollectionSection;
  orderedItems: HomepageCollectionProductItem[];
}

export function CollectionDetailClient({ section, orderedItems }: CollectionDetailClientProps) {
  const { addItem } = useCart();
  const { isInWishlist, toggleItem } = useWishlist();

  const [activeCategory, setActiveCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'curated' | 'price-low' | 'price-high' | 'discount'>('curated');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(orderedItems.map((p) => p.category).filter(Boolean)))],
    [orderedItems]
  );

  const filteredProducts = useMemo(() => {
    const filtered = orderedItems.filter(
      (p) => activeCategory === 'All' || p.category === activeCategory
    );
    if (sortBy === 'price-low') {
      return [...filtered].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }
    if (sortBy === 'price-high') {
      return [...filtered].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }
    if (sortBy === 'discount') {
      return [...filtered].sort((a, b) => (b.discount || 0) - (a.discount || 0));
    }
    return filtered;
  }, [orderedItems, activeCategory, sortBy]);

  const handleAddToBag = async (product: HomepageCollectionProductItem) => {
    const targetId = product.id || product.slug;
    const priceVal = Number(product.price) || 0;
    return await addItem(targetId, 1, 'Free Size', {
      product_id: product.id || targetId,
      product_name: product.name,
      price: priceVal,
      image: product.image || '/images/collection-kurtis.jpg',
      is_vidyas_pick: Boolean(product.isVidhyasPick),
    });
  };

  const handleToggleWishlist = async (product: HomepageCollectionProductItem) => {
    await toggleItem({
      id: product.id,
      productId: product.id,
      slug: product.slug || product.id,
      name: product.name,
      price: Number(product.price) || 0,
      originalPrice: product.originalPrice ? Number(product.originalPrice) : undefined,
      discount: product.discount,
      image: product.image || '/images/collection-kurtis.jpg',
      category: product.category || 'Collection',
      isVidhyasPick: Boolean(product.isVidhyasPick),
    });
  };

  const title = section.title || 'Curated Edit';
  const highlight = section.titleHighlight?.trim();

  return (
    <div className="min-h-screen bg-[var(--color-white)]">
      {/* Header */}
      <section className="bg-[var(--color-snow)] border-b border-[var(--color-whisper)] py-10 sm:py-14">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div>
            {section.badge?.trim() && (
              <span className="inline-block px-3.5 py-1 bg-[var(--color-gold-light)] text-[#74590E] text-[11px] font-bold uppercase tracking-[0.2em] rounded-full mb-3">
                {section.badge.trim()}
              </span>
            )}
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#11100E]">
              {highlight && title.includes(highlight) ? (
                <>
                  {title.split(highlight)[0]}
                  <span className="text-gradient-gold">{highlight}</span>
                  {title.split(highlight)[1]}
                </>
              ) : (
                title
              )}
            </h1>
            {section.subtitle?.trim() && (
              <p className="mt-2.5 text-sm sm:text-base text-[var(--color-slate)] max-w-2xl">
                {section.subtitle.trim()}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label htmlFor="collection-sort" className="text-sm text-[var(--color-slate)]">
              Sort by:
            </label>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger id="collection-sort" className="w-[180px]">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="curated">Curated Order</SelectItem>
                <SelectItem value="price-low">Price: Low to High</SelectItem>
                <SelectItem value="price-high">Price: High to Low</SelectItem>
                <SelectItem value="discount">Best Discount</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Category Filter Pills */}
      {categories.length > 1 && (
        <section className="py-4 bg-[var(--color-white)] border-b border-[var(--color-whisper)]">
          <div className="max-w-[1560px] mx-auto px-4 sm:px-6 flex flex-wrap items-center gap-2">
            {categories.map((cat) => {
              const count =
                cat === 'All'
                  ? orderedItems.length
                  : orderedItems.filter((p) => p.category === cat).length;
              const isSelected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={cn(
                    'px-3.5 py-1.5 text-xs rounded-full transition-colors font-medium cursor-pointer flex items-center gap-1.5',
                    isSelected
                      ? 'bg-[#1A1A1A] text-white'
                      : 'bg-[#FAF8F5] text-[var(--color-slate)] border border-[var(--color-whisper)] hover:text-[#1A1A1A]'
                  )}
                >
                  <span>{cat}</span>
                  <span className={cn('text-[10px]', isSelected ? 'text-[#E8CF86]' : 'opacity-70')}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Results & Product Grid */}
      <section className="py-10 bg-[var(--color-white)]">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 space-y-6">
          <p className="text-sm text-[var(--color-slate)]">
            Showing <span className="font-medium text-[var(--color-ink)]">{filteredProducts.length}</span> curated{' '}
            {filteredProducts.length === 1 ? 'piece' : 'pieces'}
          </p>

          {filteredProducts.length > 0 ? (
            <StaggerContainer
              variant="default"
              className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-x-4 lg:gap-y-8 w-full"
            >
              {filteredProducts.map((product, index) => {
                const cleanSlug = (
                  product.slug ||
                  product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
                ).replace(/^\/product\//, '');
                return (
                  <StaggerItem
                    key={`${product.id || cleanSlug}-${index}`}
                    delay={Math.min(index, 8) * 0.04}
                    variant="scale"
                    className="w-full"
                  >
                    <ProductCard
                      image={product.image || '/images/collection-kurtis.jpg'}
                      name={product.name}
                      price={Number(product.price) || 0}
                      originalPrice={product.originalPrice ? Number(product.originalPrice) : undefined}
                      category={product.category || ''}
                      isNew={true}
                      isVidhyasPick={Boolean(product.isVidhyasPick)}
                      discount={product.discount}
                      href={`/product/${cleanSlug}`}
                      onAddToBag={() => handleAddToBag(product)}
                      onAddToWishlist={() => handleToggleWishlist(product)}
                      isWishlisted={isInWishlist(cleanSlug || product.id)}
                    />
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          ) : (
            <div className="py-14 px-6 rounded-2xl border border-dashed border-[var(--color-whisper)] bg-[var(--color-snow)] text-center space-y-3">
              <p className="text-sm text-[var(--color-slate)]">
                No pieces match the selected filter in this collection.
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link href="/shop">Browse Full Catalog</Link>
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
