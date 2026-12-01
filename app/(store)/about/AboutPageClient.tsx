'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { AboutPageContent, AboutValueItem } from '@/lib/actions/site-content-types';

function resolveHeroImage(rawSrc?: string): string {
  const clean = (rawSrc || '').trim();
  if (!clean || clean.includes('about-hero.jpg')) {
    return '/images/hero-banner-luxury.jpg';
  }
  return clean;
}

function resolveVidhyaPortrait(rawSrc?: string): string {
  const clean = (rawSrc || '').trim();
  if (
    !clean ||
    clean.includes('vidhya-founder') ||
    clean.includes('avani') ||
    clean.includes('team-priya') ||
    clean.includes('team-meera') ||
    clean.includes('team-arjun') ||
    clean.includes('categories/sarees')
  ) {
    return '/images/vidhya-story.jpg';
  }
  return clean;
}

export default function AboutPageClient({
  content,
}: {
  content: AboutPageContent;
}) {
  const { hero, founderNote, values, journey, artisanSpotlight, bottomCta } = content;
  const trackRef = useRef<HTMLDivElement>(null);
  const milestones = journey?.milestones || [];
  const [activeYearIdx, setActiveYearIdx] = useState(0);

  const heroImageSrc = resolveHeroImage(hero?.backgroundImage);
  const vidhyaPortraitSrc = resolveVidhyaPortrait(founderNote?.image);

  const heroTitle = hero?.title || 'Crafted with Intention, Worn with Pride';
  const highlight1 = hero?.titleHighlight1 || 'Intention';
  const highlight2 = hero?.titleHighlight2 || 'Pride';

  const renderEditorialHeadline = (title: string, h1?: string, h2?: string) => {
    if (!h1 && !h2) return title;
    return (
      <span>
        {title.split(new RegExp(`(${h1 || '___'}|${h2 || '___'})`, 'gi')).map((part, idx) => {
          const isHighlight =
            (h1 && part.toLowerCase() === h1.toLowerCase()) ||
            (h2 && part.toLowerCase() === h2.toLowerCase());
          if (isHighlight) {
            return (
              <em key={idx} className="font-normal italic text-[#8A6512]">
                {part}
              </em>
            );
          }
          return part;
        })}
      </span>
    );
  };

  const founderWaHref =
    founderNote?.ctaLink && !founderNote.ctaLink.includes('91XXXXXXXXXX')
      ? founderNote.ctaLink
      : 'https://wa.me/919704644780?text=Hi%20Vidhya';

  const bottomWaHref =
    bottomCta?.whatsappLink && !bottomCta.whatsappLink.includes('91XXXXXXXXXX')
      ? bottomCta.whatsappLink
      : 'https://wa.me/919704644780?text=Hi%20Vidhya,%20I%20need%20styling%20help';

  const scrollChronicleTo = (index: number) => {
    setActiveYearIdx(index);
    const track = trackRef.current;
    if (!track) return;
    const card = track.children[index] as HTMLElement | undefined;
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  };

  const stepChronicle = (direction: -1 | 1) => {
    if (milestones.length === 0) return;
    const next = Math.max(0, Math.min(milestones.length - 1, activeYearIdx + direction));
    scrollChronicleTo(next);
  };

  // Keep founder story crisp and unhurried (first 3 paragraphs max for effortless reading)
  const storyParagraphs = (founderNote?.storyParagraphs || []).slice(0, 3);
  const artisanParagraphs = (artisanSpotlight?.paragraphs || []).slice(0, 2);

  return (
    <article className="bg-[#F7F3EC] text-[#14110E] selection:bg-[#E6D4A8] selection:text-[#14110E]">
      {/* ═══════════════════════════════════════════════════════════════════════
          MOVEMENT I — STATIC FULL-BLEED EDITORIAL OPENING (Razor-Sharp, Zero Blur)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        id="story"
        className="relative grid grid-cols-1 lg:grid-cols-12 min-h-[78vh] lg:min-h-[84vh] border-b border-[#DDD1BC]"
      >
        {/* Left Alabaster Editorial Folio */}
        <div className="lg:col-span-5 flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-16 py-12 lg:py-16 bg-[#F7F3EC]">
          <div className="flex items-center justify-between gap-4 border-b border-[#DDD1BC] pb-4 text-[10.5px] font-bold uppercase tracking-[0.26em] text-[#6E5110]">
            <span>{hero?.badge || 'THE HOUSE OF ANGELIKA'}</span>
            <span>EST. 2019</span>
          </div>

          <div className="py-10 lg:py-12 space-y-6">
            <h1 className="font-cormorant text-[44px] sm:text-[56px] xl:text-[66px] font-medium text-[#14110E] leading-[0.98] tracking-[-0.02em]">
              {renderEditorialHeadline(heroTitle, highlight1, highlight2)}
            </h1>

            <p className="text-[15px] sm:text-[15.5px] text-[#352E26] leading-[1.7] max-w-md font-medium">
              {hero?.description}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-x-8 gap-y-3">
              <Link
                href={hero?.primaryCtaLink || '/shop'}
                className="group inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[#14110E] pb-1.5 border-b border-[#14110E] hover:text-[#74590E] hover:border-[#74590E] transition-colors"
              >
                <span>{hero?.primaryCtaText || 'Explore Collection'}</span>
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href={hero?.secondaryCtaLink || '/vidhyas-picks'}
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#6E5110] pb-1.5 border-b border-transparent hover:border-[#6E5110] transition-colors"
              >
                <span>{hero?.secondaryCtaText || "Vidhya's Picks"}</span>
              </Link>
            </div>
          </div>

          {/* Subtle Architectural Footnote */}
          <div className="flex items-center justify-between gap-6 border-t border-[#DDD1BC] pt-4 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#564B3E]">
            <span>40+ Master Looms</span>
            <span>100% Pure Handloom</span>
            <span className="hidden sm:inline">Bengaluru</span>
          </div>
        </div>

        {/* Right Full-Bleed Unblurred Hero Photograph */}
        <div className="lg:col-span-7 relative min-h-[420px] sm:min-h-[520px] lg:min-h-full overflow-hidden bg-[#E5DBC9]">
          <Image
            src={heroImageSrc}
            alt={heroTitle}
            fill
            priority
            quality={95}
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="about-hero-drift object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#12100E]/60 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between text-[#FAF6EF]">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] border-l-2 border-[#C9A84C] pl-3">
              Handloom Katan &amp; Pure Zari Couture
            </p>
            <a
              href="#founder"
              className="hidden sm:inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#E9CF84] hover:text-white transition-colors"
            >
              <span>Read the Monograph</span>
              <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          MOVEMENT II — VIDHYA & THE HOUSE (Sticky Portrait + Letter + 4 Tenets)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="founder" className="bg-[#FFFDF9] border-b border-[#E5DAC7]">
        <div className="max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            {/* Sticky Single Authentic Vidhya Portrait */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F1E9DC] border border-[#E2D6C1]">
                <Image
                  src={vidhyaPortraitSrc}
                  alt={founderNote?.quoteAuthor || 'Vidhya R., Founder & Creative Director'}
                  fill
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  className="object-cover object-top"
                />
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex items-baseline justify-between gap-4 border-b border-[#E5DAC7] pb-2.5">
                  <span className="font-cormorant text-2xl font-semibold text-[#14110E]">
                    Vidhya R.
                  </span>
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#74590E]">
                    Founder &amp; Creative Director
                  </span>
                </div>

                <blockquote className="font-cormorant italic text-[22px] leading-snug text-[#2A231B]">
                  {founderNote?.quotePart1} {founderNote?.quotePart2} {founderNote?.quotePart3}
                </blockquote>

                <div className="pt-1 flex flex-wrap items-center gap-6">
                  <a
                    href={founderWaHref}
                    target={founderWaHref.startsWith('http') ? '_blank' : undefined}
                    rel={founderWaHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#14110E] border-b border-[#14110E] pb-0.5 hover:text-[#74590E] hover:border-[#74590E] transition-colors"
                  >
                    <span>{founderNote?.ctaText || 'Chat with Vidhya'}</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                  <Link
                    href="/about/vidhya"
                    className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#6E5110] hover:text-[#14110E] transition-colors"
                  >
                    Craft Philosophy →
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Continuous Editorial Narrative + Woven Tenets */}
            <div className="lg:col-span-7 space-y-12">
              <div className="space-y-5 about-scroll-reveal">
                <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#74590E]">
                  I. {founderNote?.badge || 'A Note from Vidhya'}
                </p>
                <h2 className="font-cormorant text-4xl sm:text-5xl font-medium text-[#14110E] leading-[1.06]">
                  {founderNote?.title || 'Why Angelika Exists'}
                </h2>

                <div className="space-y-4 text-[15.5px] sm:text-base text-[#2E2720] leading-[1.8] font-medium">
                  {storyParagraphs.map((paragraph, idx) => (
                    <p
                      key={idx}
                      className={
                        idx === 0
                          ? 'first-letter:float-left first-letter:font-cormorant first-letter:text-5xl first-letter:leading-[0.82] first-letter:mr-2.5 first-letter:mt-1 first-letter:text-[#74590E]'
                          : undefined
                      }
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              </div>

              {/* Four Tenets Woven Cleanly Inline (Zero Generic Icon Cards) */}
              <div id="values" className="pt-8 border-t border-[#E2D6C1] space-y-6 about-scroll-reveal">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#74590E]">
                    {values?.badge || 'OUR ETHOS'}
                  </p>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6A5D4D]">
                    {values?.title || 'What We Stand For'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-7">
                  {(values?.items || []).map((value: AboutValueItem, idx: number) => (
                    <div
                      key={value.title || idx}
                      className="border-t border-[#EAE0CE] pt-4 space-y-1.5"
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-cormorant italic text-lg font-semibold text-[#8A6512]">
                          0{idx + 1}
                        </span>
                        <h3 className="font-cormorant text-2xl font-semibold text-[#14110E]">
                          {value.title}
                        </h3>
                      </div>
                      <p className="text-[13.5px] font-medium text-[#443B31] leading-relaxed">
                        {value.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          MOVEMENT III — THE CHRONICLE (2019 → 2026) — COMPACT HORIZONTAL THREAD
         ═══════════════════════════════════════════════════════════════════════ */}
      {milestones.length > 0 && (
        <section id="journey" className="bg-[#12100E] text-[#FAF6EF] py-16 lg:py-20 overflow-hidden">
          <div className="max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14">
            {/* Header + Year Rail + Controls */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#C9A84C]/25">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#D8B454]">
                  II. {journey?.badge || 'THE CHRONICLE'} · {milestones[0]?.year} —{' '}
                  {milestones[milestones.length - 1]?.year}
                </p>
                <h2 className="font-cormorant text-4xl sm:text-5xl font-medium text-[#FAF6EF] mt-2 leading-tight">
                  {journey?.title || 'Milestones Along the Way'}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepChronicle(-1)}
                  disabled={activeYearIdx === 0}
                  aria-label="Previous chapter"
                  className="w-10 h-10 rounded-full border border-[#C9A84C]/40 flex items-center justify-center text-[#E6C770] hover:bg-[#C9A84C] hover:text-[#12100E] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => stepChronicle(1)}
                  disabled={activeYearIdx === milestones.length - 1}
                  aria-label="Next chapter"
                  className="w-10 h-10 rounded-full border border-[#C9A84C]/40 flex items-center justify-center text-[#E6C770] hover:bg-[#C9A84C] hover:text-[#12100E] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Interactive Year Index Jump Links */}
            <div className="flex items-center gap-5 overflow-x-auto about-chronicle-track py-5 border-b border-[#FFFFFF]/10">
              {milestones.map((m, idx) => {
                const isSelected = idx === activeYearIdx;
                return (
                  <button
                    key={`${m.year}-${idx}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => scrollChronicleTo(idx)}
                    className={cn(
                      'shrink-0 text-xs font-bold tracking-[0.18em] uppercase pb-1 border-b-2 transition-colors cursor-pointer',
                      isSelected
                        ? 'text-[#E6C770] border-[#E6C770]'
                        : 'text-[#9F9588] border-transparent hover:text-[#FAF6EF]'
                    )}
                  >
                    {m.year}
                  </button>
                );
              })}
            </div>

            {/* Horizontal Woven Gold Thread Chronicle (Zero vertical scroll fatigue!) */}
            <div
              ref={trackRef}
              className="about-chronicle-track flex gap-6 sm:gap-8 overflow-x-auto snap-x snap-mandatory pt-10 pb-2"
            >
              {milestones.map((milestone, idx) => {
                const isActive = idx === activeYearIdx;
                return (
                  <div
                    key={`${milestone.year}-${idx}`}
                    onClick={() => setActiveYearIdx(idx)}
                    className="snap-start shrink-0 w-[285px] sm:w-[330px] group cursor-pointer"
                  >
                    {/* Woven Zari Thread & Node */}
                    <div className="relative flex items-center mb-6">
                      <span
                        className={cn(
                          'w-2.5 h-2.5 rounded-full transition-transform duration-200',
                          isActive
                            ? 'bg-[#E6C770] scale-125 ring-4 ring-[#E6C770]/20'
                            : 'bg-[#7A6842] group-hover:bg-[#E6C770]'
                        )}
                      />
                      <span
                        aria-hidden="true"
                        className="ml-3 flex-1 h-px bg-gradient-to-r from-[#C9A84C]/55 to-[#C9A84C]/10"
                      />
                      <span className="ml-3 text-[10.5px] font-bold tracking-[0.2em] text-[#8E8170]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>

                    <p
                      className={cn(
                        'font-cormorant text-4xl font-medium leading-none transition-colors',
                        isActive ? 'text-[#E6C770]' : 'text-[#C2B7A6] group-hover:text-[#FAF6EF]'
                      )}
                    >
                      {milestone.year}
                    </p>
                    <h3 className="font-cormorant text-2xl font-medium text-[#FAF6EF] mt-3">
                      {milestone.title}
                    </h3>
                    <p className="mt-2.5 text-[13.5px] text-[#BFB6A8] leading-relaxed font-normal">
                      {milestone.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MOVEMENT IV — THE LOOM & CLOSING INVITATION (Merged Craft + CTA)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="craft" className="bg-[#F7F3EC] py-16 lg:py-24">
        <div className="max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Crisp Master Handloom Photograph + Regional Craft Index */}
            <div className="lg:col-span-6 space-y-4 about-scroll-reveal">
              <div className="relative aspect-[4/3] w-full overflow-hidden border border-[#DDD1BC] bg-[#E5DBC9]">
                <Image
                  src={artisanSpotlight?.image || '/images/artisan-workshop.jpg'}
                  alt={artisanSpotlight?.title || 'Master Banarasi weaver at wooden handloom'}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#5B4D3E]">
                <div className="border-t border-[#C9B898] pt-2">Varanasi · Katan</div>
                <div className="border-t border-[#C9B898] pt-2">Chanderi · Silk</div>
                <div className="border-t border-[#C9B898] pt-2">Jaipur · Hand-Block</div>
              </div>
            </div>

            {/* Craft Narrative Flowing Directly Into The Atelier Invitation */}
            <div className="lg:col-span-6 space-y-6 about-scroll-reveal">
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#74590E]">
                III. {artisanSpotlight?.badge || 'THE LOOM'}
              </p>
              <h2 className="font-cormorant text-4xl sm:text-5xl font-medium text-[#14110E] leading-[1.06]">
                {artisanSpotlight?.title || 'Hands That Create Magic'}
              </h2>

              <div className="space-y-4 text-[15px] sm:text-[15.5px] text-[#352E26] leading-[1.78] font-medium">
                {artisanParagraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              {/* Seamless Closing Atelier Invitation */}
              <div className="pt-6 border-t border-[#DDD1BC] space-y-5">
                <p className="font-cormorant italic text-2xl sm:text-[26px] text-[#14110E] leading-snug">
                  {bottomCta?.title || 'Ready to Find Your Perfect Piece?'}
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    href={bottomCta?.primaryCtaLink || '/shop'}
                    className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#14110E] text-[#FAF6EF] hover:bg-[#6B4D09] text-xs font-bold uppercase tracking-[0.2em] transition-colors"
                  >
                    <span>{bottomCta?.primaryCtaText || 'Shop Collection'}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>

                  <Link
                    href={bottomCta?.secondaryCtaLink || '/size-finder'}
                    className="inline-flex items-center px-6 py-3.5 border border-[#8E7035] text-[#14110E] hover:bg-[#EDE4D3] text-xs font-bold uppercase tracking-[0.2em] transition-colors"
                  >
                    <span>{bottomCta?.secondaryCtaText || 'Find My Size'}</span>
                  </Link>

                  <a
                    href={bottomWaHref}
                    target={bottomWaHref.startsWith('http') ? '_blank' : undefined}
                    rel={bottomWaHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#6E5110] border-b border-[#6E5110] pb-1 hover:text-[#14110E] hover:border-[#14110E] transition-colors"
                  >
                    <span>{bottomCta?.whatsappText || 'Chat with Vidhya'}</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}
