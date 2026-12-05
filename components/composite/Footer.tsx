'use client';

import React, { useState, useId, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils/cn';
import { SocialIcon } from '@/components/ui/SocialIcon';
import { PAYMENT_BADGE_ORDER, PaymentCardBadge } from '@/components/composite/FooterPaymentBadges';
import type {
  FooterContent,
  FooterColumnItem,
  FooterLinkItem,
  FooterPaymentOptions,
  FooterSocialItem,
} from '@/lib/actions/site-content-types';

export interface FooterProps {
  className?: string;
  content?: FooterContent;
  contactEmail?: string;
  contactPhone?: string;
  contactWhatsapp?: string;
  siteName?: string;
  tagline?: string;
  socialInstagram?: string;
  socialFacebook?: string;
  socialWhatsapp?: string;
  socialYoutube?: string;
}

export const BOUTIQUE_DEFAULT_COLUMNS: FooterColumnItem[] = [
  {
    id: 'col-care',
    title: 'Customer Care',
    links: [
      { label: 'Delivery', href: '/shipping' },
      { label: 'Returns & Exchanges', href: '/returns' },
      { label: 'Track Your Order', href: '/track-order' },
      { label: 'Size Finder', href: '/size-finder' },
      { label: 'Contact Us', href: '/contact' },
    ],
  },
  {
    id: 'col-about',
    title: 'About Angelika',
    links: [
      { label: 'Our Story', href: '/about' },
      { label: 'Meet Designer Vidhya', href: '/about#founder' },
      { label: 'Angelika on Instagram', href: 'https://www.instagram.com/angelika_fashions?cnvx=NzBlcmx5c29hdzA5', external: true },
      { label: 'The Edit', href: '/vidhyas-picks' },
      { label: 'New Arrivals', href: '/new-arrivals' },
    ],
  },
];

export const BOUTIQUE_DEFAULT_ABOUT_TEXT =
  'Angelika Fashions is an independent Indian luxury couture house celebrating heritage handlooms and contemporary silhouettes, crafted by designer Vidhya.';

export const BOUTIQUE_DEFAULT_BOTTOM_LINKS: FooterLinkItem[] = [
  { label: 'Terms of Service', href: '/terms' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Shipping Policy', href: '/shipping' },
  { label: 'Refund Policy', href: '/returns' },
  { label: 'Cookies', href: '/cookies' },
  { label: 'Accessibility', href: '/accessibility' },
];

export const BOUTIQUE_DEFAULT_REGIONS: string[] = ['India (INR ₹)'];

const DEFAULT_SOCIAL_LINKS: FooterSocialItem[] = [
  {
    id: 'social-ig',
    platform: 'instagram',
    icon: 'instagram',
    href: 'https://www.instagram.com/angelika_fashions?cnvx=NzBlcmx5c29hdzA5',
    label: 'Instagram',
    handle: '@angelika_fashions',
    enabled: true,
  },
  {
    id: 'social-wa',
    platform: 'whatsapp',
    icon: 'whatsapp',
    href: 'https://wa.me/919704644780',
    label: 'WhatsApp Concierge',
    handle: 'Chat with Vidhya',
    enabled: true,
  },
  {
    id: 'social-yt',
    platform: 'youtube',
    icon: 'youtube',
    href: 'https://www.youtube.com/@angelikafashions',
    label: 'YouTube',
    handle: '@angelikafashions',
    enabled: true,
  },
];

const DEFAULT_PAYMENT_OPTIONS: FooterPaymentOptions = {
  amex: true,
  gpay: true,
  upi: true,
  mastercard: true,
  rupay: true,
  visa: true,
  razorpay: true,
  netbanking: true,
  cod: true,
};

function isLegacyUnmigratedFooter(content?: FooterContent): boolean {
  if (!content) return false;
  if (content.layoutVersion && content.layoutVersion >= 2) return false;
  if (content.aboutText && content.aboutText.trim().length > 0) return false;
  const colIds = (content.columns || []).map((c) => c.id);
  return (
    colIds.length === 4 &&
    colIds.includes('col-shop') &&
    colIds.includes('col-concierge') &&
    colIds.includes('col-story') &&
    colIds.includes('col-trust')
  );
}

type ResolvedFooterTheme = 'champagne-grid' | 'blush-brocade' | 'ivory-loom' | 'obsidian-grid';

function resolveFooterPattern(raw?: FooterContent['backgroundPattern']): ResolvedFooterTheme {
  if (raw === 'blush-brocade' || raw === 'ivory-loom' || raw === 'obsidian-grid' || raw === 'champagne-grid') {
    return raw;
  }
  return 'champagne-grid';
}

const FOOTER_PATTERN_CLASSES: Record<ResolvedFooterTheme, string> = {
  'champagne-grid': 'couture-footer-champagne-grid',
  'blush-brocade': 'couture-footer-blush-brocade',
  'ivory-loom': 'couture-footer-ivory-loom',
  'obsidian-grid': 'couture-footer-obsidian-grid',
};

const QUICK_BAR_LINKS: FooterLinkItem[] = [
  { label: 'Shop', href: '/shop' },
  { label: 'Track Order', href: '/track-order' },
  { label: 'Returns', href: '/returns' },
  { label: 'Contact', href: '/contact' },
];

export function Footer({
  className,
  content,
  contactWhatsapp,
  siteName,
  socialInstagram,
  socialFacebook,
  socialWhatsapp,
  socialYoutube,
}: FooterProps) {
  const panelId = useId();
  const footerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetBarTopRef = useRef<number | null>(null);
  const isSyncActiveRef = useRef(false);
  const isSyncingScrollRef = useRef(false);
  const isOpenRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  isOpenRef.current = isOpen;

  const isLegacy = isLegacyUnmigratedFooter(content);
  const rawBrandName = content?.brandName?.trim() || siteName?.trim() || 'Angelika';
  const brandWordmark = rawBrandName.toUpperCase();
  const patternKey = resolveFooterPattern(content?.backgroundPattern);
  const patternClass = FOOTER_PATTERN_CLASSES[patternKey];
  const isDark = patternKey === 'obsidian-grid';

  const aboutText =
    content?.aboutText?.trim() ||
    (!isLegacy && content?.tagline?.trim() && content.tagline.trim().length > 75
      ? content.tagline.trim()
      : BOUTIQUE_DEFAULT_ABOUT_TEXT);

  const readMoreLabel = content?.readMoreLabel?.trim() || 'Read More';
  const readMoreHref = content?.readMoreHref?.trim() || '/about';

  const columns: FooterColumnItem[] =
    !isLegacy && Array.isArray(content?.columns) && content.columns.length > 0
      ? content.columns
      : BOUTIQUE_DEFAULT_COLUMNS;

  const cleanLiveWa = (socialWhatsapp || contactWhatsapp || '').replace(/[^0-9]/g, '');
  const normalizedWaDigits = cleanLiveWa.length === 10 ? `91${cleanLiveWa}` : cleanLiveWa;
  const fallbackWaHref =
    normalizedWaDigits && normalizedWaDigits !== '919876543210'
      ? `https://wa.me/${normalizedWaDigits}`
      : 'https://wa.me/919704644780';

  const fallbackYtHref = socialYoutube?.trim() || 'https://www.youtube.com/@angelikafashions';

  const socialOverrideByPlatform: Record<string, string | undefined> = {
    instagram: socialInstagram,
    facebook: socialFacebook,
    whatsapp: socialWhatsapp || (normalizedWaDigits ? fallbackWaHref : undefined),
    youtube: socialYoutube,
  };

  const rawSocials: FooterSocialItem[] =
    Array.isArray(content?.socialLinks) && content.socialLinks.length > 0
      ? content.socialLinks
      : DEFAULT_SOCIAL_LINKS;

  const resolvedSocials = rawSocials
    .filter((s) => s.enabled !== false)
    .map((s) => {
      const key = (s.icon || s.platform || '').toLowerCase();
      let href = s.href?.trim() || '';
      if (href.includes('919876543210')) {
        href = fallbackWaHref;
      }
      if (key === 'youtube' && (!href || href === 'https://youtube.com/angelikafashions')) {
        href = fallbackYtHref;
      }
      if (socialOverrideByPlatform[key]) {
        href = socialOverrideByPlatform[key]!;
      }
      // Drop generic placeholder Facebook URL unless explicitly configured in store settings
      if (href === 'https://facebook.com/angelikafashions') {
        href = '';
      }
      return { ...s, _key: key, href };
    })
    .filter((s) => Boolean(s.href));

  // Ensure Instagram, WhatsApp, and YouTube are always present in consistent brand order
  const activeSocialsMap = new Map<string, FooterSocialItem>();
  for (const item of resolvedSocials) {
    if (!activeSocialsMap.has(item._key)) {
      activeSocialsMap.set(item._key, item);
    }
  }
  for (const fallback of DEFAULT_SOCIAL_LINKS) {
    const key = fallback.platform.toLowerCase();
    if (!activeSocialsMap.has(key)) {
      activeSocialsMap.set(key, {
        ...fallback,
        href:
          key === 'whatsapp'
            ? fallbackWaHref
            : key === 'youtube'
            ? fallbackYtHref
            : socialOverrideByPlatform[key] || fallback.href,
      });
    }
  }

  const orderedPlatforms = ['instagram', 'whatsapp', 'youtube'];
  const activeSocials: FooterSocialItem[] = [
    ...orderedPlatforms.map((k) => activeSocialsMap.get(k)).filter((v): v is FooterSocialItem => Boolean(v)),
    ...Array.from(activeSocialsMap.entries())
      .filter(([k]) => !orderedPlatforms.includes(k))
      .map(([, v]) => v),
  ];

  const resolvedPaymentOptions: FooterPaymentOptions = {
    ...DEFAULT_PAYMENT_OPTIONS,
    ...(content?.paymentOptions || {}),
  };

  const activePaymentBadges = PAYMENT_BADGE_ORDER.filter(
    (badge) => resolvedPaymentOptions[badge.key] !== false
  );

  const bottomLinks: FooterLinkItem[] =
    !isLegacy && Array.isArray(content?.bottomLinks) && content.bottomLinks.length > 0
      ? content.bottomLinks
      : BOUTIQUE_DEFAULT_BOTTOM_LINKS;

  const copyrightText =
    isLegacy || !content?.copyright?.trim()
      ? '© 2026 Angelika Fashions.'
      : content.copyright.trim();

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const captureAnchorIfIdle = useCallback(() => {
    if (targetBarTopRef.current !== null || !barRef.current) return;
    const rect = barRef.current.getBoundingClientRect();
    if (rect.top >= -20 && rect.top <= window.innerHeight + 20) {
      targetBarTopRef.current = rect.top;
    }
  }, []);

  const handleOpen = useCallback(() => {
    clearCloseTimer();
    captureAnchorIfIdle();
    isSyncActiveRef.current = true;
    setIsOpen(true);
  }, [clearCloseTimer, captureAnchorIfIdle]);

  const handleCloseDelayed = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      isSyncActiveRef.current = true;
      setIsOpen(false);
    }, 150);
  }, [clearCloseTimer]);

  const handleImmediateClose = useCallback(() => {
    clearCloseTimer();
    isSyncActiveRef.current = true;
    setIsOpen(false);
  }, [clearCloseTimer]);

  const handleToggle = useCallback(() => {
    clearCloseTimer();
    captureAnchorIfIdle();
    isSyncActiveRef.current = true;
    setIsOpen((prev) => !prev);
  }, [clearCloseTimer, captureAnchorIfIdle]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  // Synchronize viewport scroll with panel height changes so opening pushes above sections cleanly UPWARD
  // while keeping the resting bar stationary under the cursor, and closing gently returns everything to place.
  useEffect(() => {
    const panelEl = panelRef.current;
    if (!panelEl || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      const currentHeight = panelEl.offsetHeight;
      if (isSyncActiveRef.current && targetBarTopRef.current !== null && barRef.current) {
        const currentBarTop = barRef.current.getBoundingClientRect().top;
        const drift = currentBarTop - targetBarTopRef.current;
        if (Math.abs(drift) >= 0.5) {
          isSyncingScrollRef.current = true;
          window.scrollBy({ top: drift, behavior: 'instant' as ScrollBehavior });
          requestAnimationFrame(() => {
            isSyncingScrollRef.current = false;
          });
        }
      }
      if (!isOpenRef.current && currentHeight <= 1) {
        isSyncActiveRef.current = false;
        targetBarTopRef.current = null;
      }
    });

    observer.observe(panelEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onUserScroll = () => {
      if (isSyncingScrollRef.current || !isSyncActiveRef.current || !barRef.current) return;
      const rect = barRef.current.getBoundingClientRect();
      if (rect.top > window.innerHeight + 80 || rect.bottom < -80) {
        isSyncActiveRef.current = false;
        targetBarTopRef.current = null;
      } else {
        targetBarTopRef.current = rect.top;
      }
    };
    window.addEventListener('scroll', onUserScroll, { passive: true });
    return () => window.removeEventListener('scroll', onUserScroll);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleImmediateClose();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        handleImmediateClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen, handleImmediateClose]);

  const columnsGridClass =
    columns.length <= 1
      ? 'grid-cols-1'
      : columns.length === 2
      ? 'grid-cols-2 gap-x-8 sm:gap-x-12 gap-y-6'
      : 'grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-6';

  const scrollToTop = () => {
    clearCloseTimer();
    isSyncActiveRef.current = false;
    targetBarTopRef.current = null;
    setIsOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer
      ref={footerRef}
      onMouseEnter={handleOpen}
      onMouseLeave={handleCloseDelayed}
      className={cn(
        'relative z-30 border-t',
        isDark
          ? 'text-[#FAF6F0] border-[#C9A84C]/35'
          : 'text-[#14110E] border-[#BFA476]',
        patternClass,
        className
      )}
    >
      {/* ═══════════════════════════════════════════════════════════════════════
          IN-FLOW UPWARD PUSH PANEL (Expands smoothly above bar; zero overlap)
         ═══════════════════════════════════════════════════════════════════════ */}
      <div
        id={panelId}
        ref={panelRef}
        role="region"
        aria-label={`${rawBrandName} footer details`}
        aria-hidden={!isOpen}
        {...(!isOpen ? ({ inert: '' } as any) : {})}
        data-open={isOpen ? 'true' : 'false'}
        className="footer-upward-panel"
      >
        <div
          className={cn(
            'border-b',
            isDark
              ? 'bg-[#15120F] text-[#FAF6F0] border-[#C9A84C]/30'
              : 'bg-[#F7F1E6] text-[#14110E] border-[#C9B38C]'
          )}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none h-[2px] w-full bg-gradient-to-r from-transparent via-[#B8922E] to-transparent opacity-85"
          />

          <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-6 sm:py-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-10 items-start">
              {/* Navigation Columns */}
              <nav aria-label="Footer navigation" className={cn('lg:col-span-6 grid', columnsGridClass)}>
                {columns.map((column) => (
                  <div key={column.id || column.title}>
                    <h2
                      className={cn(
                        'text-[11.5px] font-bold uppercase tracking-[0.2em] mb-3 pb-1.5 border-b',
                        isDark
                          ? 'text-[#E6C770] border-[#C9A84C]/30'
                          : 'text-[#5C4004] border-[#C5AE84]'
                      )}
                    >
                      {column.title}
                    </h2>
                    <ul className="space-y-2">
                      {column.links.map((link, idx) => {
                        const isExternal = link.external || /^https?:\/\//i.test(link.href || '');
                        const linkClasses = cn(
                          'inline-flex items-center gap-1.5 text-[13.5px] font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E7820]',
                          isDark
                            ? 'text-[#F5EFE6] hover:text-[#E6C770]'
                            : 'text-[#171310] hover:text-[#6B4D09]'
                        );
                        return (
                          <li key={`${link.href}-${link.label}-${idx}`}>
                            {isExternal ? (
                              <a
                                href={link.href || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={handleImmediateClose}
                                className={linkClasses}
                              >
                                <span>{link.label}</span>
                              </a>
                            ) : (
                              <Link
                                href={link.href || '/'}
                                onClick={handleImmediateClose}
                                className={linkClasses}
                              >
                                <span>{link.label}</span>
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>

              {/* Right: House Bio & Payment Trust */}
              <div
                className={cn(
                  'lg:col-span-6 flex flex-col justify-between gap-4 lg:pl-8 lg:border-l',
                  isDark ? 'lg:border-[#C9A84C]/25' : 'lg:border-[#C5AE84]'
                )}
              >
                <div>
                  <p
                    className={cn(
                      'text-[11.5px] font-bold uppercase tracking-[0.2em] mb-2',
                      isDark ? 'text-[#E6C770]' : 'text-[#5C4004]'
                    )}
                  >
                    The House of {rawBrandName}
                  </p>
                  <p
                    className={cn(
                      'text-[13.5px] font-semibold leading-relaxed max-w-[540px]',
                      isDark ? 'text-[#F0E8DC]' : 'text-[#1E1914]'
                    )}
                  >
                    {aboutText}
                    {readMoreLabel && readMoreHref && (
                      <>
                        {' '}
                        <Link
                          href={readMoreHref}
                          onClick={handleImmediateClose}
                          className={cn(
                            'font-bold underline underline-offset-4 transition-colors',
                            isDark ? 'text-[#E6C770] hover:text-[#FAF6F0]' : 'text-[#5C4004] hover:text-[#110E0B]'
                          )}
                        >
                          {readMoreLabel}
                        </Link>
                      </>
                    )}
                  </p>
                </div>

                {activePaymentBadges.length > 0 && (
                  <ul aria-label="Accepted payment methods" className="flex flex-wrap items-center gap-1.5">
                    {activePaymentBadges.map((badge) => (
                      <li
                        key={badge.key}
                        className={!isDark ? 'shadow-2xs rounded-[3px] overflow-hidden' : undefined}
                      >
                        <PaymentCardBadge type={badge.key} />
                      </li>
                    ))}
                  </ul>
                )}

                <div
                  className={cn(
                    'pt-3 border-t flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12px] font-bold',
                    isDark
                      ? 'border-[#C9A84C]/25 text-[#DFD6C7]'
                      : 'border-[#C5AE84] text-[#2A231C]'
                  )}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {bottomLinks.map((link, idx) => (
                      <Link
                        key={`${link.href}-${link.label}-${idx}`}
                        href={link.href || '/'}
                        onClick={handleImmediateClose}
                        className={cn(
                          'transition-colors duration-150',
                          isDark ? 'hover:text-[#FAF6F0]' : 'hover:text-[#000000]'
                        )}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>

                  {content?.showScrollTop !== false && (
                    <button
                      type="button"
                      onClick={scrollToTop}
                      className={cn(
                        'inline-flex items-center gap-1 font-bold transition-colors cursor-pointer',
                        isDark ? 'text-[#E6C770] hover:text-[#FAF6F0]' : 'text-[#5C4004] hover:text-[#110E0B]'
                      )}
                      aria-label="Scroll back to top"
                    >
                      <span>{content?.scrollTopText || 'Top'}</span>
                      <span aria-hidden="true">↑</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          COMPACT SINGLE-BAR FOOTER (Always visible at bottom)
         ═══════════════════════════════════════════════════════════════════════ */}
      <div ref={barRef} className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pr-16 sm:pr-20 md:pr-24 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Clean Brand Wordmark + Copyright */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className={cn(
                'font-cormorant text-[18px] sm:text-[20px] font-bold uppercase tracking-[0.26em] leading-none transition-opacity hover:opacity-80',
                isDark ? 'text-[#FAF6F0]' : 'text-[#110E0B]'
              )}
            >
              {brandWordmark}
            </Link>
            <span
              aria-hidden="true"
              className={cn('hidden sm:inline-block h-3.5 w-px', isDark ? 'bg-[#C9A84C]/40' : 'bg-[#A68C5F]')}
            />
            <p
              className={cn(
                'hidden sm:block text-[12px] font-bold truncate',
                isDark ? 'text-[#DFD6C7]' : 'text-[#2D251E]'
              )}
            >
              {copyrightText}
            </p>
          </div>

          {/* Center: Clean Essential Storefront Links */}
          <nav aria-label="Footer quick links" className="hidden md:flex items-center gap-6">
            {QUICK_BAR_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href || '/'}
                className={cn(
                  'text-[12px] font-bold uppercase tracking-[0.15em] transition-colors',
                  isDark
                    ? 'text-[#F0E8DC] hover:text-[#E6C770]'
                    : 'text-[#171310] hover:text-[#6B4D09]'
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right: Original Brand Social Icons (IG, WA, YT) + Upward Toggle Pill */}
          <div className="flex items-center gap-2 ml-auto md:ml-0">
            {activeSocials.map((social, idx) => (
              <a
                key={social.id || `${social.platform}-${idx}`}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label || social.platform}
                className={cn(
                  'inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-2xs transition-transform duration-150 hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E7820]',
                  isDark
                    ? 'border-[#C9A84C]/45 bg-[#1F1A15] hover:border-[#E5C56B]'
                    : 'border-[#C5AE84] bg-white hover:border-[#8C6A1B]'
                )}
              >
                <SocialIcon
                  platform={(social.icon || social.platform) as any}
                  variant="brand"
                  size="sm"
                  className="h-[18px] w-[18px]"
                />
              </a>
            ))}

            <button
              type="button"
              onClick={handleToggle}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className={cn(
                'inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border text-[11.5px] font-bold uppercase tracking-[0.15em] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E7820]',
                isDark
                  ? 'border-[#C9A84C]/50 bg-[#1D1814] text-[#E6C770] hover:bg-[#C9A84C] hover:text-[#14110E]'
                  : 'border-[#9A7F52] bg-[#FFFDF9] text-[#14110E] hover:border-[#14110E] hover:bg-[#14110E] hover:text-[#F2D991]'
              )}
            >
              <span>{isOpen ? 'Close' : 'More'}</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={cn(
                  'h-3 w-3 transition-transform duration-200',
                  isOpen ? 'rotate-180' : 'rotate-0'
                )}
              >
                <path d="M4 10l4-4 4 4" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

export interface SimpleFooterProps {
  className?: string;
}

export function SimpleFooter({ className }: SimpleFooterProps) {
  return (
    <footer className={cn('couture-footer-champagne-grid text-[#473D32] border-t border-[#C4AC82] py-4', className)}>
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] font-medium">
        <p>© 2026 Angelika Fashions.</p>
        <div className="flex items-center gap-5">
          <Link href="/terms" className="hover:text-[#14110E] transition-colors">
            Terms of Service
          </Link>
          <Link href="/privacy" className="hover:text-[#14110E] transition-colors">
            Privacy Policy
          </Link>
          <Link href="/contact" className="hover:text-[#14110E] transition-colors">
            Contact
          </Link>
        </div>
      </div>
    </footer>
  );
}
