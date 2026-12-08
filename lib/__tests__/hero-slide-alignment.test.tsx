import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import HomePageClient from '@/app/(store)/HomePageClient';
import { HomepageHeroEditor } from '@/components/admin/HomepageHeroEditor';
import {
  getDefaultMobileHeroSlides,
  type HomepageHeroData,
} from '@/lib/actions/homepage-hero-types';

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

vi.mock('@/components/composite/StorefrontCouponBanner', () => ({
  StorefrontCouponBanner: () => <div data-testid="storefront-coupon-banner" />,
}));

const dualCarouselHeroData: HomepageHeroData = {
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
    { url: '/images/hero-mauve-saree.jpg', alt: 'Desktop 1', textAlignment: 'left' },
    { url: '/images/hero-banner-luxury.jpg', alt: 'Desktop 2', textAlignment: 'right' },
  ],
  mobileBackgroundImages: [
    { url: '/images/hero-mobile-mauve-saree.webp', alt: 'Mobile 1' },
    { url: '/images/hero-mobile-gold-saree.webp', alt: 'Mobile 2' },
    { url: '/images/hero-mobile-royal-couture.webp', alt: 'Mobile 3' },
  ],
  conciergeTitle: "Vidhya's Concierge",
  conciergeSubtitle: 'Bespoke Styling Chat',
  conciergeWhatsApp: '919704644780',
};

describe('HomePageClient Hero Dual Desktop & Mobile Carousels', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps hero text mounted at bottom-left on mobile and runs independent desktop & mobile slide carousels', () => {
    const { container } = render(
      <HomePageClient
        vidhyasPicks={[]}
        newArrivals={[]}
        looks={[]}
        heroData={dualCarouselHeroData}
      />
    );

    const heroSection = container.querySelector('section');
    expect(heroSection?.className).toContain('items-end');
    expect(heroSection?.className).toContain('md:items-center');

    const getHeroTextBlock = () => container.querySelector('[data-hero-alignment]') as HTMLElement | null;
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(screen.getByText('Every Drape')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('left');

    // Separate desktop (2 slides) and mobile (3 slides) slide layers
    const desktopSlides = container.querySelectorAll('[data-hero-device="desktop"]');
    const mobileSlides = container.querySelectorAll('[data-hero-device="mobile"]');
    expect(desktopSlides).toHaveLength(2);
    expect(mobileSlides).toHaveLength(3);

    // Media-guarded <picture> sources prevent cross-device image downloads
    expect(desktopSlides[0]?.querySelector('source')?.getAttribute('media')).toBe('(max-width: 767px)');
    expect(mobileSlides[0]?.querySelector('source')?.getAttribute('media')).toBe('(min-width: 768px)');

    // Advance desktop and mobile independently via timers -> Slide 2 (even) aligns right
    act(() => {
      vi.advanceTimersByTime(5500);
    });
    expect(screen.getByText('Grace in')).toBeInTheDocument();
    expect(getHeroTextBlock()?.getAttribute('data-hero-alignment')).toBe('right');
    expect(getHeroTextBlock()?.className).toContain('md:text-right');
    expect(getHeroTextBlock()?.className).toContain('md:items-end');
    expect(getHeroTextBlock()?.parentElement?.className).toContain('md:justify-end');
    expect(desktopSlides[1]?.className).toContain('opacity-100');
    expect(mobileSlides[1]?.className).toContain('opacity-100');

    // Click 3rd mobile slide indicator directly
    fireEvent.click(screen.getByRole('button', { name: 'Go to mobile slide 3' }));
    expect(mobileSlides[2]?.className).toContain('opacity-100');
    expect(screen.getByText('Grace in')).toBeInTheDocument();
  });

  it('alternates hero text left on odd slides (1, 3, 5) and right on even slides (2, 4)', () => {
    const fiveSlideHeroData: HomepageHeroData = {
      ...dualCarouselHeroData,
      backgroundImages: [
        { url: '/images/hero-1.jpg', alt: 'Slide 1' },
        { url: '/images/hero-2.jpg', alt: 'Slide 2' },
        { url: '/images/hero-3.jpg', alt: 'Slide 3' },
        { url: '/images/hero-4.jpg', alt: 'Slide 4' },
        { url: '/images/hero-5.jpg', alt: 'Slide 5' },
      ],
    };

    const { container } = render(
      <HomePageClient
        vidhyasPicks={[]}
        newArrivals={[]}
        looks={[]}
        heroData={fiveSlideHeroData}
      />
    );

    const getAlignment = () =>
      (container.querySelector('[data-hero-alignment]') as HTMLElement | null)?.getAttribute(
        'data-hero-alignment'
      );

    expect(getAlignment()).toBe('left'); // Slide 1 (odd)
    fireEvent.click(screen.getByRole('button', { name: 'Go to desktop slide 2' }));
    expect(getAlignment()).toBe('right'); // Slide 2 (even)
    fireEvent.click(screen.getByRole('button', { name: 'Go to desktop slide 3' }));
    expect(getAlignment()).toBe('left'); // Slide 3 (odd)
    fireEvent.click(screen.getByRole('button', { name: 'Go to desktop slide 4' }));
    expect(getAlignment()).toBe('right'); // Slide 4 (even)
    fireEvent.click(screen.getByRole('button', { name: 'Go to desktop slide 5' }));
    expect(getAlignment()).toBe('left'); // Slide 5 (odd)
  });

  it('derives default mobile slides when legacy heroData has no mobileBackgroundImages', () => {
    const legacySlides = getDefaultMobileHeroSlides([
      { url: '/images/hero-mauve-saree.jpg', alt: 'S1' },
      { url: '/images/hero-banner-luxury.jpg', alt: 'S2' },
    ]);
    expect(legacySlides).toEqual([
      { url: '/images/hero-mobile-mauve-saree.webp', alt: 'S1' },
      { url: '/images/hero-mobile-gold-saree.webp', alt: 'S2' },
    ]);
  });
});

