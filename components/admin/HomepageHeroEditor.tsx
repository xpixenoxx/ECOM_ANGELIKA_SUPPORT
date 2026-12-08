'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  HomepageHeroData,
  HeroImageSlide,
  defaultHeroData,
  NavItemEdit,
  getDefaultMobileHeroSlides,
} from '@/lib/actions/homepage-hero-types';

interface HomepageHeroEditorProps {
  onCancel?: () => void;
  onSaved?: (data: HomepageHeroData) => void;
}

const PRESET_BACKGROUND_IMAGES = [
  { label: 'Artisanal Mauve Saree Drape (Hero)', url: '/images/hero-mauve-saree.jpg' },
  { label: 'Royal Throne Saree (Image 1)', url: '/images/hero-new-couture.jpg' },
  { label: 'Luxury Banner', url: '/images/hero-banner-luxury.jpg' },
  { label: 'Artisanal Drape', url: '/images/hero-bg.jpg' },
  { label: 'Regal Sarees', url: '/images/cat-sarees.jpg' },
  { label: 'Bridal Lehengas', url: '/images/cat-lehengas.jpg' },
];

const PRESET_MOBILE_IMAGES = [
  { label: 'Mobile Mauve Saree (3:4)', url: '/images/hero-mobile-mauve-saree.webp' },
  { label: 'Mobile Gold Saree (3:4)', url: '/images/hero-mobile-gold-saree.webp' },
  { label: 'Mobile Royal Couture (3:4)', url: '/images/hero-mobile-royal-couture.webp' },
  { label: 'Mobile Crimson Lehenga (3:4)', url: '/images/hero-mobile-crimson-lehenga.webp' },
  { label: 'Mobile Palace Silk (3:4)', url: '/images/hero-mobile-palace-silk.webp' },
  { label: 'Mobile Festive Silk (3:4)', url: '/images/hero-mobile-festive-drape.webp' },
];

const PRESET_LOGOS = [
  { label: 'Standard Logo (PNG)', url: '/images/logo.png' },
  { label: 'Alternative Logo (JPG)', url: '/images/logo.jpg' },
];

