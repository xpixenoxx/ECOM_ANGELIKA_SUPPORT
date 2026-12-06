'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Image as ImageIcon,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';
import { mergeSyncedAboutPageContent } from '@/lib/utils/about-sync';
import type {
  AboutPageContent,
  AboutValueItem,
  SiteContent,
} from '@/lib/actions/site-content-types';

function AdminFormField({
  label,
  value,
  onChange,
  placeholder = '',
  type = 'text',
  prefix,
  helperText,
  disabled = false,
  className = '',
}: {
  label: string;
  value?: string | number;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  prefix?: string;
  helperText?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <label className="block text-xs font-semibold text-[var(--color-ink)] tracking-wide">
        {label}
      </label>
      <div className="relative flex items-center">
        {prefix && (
          <span className="absolute left-3 text-xs font-medium text-[var(--color-slate)] select-none pointer-events-none">
            {prefix}
          </span>
        )}
        <input
          type={type}
          disabled={disabled}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            'w-full h-10 text-xs px-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] placeholder:text-[var(--color-mist)] focus:outline-none focus:border-[var(--color-gold)] focus:ring-1 focus:ring-[var(--color-gold)] transition-colors',
            prefix && 'pl-7',
            disabled && 'opacity-60 cursor-not-allowed bg-[var(--color-snow)]'
          )}
        />
      </div>
      {helperText && (
        <p className="text-[10px] text-[var(--color-slate)] leading-tight">{helperText}</p>
      )}
    </div>
  );
}

function ImageUploader({
  imageUrl,
  onChange,
  aspectRatio = 'aspect-[16/9]',
  title = 'Image',
  defaultFallbackUrl,
}: {
  imageUrl: string;
  onChange: (url: string) => void;
  aspectRatio?: string;
  title?: string;
  defaultFallbackUrl?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pasteSuccess, setPasteSuccess] = useState(false);

  const uploadFile = async (file: File) => {
    setIsUploading(true);
    setUploadError(null);

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'about');

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: fd,
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        onChange(data.url);
        setPasteSuccess(true);
        setTimeout(() => setPasteSuccess(false), 3000);
        return;
      }
      setUploadError(data.error || 'Image upload failed. Paste an image URL instead.');
    } catch {
      setUploadError('Network error uploading image. Paste an image URL instead.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setUploadError('Only image files are allowed');
        return;
      }
      uploadFile(file);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-[var(--color-ink)]">
          {title}
        </label>
        {pasteSuccess && (
          <span className="text-[10px] text-emerald-600 font-medium">Image loaded</span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
        <div className="sm:col-span-4 lg:col-span-3">
          <div
            className={cn(
              'relative w-full rounded-xl overflow-hidden border border-[var(--color-whisper)] bg-[var(--color-snow)] shadow-inner group',
              aspectRatio
            )}
          >
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-[var(--color-slate)]">
                <ImageIcon className="w-5 h-5 mb-1 opacity-60" />
                <span className="text-[10px]">No image selected</span>
              </div>
            )}
            {isUploading && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xs font-medium">
                Uploading...
              </div>
            )}
          </div>
        </div>

        <div className="sm:col-span-8 lg:col-span-9 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--color-ink)] text-white hover:bg-[var(--color-ink)]/90 transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload New File</span>
            </button>
            {defaultFallbackUrl && imageUrl !== defaultFallbackUrl && (
              <button
                type="button"
                onClick={() => onChange(defaultFallbackUrl)}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            )}
            <span className="text-[11px] text-[var(--color-slate)]">
              Supports JPG, PNG, WebP up to 10MB
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase font-bold text-[var(--color-slate)] tracking-wider">
              Or Paste Direct Image URL
            </label>
            <input
              type="text"
              value={imageUrl || ''}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https://... or /images/..."
              className="w-full h-9 text-xs px-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] font-mono placeholder:font-sans placeholder:text-[var(--color-mist)] focus:outline-none focus:border-[var(--color-gold)] focus:ring-1 focus:ring-[var(--color-gold)] transition-colors"
            />
          </div>

          {uploadError && (
            <p className="text-[11px] text-rose-600 font-medium">{uploadError}</p>
          )}
        </div>
      </div>
    </div>
  );
}

