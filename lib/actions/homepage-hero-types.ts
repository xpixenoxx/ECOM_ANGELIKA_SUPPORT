export interface NavItemEdit {
  id?: string;
  label: string;
  href: string;
  is_active?: boolean;
}

export interface HeroImageSlide {
  url: string;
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

  // Hero Background Image & Multiple Carousel Slides
  backgroundImage: string;
  backgroundImageAlt: string;
  backgroundImages?: HeroImageSlide[];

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
      headline: 'Grace in',
      headlineHighlight: 'Every Drape',
      subtitle: 'Timeless traditional wear for the modern woman.\nRooted in heritage, designed for your today.',
      textAlignment: 'left',
      primaryCtaText: 'Explore Collection',
      primaryCtaLink: '/shop',
    },
    {
      url: '/images/hero-new-couture.jpg',
      alt: 'Royal Festive Silks Collection',
      headline: 'Royal Festive',
      headlineHighlight: 'Silks & Kurtis',
      subtitle: 'Artisanal silk drapes and couture kurtis designed for unforgettable celebrations.',
      textAlignment: 'left',
      primaryCtaText: 'Shop Festive',
      primaryCtaLink: '/shop/kurtis',
    },
    {
      url: '/images/hero-banner-luxury.jpg',
      alt: 'Handcrafted Heritage Couture',
      headline: 'Handcrafted',
      headlineHighlight: 'Heritage Couture',
      subtitle: 'Pure mulberry silks, hand-embroidered borders, and bespoke silhouettes.',
      textAlignment: 'left',
      primaryCtaText: "Vidhya's Picks",
      primaryCtaLink: '/vidhyas-picks',
    },
    {
      url: '/images/cat-sarees.jpg',
      alt: 'Regal Saree Ensembles',
      headline: 'Pure Mulberry',
      headlineHighlight: 'Bridal Sarees',
      subtitle: 'Curated bridal and festive ensembles crafted with meticulous boutique attention.',
      textAlignment: 'left',
      primaryCtaText: 'Explore Sarees',
      primaryCtaLink: '/shop/sarees',
    },
  ],
  conciergeTitle: "Vidhya's Concierge",
  conciergeSubtitle: 'Bespoke Styling Chat',
  conciergeWhatsApp: '919704644780',
};