describe('HomepageHeroEditor Separate Desktop & Mobile Tabs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows separate Desktop Hero and Mobile Hero slide editors without per-slide text position controls', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: dualCarouselHeroData }),
      })
    );

    render(<HomepageHeroEditor />);

    const mediaTab = await screen.findByRole('button', { name: /Hero Slides & Images/i });
    fireEvent.click(mediaTab);

    // Per-slide text position UI should be completely gone
    expect(screen.queryByText(/Hero Text Position on Screen/i)).not.toBeInTheDocument();

    // Desktop Hero is shown by default (2 slides)
    expect(screen.getByText('Desktop Hero Images (2 Slides)')).toBeInTheDocument();
    expect(screen.getByDisplayValue('/images/hero-mauve-saree.jpg')).toBeInTheDocument();

    // Switch to Mobile Hero tab (3 slides)
    fireEvent.click(screen.getByRole('button', { name: /Mobile Hero \(3:4 Portrait\)/i }));
    expect(screen.getByText('Mobile Hero Images (3 Slides)')).toBeInTheDocument();
    expect(screen.getByDisplayValue('/images/hero-mobile-mauve-saree.webp')).toBeInTheDocument();
    expect(screen.queryByText(/Hero Text Position on Screen/i)).not.toBeInTheDocument();

    // All 6 mobile preset buttons should be available on Slide 2, and clicking another option updates URL + Alt
    const crimsonBtns = screen.getAllByRole('button', { name: 'Mobile Crimson Lehenga (3:4)' });
    expect(crimsonBtns).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Mobile Palace Silk (3:4)' })).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Mobile Festive Silk (3:4)' })).toHaveLength(3);

    fireEvent.click(crimsonBtns[1]!);
    expect(screen.getByDisplayValue('/images/hero-mobile-crimson-lehenga.webp')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Mobile Crimson Lehenga (3:4)')).toBeInTheDocument();

    // Clicking Save Changes submits updated mobileBackgroundImages to /api/admin/homepage-hero
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await screen.findByText(/Changes saved successfully/i);
    const postCall = (globalThis.fetch as any).mock.calls.find(
      (call: any[]) => call[1]?.method === 'POST'
    );
    expect(postCall).toBeTruthy();
    const sentPayload = JSON.parse(postCall[1].body);
    expect(sentPayload.mobileBackgroundImages[1]).toEqual({
      url: '/images/hero-mobile-crimson-lehenga.webp',
      alt: 'Mobile Crimson Lehenga (3:4)',
    });
  });

  it('shows 2 mobile slides in admin when server returns 2 desktop slides and 2 derived mobile slides', async () => {
    const twoSlideData: HomepageHeroData = {
      ...dualCarouselHeroData,
      backgroundImages: dualCarouselHeroData.backgroundImages!.slice(0, 2),
      mobileBackgroundImages: getDefaultMobileHeroSlides(dualCarouselHeroData.backgroundImages!.slice(0, 2)),
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: twoSlideData }),
      })
    );

    render(<HomepageHeroEditor />);
    const mediaTab = await screen.findByRole('button', { name: /Hero Slides & Images/i });
    fireEvent.click(mediaTab);
    fireEvent.click(screen.getByRole('button', { name: /Mobile Hero \(3:4 Portrait\)/i }));

    expect(screen.getByText('Mobile Hero Images (2 Slides)')).toBeInTheDocument();
  });
});
