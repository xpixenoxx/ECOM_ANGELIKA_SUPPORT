'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProductCard } from '@/components/ui/Card';
import { ScrollReveal } from '@/components/composite/ScrollReveal';
import { SocialIcon } from '@/components/ui/SocialIcon';
import { MagneticButton, MagneticCard, MagneticIcon } from '@/components/animations/MagneticButton';
import { StaggerContainer, StaggerItem } from '@/components/animations/Stagger';
import { ScrollReveal as ScrollRevealAnim } from '@/components/animations/ScrollReveal';
import { ShopTheLookClient } from '@/app/(store)/components/ShopTheLookClient';
import { ExploreCollections } from '@/components/composite/ExploreCollections';
import { CoutureAssurancesStrip } from '@/components/composite/CoutureAssurancesStrip';
import { StorefrontCouponBanner } from '@/components/composite/StorefrontCouponBanner';
import { useCart } from '@/lib/hooks/useCart';
import { useWishlist } from '@/lib/hooks/useWishlist';
import type { HomepageProductCard, LookData } from '@/lib/actions/homepage-types';
import type { HomepageHeroData, HeroImageSlide } from '@/lib/actions/homepage-hero-types';
import { getDefaultMobileHeroSlides } from '@/lib/actions/homepage-hero-types';

const HERO_TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
import type { SiteContent } from '@/lib/actions/site-content-types';
import { mergeSyncedBrandStoryContent } from '@/lib/utils/about-sync';
import type { Database } from '@/types/database';

type StorefrontCategoryRow = Database['public']['Tables']['categories']['Row'];