const DEFAULT_ABOUT_DATA: AboutPageContent = {
  hero: {
    badge: 'THE HOUSE OF ANGELIKA',
    establishedText: 'EST. 2019',
    title: 'Crafted with Intention, Worn with Pride',
    titleHighlight1: 'Intention',
    titleHighlight2: 'Pride',
    description:
      'Angelika Fashions began with a simple belief: ethnic wear should make you feel like the best version of yourself - rooted, radiant, and entirely you.',
    backgroundImage: '/images/hero-banner-luxury.jpg',
    imageCaption: 'Handloom Katan & Pure Zari Couture',
    highlights: ['40+ Master Looms', '100% Pure Handloom', 'Bengaluru'],
    primaryCtaText: 'Explore Collection',
    primaryCtaLink: '/shop',
    secondaryCtaText: "Vidhya's Picks",
    secondaryCtaLink: '/vidhyas-picks',
    scrollText: 'The Founder',
  },
  founderNote: {
    badge: 'A Note from Vidhya',
    title: 'Why Angelika Exists',
    image: '/images/vidhya-story.jpg',
    founderName: 'Vidhya',
    founderRole: 'Founder & Creative Director',
    quote: '"I started Angelika because I couldn\'t find ethnic wear that felt like me."',
    quotePart1: '"I started Angelika because I couldn\'t find ethnic wear that felt like me."',
    quotePart2: '',
    quotePart3: '',
    quoteAuthor: '— Vidhya, Founder & Creative Director',
    storyParagraphs: [
      "Growing up in a family where textiles were dinner table conversation, I learned early that fabric carries memory. My grandmother's Banarasi sarees, my mother's hand-block printed kurtas - each piece held a story.",
      "But when I started shopping for myself, I found a gap. Mass-market ethnic wear felt impersonal - synthetic fabrics, generic prints, sizing that never quite worked. The luxury boutiques were beautiful but intimidating, with price tags that didn't reflect the craft.",
      "Angelika was born from that gap. We work directly with artisan clusters - no middlemen, no markup games. I personally approve every design, every colorway, every stitch. When you wear Angelika, you're wearing something I'd proudly wear to my own cousin's wedding.",
      "This isn't just a brand. It's a promise: authentic craftsmanship, honest pricing, and a personal relationship with every woman who chooses us. Welcome to the family.",
    ],
    ctaText: 'Chat with Vidhya',
    ctaLink: 'https://wa.me/919704644780?text=Hi%20Vidhya',
    secondaryCtaText: 'Shop Collection',
    secondaryCtaLink: '/shop',
  },
  values: {
    badge: 'OUR ETHOS',
    title: 'What We Stand For',
    items: [
      {
        title: 'Authentic Craftsmanship',
        description:
          'Every piece is sourced directly from artisan clusters across India - Banaras, Chanderi, Jaipur, and beyond. We honor generations of handloom weaving, block printing, and embroidery traditions.',
      },
      {
        title: 'Personal Curation',
        description:
          'Vidhya personally selects every design, fabric, and color. No mass-produced trends - only pieces she would wear herself and gift to the women in her life.',
      },
      {
        title: 'Timeless Over Trendy',
        description:
          'We create heirlooms, not fast fashion. Our silhouettes transcend seasons - a Banarasi saree today will be just as beautiful twenty years from now.',
      },
      {
        title: 'Community First',
        description:
          'Every purchase supports artisan livelihoods. We work on fair-trade principles, ensuring craftspeople receive recognition and fair compensation for their mastery.',
      },
    ],
  },
  seo: {
    metaTitle: 'Our Story | Angelika Fashions',
    metaDescription:
      'Discover the story behind Angelika Fashions - founded by Vidhya, bringing premium ethnic wear with a personal touch.',
  },
};

const PRESET_HERO_IMAGES = [
  { label: 'Sunlit Sandstone Saree (Default)', url: '/images/hero-banner-luxury.jpg' },
  { label: 'Courtyard Banarasi Silk', url: '/images/hero-bg.jpg' },
  { label: 'Bridal Couture Silhouette', url: '/images/auth-editorial-couture.jpg' },
  { label: 'Handloom Mauve Saree', url: '/images/hero-mauve-saree.jpg' },
  { label: 'Vidhya in Atelier', url: '/images/vidhya-story.jpg' },
];

const PRESET_PORTRAIT_IMAGES = [
  { label: 'Vidhya Portrait (Default)', url: '/images/vidhya-story.jpg' },
  { label: 'Studio Portrait', url: '/images/team-vidhya.jpg' },
];

function moveArrayItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= list.length) return list;
  const copy = [...list];
  const current = copy[index]!;
  copy[index] = copy[nextIndex]!;
  copy[nextIndex] = current;
  return copy;
}

