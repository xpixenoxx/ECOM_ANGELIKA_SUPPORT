'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Sparkles,
  Store,
  Handshake,
  Globe,
  Crown,
  Landmark,
  Compass,
  Scissors,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Heart,
  Clock,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { AboutPageContent, AboutValueItem } from '@/lib/actions/site-content-types';

interface HeroShowcaseSlide {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  image: string;
  href: string;
  ctaLabel: string;
}

const DEFAULT_HERO_SHOWCASE_SLIDES: HeroShowcaseSlide[] = [
  {
    id: 'heirloom-drapes',
    tag: '01 · Zari Silk Editions',
    title: 'Sunlit Katan & Ivory Drapes',
    subtitle: 'Feather-light pure mulberry silk handwoven for movement and timeless grace.',
    image: '/images/hero-banner-luxury.jpg',
    href: '/shop/sarees',
    ctaLabel: 'Explore Sarees',
  },
  {
    id: 'banarasi-courtyard',
    tag: '02 · Heritage Weaves',
    title: 'Banarasi Silk Architecture',
    subtitle: 'Woven across 40+ master artisan looms with pure zari and archival motifs.',
    image: '/images/hero-bg.jpg',
    href: '/vidhyas-picks',
    ctaLabel: "Shop Vidhya's Picks",
  },
  {
    id: 'bridal-zardozi',
    tag: '03 · Festive Couture',
    title: 'Bridal Zardozi Silhouettes',
    subtitle: 'Bespoke couture tailoring designed for weddings, sangeets, and heirloom moments.',
    image: '/images/auth-editorial-couture.jpg',
    href: '/shop/lehengas',
    ctaLabel: 'Explore Lehengas',
  },
  {
    id: 'vidhya-atelier',
    tag: '04 · Inside The Atelier',
    title: 'Curated Personally by Vidhya',
    subtitle: 'Every swatch, thread density, and drape finish personally inspected before release.',
    image: '/images/vidhya-story.jpg',
    href: '#founder',
    ctaLabel: "Read Vidhya's Note",
  },
];

const JOURNEY_CHAPTER_IMAGES = [
  '/images/vidhya-story.jpg',
  '/images/products/kurti-chanderi-1.jpg',
  '/images/artisan-workshop.jpg',
  '/images/hero-banner-luxury.jpg',
  '/images/products/saree-banarasi-1.jpg',
  '/images/auth-editorial-couture.jpg',
  '/images/hero-bg.jpg',
  '/images/team-vidhya.jpg',
];

function sanitizeVidhyaImage(rawSrc?: string, preferAvatar = false): string {
  const clean = (rawSrc || '').trim();
  const isBrokenOrWrongPortrait =
    !clean ||
    clean.includes('vidhya-founder') ||
    clean.includes('avani') ||
    clean.includes('team-priya') ||
    clean.includes('team-meera') ||
    clean.includes('team-arjun') ||
    clean.includes('categories/sarees');

  if (isBrokenOrWrongPortrait) {
    return preferAvatar ? '/images/team-vidhya.jpg' : '/images/vidhya-story.jpg';
  }
  return clean;
}

function renderValueIcon(iconName: string) {
  switch ((iconName || '').toLowerCase()) {
    case 'shield':
      return <ShieldCheck className="h-6 w-6 stroke-[1.6]" aria-hidden="true" />;
    case 'heart':
      return <Heart className="h-6 w-6 stroke-[1.6]" aria-hidden="true" />;
    case 'clock':
      return <Clock className="h-6 w-6 stroke-[1.6]" aria-hidden="true" />;
    case 'users':
    case 'community':
      return <Users className="h-6 w-6 stroke-[1.6]" aria-hidden="true" />;
    default:
      return <Sparkles className="h-6 w-6 stroke-[1.6]" aria-hidden="true" />;
  }
}

function renderMilestoneIcon(index: number) {
  const icons = [
    Sparkles,
    Store,
    Handshake,
    Globe,
    Scissors,
    Crown,
    Landmark,
    Compass,
  ];
  const IconComp = icons[index % icons.length]!;
  return <IconComp className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />;
}