function getHomepageItemKey(item: any): string {
  const cleanSlug = String(item?.slug || item?.href?.replace(/^\/product\//, '') || '')
    .replace(/^\/product\//, '')
    .trim()
    .toLowerCase();
  if (cleanSlug) return cleanSlug;
  const cleanId = String(item?.id || '').trim().toLowerCase();
  if (cleanId) return cleanId;
  return String(item?.name || '').trim().toLowerCase();
}

function getFeaturedHomepageItems<T>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if ((item as any)?.featured === false) continue;
    const key = getHomepageItemKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

const navigation = [
  { label: 'Kurtis', href: '/shop/kurtis' },
  { label: 'Salwars', href: '/shop/salwars' },
  { label: 'Lehengas', href: '/shop/lehengas' },
  { label: 'Sarees', href: '/shop/sarees' },
  { label: 'Dupattas', href: '/shop/dupattas' },
];

const featuredCollections = [
  {
    title: 'Kurtis',
    subtitle: 'Hand-block printed cotton',
    image: '/images/collection-kurtis.jpg',
    href: '/shop/kurtis',
    cta: 'Shop Kurtis',
    color: 'from-[var(--color-kurti)] to-[var(--color-gold-hover)]',
  },
  {
    title: 'Salwars',
    subtitle: 'Elegant palazzo & churidar sets',
    image: '/images/collection-salwars.jpg',
    href: '/shop/salwars',
    cta: 'Shop Salwars',
    color: 'from-[var(--color-salwar)] to-[var(--color-gold-hover)]',
  },
  {
    title: 'Lehengas',
    subtitle: 'Bridal & festive wear',
    image: '/images/collection-lehengas.jpg',
    href: '/shop/lehengas',
    cta: 'Shop Lehengas',
    color: 'from-[var(--color-lehenga)] to-[var(--color-gold-hover)]',
  },
  {
    title: 'Sarees',
    subtitle: 'Silk, cotton & chiffon drapes',
    image: '/images/collection-sarees.jpg',
    href: '/shop/sarees',
    cta: 'Shop Sarees',
    color: 'from-[var(--color-saree)] to-[var(--color-gold-hover)]',
  },
  {
    title: 'Dupattas',
    subtitle: 'Embroidered & printed accents',
    image: '/images/collection-dupattas.jpg',
    href: '/shop/dupattas',
    cta: 'Shop Dupattas',
    color: 'from-[var(--color-dupatta)] to-[var(--color-gold-hover)]',
  },
];

const defaultCoutureFeatures = [
  {
    icon: 'shipping',
    eyebrow: 'Complimentary Dispatch',
    title: 'Complimentary Shipping',
    desc: 'Insured pan-India express delivery on orders ₹2,999+',
    description: 'Insured pan-India express delivery on orders ₹2,999+',
    href: '/shipping',
  },
  {
    icon: 'returns',
    eyebrow: 'Effortless Care',
    title: '15-Day Exchanges',
    desc: 'Seamless size exchanges & dedicated concierge returns',
    description: 'Seamless size exchanges & dedicated concierge returns',
    href: '/returns',
  },
  {
    icon: 'styling',
    eyebrow: 'Vidhya Couture',
    title: 'Personal Styling',
    desc: 'Private drape & trousseau guidance with Vidhya',
    description: 'Private drape & trousseau guidance with Vidhya',
    href: '/contact',
  },
  {
    icon: 'gift',
    eyebrow: 'Signature Packaging',
    title: 'Couture Gift Wrapping',
    desc: 'Hand-tied heirloom boxes complimentary on every order',
    description: 'Hand-tied heirloom boxes complimentary on every order',
    href: '/about',
  },
];

interface HomePageClientProps {
  vidhyasPicks: HomepageProductCard[];
  newArrivals: HomepageProductCard[];
  looks: LookData[];
  heroData?: HomepageHeroData;
  siteContent?: SiteContent;
  storeCategories?: StorefrontCategoryRow[];
}

function normalizeHeroAlignment(
  value?: string | null,
  fallback: 'left' | 'right' | 'center' = 'left'
): 'left' | 'right' | 'center' {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'left' || normalized === 'center' || normalized === 'right') {
    return normalized;
  }
  return fallback;
}

export default function HomePageClient({
  vidhyasPicks,
  newArrivals,
  looks,
  heroData,
  siteContent,
  storeCategories,
}: HomePageClientProps) {
  const { addItem } = useCart();
  const { toggleItem, isInWishlist } = useWishlist();
  const [activeLookTitle, setActiveLookTitle] = useState<string | null>(null);

  const handleToggleWishlist = async (product: any) => {
    try {
      await toggleItem(product.id, undefined, {
        id: product.id,
        slug: product.slug,
        name: product.name,
        price: Number(product.price) || 0,
        originalPrice: product.originalPrice || product.compare_at_price ? Number(product.originalPrice || product.compare_at_price) : undefined,
        discount: product.discount,
        image: product.image || (Array.isArray(product.images) ? (product.images[0]?.url || product.images[0]) : null) || '/images/placeholder.jpg',
        category: product.category?.name || product.category || 'Ethnic Wear',
        isVidhyasPick: product.is_vidyas_pick,
      });
    } catch (err) {
      console.error('Failed to toggle wishlist:', err);
    }
  };

  const heroContent = siteContent?.hero || {
    title: 'Grace in Every Drape',
    subtitle: 'Timeless traditional wear for the modern woman. Rooted in heritage, designed for your today.',
    ctaText: 'Explore Collection',
    ctaLink: '/shop',
    secondaryCtaText: "Vidhya's Picks",
    secondaryCtaLink: '/vidhyas-picks',
    backgroundImage: '/images/hero-mauve-saree.jpg',
  };

  const vidhyasPicksSection = siteContent?.['vidhyas-picks'];
  const hasExplicitEmptyVidhyasPicks = Boolean(
    (vidhyasPicksSection as any)?._updated_at &&
    vidhyasPicksSection?.mode === 'custom' &&
    Array.isArray(vidhyasPicksSection?.items) &&
    vidhyasPicksSection.items.length === 0
  );
  const hasCustomCmsVidhyasPicks = Boolean(
    ((vidhyasPicksSection as any)?.hasCustomItems ||
      vidhyasPicksSection?.mode === 'custom') &&
    Array.isArray(vidhyasPicksSection?.items) &&
    (vidhyasPicksSection.items.length > 0 || hasExplicitEmptyVidhyasPicks)
  );
  const mappedCmsVidhyasPicks: HomepageProductCard[] = getFeaturedHomepageItems(
    vidhyasPicksSection?.items || []
  ).map((item: any, idx: number) => {
    const priceNum = Number(String(item.price ?? '').replace(/[^0-9.]/g, '')) || 0;
    const compareNum = item.originalPrice || item.compare_at_price
      ? Number(String(item.originalPrice || item.compare_at_price).replace(/[^0-9.]/g, ''))
      : null;
    const discountVal = item.discount ?? (
      compareNum && priceNum > 0 && compareNum > priceNum
        ? Math.round(((compareNum - priceNum) / compareNum) * 100)
        : 0
    );
    const cleanItemSlug = (item.slug || item.href?.replace(/^\/product\//, '') || (item.name ? item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : `product-${idx + 1}`)).replace(/^\/product\//, '');
    return {
      id: item.id || `vp-${idx + 1}`,
      slug: cleanItemSlug,
      name: item.name || '',
      variant_id: null,
      price: priceNum,
      compare_at_price: compareNum,
      images: [{ url: item.image || '/images/placeholder.jpg', alt_text: item.name || 'Product' }],
      category: {
        id: `cat-${idx + 1}`,
        name: item.category || 'Collection',
        slug: (item.category || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      },
      discount: discountVal,
      is_vidyas_pick: item.isVidhyasPick ?? true,
      is_new: false,
    };
  });
  const activeVidhyasPicks: HomepageProductCard[] = hasCustomCmsVidhyasPicks
    ? mappedCmsVidhyasPicks
    : vidhyasPicksSection?.mode === 'database'
    ? (vidhyasPicks || [])
    : (vidhyasPicks && vidhyasPicks.length > 0 ? vidhyasPicks : mappedCmsVidhyasPicks);

  const brandStorySection = siteContent?.['brand-story'];
  const customCollectionSections = (siteContent?.['homepage-collections']?.sections || [])
    .filter((s) => s && s.enabled !== false && Array.isArray(s.items) && s.items.length > 0)
    .map((s) => ({
      ...s,
      items: getFeaturedHomepageItems(s.items),
    }))
    .filter((s) => s.items.length > 0);

  const renderCustomCollectionSection = (section: NonNullable<SiteContent['homepage-collections']>['sections'][number]) => {
    const title = section.title || 'Curated Edit';
    const highlight = section.titleHighlight?.trim();
    const ctaText = section.ctaText?.trim();
    const ctaLink = section.ctaLink?.trim() || '/shop';
    const isEditorial = section.style !== 'minimal';

    return (
      <section
        key={section.id}
        className={cn('section', isEditorial ? 'bg-[var(--color-white)]' : 'bg-white')}
      >
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 py-12">
          {isEditorial ? (
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
              <div>
                {section.badge?.trim() && (
                  <span className="inline-block text-[11px] font-bold uppercase tracking-[0.22em] text-[#8C6A16] mb-2">
                    {section.badge.trim()}
                  </span>
                )}
                <h2 className="font-display text-4xl md:text-5xl font-semibold text-[#11100E]">
                  {highlight && title.includes(highlight) ? (
                    <>
                      {title.split(highlight)[0]}
                      <span className="text-gradient-gold">{highlight}</span>
                      {title.split(highlight)[1]}
                    </>
                  ) : (
                    title
                  )}
                </h2>
                {section.subtitle?.trim() && (
                  <p className="mt-2.5 text-sm sm:text-base text-[var(--color-slate)] max-w-2xl">
                    {section.subtitle.trim()}
                  </p>
                )}
              </div>
              {ctaText && (
                <Button variant="outline" asChild className="mt-4 md:mt-0">
                  <Link href={ctaLink}>
                    {ctaText} <span aria-hidden="true">&rarr;</span>
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            (title || ctaText) && (
              <div className="flex items-center justify-between border-b border-[#EBE6DE] pb-3 mb-8">
                <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-[#111111]">
                  {title}
                </h2>
                {ctaText && (
                  <Link
                    href={ctaLink}
                    className="text-xs uppercase tracking-[0.2em] text-[#666666] hover:text-[#111111] font-medium transition-colors"
                  >
                    {ctaText}
                  </Link>
                )}
              </div>
            )
          )}

          <StaggerContainer
            variant="default"
            className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-x-4 lg:gap-y-8 w-full"
          >
            {section.items.map((product, index) => {
              const cleanSlug = (
                product.slug ||
                product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
              ).replace(/^\/product\//, '');
              return (
                <StaggerItem key={`${section.id}-${product.id}-${index}`} delay={index * 0.08} variant="scale" className="w-full">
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
        </div>
      </section>
    );
  };

  const hasSavedFeatures = Boolean((siteContent?.features as any)?._updated_at);
  const activeFeatureItems =
    hasSavedFeatures && Array.isArray(siteContent?.features?.items)
      ? siteContent.features.items
      : siteContent?.features?.items && siteContent.features.items.length > 0
      ? siteContent.features.items
      : defaultCoutureFeatures;

  const handleAddToBag = async (product: any) => {
    const targetId = product.variant_id || product.defaultVariantId || product.id || product.slug || 'na-1';
    const imgUrl = product.image || product.images?.[0]?.url || '/images/collection-kurtis.jpg';
    const rawPrice = product.price;
    const priceVal = typeof rawPrice === 'number' && !isNaN(rawPrice) && rawPrice > 0
      ? rawPrice
      : Number(String(rawPrice || '').replace(/[^0-9.]/g, '')) || 2999;
    const isVP = Boolean(product.isVidhyasPick || product.is_vidyas_pick);
    const prodName = product.name || product.title || 'Handcrafted Ethnic Ensemble';

    return await addItem(targetId, 1, 'Free Size', {
      product_id: product.id || targetId,
      product_name: prodName,
      price: priceVal,
      image: imgUrl,
      is_vidyas_pick: isVP,
    });
  };

  // Hero dynamic configuration from Admin Panel (HomepageHeroEditor & siteContent.hero)
  const heroBg = heroData?.backgroundImage || heroContent.backgroundImage || '/images/hero-mauve-saree.jpg';
  const heroBgAlt = heroData?.backgroundImageAlt || (heroContent.title ? `Angelika Fashions - ${heroContent.title}` : 'Angelika Fashions - Grace in Every Drape | Luxury Indian Ethnic Wear by Vidhya');

  const desktopHeroImages = useMemo<HeroImageSlide[]>(() => {
    if (Array.isArray(heroData?.backgroundImages) && heroData.backgroundImages.length > 0) {
      const valid = heroData.backgroundImages.filter((img) => img?.url);
      if (valid.length > 0) return valid;
    }
    return [{ url: heroBg, alt: heroBgAlt }];
  }, [heroData?.backgroundImages, heroBg, heroBgAlt]);

  const mobileHeroImages = useMemo<HeroImageSlide[]>(() => {
    if (Array.isArray(heroData?.mobileBackgroundImages) && heroData.mobileBackgroundImages.length > 0) {
      const valid = heroData.mobileBackgroundImages.filter((img) => img?.url);
      if (valid.length > 0) return valid;
    }
    return getDefaultMobileHeroSlides(desktopHeroImages);
  }, [heroData?.mobileBackgroundImages, desktopHeroImages]);

  const [activeDesktopSlide, setActiveDesktopSlide] = useState(0);
  const [activeMobileSlide, setActiveMobileSlide] = useState(0);

  const safeDesktopSlide = activeDesktopSlide < desktopHeroImages.length ? activeDesktopSlide : 0;
  const safeMobileSlide = activeMobileSlide < mobileHeroImages.length ? activeMobileSlide : 0;

  // Auto-advance desktop slides smoothly every 5.5s
  useEffect(() => {
    if (desktopHeroImages.length <= 1) return;
    const timer = setTimeout(() => {
      setActiveDesktopSlide((prev) => (prev + 1) % desktopHeroImages.length);
    }, 5500);
    return () => clearTimeout(timer);
  }, [safeDesktopSlide, desktopHeroImages.length]);

  // Auto-advance mobile slides smoothly every 5.5s
  useEffect(() => {
    if (mobileHeroImages.length <= 1) return;
    const timer = setTimeout(() => {
      setActiveMobileSlide((prev) => (prev + 1) % mobileHeroImages.length);
    }, 5500);
    return () => clearTimeout(timer);
  }, [safeMobileSlide, mobileHeroImages.length]);

  const showBadge = Boolean(heroData?.showBadge);
  const badgeText = (heroData?.badgeText ?? 'A N G E L I K A').trim();
  const badgeTagline = (heroData?.badgeTagline ?? 'Tradition in Every Thread').trim();

  // Section-level alignment (defaults to 'left'; mobile is always anchored bottom-left)
  const heroAlignment = normalizeHeroAlignment(heroData?.textAlignment, 'left');

  // Determine if heroData exists (allows user to explicitly empty fields so no text appears)
  const hasHeroData = Boolean(heroData && typeof heroData === 'object');

  const rawHeadline = heroData
    ? (typeof heroData.headline === 'string' ? heroData.headline.trim() : '')
    : (heroContent.title ? heroContent.title.split(' ')[0] : 'Grace in');

  const rawHighlight = heroData
    ? (typeof heroData.headlineHighlight === 'string' ? heroData.headlineHighlight.trim() : '')
    : (heroContent.title ? heroContent.title.split(' ').slice(1).join(' ') : 'Every Drape');

  const rawSubtitle = heroData
    ? (typeof heroData.subtitle === 'string' ? heroData.subtitle.trim() : '')
    : (heroContent.subtitle || 'Step into the festive season with exquisite handwoven fabrics, artisanal zardozi embroidery, and timeless silhouettes crafted to perfection.');

  const rawPrimaryCtaText = heroData
    ? (typeof heroData.primaryCtaText === 'string' ? heroData.primaryCtaText.trim() : '')
    : (heroContent.ctaText || 'Explore Collection');
  const rawPrimaryCtaLink = heroData?.primaryCtaLink?.trim() || heroContent.ctaLink || '/shop';

  const rawSecondaryCtaText = heroData
    ? (typeof heroData.secondaryCtaText === 'string' ? heroData.secondaryCtaText.trim() : '')
    : (heroContent.secondaryCtaText || "Vidhya's Picks");
  const rawSecondaryCtaLink = heroData?.secondaryCtaLink?.trim() || heroContent.secondaryCtaLink || '/vidhyas-picks';

  // Unified hero copy & CTA content shared across all desktop & mobile hero slides
  const currentAlignment = heroAlignment;

  const currentHeadlinePrimary = rawHeadline;
  const currentHeadlineHighlight = rawHighlight;
  const currentSubtitle = rawSubtitle;
  const currentPrimaryCtaText = rawPrimaryCtaText;
  const currentPrimaryCtaLink = rawPrimaryCtaLink;
  const currentSecondaryCtaText = rawSecondaryCtaText;
  const currentSecondaryCtaLink = rawSecondaryCtaLink;

  const hasAnyText = Boolean(
    (showBadge && (badgeText || badgeTagline)) ||
    currentHeadlinePrimary ||
    currentHeadlineHighlight ||
    currentSubtitle ||
    currentPrimaryCtaText ||
    currentSecondaryCtaText
  );

  return (
    <div className="bg-[var(--color-sand)] text-[var(--color-ink)]">
      {/* Hero Section */}
      <section className="relative min-h-[600px] sm:min-h-[640px] md:min-h-[660px] lg:min-h-[720px] max-h-[820px] flex items-end md:items-center overflow-hidden mb-[10px]" style={{ marginBottom: '10px' }}>
        {/* Desktop Hero Carousel (Landscape) */}
        {desktopHeroImages.map((img: HeroImageSlide, idx: number) => (
          <div
            key={`desktop-${img.url}-${idx}`}
            data-hero-device="desktop"
            className={cn(
              "hidden md:block absolute inset-0 transition-opacity duration-1000 ease-in-out z-0",
              idx === safeDesktopSlide ? "opacity-100" : "opacity-0 pointer-events-none"
            )}
          >
            <picture className="block w-full h-full">
              <source media="(max-width: 767px)" srcSet={HERO_TRANSPARENT_PIXEL} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.alt || heroBgAlt}
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding={idx === 0 ? 'sync' : 'async'}
                fetchPriority={idx === 0 ? 'high' : undefined}
                className="w-full h-full object-cover object-left"
              />
            </picture>
          </div>
        ))}

        {/* Mobile Hero Carousel (3:4 Portrait) */}
        {mobileHeroImages.map((img: HeroImageSlide, idx: number) => (
          <div
            key={`mobile-${img.url}-${idx}`}
            data-hero-device="mobile"
            className={cn(
              "md:hidden absolute inset-0 transition-opacity duration-1000 ease-in-out z-0",
              idx === safeMobileSlide ? "opacity-100" : "opacity-0 pointer-events-none"
            )}
          >
            <picture className="block w-full h-full">
              <source media="(min-width: 768px)" srcSet={HERO_TRANSPARENT_PIXEL} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.alt || heroBgAlt}
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding={idx === 0 ? 'sync' : 'async'}
                fetchPriority={idx === 0 ? 'high' : undefined}
                className="w-full h-full object-cover object-top"
              />
            </picture>
          </div>
        ))}

        {/* Desktop Carousel Slide Indicators */}
        {desktopHeroImages.length > 1 && (
          <div className="hidden md:flex absolute bottom-6 left-1/2 -translate-x-1/2 z-20 items-center gap-2 px-3 py-1.5 rounded-full bg-black/40 backdrop-blur-xs border border-white/20">
            {desktopHeroImages.map((_: HeroImageSlide, dotIdx: number) => (
              <button
                key={`desktop-dot-${dotIdx}`}
                type="button"
                onClick={() => setActiveDesktopSlide(dotIdx)}
                className={cn(
                  "transition-all duration-300 rounded-full cursor-pointer",
                  dotIdx === safeDesktopSlide
                    ? "w-6 h-2 bg-[var(--color-gold)]"
                    : "w-2 h-2 bg-white/60 hover:bg-white"
                )}
                aria-label={`Go to desktop slide ${dotIdx + 1}`}
              />
            ))}
          </div>
        )}

        {/* Mobile Carousel Slide Indicators */}
        {mobileHeroImages.length > 1 && (
          <div className="flex md:hidden absolute bottom-4 left-1/2 -translate-x-1/2 z-20 items-center gap-2 px-3 py-1.5 rounded-full bg-black/40 backdrop-blur-xs border border-white/20">
            {mobileHeroImages.map((_: HeroImageSlide, dotIdx: number) => (
              <button
                key={`mobile-dot-${dotIdx}`}
                type="button"
                onClick={() => setActiveMobileSlide(dotIdx)}
                className={cn(
                  "transition-all duration-300 rounded-full cursor-pointer",
                  dotIdx === safeMobileSlide
                    ? "w-6 h-2 bg-[var(--color-gold)]"
                    : "w-2 h-2 bg-white/60 hover:bg-white"
                )}
                aria-label={`Go to mobile slide ${dotIdx + 1}`}
              />
            ))}
          </div>
        )}

        {/* Dynamic Overlays tuned to text alignment:
            - If user specified NO text: overlays are hidden for a 100% clean, clear full-bleed photo!
            - Left alignment: dark gradient on left side for text readability
            - Right alignment: dark gradient on right side for text readability
            - Center alignment: balanced dark backdrop
        */}
        {hasAnyText && (
          <>
            <div
              className={cn(
                "hidden md:block absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent z-[1] pointer-events-none transition-opacity duration-700",
                currentAlignment === 'left' ? "opacity-100" : "opacity-0"
              )}
            />
            <div
              className={cn(
                "hidden md:block absolute inset-0 bg-black/45 z-[1] pointer-events-none transition-opacity duration-700",
                currentAlignment === 'center' ? "opacity-100" : "opacity-0"
              )}
            />
            <div
              className={cn(
                "hidden md:block absolute inset-0 bg-gradient-to-l from-black/80 via-black/40 to-transparent z-[1] pointer-events-none transition-opacity duration-700",
                currentAlignment === 'right' ? "opacity-100" : "opacity-0"
              )}
            />
            <div className="md:hidden absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 via-45% to-transparent z-[1] pointer-events-none" />
          </>
        )}

        {hasAnyText && (
          <div
            className={cn(
              "relative z-10 container-custom px-5 sm:px-10 pt-44 pb-16 md:py-24 flex w-full justify-start text-left",
              currentAlignment === 'left'
                ? "md:justify-start md:text-left"
                : currentAlignment === 'center'
                  ? "md:justify-center md:text-center"
                  : "md:justify-end md:text-right"
            )}
          >
            <div
              data-hero-alignment={currentAlignment}
              className={cn(
                "max-w-[92%] sm:max-w-lg lg:max-w-xl flex flex-col text-left mr-auto items-start",
                currentAlignment === 'left'
                  ? "md:text-left md:mr-auto md:items-start"
                  : currentAlignment === 'center'
                    ? "md:text-center md:mx-auto md:items-center"
                    : "md:text-right md:ml-auto md:mr-0 md:items-end"
              )}
            >
                {/* Optional Top Brand Signature Badge */}
                {showBadge && (badgeText || badgeTagline) && (
                  <div
                    className={cn(
                      "mb-2.5 md:mb-4 flex flex-col gap-0.5 items-start text-left",
                      currentAlignment === 'left'
                        ? "md:items-start md:text-left"
                        : currentAlignment === 'center'
                          ? "md:items-center md:text-center"
                          : "md:items-end md:text-right"
                    )}
                  >
                    {badgeText && (
                      <span
                        style={{ color: '#FFFFFF' }}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.3em] text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)]"
                      >
                        <span aria-hidden="true" style={{ color: '#F5EBCC' }}>★</span>
                        <span style={{ color: '#FFFFFF' }}>{badgeText}</span>
                      </span>
                    )}
                    {badgeTagline && (
                      <span
                        style={{ color: '#EBD6A7' }}
                        className="text-[11px] font-medium tracking-[0.14em] text-[#EBD6A7] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]"
                      >
                        {badgeTagline}
                      </span>
                    )}
                  </div>
                )}

                {/* Brand Signature Headline - Exact Luxury Editorial Style */}
                {(currentHeadlinePrimary || currentHeadlineHighlight) && (
                  <div
                    className={cn(
                      "flex flex-col gap-1 mb-2.5 md:mb-6 items-start text-left",
                      currentAlignment === 'left'
                        ? "md:items-start md:text-left"
                        : currentAlignment === 'center'
                          ? "md:items-center md:text-center"
                          : "md:items-end md:text-right"
                    )}
                  >
                    <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl text-white font-medium tracking-tight leading-[1.12] drop-shadow-[0_2px_14px_rgba(0,0,0,0.9)]">
                      {currentHeadlinePrimary && (
                        <span className="text-white font-semibold">{currentHeadlinePrimary}</span>
                      )}{' '}
                      {currentHeadlineHighlight && (
                        <span className="font-serif italic font-light text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.9)]">
                          {currentHeadlineHighlight}
                        </span>
                      )}
                    </h1>
                  </div>
                )}

                {/* Subtitle / Description */}
                {currentSubtitle && (
                  <p
                    style={{ color: '#FAF6F0' }}
                    className={cn(
                      "text-[#FAF6F0] text-xs sm:text-base md:text-[17px] leading-snug sm:leading-relaxed mb-4 md:mb-8 max-w-md sm:max-w-lg font-sans font-normal tracking-wide whitespace-pre-line drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]",
                      currentAlignment === 'center' && "md:mx-auto"
                    )}
                  >
                    {currentSubtitle}
                  </p>
                )}

                {/* Call To Action Buttons */}
                {(currentPrimaryCtaText || currentSecondaryCtaText) && (
                  <div
                    className={cn(
                      "flex flex-wrap items-center gap-2.5 sm:gap-3.5 pt-1 md:pt-2 justify-start",
                      currentAlignment === 'left'
                        ? "md:justify-start"
                        : currentAlignment === 'center'
                          ? "md:justify-center"
                          : "md:justify-end"
                    )}
                  >
                    {currentPrimaryCtaText && (
                      <Link
                        href={currentPrimaryCtaLink}
                        className="group relative inline-flex items-center justify-center px-5 py-2.5 sm:px-7 sm:py-3.5 text-[11px] sm:text-xs uppercase tracking-[0.18em] sm:tracking-[0.2em] font-semibold text-white bg-[#1A1A1A] hover:bg-black active:scale-[0.98] border border-white/30 transition-all duration-300 shadow-lg hover:shadow-2xl cursor-pointer"
                      >
                        <span className="text-white font-medium">{currentPrimaryCtaText}</span>
                        <span className="ml-2 transform group-hover:translate-x-1 transition-transform duration-300 text-white">&rarr;</span>
                      </Link>
                    )}
                    {currentSecondaryCtaText && (
                      <Link
                        href={currentSecondaryCtaLink}
                        className="group inline-flex items-center justify-center px-5 py-2.5 sm:px-7 sm:py-3.5 text-[11px] sm:text-xs uppercase tracking-[0.18em] sm:tracking-[0.2em] font-semibold text-white border-2 border-white bg-transparent hover:bg-white hover:text-[#111111] active:scale-[0.98] transition-all duration-300 backdrop-blur-xs drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)] cursor-pointer"
                      >
                        <span className="transition-colors duration-300 group-hover:text-[#111111]">
                          {currentSecondaryCtaText}
                        </span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
          </div>
        )}

        <motion.div
          className="hidden md:block absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce-subtle z-10"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 1 }}
        >
          <svg className="h-6 w-6 text-white/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M12 5v14M19 12l-7 7-7-7" />
          </svg>
        </motion.div>
      </section>

      {/* Couture Service Assurances (Woven Silk Grid & Drape Wave Strip) */}
      <CoutureAssurancesStrip
        items={activeFeatureItems}
        eyebrow={siteContent?.features?.eyebrow}
        showGrid={siteContent?.features?.showGrid !== false}
        showWaves={siteContent?.features?.showWaves !== false}
      />

      {/* Available Public & User-Specific Private Boutique Coupons */}
      <StorefrontCouponBanner />

      {/* Explore Collections: Editorial Magazine Grid */}
      <ExploreCollections
        categoriesContent={siteContent?.categories}
        storeCategories={storeCategories}
        className="mt-[10px]"
        style={{ marginTop: '10px' }}
      />

      {/* Vidhya's Picks */}
      {(() => {
        if (vidhyasPicksSection?.enabled === false) return null;
        const vpBadge = vidhyasPicksSection?.badge !== undefined ? vidhyasPicksSection.badge.trim() : '';
        const vpSubtitle = vidhyasPicksSection?.subtitle !== undefined ? vidhyasPicksSection.subtitle.trim() : '';
        const vpCtaText = vidhyasPicksSection?.ctaText !== undefined ? vidhyasPicksSection.ctaText.trim() : 'View All Picks';
        const vpCtaLink = vidhyasPicksSection?.ctaLink?.trim() || '/vidhyas-picks';

        return (
          <section className="section bg-[var(--color-white)]">
            <div className="max-w-[1560px] mx-auto px-4 sm:px-6 py-12">
              <motion.div
                className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12"
              >
                <div>
                  {vpBadge && (
                    <span className="inline-block text-[11px] font-bold uppercase tracking-[0.22em] text-[#8C6A16] mb-2">
                      {vpBadge}
                    </span>
                  )}
                  <h2 className="font-display text-4xl md:text-5xl font-semibold text-[#11100E]">
                    {vidhyasPicksSection?.title !== undefined ? (
                      vidhyasPicksSection.titleHighlight && vidhyasPicksSection.title.includes(vidhyasPicksSection.titleHighlight) ? (
                        <>
                          {vidhyasPicksSection.title.split(vidhyasPicksSection.titleHighlight)[0]}
                          <span className="text-gradient-gold">{vidhyasPicksSection.titleHighlight}</span>
                          {vidhyasPicksSection.title.split(vidhyasPicksSection.titleHighlight)[1]}
                        </>
                      ) : (
                        vidhyasPicksSection.title
                      )
                    ) : (
                      <>
                        Handpicked by <span className="text-gradient-gold">Vidhya</span>
                      </>
                    )}
                  </h2>
                  {vpSubtitle && (
                    <p className="mt-2.5 text-sm sm:text-base text-[var(--color-slate)] max-w-2xl">
                      {vpSubtitle}
                    </p>
                  )}
                </div>
                {vpCtaText && (
                  <Button variant="outline" asChild className="mt-4 md:mt-0">
                    <Link href={vpCtaLink}>
                      {vpCtaText} <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </Button>
                )}
              </motion.div>
              <StaggerContainer variant="default" className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-x-4 lg:gap-y-8 w-full">
                {activeVidhyasPicks.length > 0 ? (
                  activeVidhyasPicks.map((product, index) => (
                    <StaggerItem key={product.id} delay={index * 0.08} variant="scale" className="w-full">
                      <ProductCard
                        image={product.images[0]?.url || '/images/placeholder.jpg'}
                        images={product.images}
                        name={product.name}
                        price={product.price}
                        originalPrice={product.compare_at_price || undefined}
                        category={product.category?.name || ''}
                        isNew={true}
                        isVidhyasPick={product.is_vidyas_pick}
                        discount={product.discount}
                        href={`/product/${product.slug || product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`}
                        onAddToBag={() => handleAddToBag(product)}
                        onAddToWishlist={() => handleToggleWishlist(product)}
                        isWishlisted={isInWishlist(product.slug || product.id)}
                      />
                    </StaggerItem>
                  ))
                ) : (
                  <div className="col-span-full w-full py-12 px-6 rounded-2xl border border-dashed border-[var(--color-whisper)] bg-[var(--color-snow)]/60 text-center space-y-3">
                    <p className="text-sm text-[var(--color-slate)]">
                      Vidhya&apos;s curated seasonal picks are being updated.
                    </p>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/shop">Explore Full Collection →</Link>
                    </Button>
                  </div>
                )}
              </StaggerContainer>
            </div>
          </section>
        );
      })()}

      {customCollectionSections
        .filter((s) => s.placement === 'after-vidhyas-picks')
        .map(renderCustomCollectionSection)}

      {/* Shop the Look Editorial Hotspots */}
      {(() => {
        const stlContent = siteContent?.['shop-the-look'] as any;
        const hasLiveDbLooks = Array.isArray(looks) && looks.length > 0;
        const looksExplicitlySyncedEmpty = Boolean(stlContent?._looks_synced_at && !hasLiveDbLooks);
        const shouldRenderShopTheLook =
          !looksExplicitlySyncedEmpty &&
          (hasLiveDbLooks || Boolean(stlContent?.lifestyle_image_url));

        if (!shouldRenderShopTheLook) return null;

        const displayTitle = hasLiveDbLooks
          ? (activeLookTitle || looks[0]?.name || looks[0]?.title || stlContent?.title || 'Festive Elegance')
          : (stlContent?.title || 'Festive Elegance');

        return (
          <section
            aria-labelledby="curated-ensemble-heading"
            className="relative overflow-x-clip bg-[#F4ECE0] border-y-[1.5px] border-[#C9B38C]"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 couture-loom-grid opacity-75" />
            <div className="relative z-10 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
              <div className="text-center mb-8 sm:mb-10">
                {(stlContent?.badge !== undefined ? stlContent.badge : 'Curated Ensemble') && (
                  <div className="inline-flex items-center justify-center gap-3 mb-2.5">
                    <span className="h-[1.5px] w-8 sm:w-14 bg-gradient-to-r from-transparent to-[#8C6A16]" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#5C4308]">
                      {(stlContent?.badge !== undefined ? stlContent.badge : 'Curated Ensemble').replace(/ensemblesss/gi, 'Ensemble')}
                    </span>
                    <span className="h-[1.5px] w-8 sm:w-14 bg-gradient-to-l from-transparent to-[#8C6A16]" aria-hidden="true" />
                  </div>
                )}
                <h2
                  id="curated-ensemble-heading"
                  className="font-display text-3xl sm:text-4xl lg:text-[46px] font-bold text-[#11100E] leading-[1.1] tracking-[-0.01em]"
                >
                  {String(displayTitle).replace(/elegancesss/gi, 'Elegance')}
                </h2>
                {(stlContent?.subtitle !== undefined
                  ? stlContent.subtitle.trim()
                  : 'Explore complete handloom silhouettes styled by our boutique — tap any numbered pin to inspect and add pieces directly to your bag.') && (
                  <p className="mt-2.5 text-sm font-medium text-[#3D362E] max-w-xl mx-auto">
                    {stlContent?.subtitle !== undefined
                      ? stlContent.subtitle.trim()
                      : 'Explore complete handloom silhouettes styled by our boutique — tap any numbered pin to inspect and add pieces directly to your bag.'}
                  </p>
                )}
              </div>
              <ShopTheLookClient
                initialLooks={hasLiveDbLooks ? looks : undefined}
                initialLook={hasLiveDbLooks ? looks[0] : stlContent}
                onActiveLookChange={setActiveLookTitle}
              />
            </div>
          </section>
        );
      })()}

      {/* New Arrivals: Reference Style */}
      {(() => {
        const naContent = siteContent?.['new-arrivals'];
        if (naContent?.enabled === false) return null;
        const rawHeading = naContent?.heading !== undefined
          ? naContent.heading.trim()
          : 'NEW ARRIVALS';
        const headingTitle = rawHeading
          .replace(new RegExp('\\b' + 'ate' + 'lier\\b', 'gi'), 'Boutique')
          .replace(/\bthe\s+(boutique|atelier)\b/gi, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        const ctaText = naContent?.ctaText !== undefined ? naContent.ctaText.trim() : 'OPEN';
        const ctaLink = naContent?.ctaLink || '/new-arrivals';

        // Choose between custom curated items or dynamic database items
        const isCustomMode = Boolean(
          naContent?.mode === 'custom' &&
          (naContent as any)?._updated_at &&
          Array.isArray(naContent?.items)
        );
        const productsToDisplay = isCustomMode
          ? getFeaturedHomepageItems(naContent?.items || [])
          : (newArrivals.length > 0 ? newArrivals : getFeaturedHomepageItems(naContent?.items || []));

        return (
          <section className="section bg-white">
            <div className="max-w-[1560px] mx-auto px-4 sm:px-6 py-12">
              {(headingTitle || ctaText) && (
                <div className="flex items-center justify-between border-b border-[#EBE6DE] pb-3 mb-8">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-[#111111]">
                    {headingTitle}
                  </h2>
                  {ctaText && (
                    <Link
                      href={ctaLink}
                      className="text-xs uppercase tracking-[0.2em] text-[#666666] hover:text-[#111111] font-medium transition-colors"
                    >
                      {ctaText}
                    </Link>
                  )}
                </div>
              )}
              <StaggerContainer variant="fast" className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-x-4 lg:gap-y-8 w-full">
                {productsToDisplay.length > 0 ? (
                  productsToDisplay.map((product: any, index: number) => {
                    const imgUrl = product.image || product.images?.[0]?.url || '/images/placeholder.jpg';
                    const categoryName = typeof product.category === 'string'
                      ? product.category
                      : product.category?.name || '';
                    const origPrice = product.originalPrice ?? product.compare_at_price ?? undefined;
                    const isVPick = product.isVidhyasPick ?? product.is_vidyas_pick ?? false;
                    const productHref =
                      (product.slug && `/product/${product.slug.replace(/^\/product\//, '')}`) ||
                      (product.href && product.href.startsWith('/product/') && product.href) ||
                      (product.name && `/product/${product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`) ||
                      '/shop';

                    return (
                      <StaggerItem key={product.id || index} delay={index * 0.08} variant="scale" className="w-full">
                        <ProductCard
                          image={imgUrl}
                          images={product.images}
                          name={product.name}
                          price={Number(product.price)}
                          originalPrice={origPrice ? Number(origPrice) : undefined}
                          category={categoryName}
                          isNew={true}
                          isVidhyasPick={isVPick}
                          discount={product.discount}
                          href={productHref}
                          onAddToBag={() => handleAddToBag(product)}
                          onAddToWishlist={() => handleToggleWishlist(product)}
                          isWishlisted={isInWishlist(product.slug || product.id)}
                        />
                      </StaggerItem>
                    );
                  })
                ) : (
                  <div className="col-span-full w-full py-12 px-6 rounded-2xl border border-dashed border-[var(--color-whisper)] bg-[var(--color-snow)]/60 text-center space-y-3">
                    <p className="text-sm text-[var(--color-slate)]">
                      New collection pieces are arriving shortly.
                    </p>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/shop">Browse Existing Collections →</Link>
                    </Button>
                  </div>
                )}
              </StaggerContainer>
            </div>
          </section>
        );
      })()}

      {customCollectionSections
        .filter((s) => s.placement !== 'after-vidhyas-picks')
        .map(renderCustomCollectionSection)}

      {/* About Vidhya / Brand Story */}
      {(() => {
        const bs = mergeSyncedBrandStoryContent(siteContent);
        const badge = bs?.badge !== undefined ? bs.badge.trim() : 'Our Story';
        const badgeSuffix = bs?.badgeSuffix !== undefined ? bs.badgeSuffix.trim() : '· Heritage Craft';
        const watermarkText = bs?.watermarkText !== undefined ? bs.watermarkText.trim() : 'ANGELIKA';
        const eyebrowLabel = [badge, badgeSuffix].filter(Boolean).join(' ');
        const headingPrefix = bs?.headingPrefix ?? (bs?.title ? '' : 'Crafted with');
        const headingHighlight = bs?.headingHighlight ?? (bs?.title ? '' : 'Love');
        const headingSuffix = bs?.headingSuffix ?? (bs?.title ?? ', Worn with Pride');
        const imageUrl = typeof bs?.image === 'string' ? bs.image.trim() : '/images/vidhya-story.jpg';
        const imageAlt = bs?.imageAlt || `${bs.founderName || 'Vidhya'} — ${bs.founderRole || 'Founder'}`;
        const paragraphs = Array.isArray(bs?.storyParagraphs)
          ? bs.storyParagraphs
          : (bs?.story ? bs.story.split('\n\n').filter(Boolean) : []);
        const primaryCtaText = bs?.primaryCtaText !== undefined ? bs.primaryCtaText.trim() : 'Read Our Story';
        const primaryCtaLink = bs?.primaryCtaLink?.trim() || '/about';
        const whatsappCtaText = bs?.whatsappCtaText !== undefined ? bs.whatsappCtaText.trim() : 'Chat with Vidhya';
        const rawBrandWa = typeof bs?.whatsappLink === 'string' ? bs.whatsappLink.trim() : '';
        const whatsappLink =
          rawBrandWa && !rawBrandWa.includes('XXXXXXXXXX') && !rawBrandWa.includes('919876543210')
            ? rawBrandWa
            : rawBrandWa === ''
            ? ''
            : '/contact';
        const isExternalWa = whatsappLink.startsWith('http');

        const storyQuote = bs?.quote !== undefined ? bs.quote.trim() : 'Fashion that honors where you come from while embracing where you are going.';
        const quoteFooterBrand = bs?.quoteFooterBrand !== undefined ? bs.quoteFooterBrand.trim() : 'Angelika Fashions';
        const authorAttribution = [bs.founderName, bs.founderRole].filter(Boolean).join(' · ');
        const pillars = Array.isArray(bs?.provenancePillars) ? bs.provenancePillars : [];

        return (
          <section
            aria-labelledby="brand-story-heading"
            className="relative overflow-x-clip bg-[#F7F1E7] border-t border-[#D8C7A8]"
          >
            {/* Subtle Editorial Background Monogram Whisper */}
            {watermarkText && (
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute -right-8 top-6 font-display text-[clamp(5.5rem,14vw,13rem)] font-bold uppercase tracking-[0.18em] text-[#D8C5A3]/30 leading-none hidden lg:block"
              >
                {watermarkText}
              </div>
            )}

            <div className="relative z-10 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-14 py-14 sm:py-20 lg:py-24">
              <motion.div
                className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
              >
                {/* Left: Exact 481x602 Founder Portrait + Clean Non-Overlapping Quote Below */}
                {(imageUrl || storyQuote) && (
                  <div className="lg:col-span-5 flex flex-col items-center lg:items-start space-y-4">
                    {imageUrl && (
                      <div className="relative w-full max-w-[481px] aspect-[481/602] overflow-hidden bg-[#EFE6D6] border-[1.5px] border-[#BDA478] shadow-[0_20px_48px_rgba(24,18,10,0.12)]">
                        <img
                          src={imageUrl}
                          alt={imageAlt}
                          width={481}
                          height={602}
                          loading="lazy"
                          className="w-full h-full object-cover object-center block"
                        />
                      </div>
                    )}

                    {/* Clean Handmade-Paper Boutique Quote Card Below Image (Never Covers Portrait) */}
                    {storyQuote && (
                      <figure className="w-full max-w-[481px] bg-[#FFFDF9] border-[1.5px] border-[#C5B18C] p-5 shadow-[0_12px_28px_rgba(24,18,10,0.08)]">
                        <span
                          aria-hidden="true"
                          className="font-display text-3xl leading-none text-[#B8922E] block -mb-2"
                        >
                          “
                        </span>
                        <blockquote className="font-display italic text-[17px] sm:text-[18px] font-semibold text-[#1E1914] leading-[1.35]">
                          {storyQuote.replace(/^["“]|["”]$/g, '')}
                        </blockquote>
                        {(authorAttribution || quoteFooterBrand) && (
                          <figcaption className="mt-3 pt-2.5 border-t border-[#E6D9C2] flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.2em] text-[#6B4E08]">
                            <span>{authorAttribution}</span>
                            {quoteFooterBrand && <span>{quoteFooterBrand}</span>}
                          </figcaption>
                        )}
                      </figure>
                    )}
                  </div>
                )}

                {/* Right: Airy Magazine-Grade Editorial Narrative + Artisanal Provenance Strip */}
                <div className={cn("flex flex-col justify-center", (imageUrl || storyQuote) ? "lg:col-span-7" : "lg:col-span-12 max-w-3xl")}>
                  {eyebrowLabel && (
                    <div className="inline-flex items-center gap-3 mb-4">
                      <span className="h-[1.5px] w-9 bg-[#9E7820]" aria-hidden="true" />
                      <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#5C4308]">
                        {eyebrowLabel}
                      </span>
                    </div>
                  )}

                  {(headingPrefix || headingHighlight || headingSuffix) && (
                    <h2
                      id="brand-story-heading"
                      className="font-display text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.06] tracking-[-0.01em] text-[#171310] mb-6"
                    >
                      {headingPrefix && `${headingPrefix} `}
                      {headingHighlight && <span className="italic text-[#7A580D]">{headingHighlight}</span>}
                      {headingSuffix}
                    </h2>
                  )}

                  {paragraphs.length > 0 && (
                    <div className="space-y-4 text-[#342D26] text-[15.5px] sm:text-[16.5px] font-normal leading-[1.82] max-w-2xl">
                      {paragraphs.map((p: string, idx: number) => (
                        <p
                          key={idx}
                          className={
                            idx === 0
                              ? 'first-letter:font-display first-letter:text-5xl first-letter:font-bold first-letter:text-[#7A580D] first-letter:float-left first-letter:mr-2.5 first-letter:leading-[0.88] first-letter:mt-1'
                              : undefined
                          }
                        >
                          {p}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Artisanal Provenance Hairline Strip */}
                  {pillars.length > 0 && (
                    <div
                      className={cn(
                        'mt-8 py-5 border-y border-[#D4C2A1] grid gap-4 max-w-xl',
                        pillars.length === 1
                          ? 'grid-cols-1'
                          : pillars.length === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-3'
                      )}
                    >
                      {pillars.map((pillar, idx) => (
                        <div
                          key={idx}
                          className={idx > 0 ? 'border-l border-[#D4C2A1] pl-4' : undefined}
                        >
                          {pillar.value && (
                            <span className="font-display text-2xl sm:text-[26px] font-bold text-[#171310] leading-none block">
                              {pillar.value}
                            </span>
                          )}
                          {pillar.label && (
                            <span className="mt-1 block text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#6B4E08]">
                              {pillar.label}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {(primaryCtaText || (whatsappCtaText && whatsappLink)) && (
                    <motion.div
                      className="mt-8 flex flex-wrap items-center gap-5"
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.15 }}
                    >
                      {primaryCtaText && (
                        <Link
                          href={primaryCtaLink}
                          className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-7 py-3 bg-[#1A1A1A] hover:bg-black active:scale-[0.98] text-white text-xs font-bold uppercase tracking-[0.2em] transition-all shadow-md hover:shadow-xl cursor-pointer"
                        >
                          <span className="text-white">{primaryCtaText}</span>
                          <span aria-hidden="true" className="text-white">→</span>
                        </Link>
                      )}
                      {whatsappCtaText && whatsappLink && (
                        <Link
                          href={whatsappLink}
                          target={isExternalWa ? '_blank' : undefined}
                          rel={isExternalWa ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#5C4308] hover:text-[#171310] border-b-[1.5px] border-[#B8922E] pb-1 transition-colors"
                        >
                          {isExternalWa && <SocialIcon platform="whatsapp" size="sm" />}
                          <span>{isExternalWa ? whatsappCtaText : (whatsappCtaText || 'Private Styling with Vidhya')}</span>
                        </Link>
                      )}
                    </motion.div>
                  )}
                </div>
              </motion.div>
            </div>
          </section>
        );
      })()}
    </div>
  );
}

// Skeleton component for placeholder products (matches 377.2x554.7 luxury card spec)
function SkeletonProductCard() {
  return (
    <div className="group relative flex flex-col w-full bg-white text-left">
      <div className="relative w-full aspect-[377.2/554.7] overflow-hidden bg-[#F7F5F0] shrink-0">
        <div className="absolute inset-0 skeleton" />
        <div className="absolute bottom-0 inset-x-0 h-[2px] bg-[#EAE5DF]">
          <div className="h-full w-12 bg-[#424242]/30 skeleton" />
        </div>
      </div>
      <div className="pt-[16px] px-[12px] pb-0 flex flex-col space-y-2">
        <div className="h-3 w-4/5 skeleton rounded" />
        <div className="h-3 w-2/3 skeleton rounded" />
      </div>
      <div className="pt-[8px] px-[12px] pb-0">
        <div className="h-3 w-1/3 skeleton rounded" />
      </div>
      <div className="mt-[8px] px-[12px] pb-[16px]">
        <div className="h-2.5 w-1/4 skeleton rounded" />
      </div>
    </div>
  );
}