export function HomepageHeroEditor({ onCancel, onSaved }: HomepageHeroEditorProps) {
  const [formData, setFormData] = useState<HomepageHeroData>(defaultHeroData);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'navigation' | 'brand' | 'hero' | 'media' | 'concierge'>('hero');
  const [mediaDeviceTab, setMediaDeviceTab] = useState<'desktop' | 'mobile'>('desktop');

  // File upload state
  const [uploadingTarget, setUploadingTarget] = useState<'desktop-slide' | 'mobile-slide' | 'logo' | null>(null);
  const [uploadMessage, setUploadMessage] = useState<{ target: 'hero' | 'logo'; text: string; error?: boolean } | null>(null);

  // Load existing data via Edge API route (avoids Next-Action skew/Edge Server Action issues)
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/admin/homepage-hero', {
          method: 'GET',
          headers: { 'Cache-Control': 'no-store' },
        });
        const json = await res.json().catch(() => null);
        if (isMounted && res.ok && json?.success && json.data) {
          setFormData(json.data);
        }
      } catch (err) {
        console.error('Failed to load hero data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleChange = <K extends keyof HomepageHeroData>(key: K, value: HomepageHeroData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  // Local device file upload handler
  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'desktop-slide' | 'mobile-slide' | 'logo'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingTarget(target);
    const msgTarget: 'hero' | 'logo' = target === 'logo' ? 'logo' : 'hero';
    setUploadMessage(null);

    try {
      const body = new FormData();
      body.append('file', file);
      body.append('target', target === 'logo' ? 'logo' : target === 'mobile-slide' ? 'hero-mobile' : 'hero-bg');

      const res = await fetch('/api/admin/content/upload', {
        method: 'POST',
        body,
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data?.url) {
        const cleanAlt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Hero Slide';
        if (target === 'desktop-slide') {
          setFormData((prev) => {
            const current =
              Array.isArray(prev.backgroundImages) && prev.backgroundImages.length > 0
                ? prev.backgroundImages
                : [{ url: prev.backgroundImage || '/images/hero-mauve-saree.jpg', alt: prev.backgroundImageAlt || 'Hero Slide 1' }];
            const next = [...current, { url: data.url, alt: cleanAlt }];
            return {
              ...prev,
              backgroundImages: next,
              backgroundImage: next[0]?.url || prev.backgroundImage,
            };
          });
        } else if (target === 'mobile-slide') {
          setFormData((prev) => {
            const current =
              Array.isArray(prev.mobileBackgroundImages) && prev.mobileBackgroundImages.length > 0
                ? prev.mobileBackgroundImages
                : getDefaultMobileHeroSlides(prev.backgroundImages);
            return {
              ...prev,
              mobileBackgroundImages: [...current, { url: data.url, alt: cleanAlt }],
            };
          });
        } else {
          handleChange('logoUrl', data.url);
        }
        setUploadMessage({
          target: msgTarget,
          text:
            target === 'logo'
              ? `✓ Uploaded "${file.name}" from your local device!`
              : `✓ Added "${file.name}" as a new ${target === 'mobile-slide' ? 'Mobile' : 'Desktop'} Hero slide!`,
        });
      } else {
        setUploadMessage({
          target: msgTarget,
          text: data?.error || 'Upload failed',
          error: true,
        });
      }
    } catch (err: any) {
      setUploadMessage({
        target: msgTarget,
        text: err?.message || 'Error uploading file',
        error: true,
      });
    } finally {
      setUploadingTarget(null);
      e.target.value = '';
    }
  };

  // Navigation handlers
  const handleAddNavItem = () => {
    setFormData((prev) => ({
      ...prev,
      navigation: [
        ...(prev.navigation || []),
        { label: 'NEW ITEM', href: '/shop', is_active: true },
      ],
    }));
  };

  const handleUpdateNavItem = (index: number, field: keyof NavItemEdit, value: any) => {
    setFormData((prev) => {
      const updated = [...(prev.navigation || [])];
      const current = updated[index];
      if (!current) return prev;
      updated[index] = { ...current, [field]: value } as NavItemEdit;
      return { ...prev, navigation: updated };
    });
  };

  const handleDeleteNavItem = (index: number) => {
    setFormData((prev) => {
      const updated = [...(prev.navigation || [])];
      updated.splice(index, 1);
      return { ...prev, navigation: updated };
    });
  };

  const handleMoveNavItem = (index: number, direction: 'up' | 'down') => {
    setFormData((prev) => {
      const updated = [...(prev.navigation || [])];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= updated.length) return prev;
      const current = updated[index];
      const target = updated[targetIndex];
      if (!current || !target) return prev;
      updated[index] = target;
      updated[targetIndex] = current;
      return { ...prev, navigation: updated };
    });
  };

  const handleResetNavigation = () => {
    if (confirm('Reset navigation items to the standard 7 categories?')) {
      setFormData((prev) => ({
        ...prev,
        navigation: [...defaultHeroData.navigation],
      }));
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const cleanedSlides = (formData.backgroundImages || [])
        .filter((slide) => slide?.url)
        .map((slide) => ({
          url: slide.url,
          ...(slide.alt ? { alt: slide.alt } : {}),
        }));
      const rawMobileSlides =
        Array.isArray(formData.mobileBackgroundImages) && formData.mobileBackgroundImages.length > 0
          ? formData.mobileBackgroundImages
          : getDefaultMobileHeroSlides(cleanedSlides.length > 0 ? cleanedSlides : formData.backgroundImages);
      const cleanedMobileSlides = rawMobileSlides
        .filter((slide) => slide?.url)
        .map((slide) => ({
          url: slide.url,
          ...(slide.alt ? { alt: slide.alt } : {}),
        }));
      const payload: HomepageHeroData = {
        ...formData,
        backgroundImages: cleanedSlides.length > 0 ? cleanedSlides : formData.backgroundImages,
        mobileBackgroundImages: cleanedMobileSlides,
      };
      const response = await fetch('/api/admin/homepage-hero', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
        body: JSON.stringify(payload),
      });
      const res = await response.json().catch(() => null);
      if (response.ok && res?.success && res.data) {
        setFormData(res.data);
        setSaveStatus({
          type: 'success',
          message: '✓ Changes saved successfully! Storefront has been updated.',
        });
        onSaved?.(res.data);
      } else {
        setSaveStatus({
          type: 'error',
          message: res?.error || `Failed to save changes (HTTP ${response.status}). Please try again.`,
        });
      }
    } catch (err: any) {
      setSaveStatus({
        type: 'error',
        message: err?.message || 'An unexpected error occurred while saving.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-20 text-center">
        <div className="w-8 h-8 border-3 border-[var(--color-gold)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-[var(--color-slate)]">Loading Homepage Hero & Header settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Save Status Notification */}
      <AnimatePresence>
        {saveStatus && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={cn(
              'p-4 rounded-lg flex items-center justify-between text-sm shadow-sm border',
              saveStatus.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            )}
          >
            <div className="flex items-center gap-2">
              <span className="font-semibold">
                {saveStatus.type === 'success' ? 'Success:' : 'Error:'}
              </span>
              <span>{saveStatus.message}</span>
            </div>
            {saveStatus.type === 'success' && (
              <Link
                href="/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 underline text-xs ml-4"
              >
                View Live Storefront ↗
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editor Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-whisper)] pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('hero')}
          className={cn(
            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors',
            activeSubTab === 'hero'
              ? 'bg-[var(--color-gold)] text-[var(--color-ink)] shadow-xs'
              : 'bg-[var(--color-snow)] text-[var(--color-slate)] hover:text-[var(--color-ink)]'
          )}
        >
          ✨ Hero Headlines & Badges
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('media')}
          className={cn(
            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors',
            activeSubTab === 'media'
              ? 'bg-[var(--color-gold)] text-[var(--color-ink)] shadow-xs'
              : 'bg-[var(--color-snow)] text-[var(--color-slate)] hover:text-[var(--color-ink)]'
          )}
        >
          🖼️ Hero Slides &amp; Images ({(formData.backgroundImages?.length || 1)} Desktop · {(formData.mobileBackgroundImages?.length || getDefaultMobileHeroSlides(formData.backgroundImages).length)} Mobile)
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('navigation')}
          className={cn(
            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors',
            activeSubTab === 'navigation'
              ? 'bg-[var(--color-gold)] text-[var(--color-ink)] shadow-xs'
              : 'bg-[var(--color-snow)] text-[var(--color-slate)] hover:text-[var(--color-ink)]'
          )}
        >
          🧭 Header Navigation Menu ({formData.navigation?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('brand')}
          className={cn(
            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors',
            activeSubTab === 'brand'
              ? 'bg-[var(--color-gold)] text-[var(--color-ink)] shadow-xs'
              : 'bg-[var(--color-snow)] text-[var(--color-slate)] hover:text-[var(--color-ink)]'
          )}
        >
          👑 Brand Logo & Name
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('concierge')}
          className={cn(
            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors',
            activeSubTab === 'concierge'
              ? 'bg-[var(--color-gold)] text-[var(--color-ink)] shadow-xs'
              : 'bg-[var(--color-snow)] text-[var(--color-slate)] hover:text-[var(--color-ink)]'
          )}
        >
          💬 Styling Concierge Badge
        </button>
      </div>

      {/* Tab 1: Hero Headlines & Badges */}
      {activeSubTab === 'hero' && (
        <div className="space-y-6">
          <div className="p-4 rounded-lg bg-[var(--color-snow)] border border-[var(--color-whisper)]">
            <h3 className="text-sm font-semibold text-[var(--color-ink)] mb-1">
              Main Hero Typography, Badge &amp; CTAs
            </h3>
            <p className="text-xs text-[var(--color-slate)]">
              Edit the luxury brand signature, headline, italic highlight, description, and CTA buttons shown across all hero slide images.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Brand Top Badge Text (Header Stamp)"
              value={formData.badgeText}
              onChange={(e) => handleChange('badgeText', e.target.value)}
              placeholder="A N G E L I K A"
              hint="Uppercase letterspaced luxury signature"
            />
            <Input
              label="Top Tagline Subtitle"
              value={formData.badgeTagline}
              onChange={(e) => handleChange('badgeTagline', e.target.value)}
              placeholder="Tradition in Every Thread"
              hint="Gold accented subtitle below brand name"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="showBadge"
              checked={formData.showBadge}
              onChange={(e) => handleChange('showBadge', e.target.checked)}
              className="w-4 h-4 rounded text-[var(--color-gold)] border-gray-300 focus:ring-[var(--color-gold)]"
            />
            <label htmlFor="showBadge" className="text-xs font-medium text-[var(--color-ink)] cursor-pointer">
              Show Star Icon & Top Brand Badge (★ {formData.badgeText || 'ANGELIKA'})
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Main Headline (Line 1)"
              value={formData.headline}
              onChange={(e) => handleChange('headline', e.target.value)}
              placeholder="Leave empty for no text"
              hint="Leave blank if you want an unobstructed, clean photo with no headline text"
            />
            <Input
              label="Highlighted / Italic Headline (Line 2)"
              value={formData.headlineHighlight}
              onChange={(e) => handleChange('headlineHighlight', e.target.value)}
              placeholder="Leave empty for no text"
              hint="Leave blank if no italic headline is desired"
            />
          </div>

          <Textarea
            label="Subheader / Description"
            value={formData.subtitle}
            onChange={(e) => handleChange('subtitle', e.target.value)}
            rows={3}
            placeholder="Leave empty if you do not want any description text..."
            hint="Leave blank if you want no subtitle text shown over the hero image."
          />

          <div className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)]/60 space-y-4">
            <div>
              <h4 className="text-xs font-semibold text-[var(--color-ink)]">
                Hero Call-To-Action Buttons (Shown on All Slides)
              </h4>
              <p className="text-[11px] text-[var(--color-slate)] mt-0.5">
                Leave a button label blank to hide that button on the hero.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Primary Button Text"
                value={formData.primaryCtaText}
                onChange={(e) => handleChange('primaryCtaText', e.target.value)}
                placeholder="Explore Collection"
              />
              <Input
                label="Primary Button Link"
                value={formData.primaryCtaLink}
                onChange={(e) => handleChange('primaryCtaLink', e.target.value)}
                placeholder="/shop"
              />
              <Input
                label="Secondary Button Text"
                value={formData.secondaryCtaText}
                onChange={(e) => handleChange('secondaryCtaText', e.target.value)}
                placeholder="Vidhya's Picks"
              />
              <Input
                label="Secondary Button Link"
                value={formData.secondaryCtaLink}
                onChange={(e) => handleChange('secondaryCtaLink', e.target.value)}
                placeholder="/vidhyas-picks"
              />
            </div>
          </div>
        </div>
      )}

      {/* Hero Background Images (Separate Desktop & Mobile Carousels) */}
      {activeSubTab === 'media' && (() => {
        const desktopSlides: HeroImageSlide[] =
          Array.isArray(formData.backgroundImages) && formData.backgroundImages.length > 0
            ? formData.backgroundImages
            : [
                {
                  url: formData.backgroundImage || '/images/hero-mauve-saree.jpg',
                  alt: formData.backgroundImageAlt || 'Hero Image',
                },
              ];

        const mobileSlides: HeroImageSlide[] =
          Array.isArray(formData.mobileBackgroundImages) && formData.mobileBackgroundImages.length > 0
            ? formData.mobileBackgroundImages
            : getDefaultMobileHeroSlides(desktopSlides);

        const isMobileTab = mediaDeviceTab === 'mobile';
        const activeSlides = isMobileTab ? mobileSlides : desktopSlides;
        const activePresets = isMobileTab ? PRESET_MOBILE_IMAGES : PRESET_BACKGROUND_IMAGES;
        const uploadTarget = isMobileTab ? 'mobile-slide' : 'desktop-slide';
        const isUploadingCurrent = uploadingTarget === uploadTarget;

        const updateSlidesForActiveDevice = (
          updater: HeroImageSlide[] | ((current: HeroImageSlide[]) => HeroImageSlide[])
        ) => {
          setFormData((prev) => {
            const currentDesktop =
              Array.isArray(prev.backgroundImages) && prev.backgroundImages.length > 0
                ? prev.backgroundImages
                : [
                    {
                      url: prev.backgroundImage || '/images/hero-mauve-saree.jpg',
                      alt: prev.backgroundImageAlt || 'Hero Image',
                    },
                  ];
            const currentMobile =
              Array.isArray(prev.mobileBackgroundImages) && prev.mobileBackgroundImages.length > 0
                ? prev.mobileBackgroundImages
                : getDefaultMobileHeroSlides(currentDesktop);

            if (isMobileTab) {
              const nextMobile = typeof updater === 'function' ? updater(currentMobile) : updater;
              return {
                ...prev,
                mobileBackgroundImages: nextMobile,
              };
            }

            const nextDesktop = typeof updater === 'function' ? updater(currentDesktop) : updater;
            return {
              ...prev,
              backgroundImages: nextDesktop,
              backgroundImage: nextDesktop[0]?.url || prev.backgroundImage,
              backgroundImageAlt: nextDesktop[0]?.alt || prev.backgroundImageAlt,
            };
          });
        };

        const handleAddSlide = () => {
          const defaultPreset = isMobileTab
            ? { url: '/images/hero-mobile-gold-saree.webp', alt: 'Angelika Mobile Couture Slide' }
            : { url: '/images/hero-banner-luxury.jpg', alt: 'Angelika Couture Collection' };
          updateSlidesForActiveDevice((current) => [...current, defaultPreset]);
        };

        const handleUpdateSlideFields = (idx: number, patch: Partial<HeroImageSlide>) => {
          updateSlidesForActiveDevice((current) => {
            const currentItem = current[idx] || { url: '', alt: '' };
            const updated = [...current];
            updated[idx] = {
              ...currentItem,
              ...patch,
            };
            return updated;
          });
        };

        const handleUpdateSlide = (idx: number, field: 'url' | 'alt', val: string) => {
          handleUpdateSlideFields(idx, { [field]: val });
        };

        const handleRemoveSlide = (idx: number) => {
          updateSlidesForActiveDevice((current) => {
            if (current.length <= 1) return current;
            return current.filter((_, i) => i !== idx);
          });
        };

        const handleMoveSlide = (idx: number, direction: 'up' | 'down') => {
          updateSlidesForActiveDevice((current) => {
            const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
            if (targetIdx < 0 || targetIdx >= current.length) return current;
            const updated = [...current];
            const currentItem = updated[idx];
            const targetItem = updated[targetIdx];
            if (!currentItem || !targetItem) return current;
            updated[idx] = targetItem;
            updated[targetIdx] = currentItem;
            return updated;
          });
        };

        return (
          <div className="space-y-6">
            {/* Separate Desktop Hero vs Mobile Hero Switcher */}
            <div className="p-2 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMediaDeviceTab('desktop')}
                className={cn(
                  'px-4 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2',
                  mediaDeviceTab === 'desktop'
                    ? 'bg-[var(--color-ink)] text-white shadow-xs'
                    : 'bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] border border-[var(--color-whisper)]'
                )}
              >
                <span>Desktop Hero</span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px]',
                    mediaDeviceTab === 'desktop'
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--color-snow)] text-[var(--color-ink)]'
                  )}
                >
                  {desktopSlides.length} Slides
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMediaDeviceTab('mobile')}
                className={cn(
                  'px-4 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2',
                  mediaDeviceTab === 'mobile'
                    ? 'bg-[var(--color-ink)] text-white shadow-xs'
                    : 'bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] border border-[var(--color-whisper)]'
                )}
              >
                <span>Mobile Hero (3:4 Portrait)</span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px]',
                    mediaDeviceTab === 'mobile'
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--color-snow)] text-[var(--color-ink)]'
                  )}
                >
                  {mobileSlides.length} Slides
                </span>
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-snow)] border border-[var(--color-whisper)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--color-ink)] mb-1">
                  {isMobileTab
                    ? `Mobile Hero Images (${mobileSlides.length} Slides)`
                    : `Desktop Hero Images (${desktopSlides.length} Slides)`}
                </h3>
                <p className="text-xs text-[var(--color-slate)]">
                  {isMobileTab
                    ? 'Vertical 3:4 portrait images shown on mobile screens (< 768px). Shared headlines & buttons stay anchored at the bottom-left.'
                    : 'Wide landscape images shown on tablet & desktop screens. Shared headlines, badge & CTAs apply across all slides.'}
                </p>
              </div>
              <Button
                type="button"
                variant="gold"
                size="sm"
                onClick={handleAddSlide}
                className="gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isMobileTab ? 'Add Mobile Slide' : 'Add Desktop Slide'}</span>
              </Button>
            </div>

            {/* Local Device Upload Box */}
            <div className="p-5 border-2 border-dashed border-[var(--color-whisper)] hover:border-[var(--color-gold)] rounded-xl bg-[var(--color-snow)]/60 transition-colors">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[var(--color-gold-light)] flex items-center justify-center text-xl shadow-xs">
                    📁
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--color-ink)]">
                      {isMobileTab
                        ? 'Upload New Mobile Hero Slide (3:4 Portrait)'
                        : 'Upload New Desktop Hero Slide (Landscape)'}
                    </h4>
                    <p className="text-xs text-[var(--color-slate)]">
                      {isMobileTab
                        ? 'Upload an optimized WebP, JPG, or PNG portrait photo to append as a new Mobile Hero slide'
                        : 'Upload any JPG, PNG, or WebP photo to append as a new Desktop Hero slide'}
                    </p>
                  </div>
                </div>
                <div>
                  <input
                    type="file"
                    id={`hero-file-upload-${mediaDeviceTab}`}
                    accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, uploadTarget)}
                  />
                  <label
                    htmlFor={`hero-file-upload-${mediaDeviceTab}`}
                    className={cn(
                      'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-all shadow-xs',
                      isUploadingCurrent
                        ? 'bg-zinc-200 text-zinc-500 cursor-not-allowed'
                        : 'bg-[var(--color-gold)] text-[var(--color-ink)] hover:brightness-105 active:scale-95'
                    )}
                  >
                    {isUploadingCurrent ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-zinc-600 border-t-transparent rounded-full animate-spin" />
                        <span>Uploading Image...</span>
                      </>
                    ) : (
                      <>
                        <span>Choose File from Device</span>
                        <span>↑</span>
                      </>
                    )}
                  </label>
                </div>
              </div>

              {uploadMessage?.target === 'hero' && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    'mt-3 text-xs p-2.5 rounded-md border flex items-center gap-2',
                    uploadMessage.error
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  )}
                >
                  <span>{uploadMessage.text}</span>
                </motion.div>
              )}
            </div>

            {/* Configured Image Slides List */}
            <div className="space-y-4">
              {activeSlides.map((img, idx) => (
                <div
                  key={`${mediaDeviceTab}-${idx}`}
                  className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-white)] shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="gold">
                        {isMobileTab ? `Mobile Slide ${idx + 1}` : `Slide ${idx + 1}`}
                      </Badge>
                      {idx === 0 && (
                        <span className="text-[11px] text-[var(--color-slate)] font-medium">
                          {isMobileTab ? '(Primary Mobile Hero Image)' : '(Primary Hero Image)'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {activeSlides.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMoveSlide(idx, 'up')}
                            disabled={idx === 0}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--color-snow)] hover:bg-[var(--color-whisper)] text-[var(--color-ink)] border border-[var(--color-whisper)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                            title="Move slide up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                            <span>Up</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSlide(idx, 'down')}
                            disabled={idx === activeSlides.length - 1}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--color-snow)] hover:bg-[var(--color-whisper)] text-[var(--color-ink)] border border-[var(--color-whisper)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                            title="Move slide down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                            <span>Down</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlide(idx)}
                            className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 px-2 py-1 hover:bg-rose-50 rounded-lg cursor-pointer ml-1"
                            title="Remove this slide"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-12 gap-3 items-start">
                    <div className="sm:col-span-3">
                      <div
                        className={cn(
                          'relative rounded-lg overflow-hidden border border-[var(--color-whisper)] bg-zinc-900',
                          isMobileTab ? 'w-24 aspect-[3/4] mx-auto sm:mx-0' : 'h-24 sm:h-28'
                        )}
                      >
                        {img.url ? (
                          <Image
                            src={img.url}
                            alt={img.alt || `Slide ${idx + 1}`}
                            fill
                            className={cn('object-cover', isMobileTab ? 'object-top' : 'object-center')}
                            unoptimized
                          />
                        ) : (
                          <div className="h-full flex items-center justify-center text-[10px] text-zinc-500">
                            No image
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-9 space-y-2.5">
                      <Input
                        label={`${isMobileTab ? 'Mobile ' : ''}Slide ${idx + 1} Image URL`}
                        value={img.url}
                        onChange={(e) => handleUpdateSlide(idx, 'url', e.target.value)}
                        placeholder={isMobileTab ? '/images/hero-mobile-mauve-saree.webp' : '/images/hero-new-couture.jpg'}
                      />
                      <Input
                        label={`${isMobileTab ? 'Mobile ' : ''}Slide ${idx + 1} Alt Text (SEO)`}
                        value={img.alt || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'alt', e.target.value)}
                        placeholder={`Angelika Fashions ${isMobileTab ? 'Mobile ' : ''}Slide ${idx + 1}`}
                      />

                      <div>
                        <span className="text-[10px] text-[var(--color-slate)] block mb-1">
                          Apply Preset to {isMobileTab ? 'Mobile ' : ''}Slide {idx + 1}:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {activePresets.map((preset) => (
                            <button
                              key={preset.url}
                              type="button"
                              onClick={() => {
                                handleUpdateSlideFields(idx, {
                                  url: preset.url,
                                  alt: preset.label,
                                });
                              }}
                              className={cn(
                                'px-2 py-0.5 text-[11px] rounded border transition-all',
                                img.url === preset.url
                                  ? 'border-[var(--color-gold)] bg-[var(--color-gold-light)] font-semibold text-[var(--color-ink)]'
                                  : 'border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-slate)] hover:border-gray-400'
                              )}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 mt-1 border-t border-[var(--color-whisper)] flex items-center justify-between text-[11px] text-[var(--color-slate)]">
                    <span>
                      Hero badge, headline, description, and CTA buttons are shared across all desktop &amp; mobile slides.
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('hero')}
                      className="text-[var(--color-gold-text)] font-medium hover:underline shrink-0 ml-3"
                    >
                      Edit Shared Hero Copy →
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleAddSlide}
                className="gap-2 w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {isMobileTab
                    ? `Add Another Mobile Slide (${activeSlides.length + 1})`
                    : `Add Another Desktop Slide (${activeSlides.length + 1})`}
                </span>
              </Button>
            </div>
          </div>
        );
      })()}

      {/* Tab 4: Header Navigation Menu */}
      {activeSubTab === 'navigation' && (
        <div className="space-y-6">
          <div className="p-4 rounded-lg bg-[var(--color-snow)] border border-[var(--color-whisper)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-ink)] mb-1">
                Header Navigation Links &amp; Redirect URLs
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Manage the navigation links and order. Note: Active categories from <span className="font-medium text-[var(--color-ink)]">Products &rarr; Categories</span> are automatically synced first in the top storefront bar, while these CMS links serve as curated overrides &amp; fallback order.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleResetNavigation}>
                Reset to Standard 7
              </Button>
              <Button type="button" size="sm" variant="primary" onClick={handleAddNavItem}>
                + Add Navigation Link
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {(formData.navigation || []).map((item, index) => (
              <div
                key={index}
                className={cn(
                  'p-3.5 rounded-lg border transition-all flex flex-col sm:flex-row items-stretch sm:items-center gap-3',
                  item.is_active !== false
                    ? 'bg-[var(--color-white)] border-[var(--color-whisper)]'
                    : 'bg-zinc-50 border-dashed border-zinc-300 opacity-60'
                )}
              >
                {/* Reorder Buttons */}
                <div className="flex sm:flex-col items-center justify-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMoveNavItem(index, 'up')}
                    className="p-1 rounded text-zinc-500 hover:text-black hover:bg-zinc-100 disabled:opacity-20 disabled:hover:bg-transparent"
                    title="Move Up"
                  >
                    ▲
                  </button>
                  <span className="text-[10px] font-bold text-zinc-400">{index + 1}</span>
                  <button
                    type="button"
                    disabled={index === (formData.navigation?.length || 0) - 1}
                    onClick={() => handleMoveNavItem(index, 'down')}
                    className="p-1 rounded text-zinc-500 hover:text-black hover:bg-zinc-100 disabled:opacity-20 disabled:hover:bg-transparent"
                    title="Move Down"
                  >
                    ▼
                  </button>
                </div>

                {/* Link Label Input */}
                <div className="flex-1">
                  <label className="block text-[10px] font-semibold text-[var(--color-slate)] uppercase tracking-wider mb-1">
                    Navigation Label
                  </label>
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => handleUpdateNavItem(index, 'label', e.target.value)}
                    placeholder="e.g. KURTIS"
                    className="w-full text-xs font-semibold uppercase tracking-wider px-3 py-2 border border-[var(--color-whisper)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--color-gold)]"
                  />
                </div>

                {/* Redirect URL Input */}
                <div className="flex-1">
                  <label className="block text-[10px] font-semibold text-[var(--color-slate)] uppercase tracking-wider mb-1">
                    Redirect URL
                  </label>
                  <input
                    type="text"
                    value={item.href}
                    onChange={(e) => handleUpdateNavItem(index, 'href', e.target.value)}
                    placeholder="/shop/kurtis"
                    className="w-full text-xs font-mono px-3 py-2 border border-[var(--color-whisper)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--color-gold)]"
                  />
                </div>

                {/* Active Checkbox & Delete */}
                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-4">
                  <label className="flex items-center gap-1.5 text-xs text-[var(--color-slate)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.is_active !== false}
                      onChange={(e) => handleUpdateNavItem(index, 'is_active', e.target.checked)}
                      className="rounded text-[var(--color-gold)] focus:ring-[var(--color-gold)]"
                    />
                    <span>Active</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => handleDeleteNavItem(index)}
                    className="p-2 rounded text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                    title="Delete link"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Navigation Bar Preview */}
          <div className="p-4 rounded-lg bg-[var(--color-white)] border border-[var(--color-whisper)] shadow-xs">
            <span className="text-[10px] font-semibold tracking-wider uppercase text-[var(--color-slate)] block mb-2">
              Header Navigation Preview (Desktop)
            </span>
            <div className="flex flex-wrap items-center gap-4 py-2 border-y border-zinc-100">
              {(formData.navigation || [])
                .filter((item) => item.is_active !== false)
                .map((item, idx) => (
                  <span
                    key={idx}
                    className="text-xs font-semibold tracking-wider uppercase text-[var(--color-ink)] hover:text-[var(--color-gold)] cursor-default transition-colors"
                  >
                    {item.label}
                  </span>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Brand Logo & Name */}
      {activeSubTab === 'brand' && (
        <div className="space-y-6">
          <div className="p-4 rounded-lg bg-[var(--color-snow)] border border-[var(--color-whisper)]">
            <h3 className="text-sm font-semibold text-[var(--color-ink)] mb-1">
              Store Branding & Logo
            </h3>
            <p className="text-xs text-[var(--color-slate)]">
              Edit the brand logo image, brand title, and tagline displayed in the top-left of the storefront header.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Brand Name (Header Title)"
              value={formData.brandName}
              onChange={(e) => handleChange('brandName', e.target.value)}
              placeholder="Angelika"
              hint="Main brand wordmark in header"
            />
            <Input
              label="Brand Tagline (Header Sub-label)"
              value={formData.brandTagline}
              onChange={(e) => handleChange('brandTagline', e.target.value)}
              placeholder="FASHIONS"
              hint="Gold uppercase subtitle below brand name"
            />
          </div>

          {/* Local Device Upload Box for Logo */}
          <div className="p-5 border-2 border-dashed border-[var(--color-whisper)] hover:border-[var(--color-gold)] rounded-xl bg-[var(--color-snow)]/60 transition-colors">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[var(--color-gold-light)] flex items-center justify-center text-xl shadow-xs">
                  👑
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[var(--color-ink)]">
                    Upload Logo from Local Device
                  </h4>
                  <p className="text-xs text-[var(--color-slate)]">
                    Select a PNG (with transparent background) or SVG/JPG logo from your computer
                  </p>
                </div>
              </div>
              <div>
                <input
                  type="file"
                  id="logo-file-upload"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'logo')}
                />
                <label
                  htmlFor="logo-file-upload"
                  className={cn(
                    'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-all shadow-xs',
                    uploadingTarget === 'logo'
                      ? 'bg-zinc-200 text-zinc-500 cursor-not-allowed'
                      : 'bg-[var(--color-gold)] text-[var(--color-ink)] hover:brightness-105 active:scale-95'
                  )}
                >
                  {uploadingTarget === 'logo' ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-zinc-600 border-t-transparent rounded-full animate-spin" />
                      <span>Uploading Logo...</span>
                    </>
                  ) : (
                    <>
                      <span>Choose Logo from Device</span>
                      <span>↑</span>
                    </>
                  )}
                </label>
              </div>
            </div>

            {uploadMessage?.target === 'logo' && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  'mt-3 text-xs p-2.5 rounded-md border flex items-center gap-2',
                  uploadMessage.error
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                )}
              >
                <span>{uploadMessage.text}</span>
              </motion.div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Logo Image URL"
              value={formData.logoUrl}
              onChange={(e) => handleChange('logoUrl', e.target.value)}
              placeholder="/images/logo.png"
              hint="Path to the emblem / logo image"
            />
            <Input
              label="Logo Redirect URL"
              value={formData.logoHref}
              onChange={(e) => handleChange('logoHref', e.target.value)}
              placeholder="/"
              hint="Destination when logo is clicked (default: /)"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-ink)] mb-2">
              Logo Presets:
            </label>
            <div className="flex gap-2">
              {PRESET_LOGOS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => handleChange('logoUrl', preset.url)}
                  className={cn(
                    'px-3 py-1.5 text-xs rounded-md border transition-all',
                    formData.logoUrl === preset.url
                      ? 'border-[var(--color-gold)] bg-[var(--color-gold-light)] font-semibold text-[var(--color-ink)]'
                      : 'border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-slate)] hover:border-gray-400'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Logo & Brand Preview */}
          <div className="p-6 rounded-lg bg-[var(--color-snow)] border border-[var(--color-whisper)] flex items-center gap-4">
            {formData.logoUrl ? (
              <img
                src={formData.logoUrl}
                alt={formData.brandName}
                className="h-12 w-auto object-contain rounded"
              />
            ) : null}
            <div className="flex flex-col">
              <span className="font-serif text-xl font-bold tracking-tight text-[var(--color-ink)] leading-none">
                {formData.brandName || 'Angelika'}
              </span>
              <span className="text-[10px] tracking-[0.22em] text-[var(--color-gold)] uppercase font-semibold mt-1">
                {formData.brandTagline || 'FASHIONS'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Styling Concierge Badge */}
      {activeSubTab === 'concierge' && (
        <div className="space-y-6">
          <div className="p-4 rounded-lg bg-[var(--color-snow)] border border-[var(--color-whisper)]">
            <h3 className="text-sm font-semibold text-[var(--color-ink)] mb-1">
              Bespoke Styling Concierge (Bottom Right Floating Badge)
            </h3>
            <p className="text-xs text-[var(--color-slate)]">
              Edit the floating concierge badge shown in the bottom right corner of Image 1.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Concierge Title"
              value={formData.conciergeTitle}
              onChange={(e) => handleChange('conciergeTitle', e.target.value)}
              placeholder="Vidhya's Concierge"
            />
            <Input
              label="Concierge Subtitle"
              value={formData.conciergeSubtitle}
              onChange={(e) => handleChange('conciergeSubtitle', e.target.value)}
              placeholder="Bespoke Styling Chat"
            />
          </div>

          <Input
            label="WhatsApp Number (With country code)"
            value={formData.conciergeWhatsApp}
            onChange={(e) => handleChange('conciergeWhatsApp', e.target.value)}
            placeholder="+91 98201 44510"
            hint="Used when clients tap the concierge button for styling advice"
          />

          {/* WhatsApp Floating Button Preview */}
          <div className="p-6 rounded-lg bg-zinc-900 flex justify-end">
            <div className="relative w-12 h-12 flex items-center justify-center flex-shrink-0 cursor-pointer drop-shadow-[0_4px_16px_rgba(37,211,102,0.4)]">
              <WhatsAppIcon className="w-12 h-12" />
            </div>
          </div>
        </div>
      )}

      {/* Action Footer Buttons */}
      <div className="pt-6 border-t border-[var(--color-whisper)] flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link
          href="/"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-[var(--color-slate)] hover:text-[var(--color-gold)] flex items-center gap-1 font-medium order-2 sm:order-1"
        >
          <span>Open Main UI in New Tab (Image 1)</span>
          <span>↗</span>
        </Link>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end order-1 sm:order-2">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            disabled={isSaving}
            onClick={handleSave}
            className="min-w-[140px]"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </div>
  );
}
