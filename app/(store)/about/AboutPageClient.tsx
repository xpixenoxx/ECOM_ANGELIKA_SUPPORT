'use client';

import React, { useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import type { AboutPageContent, AboutValueItem } from '@/lib/actions/site-content-types';

const EASE_COUTURE: [number, number, number, number] = [0.22, 1, 0.36, 1];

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

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function AboutPageClient({
  content,
}: {
  content: AboutPageContent & { _founderName?: string; _founderRole?: string };
}) {
  const { hero, founderNote, values } = content;
  const prefersReducedMotion = useReducedMotion();
  const heroSectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });

  const heroImageY = useTransform(heroScrollProgress, [0, 1], ['0%', '10%']);
  const heroImageScale = useTransform(heroScrollProgress, [0, 1], [1, 1.07]);
  const heroTextOpacity = useTransform(heroScrollProgress, [0, 0.85], [1, 0.35]);

  const heroImageSrc = resolveHeroImage(hero?.backgroundImage);
  const isCustomHeroUpload =
    heroImageSrc.startsWith('http://') ||
    heroImageSrc.startsWith('https://') ||
    heroImageSrc.includes('/images/uploads/');
  const vidhyaPortraitSrc = resolveVidhyaPortrait(founderNote?.image);

  const parsedAuthorParts = (founderNote?.quoteAuthor || '')
    .replace(/^[—–-]\s*/, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const founderDisplayName =
    founderNote?.founderName !== undefined
      ? founderNote.founderName
      : content._founderName !== undefined
      ? content._founderName
      : parsedAuthorParts[0] || 'Vidhya';

  const founderDisplayRole =
    founderNote?.founderRole !== undefined
      ? founderNote.founderRole
      : content._founderRole !== undefined
      ? content._founderRole
      : parsedAuthorParts[1] || 'Founder & Creative Director';

  const heroBadge = hero?.badge !== undefined ? hero.badge : 'THE HOUSE OF ANGELIKA';
  const heroEstablished =
    hero?.establishedText !== undefined ? hero.establishedText : 'EST. 2019';
  const heroTitle =
    hero?.title !== undefined ? hero.title : 'Crafted with Intention, Worn with Pride';
  const highlight1 = hero?.titleHighlight1?.trim() || '';
  const highlight2 = hero?.titleHighlight2?.trim() || '';

  const heroHighlights = Array.isArray(hero?.highlights)
    ? hero.highlights.map((h) => h.trim()).filter(Boolean)
    : ['40+ Master Looms', '100% Pure Handloom', 'Bengaluru'];

  const heroPrimaryCtaText =
    hero?.primaryCtaText !== undefined ? hero.primaryCtaText : 'Explore Collection';
  const heroPrimaryCtaLink = hero?.primaryCtaLink || '/shop';
  const heroSecondaryCtaText =
    hero?.secondaryCtaText !== undefined ? hero.secondaryCtaText : "Vidhya's Picks";
  const heroSecondaryCtaLink = hero?.secondaryCtaLink || '/vidhyas-picks';

  const heroImageCaption =
    hero?.imageCaption !== undefined
      ? hero.imageCaption
      : 'Handloom Katan & Pure Zari Couture';
  const heroAnchorText =
    hero?.scrollText !== undefined ? hero.scrollText : 'The Founder';

  const renderEditorialHeadline = (title: string, h1?: string, h2?: string) => {
    const terms = [h1, h2].filter((t): t is string => Boolean(t && t.trim()));
    if (terms.length === 0) return title;
    const regex = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
    return (
      <span>
        {title.split(regex).map((part, idx) => {
          const isHighlight = terms.some(
            (term) => part.toLowerCase() === term.toLowerCase()
          );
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

  const founderQuoteText = (
    founderNote?.quote !== undefined
      ? founderNote.quote
      : [founderNote?.quotePart1, founderNote?.quotePart2, founderNote?.quotePart3]
          .filter(Boolean)
          .join(' ')
  ).trim();

  const founderPrimaryCtaText =
    founderNote?.ctaText !== undefined ? founderNote.ctaText : 'Chat with Vidhya';
  const founderWaHref =
    founderNote?.ctaLink && !founderNote.ctaLink.includes('91XXXXXXXXXX')
      ? founderNote.ctaLink
      : 'https://wa.me/919704644780?text=Hi%20Vidhya';

  const founderSecondaryCtaText =
    founderNote?.secondaryCtaText !== undefined
      ? founderNote.secondaryCtaText
      : 'Shop Collection';
  const founderSecondaryCtaLink = founderNote?.secondaryCtaLink || '/shop';

  const founderBadge =
    founderNote?.badge !== undefined ? founderNote.badge : 'A Note from Vidhya';
  const founderTitle =
    founderNote?.title !== undefined ? founderNote.title : 'Why Angelika Exists';

  const storyParagraphs = (founderNote?.storyParagraphs || []).filter(
    (p) => typeof p === 'string' && p.trim().length > 0
  );
  const ethosItems: AboutValueItem[] = (values?.items || []).filter(
    (item) => (item?.title || '').trim().length > 0 || (item?.description || '').trim().length > 0
  );
  const ethosBadge = values?.badge !== undefined ? values.badge : 'OUR ETHOS';
  const ethosTitle = values?.title !== undefined ? values.title : 'What We Stand For';

  return (
    <article className="bg-[#F7F3EC] text-[#14110E] selection:bg-[#E6D4A8] selection:text-[#14110E] overflow-x-clip">
      {/* ═══════════════════════════════════════════════════════════════════════
          MOVEMENT I — FULL-BLEED CHOREOGRAPHED EDITORIAL OPENING
         ═══════════════════════════════════════════════════════════════════════ */}
      <section
        ref={heroSectionRef}
        id="story"
        className="relative grid grid-cols-1 lg:grid-cols-12 min-h-[82vh] lg:min-h-[88vh] border-b border-[#DDD1BC]"
      >
        {/* Left Alabaster Editorial Folio */}
        <motion.div
          style={prefersReducedMotion ? undefined : { opacity: heroTextOpacity }}
          className="lg:col-span-5 flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-16 py-12 lg:py-16 bg-[#F7F3EC]"
        >
          {(heroBadge || heroEstablished) && (
            <div>
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: EASE_COUTURE }}
                className="flex items-center justify-between gap-4 pb-4 text-[10.5px] font-bold uppercase tracking-[0.26em] text-[#6E5110]"
              >
                <span>{heroBadge}</span>
                {heroEstablished && <span>{heroEstablished}</span>}
              </motion.div>
              <motion.div
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.95, ease: EASE_COUTURE, delay: 0.1 }}
                style={{ originX: 0 }}
                className="h-px w-full bg-[#D5C6AB]"
              />
            </div>
          )}

          <div className="py-12 lg:py-14 space-y-7">
            {heroTitle && (
              <div className="overflow-hidden">
                <motion.h1
                  initial={prefersReducedMotion ? false : { y: '100%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  transition={{ duration: 0.95, ease: EASE_COUTURE, delay: 0.14 }}
                  className="font-cormorant text-[46px] sm:text-[58px] xl:text-[68px] font-medium text-[#14110E] leading-[0.98] tracking-[-0.02em]"
                >
                  {renderEditorialHeadline(heroTitle, highlight1, highlight2)}
                </motion.h1>
              </div>
            )}

            {hero?.description && (
              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.85, ease: EASE_COUTURE, delay: 0.3 }}
                className="text-[15px] sm:text-[15.5px] text-[#352E26] leading-[1.75] max-w-md font-medium"
              >
                {hero.description}
              </motion.p>
            )}

            {(heroPrimaryCtaText.trim() || heroSecondaryCtaText.trim()) && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: EASE_COUTURE, delay: 0.44 }}
                className="pt-2 flex flex-wrap items-center gap-x-9 gap-y-4"
              >
                {heroPrimaryCtaText.trim() && (
                  <Link
                    href={heroPrimaryCtaLink}
                    className="group relative inline-block text-xs font-bold uppercase tracking-[0.22em] text-[#14110E] pb-2 transition-colors duration-300 hover:text-[#74590E]"
                  >
                    <span>{heroPrimaryCtaText}</span>
                    <span className="absolute left-0 bottom-0 h-px w-full bg-[#14110E] transition-colors duration-300 group-hover:bg-[#74590E]" />
                    <span className="absolute left-0 bottom-0 h-[1.5px] w-full origin-left scale-x-0 bg-[#8A6512] transition-transform duration-500 ease-out group-hover:scale-x-100" />
                  </Link>
                )}

                {heroSecondaryCtaText.trim() && (
                  <Link
                    href={heroSecondaryCtaLink}
                    className="group relative inline-block text-xs font-bold uppercase tracking-[0.22em] text-[#6E5110] pb-2 transition-colors duration-300 hover:text-[#14110E]"
                  >
                    <span>{heroSecondaryCtaText}</span>
                    <span className="absolute left-0 bottom-0 h-px w-full origin-left scale-x-0 bg-[#14110E] transition-transform duration-500 ease-out group-hover:scale-x-100" />
                  </Link>
                )}
              </motion.div>
            )}
          </div>

          {heroHighlights.length > 0 && (
            <div>
              <motion.div
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.95, ease: EASE_COUTURE, delay: 0.48 }}
                style={{ originX: 0 }}
                className="h-px w-full bg-[#D5C6AB] mb-4"
              />
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.85, ease: EASE_COUTURE, delay: 0.56 }}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[10.5px] font-bold tracking-[0.18em] uppercase text-[#564B3E]"
              >
                {heroHighlights.map((highlight, idx) => (
                  <span key={`${highlight}-${idx}`}>{highlight}</span>
                ))}
              </motion.div>
            </div>
          )}
        </motion.div>

        {/* Right Full-Bleed Silk-Curtain Unveil Photograph */}
        <div className="lg:col-span-7 relative min-h-[440px] sm:min-h-[540px] lg:min-h-full overflow-hidden bg-[#EFE7D9] flex items-center justify-center">
          <motion.div
            initial={
              prefersReducedMotion
                ? false
                : { clipPath: 'inset(0 0 100% 0)', scale: 1.09 }
            }
            animate={{ clipPath: 'inset(0 0 0% 0)', scale: 1 }}
            transition={{ duration: 1.25, ease: EASE_COUTURE, delay: 0.08 }}
            className={isCustomHeroUpload ? 'w-full h-full flex items-center justify-center p-4 sm:p-6' : 'absolute inset-0'}
          >
            {isCustomHeroUpload ? (
              <img
                src={heroImageSrc}
                alt={heroTitle}
                className="w-full h-auto max-h-[82vh] object-contain block mx-auto"
              />
            ) : (
              <motion.div
                style={
                  prefersReducedMotion
                    ? undefined
                    : { y: heroImageY, scale: heroImageScale }
                }
                className="relative w-full h-full will-change-transform"
              >
                <Image
                  src={heroImageSrc}
                  alt={heroTitle}
                  fill
                  priority
                  quality={95}
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover object-center"
                />
              </motion.div>
            )}
          </motion.div>

          {(heroImageCaption.trim() || heroAnchorText.trim()) && (
            <>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#12100E]/60 to-transparent" />
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, ease: EASE_COUTURE, delay: 0.65 }}
                className="absolute bottom-6 left-6 right-6 flex items-center justify-between text-[#FAF6EF]"
              >
                {heroImageCaption.trim() ? (
                  <p className="text-[11px] font-bold uppercase tracking-[0.22em] border-l-2 border-[#C9A84C] pl-3">
                    {heroImageCaption}
                  </p>
                ) : (
                  <span />
                )}
                {heroAnchorText.trim() && (
                  <a
                    href="#founder"
                    className="hidden sm:inline-block text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#E9CF84] hover:text-white transition-colors duration-300"
                  >
                    {heroAnchorText}
                  </a>
                )}
              </motion.div>
            </>
          )}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          MOVEMENT II — VIDHYA & THE HOUSE (Sticky Portrait + Letter + Ethos)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="founder" className="bg-[#FFFDF9]">
        <div className="max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            {/* Sticky Single Authentic Vidhya Portrait (Exact 481x602 Frame) */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
              <motion.div
                initial={
                  prefersReducedMotion
                    ? false
                    : { clipPath: 'inset(14% 0 0 0)', opacity: 0.3 }
                }
                whileInView={{ clipPath: 'inset(0% 0 0 0)', opacity: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 1.05, ease: EASE_COUTURE }}
                className="relative w-full max-w-[481px] aspect-[481/602] overflow-hidden bg-[#F1E9DC] border border-[#E2D6C1] group"
              >
                <img
                  src={vidhyaPortraitSrc}
                  alt={founderNote?.quoteAuthor || `${founderDisplayName}, ${founderDisplayRole}`}
                  width={481}
                  height={602}
                  className="w-full h-full object-cover object-center block transition-transform duration-1000 ease-out group-hover:scale-[1.02]"
                />
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.85, ease: EASE_COUTURE, delay: 0.12 }}
                className="space-y-4 pt-1"
              >
                {(founderDisplayName.trim() || founderDisplayRole.trim()) && (
                  <div className="flex items-baseline justify-between gap-4 border-b border-[#E5DAC7] pb-3">
                    <span className="font-cormorant text-2xl font-semibold text-[#14110E]">
                      {founderDisplayName}
                    </span>
                    {founderDisplayRole.trim() && (
                      <span className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#74590E]">
                        {founderDisplayRole}
                      </span>
                    )}
                  </div>
                )}

                {founderQuoteText && (
                  <blockquote className="font-cormorant italic text-[22px] leading-snug text-[#2A231B]">
                    {founderQuoteText}
                  </blockquote>
                )}

                {(founderPrimaryCtaText.trim() || founderSecondaryCtaText.trim()) && (
                  <div className="pt-2 flex flex-wrap items-center gap-x-7 gap-y-3">
                    {founderPrimaryCtaText.trim() && (
                      <a
                        href={founderWaHref}
                        target={founderWaHref.startsWith('http') ? '_blank' : undefined}
                        rel={founderWaHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="group relative inline-block text-[11px] font-bold uppercase tracking-[0.2em] text-[#14110E] pb-1.5 transition-colors duration-300 hover:text-[#74590E]"
                      >
                        <span>{founderPrimaryCtaText}</span>
                        <span className="absolute left-0 bottom-0 h-px w-full bg-[#14110E] transition-colors duration-300 group-hover:bg-[#74590E]" />
                      </a>
                    )}

                    {founderSecondaryCtaText.trim() && (
                      <Link
                        href={founderSecondaryCtaLink}
                        className="group relative inline-block text-[11px] font-bold uppercase tracking-[0.2em] text-[#6E5110] pb-1.5 transition-colors duration-300 hover:text-[#14110E]"
                      >
                        <span>{founderSecondaryCtaText}</span>
                        <span className="absolute left-0 bottom-0 h-px w-full origin-left scale-x-0 bg-[#14110E] transition-transform duration-500 ease-out group-hover:scale-x-100" />
                      </Link>
                    )}
                  </div>
                )}
              </motion.div>
            </div>

            {/* Right Continuous Editorial Narrative + Choreographed House Ethos */}
            <div className="lg:col-span-7 space-y-14">
              <div className="space-y-6">
                {founderBadge.trim() && (
                  <motion.p
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ duration: 0.7, ease: EASE_COUTURE }}
                    className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#74590E]"
                  >
                    {founderBadge}
                  </motion.p>
                )}

                {founderTitle.trim() && (
                  <div className="overflow-hidden">
                    <motion.h2
                      initial={prefersReducedMotion ? false : { y: '100%', opacity: 0 }}
                      whileInView={{ y: '0%', opacity: 1 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.9, ease: EASE_COUTURE, delay: 0.08 }}
                      className="font-cormorant text-4xl sm:text-5xl font-medium text-[#14110E] leading-[1.06]"
                    >
                      {founderTitle}
                    </motion.h2>
                  </div>
                )}

                <div className="space-y-5 text-[15.5px] sm:text-base text-[#2E2720] leading-[1.82] font-medium">
                  {storyParagraphs.map((paragraph, idx) => (
                    <motion.p
                      key={idx}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.25 }}
                      transition={{
                        duration: 0.8,
                        ease: EASE_COUTURE,
                        delay: Math.min(idx * 0.1, 0.3),
                      }}
                      className={
                        idx === 0
                          ? 'first-letter:float-left first-letter:font-cormorant first-letter:text-5xl first-letter:leading-[0.82] first-letter:mr-2.5 first-letter:mt-1 first-letter:text-[#74590E]'
                          : undefined
                      }
                    >
                      {paragraph}
                    </motion.p>
                  ))}
                </div>
              </div>

              {/* House Ethos — Pure Typographic Hairline Architecture with Smooth Hover Sweeps */}
              {ethosItems.length > 0 && (
                <div id="values" className="pt-2 space-y-8">
                  <div>
                    <motion.div
                      initial={prefersReducedMotion ? false : { scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.95, ease: EASE_COUTURE }}
                      style={{ originX: 0 }}
                      className="h-px w-full bg-[#DFD3BE] mb-6"
                    />
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.75, ease: EASE_COUTURE }}
                      className="flex items-baseline justify-between gap-4"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#74590E]">
                        {ethosBadge}
                      </p>
                      <span className="font-cormorant italic text-xl text-[#4A3F33]">
                        {ethosTitle}
                      </span>
                    </motion.div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-8">
                    {ethosItems.map((value, idx) => (
                      <motion.div
                        key={value.title || idx}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.25 }}
                        transition={{
                          duration: 0.8,
                          ease: EASE_COUTURE,
                          delay: (idx % 2) * 0.12,
                        }}
                        className="group relative pt-5 space-y-2 transition-transform duration-500 ease-out hover:-translate-y-0.5"
                      >
                        <span className="absolute left-0 top-0 h-px w-full bg-[#E5DAC7]" />
                        <span className="absolute left-0 top-0 h-[1.5px] w-full origin-left scale-x-0 bg-[#8A6512] transition-transform duration-500 ease-out group-hover:scale-x-100" />

                        <div className="flex items-baseline gap-3">
                          <span className="font-cormorant italic text-xl font-semibold text-[#8A6512]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <h3 className="font-cormorant text-[26px] font-medium text-[#14110E] leading-tight transition-colors duration-300 group-hover:text-[#74590E]">
                            {value.title}
                          </h3>
                        </div>

                        <p className="text-[13.5px] font-medium text-[#443B31] leading-[1.72]">
                          {value.description}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}
