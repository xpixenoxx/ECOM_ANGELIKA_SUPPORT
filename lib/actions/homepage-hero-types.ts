export interface NavItemEdit {
  id?: string;
  label: string;
  href: string;
  is_active?: boolean;
}

export interface HeroImageSlide {
  url: string;
  mobileUrl?: string;
  alt?: string;
  headline?: string;
  headlineHighlight?: string;
  subtitle?: string;
  kicker?: string;
  textAlignment?: 'left' | 'right' | 'center';
  primaryCtaText?: string;
  primaryCtaLink?: string;
  secondaryCtaText?: string;
  secondaryCtaLink?: string;
}

export const DEFAULT_MOBILE_HERO_MAP: Record<string, string> = {
  '/images/hero-mauve-saree.jpg': '/images/hero-mobile-mauve-saree.webp',
  '/images/hero-banner-luxury.jpg': '/images/hero-mobile-gold-saree.webp',
  '/images/hero-new-couture.jpg': '/images/hero-mobile-royal-couture.webp',
  '/images/hero-bg.jpg': '/images/hero-mobile-royal-couture.webp',
};

export function resolveMobileHeroUrl(slide?: { url?: string; mobileUrl?: string } | null): string | undefined {
  if (!slide) return undefined;
  if (typeof slide.mobileUrl === 'string') {
    const trimmed = slide.mobileUrl.trim();
    return trimmed ? trimmed : undefined;
  }
  const desktopUrl = typeof slide.url === 'string' ? slide.url.trim() : '';
  return desktopUrl ? DEFAULT_MOBILE_HERO_MAP[desktopUrl] : undefined;
}

export function getDefaultMobileHeroSlides(desktopSlides?: HeroImageSlide[]): HeroImageSlide[] {
  if (Array.isArray(desktopSlides) && desktopSlides.length > 0) {
    const mapped = desktopSlides
      .filter((s) => s?.url)
      .map((s) => ({
        url: resolveMobileHeroUrl(s) || s.url,
        ...(s.alt ? { alt: s.alt } : {}),
      }));
    if (mapped.length > 0) return mapped;
  }
  return [
    {
      url: '/images/hero-mobile-mauve-saree.webp',
      alt: 'Artisanal Mauve Saree Drape',
    },
    {
      url: '/images/hero-mobile-gold-saree.webp',
      alt: 'Handcrafted Heritage Couture',
    },
    {
      url: '/images/hero-mobile-royal-couture.webp',
      alt: 'Royal Festive Silks Collection',
    },
  ];
}

export interface HomepageHeroData {
  // Brand & Header
  brandName: string;
  brandTagline: string;
  logoUrl: string;
  logoHref: string;
  navigation: NavItemEdit[];

  // Hero Badge
  badgeText: string;
  badgeTagline: string;
  showBadge: boolean;

  // Hero Headlines & Alignment
  headline: string;
  headlineHighlight: string;
  subtitle: string;
  textAlignment?: 'left' | 'right' | 'center';

  // Hero CTAs
  primaryCtaText: string;
  primaryCtaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;

  // Hero Background Image & Multiple Carousel Slides (Desktop & Mobile)
  backgroundImage: string;
  backgroundImageAlt: string;
  backgroundImages?: HeroImageSlide[];
  mobileBackgroundImages?: HeroImageSlide[];

  // Floating Concierge Badge
  conciergeTitle: string;
  conciergeSubtitle: string;
  conciergeWhatsApp: string;
}

export const defaultHeroData: HomepageHeroData = {
  brandName: 'Angelika',
  brandTagline: 'Fashions',
  logoUrl: '/images/logo.png',
  logoHref: '/',
  navigation: [
    { label: 'KURTIS', href: '/shop/kurtis', is_active: true },
    { label: 'SALWARS', href: '/shop/salwars', is_active: true },
    { label: 'LEHENGAS', href: '/shop/lehengas', is_active: true },
    { label: 'SAREES', href: '/shop/sarees', is_active: true },
    { label: 'DUPATTAS', href: '/shop/dupattas', is_active: true },
    { label: 'NEW ARRIVALS', href: '/new-arrivals', is_active: true },
    { label: 'SALE', href: '/sale', is_active: true },
  ],
  badgeText: 'A N G E L I K A',
  badgeTagline: 'Tradition in Every Thread',
  showBadge: true,
  headline: 'Grace in',
  headlineHighlight: 'Every Drape',
  subtitle: 'Timeless traditional wear for the modern woman.\nRooted in heritage, designed for your today.',
  textAlignment: 'left',
  primaryCtaText: 'Explore Collection',
  primaryCtaLink: '/shop',
  secondaryCtaText: "Vidhya's Picks",
  secondaryCtaLink: '/vidhyas-picks',
  backgroundImage: '/images/hero-mauve-saree.jpg',
  backgroundImageAlt: 'Angelika Fashions - Grace in Every Drape | Luxury Indian Ethnic Wear by Vidhya',
  backgroundImages: [
    {
      url: '/images/hero-mauve-saree.jpg',
      alt: 'Artisanal Mauve Saree Drape',
    },
    {
      url: '/images/hero-new-couture.jpg',
      alt: 'Royal Festive Silks Collection',
    },
    {
      url: '/images/hero-banner-luxury.jpg',
      alt: 'Handcrafted Heritage Couture',
    },
    {
      url: '/images/cat-sarees.jpg',
      alt: 'Regal Saree Ensembles',
    },
  ],
  mobileBackgroundImages: [
    {
      url: '/images/hero-mobile-mauve-saree.webp',
      alt: 'Artisanal Mauve Saree Drape',
    },
    {
      url: '/images/hero-mobile-gold-saree.webp',
      alt: 'Handcrafted Heritage Couture',
    },
    {
      url: '/images/hero-mobile-royal-couture.webp',
      alt: 'Royal Festive Silks Collection',
    },
  ],
  conciergeTitle: "Vidhya's Concierge",
  conciergeSubtitle: 'Bespoke Styling Chat',
  conciergeWhatsApp: '919704644780',
};

