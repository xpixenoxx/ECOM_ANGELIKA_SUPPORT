import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import HomePageClient from '@/app/(store)/HomePageClient';
import { resolveMobileHeroUrl, type HomepageHeroData } from '@/lib/actions/homepage-hero-types';

vi.mock('next/image', () => ({
  default: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
    <img src={src} alt={alt} className={className} />
  ),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/hooks/useCart', () => ({
  useCart: () => ({ addItem: vi.fn(), items: [], totalItems: 0 }),
}));

vi.mock('@/lib/hooks/useWishlist', () => ({
  useWishlist: () => ({ toggleItem: vi.fn(), isInWishlist: () => false }),
}));

vi.mock('@/app/(store)/components/ShopTheLookClient', () => ({
  ShopTheLookClient: () => <div data-testid="shop-the-look" />,
}));

vi.mock('@/components/composite/ExploreCollections', () => ({
  ExploreCollections: () => <div data-testid="explore-collections" />,
}));

vi.mock('@/components/composite/CoutureAssurancesStrip', () => ({
  CoutureAssurancesStrip: () => <div data-testid="couture-assurances" />,
}));

const multiAlignmentHeroData: HomepageHeroData = {
  brandName: 'Angelika',
  brandTagline: 'Fashions',
  logoUrl: '/images/logo.png',
  logoHref: '/',
  navigation: [],
  badgeText: 'A N G E L I K A',
  badgeTagline: 'Tradition in Every Thread',
  showBadge: false,
  headline: 'Grace in',
  headlineHighlight: 'Every Drape',
  subtitle: 'Timeless traditional wear for the modern woman.',
  textAlignment: 'left',
  primaryCtaText: 'Explore Collection',
  primaryCtaLink: '/shop',
  secondaryCtaText: "Vidhya's Picks",
  secondaryCtaLink: '/vidhyas-picks',
  backgroundImage: '/images/hero-mauve-saree.jpg',
  backgroundImageAlt: 'Hero slide 1',
  backgroundImages: [
    { url: '/images/hero-mauve-saree.jpg', alt: 'Slide 1', textAlignment: 'left' },
    { url: '/images/hero-banner-luxury.jpg', alt: 'Slide 2', textAlignment: 'right' },
    { url: '/images/hero-new-couture.jpg', alt: 'Slide 3', textAlignment: 'center' },
  ],
  conciergeTitle: "Vidhya's Concierge",
  conciergeSubtitle: 'Bespoke Styling Chat',
  conciergeWhatsApp: '919704644780',
};

describe('HomePageClient Hero Slide Alignment & Text Visibility', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps hero text and CTAs mounted with the right alignment across auto-advance and dot clicks', () => {
    const { container } = render(
      <HomePageClient
        vidhyasPicks={[]}
        newArrivals={[]}
        looks={[]}
        heroData={multiAlignmentHeroData}
      />
    );

    const getHeroTextBlock = () => container.querySelector('[data-hero-alignment]') as HTMLElement | null;
    const heroSection = container.querySelector('section');
    expect(heroSection?.className).toContain('items-end');
    expect(heroSection?.className).toContain('md:items-center');

    // Slide 1 (initial): left-aligned, immediately visible without entrance delay
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(screen.getByText('Every Drape')).toBeInTheDocument();
    expect(screen.getByText('Explore Collection')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('left');
    expect(getHeroTextBlock()?.className).not.toContain('hero-text-enter');

    // Auto-advance after 5.5s -> Slide 2 (right alignment)
    act(() => {
      vi.advanceTimersByTime(5500);
    });
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(screen.getByText('Every Drape')).toBeInTheDocument();
    expect(screen.getByText('Explore Collection')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('right');
    expect(getHeroTextBlock()?.className).toContain('hero-text-enter');

    // Auto-advance another 5.5s -> Slide 3 (center alignment)
    act(() => {
      vi.advanceTimersByTime(5500);
    });
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('center');

    // Auto-advance another 5.5s -> wraps back to Slide 1 (left alignment)
    act(() => {
      vi.advanceTimersByTime(5500);
    });
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('left');

    // Clicking slide 2 indicator directly switches immediately to right alignment with text intact
    fireEvent.click(screen.getByRole('button', { name: 'Go to slide 2' }));
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('right');
  });

  it('renders responsive <picture> mobile sources when mobileUrl or default mobile mapping exists', () => {
    const { container } = render(
      <HomePageClient
        vidhyasPicks={[]}
        newArrivals={[]}
        looks={[]}
        heroData={{
          ...multiAlignmentHeroData,
          backgroundImages: [
            { url: '/images/hero-mauve-saree.jpg', alt: 'Slide 1', textAlignment: 'left' },
            {
              url: '/images/hero-banner-luxury.jpg',
              mobileUrl: '/images/custom-mobile.webp',
              alt: 'Slide 2',
              textAlignment: 'right',
            },
            { url: '/images/cat-sarees.jpg', mobileUrl: '', alt: 'Slide 3', textAlignment: 'center' },
          ],
        }}
      />
    );

    const sources = Array.from(container.querySelectorAll('section picture source'));
    expect(sources.map((s) => s.getAttribute('srcset'))).toEqual([
      '/images/hero-mobile-mauve-saree.webp',
      '/images/custom-mobile.webp',
    ]);
    expect(sources.every((s) => s.getAttribute('media') === '(max-width: 767px)')).toBe(true);

    // Explicitly cleared mobileUrl falls back to desktop URL on all viewports
    expect(resolveMobileHeroUrl({ url: '/images/hero-mauve-saree.jpg' })).toBe(
      '/images/hero-mobile-mauve-saree.webp'
    );
    expect(resolveMobileHeroUrl({ url: '/images/hero-mauve-saree.jpg', mobileUrl: '' })).toBeUndefined();
  });
});