export function AboutPageEditor({
  onCancel,
  onSaved,
}: {
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const [formData, setFormData] = useState<AboutPageContent>(DEFAULT_ABOUT_DATA);
  const [activeTab, setActiveTab] = useState<'hero' | 'founder' | 'values' | 'seo'>('hero');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/admin/content');
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.content) {
            const siteContent = json.content as SiteContent;
            const rawAbout = siteContent['about-page'];
            const hasSavedAbout = Boolean((rawAbout as Record<string, unknown> | undefined)?.['_updated_at']);
            const merged = mergeSyncedAboutPageContent(siteContent);

            const parsedAuthorParts = (rawAbout?.founderNote?.quoteAuthor || '')
              .replace(/^[—–-]\s*/, '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);

            const initialHeroImage =
              rawAbout?.hero?.backgroundImage && !rawAbout.hero.backgroundImage.includes('about-hero.jpg')
                ? rawAbout.hero.backgroundImage
                : DEFAULT_ABOUT_DATA.hero.backgroundImage;

            const initialAnchorText =
              rawAbout?.hero?.scrollText &&
              rawAbout.hero.scrollText !== 'Scroll to discover our journey →'
                ? rawAbout.hero.scrollText
                : DEFAULT_ABOUT_DATA.hero.scrollText;

            const initialHighlights =
              Array.isArray(rawAbout?.hero?.highlights) &&
              (rawAbout.hero.highlights.length > 0 || hasSavedAbout)
                ? rawAbout.hero.highlights
                : DEFAULT_ABOUT_DATA.hero.highlights || [];

            const initialStoryParagraphs =
              Array.isArray(merged.founderNote?.storyParagraphs) &&
              (merged.founderNote.storyParagraphs.length > 0 || hasSavedAbout)
                ? merged.founderNote.storyParagraphs
                : DEFAULT_ABOUT_DATA.founderNote.storyParagraphs;

            const initialValues =
              Array.isArray(rawAbout?.values?.items) &&
              (rawAbout.values.items.length > 0 || hasSavedAbout)
                ? rawAbout.values.items
                : DEFAULT_ABOUT_DATA.values.items;

            const combinedQuote = (
              typeof rawAbout?.founderNote?.quote === 'string'
                ? rawAbout.founderNote.quote
                : [
                    merged.founderNote?.quotePart1,
                    merged.founderNote?.quotePart2,
                    merged.founderNote?.quotePart3,
                  ]
                    .filter(Boolean)
                    .join(' ')
            ).trim();

            if (isMounted) {
              setFormData({
                hero: {
                  ...DEFAULT_ABOUT_DATA.hero,
                  ...(rawAbout?.hero || {}),
                  backgroundImage: initialHeroImage,
                  scrollText: initialAnchorText,
                  highlights: initialHighlights,
                },
                founderNote: {
                  ...DEFAULT_ABOUT_DATA.founderNote,
                  ...(rawAbout?.founderNote || {}),
                  image: merged.founderNote.image || DEFAULT_ABOUT_DATA.founderNote.image,
                  founderName:
                    rawAbout?.founderNote?.founderName !== undefined
                      ? rawAbout.founderNote.founderName
                      : merged._founderName || parsedAuthorParts[0] || 'Vidhya',
                  founderRole:
                    rawAbout?.founderNote?.founderRole !== undefined
                      ? rawAbout.founderNote.founderRole
                      : merged._founderRole || parsedAuthorParts[1] || 'Founder & Creative Director',
                  quote: combinedQuote,
                  quotePart1: combinedQuote,
                  quotePart2: '',
                  quotePart3: '',
                  storyParagraphs: initialStoryParagraphs,
                  ctaText:
                    rawAbout?.founderNote?.ctaText !== undefined
                      ? rawAbout.founderNote.ctaText
                      : merged.founderNote.ctaText ?? DEFAULT_ABOUT_DATA.founderNote.ctaText,
                  ctaLink: merged.founderNote.ctaLink || DEFAULT_ABOUT_DATA.founderNote.ctaLink,
                  secondaryCtaText:
                    rawAbout?.founderNote?.secondaryCtaText !== undefined
                      ? rawAbout.founderNote.secondaryCtaText
                      : DEFAULT_ABOUT_DATA.founderNote.secondaryCtaText,
                  secondaryCtaLink:
                    rawAbout?.founderNote?.secondaryCtaLink !== undefined
                      ? rawAbout.founderNote.secondaryCtaLink
                      : DEFAULT_ABOUT_DATA.founderNote.secondaryCtaLink,
                },
                values: {
                  badge:
                    rawAbout?.values?.badge !== undefined
                      ? rawAbout.values.badge === 'OUR VALUES'
                        ? 'OUR ETHOS'
                        : rawAbout.values.badge
                      : DEFAULT_ABOUT_DATA.values.badge,
                  title: rawAbout?.values?.title ?? DEFAULT_ABOUT_DATA.values.title,
                  items: initialValues,
                },
                seo: {
                  ...DEFAULT_ABOUT_DATA.seo,
                  ...(rawAbout?.seo || {}),
                },
              });
            }
          }
        }
      } catch (err) {
        console.error('Failed to load about-page content:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);

    const cleanQuote = (formData.founderNote.quote || '').trim();
    const cleanName = (formData.founderNote.founderName || '').trim();
    const cleanRole = (formData.founderNote.founderRole || '').trim();
    const authorLine = [cleanName, cleanRole].filter(Boolean).join(', ');

    const payload: AboutPageContent = {
      hero: {
        ...formData.hero,
        highlights: (formData.hero.highlights || []).map((h) => h.trim()).filter(Boolean),
      },
      founderNote: {
        ...formData.founderNote,
        founderName: cleanName,
        founderRole: cleanRole,
        quote: cleanQuote,
        quotePart1: cleanQuote,
        quotePart2: '',
        quotePart3: '',
        quoteAuthor: authorLine ? `— ${authorLine}` : '',
        storyParagraphs: (formData.founderNote.storyParagraphs || [])
          .map((p) => p.trim())
          .filter(Boolean),
      },
      values: {
        ...formData.values,
        items: (formData.values.items || []).filter(
          (item) => item.title.trim().length > 0 || item.description.trim().length > 0
        ),
      },
      seo: formData.seo,
    };

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: 'about-page',
          data: payload,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFormData(payload);
        setStatusMessage({
          type: 'success',
          text: 'About Us Page updates saved live! Refresh /about to see changes.',
        });
        onSaved();
      } else {
        setStatusMessage({
          type: 'error',
          text: data.error || 'Failed to save changes. Please try again.',
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Network error saving changes.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Hero highlight helpers
  const heroHighlights = formData.hero.highlights || [];
  const handleAddHighlight = () => {
    setFormData((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        highlights: [...(prev.hero.highlights || []), 'New Atelier Proof'],
      },
    }));
  };
  const handleUpdateHighlight = (index: number, val: string) => {
    setFormData((prev) => {
      const next = [...(prev.hero.highlights || [])];
      next[index] = val;
      return { ...prev, hero: { ...prev.hero, highlights: next } };
    });
  };
  const handleRemoveHighlight = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        highlights: (prev.hero.highlights || []).filter((_, i) => i !== index),
      },
    }));
  };
  const handleMoveHighlight = (index: number, dir: -1 | 1) => {
    setFormData((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        highlights: moveArrayItem(prev.hero.highlights || [], index, dir),
      },
    }));
  };

  // Founder story paragraph helpers
  const storyParagraphs = formData.founderNote.storyParagraphs || [];
  const handleAddParagraph = () => {
    setFormData((prev) => ({
      ...prev,
      founderNote: {
        ...prev.founderNote,
        storyParagraphs: [...prev.founderNote.storyParagraphs, ''],
      },
    }));
  };
  const handleUpdateParagraph = (index: number, val: string) => {
    setFormData((prev) => {
      const next = [...prev.founderNote.storyParagraphs];
      next[index] = val;
      return {
        ...prev,
        founderNote: { ...prev.founderNote, storyParagraphs: next },
      };
    });
  };
  const handleRemoveParagraph = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      founderNote: {
        ...prev.founderNote,
        storyParagraphs: prev.founderNote.storyParagraphs.filter((_, i) => i !== index),
      },
    }));
  };
  const handleMoveParagraph = (index: number, dir: -1 | 1) => {
    setFormData((prev) => ({
      ...prev,
      founderNote: {
        ...prev.founderNote,
        storyParagraphs: moveArrayItem(prev.founderNote.storyParagraphs, index, dir),
      },
    }));
  };

  // Ethos item helpers
  const handleUpdateValueItem = (index: number, field: keyof AboutValueItem, val: string) => {
    setFormData((prev) => {
      const items = [...prev.values.items];
      const target = items[index];
      if (!target) return prev;
      items[index] = { ...target, [field]: val };
      return {
        ...prev,
        values: { ...prev.values, items },
      };
    });
  };

  const handleAddValueItem = () => {
    const newItem: AboutValueItem = {
      title: 'New Ethos Tenet',
      description: 'Describe the core craft principle or boutique promise here.',
    };
    setFormData((prev) => ({
      ...prev,
      values: { ...prev.values, items: [...prev.values.items, newItem] },
    }));
  };

  const handleRemoveValueItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      values: { ...prev.values, items: prev.values.items.filter((_, i) => i !== index) },
    }));
  };

  const handleMoveValueItem = (index: number, dir: -1 | 1) => {
    setFormData((prev) => ({
      ...prev,
      values: { ...prev.values, items: moveArrayItem(prev.values.items, index, dir) },
    }));
  };

  if (isLoading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[var(--color-gold)] border-t-transparent animate-spin" />
        <p className="text-xs font-medium text-[var(--color-slate)]">Loading About Page content...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-[var(--color-ink)] via-[#2B231C] to-[var(--color-ink)] text-white shadow-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-[var(--color-gold)]/30">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full bg-[var(--color-gold)] text-[var(--color-ink)] text-[10px] font-bold uppercase tracking-wider">
              Brand Boutique Story
            </span>
            <Badge variant="outline" className="text-white/80 border-white/20 text-[10px]">
              /about
            </Badge>
          </div>
          <h2 className="text-lg font-serif font-medium tracking-tight text-white flex items-center gap-2">
            <span>About Us Page Editor</span>
          </h2>
          <p className="text-xs text-white/70">
            Add, edit, or delete every element rendered on /about: Hero Spread, Founder Letter, House Ethos, and SEO metadata.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/about"
            target="_blank"
            className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors flex items-center gap-1.5"
          >
            <span>Live Storefront</span>
            <span className="text-[11px]">↗</span>
          </Link>
          {onCancel && (
            <Button variant="outline" size="sm" onClick={onCancel} className="text-xs text-white border-white/30 hover:bg-white/10">
              Close
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="text-xs bg-[var(--color-gold)] text-[var(--color-ink)] hover:bg-[var(--color-gold)]/90 font-semibold"
          >
            {isSaving ? 'Saving Changes...' : 'Save All Changes'}
          </Button>
        </div>
      </div>

      {/* Status notification */}
      {statusMessage && (
        <div
          className={cn(
            'p-3.5 rounded-xl text-xs font-medium flex items-center justify-between shadow-xs',
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          )}
        >
          <span>{statusMessage.text}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-[11px] underline opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Editor Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[var(--color-snow)] rounded-xl border border-[var(--color-whisper)] overflow-x-auto no-scrollbar">
        {[
          { id: 'hero', label: `Hero Spread (${heroHighlights.length})` },
          { id: 'founder', label: `Founder — Vidhya (${storyParagraphs.length})` },
          { id: 'values', label: `House Ethos (${formData.values.items.length})` },
          { id: 'seo', label: 'SEO Metadata' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as 'hero' | 'founder' | 'values' | 'seo')}
            className={cn(
              'px-4 py-2 text-xs font-medium rounded-lg transition-all shrink-0 flex items-center gap-1.5 cursor-pointer',
              activeTab === tab.id
                ? 'bg-white text-[var(--color-ink)] shadow-xs font-semibold border border-[var(--color-whisper)]'
                : 'text-[var(--color-slate)] hover:text-[var(--color-ink)] hover:bg-white/60'
            )}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: HERO SPREAD */}
      {activeTab === 'hero' && (
        <div className="p-6 rounded-2xl bg-white border border-[var(--color-whisper)] shadow-xs space-y-6">
          <div className="border-b border-[var(--color-whisper)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">Movement I — Hero Spread</h3>
            <p className="text-xs text-[var(--color-slate)]">
              Left folio copy, italic headline accents, bottom proof strip, and right-side hero photograph on /about.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminFormField
              label="Top Eyebrow Badge"
              value={formData.hero.badge}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, badge: val } }))}
              placeholder="e.g. THE HOUSE OF ANGELIKA"
              helperText="Leave blank to hide top-left eyebrow label."
            />
            <AdminFormField
              label="Top-Right Established Tag"
              value={formData.hero.establishedText ?? ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, establishedText: val } }))}
              placeholder="e.g. EST. 2019"
              helperText="Leave blank to hide top-right tag."
            />
          </div>

          <AdminFormField
            label="Hero Main Title"
            value={formData.hero.title}
            onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, title: val } }))}
            placeholder="e.g. Crafted with Intention, Worn with Pride"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminFormField
              label="Italic Accent Word 1"
              value={formData.hero.titleHighlight1 || ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, titleHighlight1: val } }))}
              placeholder="e.g. Intention"
              helperText="Matching word in Hero Title turns gold italic."
            />
            <AdminFormField
              label="Italic Accent Word 2"
              value={formData.hero.titleHighlight2 || ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, titleHighlight2: val } }))}
              placeholder="e.g. Pride"
              helperText="Leave blank for no second accent word."
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--color-ink)]">
              Hero Subtitle / Description
            </label>
            <textarea
              rows={3}
              value={formData.hero.description}
              onChange={(e) => setFormData((p) => ({ ...p, hero: { ...p.hero, description: e.target.value } }))}
              className="w-full text-xs p-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] placeholder:text-[var(--color-mist)] focus:outline-none focus:border-[var(--color-gold)] transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminFormField
              label="Primary CTA Text"
              value={formData.hero.primaryCtaText ?? ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, primaryCtaText: val } }))}
              helperText="Clear text to hide primary CTA link."
            />
            <AdminFormField
              label="Primary CTA Link"
              value={formData.hero.primaryCtaLink ?? ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, primaryCtaLink: val } }))}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminFormField
              label="Secondary CTA Text"
              value={formData.hero.secondaryCtaText ?? ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, secondaryCtaText: val } }))}
              helperText="Clear text to hide secondary CTA link."
            />
            <AdminFormField
              label="Secondary CTA Link"
              value={formData.hero.secondaryCtaLink ?? ''}
              onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, secondaryCtaLink: val } }))}
            />
          </div>

          {/* Bottom Proof Strip (Add / Edit / Delete) */}
          <div className="p-4 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink)]">
                  Bottom Proof Strip ({heroHighlights.length})
                </h4>
                <p className="text-[11px] text-[var(--color-slate)]">
                  Short trust highlights shown at the bottom of the left hero column (e.g. 40+ Master Looms).
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddHighlight}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[var(--color-gold)] text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-gold)]/10 transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--color-gold-text)]" />
                <span>Add Highlight</span>
              </button>
            </div>

            {heroHighlights.length === 0 ? (
              <p className="text-xs text-[var(--color-slate)] italic py-2">
                No proof highlights — this bottom bar will be hidden on /about.
              </p>
            ) : (
              <div className="space-y-2">
                {heroHighlights.map((highlight, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-[var(--color-slate)] w-5 text-center">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={highlight}
                      onChange={(e) => handleUpdateHighlight(idx, e.target.value)}
                      placeholder="e.g. 100% Pure Handloom"
                      className="flex-1 h-9 text-xs px-3 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleMoveHighlight(idx, -1)}
                      disabled={idx === 0}
                      className="p-2 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveHighlight(idx, 1)}
                      disabled={idx === heroHighlights.length - 1}
                      className="p-2 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveHighlight(idx)}
                      className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      title="Delete highlight"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Editorial Photograph & Overlay Captions */}
          <div className="space-y-4 pt-2 border-t border-[var(--color-whisper)]">
            <ImageUploader
              title="Hero Editorial Photograph"
              aspectRatio="aspect-[16/7]"
              imageUrl={formData.hero.backgroundImage}
              defaultFallbackUrl={DEFAULT_ABOUT_DATA.hero.backgroundImage}
              onChange={(url) => setFormData((p) => ({ ...p, hero: { ...p.hero, backgroundImage: url } }))}
            />
            <div className="flex flex-wrap gap-2">
              {PRESET_HERO_IMAGES.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setFormData((p) => ({ ...p, hero: { ...p.hero, backgroundImage: preset.url } }))}
                  className={cn(
                    'px-2.5 py-1 text-[11px] rounded-md border transition-all cursor-pointer',
                    formData.hero.backgroundImage === preset.url
                      ? 'border-[var(--color-gold)] bg-[var(--color-gold)]/10 text-[var(--color-ink)] font-semibold'
                      : 'border-[var(--color-whisper)] bg-[var(--color-snow)] text-[var(--color-slate)] hover:bg-white'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AdminFormField
                label="Image Bottom-Left Caption"
                value={formData.hero.imageCaption ?? ''}
                onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, imageCaption: val } }))}
                placeholder="e.g. Handloom Katan & Pure Zari Couture"
                helperText="Clear to hide caption over hero photo."
              />
              <AdminFormField
                label="Image Bottom-Right Anchor Link Text"
                value={formData.hero.scrollText ?? ''}
                onChange={(val) => setFormData((p) => ({ ...p, hero: { ...p.hero, scrollText: val } }))}
                placeholder="e.g. The Founder"
                helperText="Scrolls smoothly down to Movement II (#founder). Clear to hide."
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FOUNDER — VIDHYA */}
      {activeTab === 'founder' && (
        <div className="p-6 rounded-2xl bg-white border border-[var(--color-whisper)] shadow-xs space-y-6">
          <div className="border-b border-[var(--color-whisper)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">Movement II — Founder &amp; Narrative</h3>
            <p className="text-xs text-[var(--color-slate)]">
              Left sticky portrait card (name, role, quote, and CTAs) and right editorial letter paragraphs on /about.
            </p>
          </div>

          <ImageUploader
            title="Founder Portrait Image (481 × 602 Editorial Frame)"
            aspectRatio="aspect-[4/5]"
            imageUrl={formData.founderNote.image}
            defaultFallbackUrl={DEFAULT_ABOUT_DATA.founderNote.image}
            onChange={(url) => setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, image: url } }))}
          />
          <div className="flex flex-wrap gap-2">
            {PRESET_PORTRAIT_IMAGES.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, image: preset.url } }))}
                className={cn(
                  'px-2.5 py-1 text-[11px] rounded-md border transition-all cursor-pointer',
                  formData.founderNote.image === preset.url
                    ? 'border-[var(--color-gold)] bg-[var(--color-gold)]/10 text-[var(--color-ink)] font-semibold'
                    : 'border-[var(--color-whisper)] bg-[var(--color-snow)] text-[var(--color-slate)] hover:bg-white'
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Identity & Quote Card */}
          <div className="p-4 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink)]">
              Founder Identity &amp; Pull Quote
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AdminFormField
                label="Founder Name"
                value={formData.founderNote.founderName ?? ''}
                onChange={(val) =>
                  setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, founderName: val } }))
                }
                placeholder="e.g. Vidhya"
              />
              <AdminFormField
                label="Founder Role / Title"
                value={formData.founderNote.founderRole ?? ''}
                onChange={(val) =>
                  setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, founderRole: val } }))
                }
                placeholder="e.g. Founder & Creative Director"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[var(--color-ink)]">
                  Founder Pull Quote
                </label>
                {formData.founderNote.quote && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((p) => ({
                        ...p,
                        founderNote: { ...p.founderNote, quote: '', quotePart1: '', quotePart2: '', quotePart3: '' },
                      }))
                    }
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove Quote
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={formData.founderNote.quote ?? ''}
                onChange={(e) =>
                  setFormData((p) => ({
                    ...p,
                    founderNote: { ...p.founderNote, quote: e.target.value },
                  }))
                }
                placeholder='e.g. "I started Angelika because I couldn&apos;t find ethnic wear that felt like me."'
                className="w-full text-xs p-3 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AdminFormField
                label="Primary Portrait CTA (WhatsApp)"
                value={formData.founderNote.ctaText ?? ''}
                onChange={(val) => setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, ctaText: val } }))}
                placeholder="e.g. Chat with Vidhya"
                helperText="Clear text to hide."
              />
              <AdminFormField
                label="Primary CTA Link"
                value={formData.founderNote.ctaLink ?? ''}
                onChange={(val) => setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, ctaLink: val } }))}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AdminFormField
                label="Secondary Portrait CTA"
                value={formData.founderNote.secondaryCtaText ?? ''}
                onChange={(val) =>
                  setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, secondaryCtaText: val } }))
                }
                placeholder="e.g. Shop Collection"
                helperText="Clear text to hide."
              />
              <AdminFormField
                label="Secondary CTA Link"
                value={formData.founderNote.secondaryCtaLink ?? ''}
                onChange={(val) =>
                  setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, secondaryCtaLink: val } }))
                }
                placeholder="/shop"
              />
            </div>
          </div>

          {/* Right Column Editorial Narrative */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminFormField
              label="Narrative Eyebrow"
              value={formData.founderNote.badge}
              onChange={(val) => setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, badge: val } }))}
              placeholder="e.g. A Note from Vidhya"
            />
            <AdminFormField
              label="Narrative Heading"
              value={formData.founderNote.title}
              onChange={(val) => setFormData((p) => ({ ...p, founderNote: { ...p.founderNote, title: val } }))}
              placeholder="e.g. Why Angelika Exists"
            />
          </div>

          {/* Story Paragraphs (Add / Edit / Move / Delete) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink)]">
                  Story Paragraphs ({storyParagraphs.length})
                </span>
                <p className="text-[11px] text-[var(--color-slate)]">
                  First paragraph automatically renders with a gold editorial drop-cap.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddParagraph}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[var(--color-gold)] text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-gold)]/10 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--color-gold-text)]" />
                <span>Add Paragraph</span>
              </button>
            </div>

            {storyParagraphs.length === 0 ? (
              <p className="text-xs text-[var(--color-slate)] italic p-4 rounded-xl border border-dashed border-[var(--color-whisper)] text-center">
                No narrative paragraphs — click &ldquo;Add Paragraph&rdquo; to write Vidhya&apos;s story.
              </p>
            ) : (
              <div className="space-y-3">
                {storyParagraphs.map((para, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-gold)]">
                        Paragraph #{idx + 1}
                        {idx === 0 ? ' (Drop-Cap Opening)' : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMoveParagraph(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-md border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveParagraph(idx, 1)}
                          disabled={idx === storyParagraphs.length - 1}
                          className="p-1.5 rounded-md border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveParagraph(idx)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 text-[11px] font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={para}
                      onChange={(e) => handleUpdateParagraph(idx, e.target.value)}
                      placeholder="Write paragraph text..."
                      className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-ink)] leading-relaxed focus:outline-none focus:border-[var(--color-gold)]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HOUSE ETHOS */}
      {activeTab === 'values' && (
        <div className="p-6 rounded-2xl bg-white border border-[var(--color-whisper)] shadow-xs space-y-6">
          <div className="border-b border-[var(--color-whisper)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">House Ethos</h3>
            <p className="text-xs text-[var(--color-slate)]">
              Add, reorder, edit, or delete the numbered ethos tenets rendered below Vidhya&apos;s letter on /about.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AdminFormField
              label="Section Eyebrow"
              value={formData.values.badge}
              onChange={(val) => setFormData((p) => ({ ...p, values: { ...p.values, badge: val } }))}
              placeholder="e.g. OUR ETHOS"
            />
            <AdminFormField
              label="Section Italic Subtitle"
              value={formData.values.title}
              onChange={(val) => setFormData((p) => ({ ...p, values: { ...p.values, title: val } }))}
              placeholder="e.g. What We Stand For"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink)]">
                Ethos Tenets ({formData.values.items.length})
              </span>
              <button
                type="button"
                onClick={handleAddValueItem}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[var(--color-gold)] text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-gold)]/10 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--color-gold-text)]" />
                <span>Add Tenet</span>
              </button>
            </div>

            {formData.values.items.length === 0 ? (
              <p className="text-xs text-[var(--color-slate)] italic p-4 rounded-xl border border-dashed border-[var(--color-whisper)] text-center">
                No ethos tenets — the House Ethos section will be hidden on /about until you add one.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {formData.values.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)] space-y-3 relative"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[var(--color-gold)] uppercase tracking-wider">
                        {String(idx + 1).padStart(2, '0')} &middot; Tenet
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMoveValueItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-md border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
                          title="Move left/up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveValueItem(idx, 1)}
                          disabled={idx === formData.values.items.length - 1}
                          className="p-1.5 rounded-md border border-[var(--color-whisper)] bg-white text-[var(--color-slate)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
                          title="Move right/down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveValueItem(idx)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 text-[11px] font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    <AdminFormField
                      label="Tenet Title"
                      value={item.title}
                      onChange={(val) => handleUpdateValueItem(idx, 'title', val)}
                    />

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[var(--color-ink)] block">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        value={item.description}
                        onChange={(e) => handleUpdateValueItem(idx, 'description', e.target.value)}
                        className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SEO METADATA */}
      {activeTab === 'seo' && (
        <div className="p-6 rounded-2xl bg-white border border-[var(--color-whisper)] shadow-xs space-y-6">
          <div className="border-b border-[var(--color-whisper)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">Search Engine Optimization (SEO)</h3>
            <p className="text-xs text-[var(--color-slate)]">
              Configure meta tags and descriptions for Google and social previews on /about.
            </p>
          </div>

          <div className="space-y-1">
            <AdminFormField
              label="Meta Title"
              value={formData.seo.metaTitle}
              onChange={(val) => setFormData((p) => ({ ...p, seo: { ...p.seo, metaTitle: val } }))}
              helperText={`${formData.seo.metaTitle.length} / 60 recommended characters`}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--color-ink)]">
              Meta Description
            </label>
            <textarea
              rows={3}
              value={formData.seo.metaDescription}
              onChange={(e) => setFormData((p) => ({ ...p, seo: { ...p.seo, metaDescription: e.target.value } }))}
              className="w-full text-xs p-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)]"
            />
            <p className="text-[10px] text-[var(--color-slate)]">
              {formData.seo.metaDescription.length} / 160 recommended characters
            </p>
          </div>
        </div>
      )}

      {/* Bottom Save Bar */}
      <div className="p-4 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] flex items-center justify-between">
        <span className="text-xs text-[var(--color-slate)]">
          All modifications are saved live into your store content.
        </span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button variant="outline" size="sm" onClick={onCancel} className="text-xs">
              Cancel
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="text-xs bg-[var(--color-gold)] text-[var(--color-ink)] hover:bg-[var(--color-gold)]/90 font-semibold"
          >
            {isSaving ? 'Saving Changes...' : 'Save All Changes'}
          </Button>
        </div>
      </div>
    </div>
  );
}