function WhatsAppGlyph({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm.01 16.72c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c.02 4.54-3.68 8.23-8.22 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.23-.08-.4-.12-.56.12-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.39-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43s-.56-1.34-.76-1.84c-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.12.17 1.78 2.71 4.3 3.8.6.26 1.07.41 1.44.53.6.19 1.15.16 1.59.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.11-.23-.17-.48-.29z" />
    </svg>
  );
}

export default function AboutPageClient({
  content,
}: {
  content: AboutPageContent;
}) {
  const { hero, founderNote, values, journey, team, artisanSpotlight, bottomCta } = content;

  // Build hero showcase slides using custom hero background if customized away from legacy blurred square
  const customHeroBg = hero?.backgroundImage?.trim();
  const useCustomFirstSlide =
    Boolean(customHeroBg) && !customHeroBg!.includes('about-hero.jpg');

  const heroSlides: HeroShowcaseSlide[] = useCustomFirstSlide
    ? [
        {
          ...DEFAULT_HERO_SHOWCASE_SLIDES[0]!,
          image: customHeroBg!,
        },
        ...DEFAULT_HERO_SHOWCASE_SLIDES.slice(1),
      ]
    : DEFAULT_HERO_SHOWCASE_SLIDES;

  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const currentHeroSlide = heroSlides[activeHeroIdx] || heroSlides[0]!;

  const milestones = journey?.milestones || [];
  const [activeMilestoneIdx, setActiveMilestoneIdx] = useState(0);
  const currentMilestone = milestones[activeMilestoneIdx] || milestones[0];

  const heroTitle = hero?.title || 'Crafted with Intention, Worn with Pride';
  const highlight1 = hero?.titleHighlight1 || 'Intention';
  const highlight2 = hero?.titleHighlight2 || 'Pride';

  const renderTitleWithHighlights = (title: string, h1?: string, h2?: string) => {
    if (!h1 && !h2) return title;
    return (
      <span>
        {title.split(new RegExp(`(${h1 || '___'}|${h2 || '___'})`, 'gi')).map((part, idx) => {
          const isH1 = h1 && part.toLowerCase() === h1.toLowerCase();
          const isH2 = h2 && part.toLowerCase() === h2.toLowerCase();
          if (isH1 || isH2) {
            return (
              <span key={idx} className="text-[#8B6914] italic font-normal">
                {part}
              </span>
            );
          }
          return part;
        })}
      </span>
    );
  };

  // Enforce ONLY Vidhya's portrait across founder & leadership blocks
  const founderPortraitSrc = sanitizeVidhyaImage(founderNote?.image, false);
  const rawTeamVidhya = (team?.members || []).find((m) =>
    (m.name || '').toLowerCase().includes('vidhya')
  );
  const vidhyaLeader = {
    name: rawTeamVidhya?.name || 'Vidhya R.',
    role: rawTeamVidhya?.role || 'Founder & Creative Director',
    bio:
      rawTeamVidhya?.bio ||
      'Trained across Banaras, Chanderi, and Kanchipuram weaving clusters, Vidhya personally oversees every textile, silhouette cut, and bespoke consultation.',
    image: sanitizeVidhyaImage(rawTeamVidhya?.image, true),
  };

  const founderWaHref =
    founderNote?.ctaLink && !founderNote.ctaLink.includes('91XXXXXXXXXX')
      ? founderNote.ctaLink
      : 'https://wa.me/919704644780?text=Hi%20Vidhya';

  const bottomWaHref =
    bottomCta?.whatsappLink && !bottomCta.whatsappLink.includes('91XXXXXXXXXX')
      ? bottomCta.whatsappLink
      : 'https://wa.me/919704644780?text=Hi%20Vidhya,%20I%20need%20styling%20help';

  const craftCtaHref =
    artisanSpotlight?.ctaLink && artisanSpotlight.ctaLink !== '/artisan-stories'
      ? artisanSpotlight.ctaLink
      : '/shop/sarees';

  const craftCtaLabel =
    artisanSpotlight?.ctaText && artisanSpotlight.ctaText !== 'Read More Artisan Stories'
      ? artisanSpotlight.ctaText
      : 'Explore Handloom Sarees';

  return (
    <div className="min-h-screen bg-[#FAF6EF] text-[#14110E]">
      {/* ═══════════════════════════════════════════════════════════════════════
          1. ARCHITECTURAL SPLIT-STAGE HERO SHOWCASE (Razor-Sharp, Zero Blur)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        id="story"
        className="relative border-b border-[#E3D7C1] bg-gradient-to-b from-[#FAF6EF] via-[#F7F1E5] to-[#FAF6EF]"
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Editorial Narrative Column */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#C9A84C]/55 bg-[#FFFDF8] text-[#6B4D09] text-[11px] font-bold uppercase tracking-[0.22em]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B88922]" aria-hidden="true" />
                <span>{hero?.badge || 'OUR STORY'}</span>
              </div>

              <h1 className="font-cormorant text-4xl sm:text-5xl xl:text-[56px] font-semibold text-[#14110E] leading-[1.08] tracking-tight">
                {renderTitleWithHighlights(heroTitle, highlight1, highlight2)}
              </h1>

              <p className="text-[15px] sm:text-base text-[#3A3229] leading-relaxed max-w-xl font-medium">
                {hero?.description}
              </p>

              {/* CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {hero?.primaryCtaText && (
                  <Link
                    href={hero.primaryCtaLink || '/shop'}
                    className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#14110E] text-[#FAF6EF] hover:bg-[#6B4D09] text-xs font-bold uppercase tracking-[0.18em] transition-colors shadow-sm"
                  >
                    <span>{hero.primaryCtaText}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                )}
                {hero?.secondaryCtaText && (
                  <Link
                    href={hero.secondaryCtaLink || '/vidhyas-picks'}
                    className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-[#8E7035] bg-[#FFFDF8] text-[#14110E] hover:bg-[#F3E9D4] text-xs font-bold uppercase tracking-[0.18em] transition-colors"
                  >
                    <span>{hero.secondaryCtaText}</span>
                  </Link>
                )}
              </div>

              {/* Crisp Couture Heritage Metrics */}
              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#DED2BC]">
                <div>
                  <p className="font-cormorant text-2xl sm:text-3xl font-bold text-[#6B4D09] leading-none">
                    40+
                  </p>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#4A4035]">
                    Weaving Clusters
                  </p>
                </div>
                <div>
                  <p className="font-cormorant text-2xl sm:text-3xl font-bold text-[#6B4D09] leading-none">
                    100%
                  </p>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#4A4035]">
                    Pure Handloom
                  </p>
                </div>
                <div>
                  <p className="font-cormorant text-2xl sm:text-3xl font-bold text-[#6B4D09] leading-none">
                    12k+
                  </p>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#4A4035]">
                    Drapes Styled
                  </p>
                </div>
              </div>
            </div>

            {/* Right Interactive Luxury Showcase Stage ("Showcasing The Things") */}
            <div className="lg:col-span-7 space-y-3.5">
              {/* Main Razor-Sharp Showcase Viewport */}
              <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#D8C9AD] bg-[#EAE2D3] shadow-[0_22px_50px_rgba(20,17,14,0.12)]">
                <Image
                  key={currentHeroSlide.id}
                  src={currentHeroSlide.image}
                  alt={currentHeroSlide.title}
                  fill
                  priority
                  quality={95}
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover object-top transition-transform duration-700"
                />

                {/* Tight bottom edge scrim only (keeps 85%+ of garment & photography completely clear) */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#120F0C]/90 via-[#120F0C]/55 to-transparent p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="text-white max-w-md">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#E6C770]">
                      {currentHeroSlide.tag}
                    </p>
                    <h2 className="font-cormorant text-2xl sm:text-3xl font-semibold text-white mt-0.5 leading-tight">
                      {currentHeroSlide.title}
                    </h2>
                    <p className="text-xs sm:text-[13px] text-[#EDE5D8] mt-1 leading-relaxed">
                      {currentHeroSlide.subtitle}
                    </p>
                  </div>
                  <Link
                    href={currentHeroSlide.href}
                    className="shrink-0 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#FAF6EF] text-[#14110E] hover:bg-[#E6C770] text-[11px] font-bold uppercase tracking-[0.16em] transition-colors self-start sm:self-end"
                  >
                    <span>{currentHeroSlide.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Interactive Thumbnail Strip — Switch between collections live */}
              <div
                aria-label="Angelika Couture Showcase"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3"
              >
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === activeHeroIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveHeroIdx(idx)}
                      className={cn(
                        'group text-left rounded-xl p-2 border transition-all cursor-pointer bg-[#FFFDF8]',
                        isActive
                          ? 'border-[#8B6914] ring-1 ring-[#8B6914] shadow-sm'
                          : 'border-[#E3D7C1] hover:border-[#B39458]'
                      )}
                    >
                      <div className="relative aspect-[16/10] w-full rounded-lg overflow-hidden bg-[#EAE2D3] mb-2">
                        <Image
                          src={slide.image}
                          alt={slide.title}
                          fill
                          sizes="220px"
                          className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                      <p
                        className={cn(
                          'text-[10px] font-bold uppercase tracking-[0.14em] truncate',
                          isActive ? 'text-[#74590E]' : 'text-[#6A5E50]'
                        )}
                      >
                        {slide.tag}
                      </p>
                      <p className="text-xs font-bold text-[#14110E] truncate mt-0.5">
                        {slide.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          2. FOUNDER'S NOTE — EXCLUSIVELY VIDHYA'S ATELIER PORTRAIT
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="founder" className="py-16 sm:py-22 bg-[#FFFDF9] border-b border-[#EAE0CE]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left Portrait Stack (Only Vidhya Atelier Portrait + Embedded Quote Plaque) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="relative aspect-[4/5] w-full rounded-2xl overflow-hidden border border-[#DECFAF] bg-[#F3ECE0] shadow-[0_18px_42px_rgba(20,17,14,0.09)]">
                <Image
                  src={founderPortraitSrc}
                  alt={founderNote?.quoteAuthor || 'Vidhya R., Founder of Angelika Fashions'}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover object-top"
                />
              </div>

              <div className="rounded-xl border border-[#DFD2BA] bg-[#FAF6EF] p-5 sm:p-6">
                <p className="font-cormorant text-xl sm:text-2xl font-semibold text-[#14110E] leading-snug">
                  <span className="text-[#74590E]">{founderNote?.quotePart1}</span>{' '}
                  <span>{founderNote?.quotePart2}</span>{' '}
                  <span className="text-[#74590E]">{founderNote?.quotePart3}</span>
                </p>
                {founderNote?.quoteAuthor && (
                  <p className="mt-3 pt-3 border-t border-[#E3D7C1] text-xs font-bold uppercase tracking-[0.16em] text-[#5B4D3E]">
                    {founderNote.quoteAuthor}
                  </p>
                )}
              </div>
            </div>

            {/* Right Founder Letter */}
            <div className="lg:col-span-7 space-y-6">
              <div>
                <span className="inline-block px-3.5 py-1 rounded-full bg-[#F2E6C8] text-[#6B4D09] text-[11px] font-bold uppercase tracking-[0.2em]">
                  {founderNote?.badge || 'A Note from Vidhya'}
                </span>
                <h2 className="font-cormorant text-3xl sm:text-4xl md:text-5xl font-semibold text-[#14110E] mt-3 leading-tight">
                  {founderNote?.title || 'Why Angelika Exists'}
                </h2>
              </div>

              <div className="space-y-4 text-[15.5px] sm:text-base text-[#302820] leading-[1.75] font-medium">
                {(founderNote?.storyParagraphs || []).map((paragraph, pIdx) => (
                  <p key={pIdx}>{paragraph}</p>
                ))}
              </div>

              <div className="pt-3 flex flex-wrap items-center gap-3.5">
                {founderNote?.ctaText && (
                  <a
                    href={founderWaHref}
                    target={founderWaHref.startsWith('http') ? '_blank' : undefined}
                    rel={founderWaHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#1C7C47] hover:bg-[#156237] text-white text-xs font-bold uppercase tracking-[0.16em] transition-colors shadow-sm"
                  >
                    <WhatsAppGlyph className="w-4 h-4" />
                    <span>{founderNote.ctaText}</span>
                  </a>
                )}
                <Link
                  href="/about/vidhya"
                  className="inline-flex items-center gap-1.5 px-6 py-3 rounded-full border border-[#8E7035] text-[#14110E] hover:bg-[#F3E9D4] text-xs font-bold uppercase tracking-[0.16em] transition-colors"
                >
                  <span>Read Vidhya&apos;s Craft Philosophy</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          3. NUMBERED HAUTE COUTURE VALUES PILLARS
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="values" className="py-16 sm:py-20 bg-[#F6EFE2] border-b border-[#E3D7C1]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 sm:mb-12">
            <div>
              <span className="inline-block px-3.5 py-1 rounded-full bg-[#E9DAB7] text-[#5C4004] text-[11px] font-bold uppercase tracking-[0.2em] mb-3">
                {values?.badge || 'OUR VALUES'}
              </span>
              <h2 className="font-cormorant text-3xl sm:text-4xl md:text-5xl font-semibold text-[#14110E] leading-tight">
                {values?.title || 'What We Stand For'}
              </h2>
            </div>
            <p className="text-sm font-medium text-[#473D32] max-w-md">
              Four promises woven into every drape, collar, and custom heirloom delivered from our house.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {(values?.items || []).map((value: AboutValueItem, index: number) => (
              <article
                key={value.title || index}
                className="about-scroll-reveal rounded-2xl bg-[#FFFDF8] border border-[#DFD2BA] hover:border-[#8B6914] p-7 transition-colors shadow-2xs flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-12 h-12 rounded-xl bg-[#F2E6C8] text-[#6B4D09] flex items-center justify-center">
                      {renderValueIcon(value.icon)}
                    </div>
                    <span className="font-cormorant text-2xl font-bold text-[#B39458]">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="font-cormorant text-2xl font-semibold text-[#14110E] mb-2.5">
                    {value.title}
                  </h3>
                  <p className="text-[13.5px] font-medium text-[#3A3229] leading-relaxed">
                    {value.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          4. CREATIVE INTERACTIVE JOURNEY CHRONICLE (2019 → 2026, Zero Line Clash)
         ═══════════════════════════════════════════════════════════════════════ */}
      {milestones.length > 0 && (
        <section id="journey" className="py-16 sm:py-22 bg-[#FFFDF9] border-b border-[#EAE0CE]">
          <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
            {/* Header */}
            <div className="text-center max-w-2xl mx-auto mb-10">
              <span className="inline-block px-3.5 py-1 rounded-full bg-[#F2E6C8] text-[#6B4D09] text-[11px] font-bold uppercase tracking-[0.22em] mb-3">
                {journey?.badge || 'OUR JOURNEY'}
              </span>
              <h2 className="font-cormorant text-3xl sm:text-4xl md:text-5xl font-semibold text-[#14110E] leading-tight">
                {journey?.title || 'Milestones Along the Way'}
              </h2>
              <p className="mt-2.5 text-sm font-medium text-[#4A4035]">
                Explore each chapter from Vidhya&apos;s living-room curation in 2019 to our Bengaluru studio today.
              </p>
            </div>

            {/* Interactive Year Scrubber Bar */}
            <div
              aria-label="Angelika Fashions journey years"
              className="flex flex-wrap justify-center gap-2 mb-8"
            >
              {milestones.map((m, idx) => {
                const isSelected = idx === activeMilestoneIdx;
                return (
                  <button
                    key={`${m.year}-${idx}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveMilestoneIdx(idx)}
                    className={cn(
                      'px-4 py-2 rounded-full border text-xs font-bold tracking-[0.14em] transition-all cursor-pointer',
                      isSelected
                        ? 'bg-[#14110E] text-[#FAF6EF] border-[#14110E] shadow-sm'
                        : 'bg-[#FAF6EF] text-[#3A3229] border-[#DFD2BA] hover:border-[#8B6914]'
                    )}
                  >
                    {m.year}
                  </button>
                );
              })}
            </div>

            {/* Featured Interactive Dispatch Spotlight Card */}
            {currentMilestone && (
              <div className="mb-14 rounded-2xl border border-[#D8C9AD] bg-[#FAF6EF] overflow-hidden shadow-[0_18px_45px_rgba(20,17,14,0.08)]">
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  {/* Left Visual Frame for Active Chapter */}
                  <div className="lg:col-span-5 relative min-h-[260px] sm:min-h-[320px] bg-[#E8DFCE]">
                    <Image
                      key={`${currentMilestone.year}-${activeMilestoneIdx}`}
                      src={JOURNEY_CHAPTER_IMAGES[activeMilestoneIdx % JOURNEY_CHAPTER_IMAGES.length]!}
                      alt={`${currentMilestone.year} — ${currentMilestone.title}`}
                      fill
                      sizes="(max-width: 1024px) 100vw, 40vw"
                      className="object-cover object-top"
                    />
                    <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14110E]/90 text-[#E6C770] text-[11px] font-bold tracking-[0.16em] uppercase">
                      {renderMilestoneIcon(activeMilestoneIdx)}
                      <span>{currentMilestone.year}</span>
                    </div>
                  </div>

                  {/* Right Editorial Dispatch Copy */}
                  <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#74590E]">
                          Chapter {String(activeMilestoneIdx + 1).padStart(2, '0')} of{' '}
                          {String(milestones.length).padStart(2, '0')}
                        </span>
                        <span className="font-cormorant text-3xl font-bold text-[#B39458]">
                          {currentMilestone.year}
                        </span>
                      </div>
                      <h3 className="font-cormorant text-3xl sm:text-4xl font-semibold text-[#14110E] leading-tight">
                        {currentMilestone.title}
                      </h3>
                      <p className="mt-4 text-[15.5px] sm:text-base text-[#2D251E] leading-relaxed font-medium max-w-xl">
                        {currentMilestone.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#DFD2BA] flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMilestoneIdx((prev) =>
                            prev === 0 ? milestones.length - 1 : prev - 1
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#B39458] bg-white text-xs font-bold uppercase tracking-[0.14em] text-[#14110E] hover:bg-[#F3E9D4] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Previous</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveMilestoneIdx((prev) => (prev + 1) % milestones.length)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14110E] text-[#FAF6EF] hover:bg-[#6B4D09] text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                      >
                        <span>Next Chapter</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Full Architectural Alternating Timeline (Grid-Aligned — Zero Line/Card Overlap) */}
            <div className="relative max-w-5xl mx-auto">
              {/* Mobile vertical rail */}
              <div
                aria-hidden="true"
                className="md:hidden absolute left-[17px] top-3 bottom-3 w-[1.5px] bg-[#C9A84C]/45"
              />
              {/* Desktop center spine */}
              <div
                aria-hidden="true"
                className="hidden md:block absolute left-1/2 top-4 bottom-4 w-[1.5px] -translate-x-1/2 bg-[#C9A84C]/45"
              />

              <div className="space-y-6 md:space-y-8">
                {milestones.map((milestone, index) => {
                  const isEven = index % 2 === 0;
                  const isActive = index === activeMilestoneIdx;

                  const cardMarkup = (
                    <button
                      type="button"
                      onClick={() => setActiveMilestoneIdx(index)}
                      className={cn(
                        'w-full text-left rounded-2xl p-6 border transition-all cursor-pointer about-scroll-reveal',
                        isActive
                          ? 'bg-[#FAF6EF] border-[#8B6914] ring-1 ring-[#8B6914] shadow-md'
                          : 'bg-[#FFFDF9] border-[#E3D7C1] hover:border-[#B39458] hover:shadow-sm'
                      )}
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#74590E]">
                          {renderMilestoneIcon(index)}
                          <span>Chapter {String(index + 1).padStart(2, '0')}</span>
                        </span>
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F2E6C8] text-[#5C4004]">
                          {milestone.year}
                        </span>
                      </div>
                      <h4 className="font-cormorant text-2xl font-semibold text-[#14110E]">
                        {milestone.title}
                      </h4>
                      <p className="mt-1.5 text-[13.5px] font-medium text-[#3A3229] leading-relaxed">
                        {milestone.description}
                      </p>
                    </button>
                  );

                  return (
                    <div
                      key={`${milestone.year}-${index}`}
                      className="grid grid-cols-[36px_1fr] md:grid-cols-[1fr_56px_1fr] items-center gap-4 md:gap-0"
                    >
                      {/* Desktop Left Column */}
                      <div className="hidden md:block md:pr-6">
                        {isEven ? cardMarkup : null}
                      </div>

                      {/* Center Node Marker */}
                      <div className="flex justify-center">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'relative z-10 w-5 h-5 rounded-full border-[3px] flex items-center justify-center transition-colors',
                            isActive
                              ? 'bg-[#14110E] border-[#C9A84C] scale-110'
                              : 'bg-[#FAF6EF] border-[#B8922E]'
                          )}
                        />
                      </div>

                      {/* Mobile Full Column + Desktop Right Column */}
                      <div className="md:pl-6">
                        <div className="md:hidden">{cardMarkup}</div>
                        <div className="hidden md:block">{!isEven ? cardMarkup : null}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          5. FOUNDER & CREATIVE DIRECTION — EXCLUSIVELY VIDHYA (NO FAKE TEAM STOCK)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="team" className="py-16 sm:py-20 bg-[#F6EFE2] border-b border-[#E3D7C1]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="rounded-3xl bg-[#FFFDF8] border border-[#DFD2BA] p-7 sm:p-10 lg:p-12 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Vidhya Portrait Exclusively */}
            <div className="lg:col-span-4 flex flex-col items-center text-center">
              <div className="relative w-52 h-52 sm:w-60 sm:h-60 rounded-full overflow-hidden border-[3px] border-[#C9A84C] shadow-md bg-[#F2E6C8]">
                <Image
                  src={vidhyaLeader.image}
                  alt={vidhyaLeader.name}
                  fill
                  sizes="240px"
                  className="object-cover object-top"
                />
              </div>
              <span className="mt-5 inline-block px-3.5 py-1 rounded-full bg-[#F2E6C8] text-[#6B4D09] text-[10.5px] font-bold uppercase tracking-[0.2em]">
                {team?.badge || 'FOUNDER & CREATIVE DIRECTION'}
              </span>
              <h2 className="font-cormorant text-3xl font-semibold text-[#14110E] mt-2">
                {vidhyaLeader.name}
              </h2>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#74590E] mt-1">
                {vidhyaLeader.role}
              </p>
              <p className="mt-3 text-xs sm:text-[13px] font-medium text-[#3A3229] leading-relaxed max-w-xs">
                {vidhyaLeader.bio}
              </p>
            </div>

            {/* Atelier Craft Architecture Pillars */}
            <div className="lg:col-span-8 space-y-6 lg:border-l lg:border-[#E3D7C1] lg:pl-10">
              <div>
                <h3 className="font-cormorant text-3xl sm:text-4xl font-semibold text-[#14110E] leading-tight">
                  {team?.title || 'The Vision Behind Angelika'}
                </h3>
                <p className="mt-2 text-sm font-medium text-[#473D32] leading-relaxed">
                  {team?.description ||
                    'Rather than outsourcing styling to algorithms or intermediaries, Vidhya personally steers every collection drop, weaver relationship, and private fitting.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    step: '01',
                    title: 'Direct Loom Curation',
                    desc: 'Hand-picked raw mulberry silk, Chanderi tissue, and modal fabrics sourced directly from master weaving families.',
                  },
                  {
                    step: '02',
                    title: 'Couture Pattern & Fit',
                    desc: 'Thoughtful seam allowances, breathable linings, and tailored blouse/kurta proportions designed for real celebrations.',
                  },
                  {
                    step: '03',
                    title: 'Private WhatsApp Styling',
                    desc: 'Direct guidance from Vidhya on drape pairing, bridal trousseau curation, and custom sizing before dispatch.',
                  },
                ].map((pillar) => (
                  <div
                    key={pillar.step}
                    className="rounded-xl border border-[#E5D9C3] bg-[#FAF6EF] p-5 space-y-2"
                  >
                    <span className="text-[11px] font-bold tracking-[0.2em] text-[#74590E]">
                      {pillar.step}
                    </span>
                    <h4 className="font-cormorant text-xl font-semibold text-[#14110E]">
                      {pillar.title}
                    </h4>
                    <p className="text-xs font-medium text-[#3A3229] leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          6. ARTISAN LOOM SPOTLIGHT — HANDS THAT CREATE MAGIC
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="craft" className="py-16 sm:py-22 bg-[#14110E] text-[#FAF6EF]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 relative aspect-[4/3] rounded-2xl overflow-hidden border border-[#C9A84C]/30 shadow-2xl">
              <Image
                src={artisanSpotlight?.image || '/images/artisan-workshop.jpg'}
                alt={artisanSpotlight?.title || 'Master weaver crafting Banarasi silk at loom'}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>

            <div className="lg:col-span-6 space-y-6">
              <div>
                <span className="inline-block px-3.5 py-1 rounded-full bg-[#C9A84C]/20 border border-[#C9A84C]/40 text-[#E6C770] text-[11px] font-bold uppercase tracking-[0.2em]">
                  {artisanSpotlight?.badge || 'ARTISAN STORIES'}
                </span>
                <h2 className="font-cormorant text-3xl sm:text-4xl md:text-5xl font-semibold text-[#FAF6EF] mt-3 leading-tight">
                  {artisanSpotlight?.title || 'Hands That Create Magic'}
                </h2>
              </div>

              <div className="space-y-4 text-[15px] text-[#DED5C7] leading-relaxed font-medium">
                {(artisanSpotlight?.paragraphs || []).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {['Varanasi · Katan Zari', 'Chanderi · Handloom Tissue', 'Jaipur · Natural Dabu'].map(
                  (cluster) => (
                    <span
                      key={cluster}
                      className="px-3 py-1 rounded-full border border-[#C9A84C]/35 bg-[#1F1A15] text-[11px] font-bold uppercase tracking-[0.12em] text-[#E6C770]"
                    >
                      {cluster}
                    </span>
                  )
                )}
              </div>

              <div className="pt-2">
                <Link
                  href={craftCtaHref}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#C9A84C] hover:bg-[#E0BE63] text-[#14110E] text-xs font-bold uppercase tracking-[0.18em] transition-colors"
                >
                  <span>{craftCtaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          7. BOTTOM ATELIER INVITATION CTA
         ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-16 sm:py-20 bg-[#FAF6EF]">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center space-y-6">
          <h2 className="font-cormorant text-3xl sm:text-4xl md:text-5xl font-semibold text-[#14110E] leading-tight">
            {bottomCta?.title || 'Ready to Find Your Perfect Piece?'}
          </h2>
          <p className="text-[15.5px] font-medium text-[#3A3229] max-w-xl mx-auto leading-relaxed">
            {bottomCta?.description}
          </p>
          <div className="flex flex-wrap justify-center gap-3.5 pt-2">
            {bottomCta?.primaryCtaText && (
              <Link
                href={bottomCta.primaryCtaLink || '/shop'}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#14110E] text-[#FAF6EF] hover:bg-[#6B4D09] text-xs font-bold uppercase tracking-[0.18em] transition-colors"
              >
                <span>{bottomCta.primaryCtaText}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
            {bottomCta?.secondaryCtaText && (
              <Link
                href={bottomCta.secondaryCtaLink || '/size-finder'}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-[#8E7035] bg-[#FFFDF8] text-[#14110E] hover:bg-[#F3E9D4] text-xs font-bold uppercase tracking-[0.18em] transition-colors"
              >
                <span>{bottomCta.secondaryCtaText}</span>
              </Link>
            )}
            {bottomCta?.whatsappText && (
              <a
                href={bottomWaHref}
                target={bottomWaHref.startsWith('http') ? '_blank' : undefined}
                rel={bottomWaHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#1C7C47] hover:bg-[#156237] text-white text-xs font-bold uppercase tracking-[0.18em] transition-colors"
              >
                <WhatsAppGlyph className="w-4 h-4" />
                <span>{bottomCta.whatsappText}</span>
              </a>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
