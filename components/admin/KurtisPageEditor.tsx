'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';
import type {
  KurtisPageContent,
  KurtisProductItem,
  KurtisHighlightItem,
} from '@/lib/actions/site-content';

interface KurtisPageEditorProps {
  onCancel?: () => void;
  onSaved?: (data: KurtisPageContent) => void;
}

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

function KurtisImageUploader({
  imageUrl,
  onChange,
  aspectRatio = 'aspect-[3/4]',
  title = 'Kurti Image',
  target = 'kurtis',
}: {
  imageUrl: string;
  onChange: (url: string) => void;
  aspectRatio?: string;
  title?: string;
  target?: string;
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
      fd.append('target', target);

      let res: Response | null = null;
      try {
        res = await fetch('/api/admin/content/upload', {
          method: 'POST',
          body: fd,
        });
      } catch {
        // try fallback upload route
      }

      if (!res || !res.ok) {
        try {
          const fallbackRes = await fetch('/api/admin/upload', {
            method: 'POST',
            body: fd,
          });
          if (fallbackRes.ok) res = fallbackRes;
        } catch {
          // ignore
        }
      }

      if (res && res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        if (data.success && data.url) {
          onChange(data.url);
          setPasteSuccess(true);
          setTimeout(() => setPasteSuccess(false), 3000);
          return;
        }
      }
      setUploadError('Image upload failed. Please paste a direct image URL below.');
    } catch {
      setUploadError('Network error during upload. Please paste an image URL instead.');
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
    <div className="space-y-3">
      <div
        className={cn(
          'relative w-full rounded-xl overflow-hidden border border-[var(--color-whisper)] bg-[var(--color-snow)] group',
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
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-[var(--color-slate)]">
            <span className="text-2xl mb-1">🖼️</span>
            <span className="text-xs font-medium">No image selected</span>
          </div>
        )}
        {isUploading && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center text-white text-xs font-semibold">
            <div className="flex flex-col items-center gap-2">
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Uploading...</span>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileSelect}
          className="hidden"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="w-full text-xs font-medium border-[var(--color-whisper)] hover:border-[var(--color-gold)] hover:bg-[var(--color-gold-light)]/40"
        >
          {isUploading ? 'Uploading Photo...' : 'Upload Photo from Device'}
        </Button>

        <div>
          <input
            type="text"
            value={imageUrl || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Or paste /images/... or https://..."
            className="w-full h-8 text-[11px] font-mono px-2.5 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] placeholder:text-[var(--color-mist)] focus:outline-none focus:border-[var(--color-gold)]"
          />
        </div>

        {pasteSuccess && (
          <p className="text-[11px] text-emerald-600 font-medium">✓ Photo uploaded!</p>
        )}
        {uploadError && (
          <p className="text-[11px] text-rose-600 font-medium">{uploadError}</p>
        )}
      </div>
    </div>
  );
}

const DEFAULT_KURTIS_CONTENT: KurtisPageContent = {
  badge: 'Handcrafted Luxury Edit',
  title: 'Kurtis',
  description:
    'Discover our complete range of handcrafted Indian ethnic kurtis, tunics, and anarkalis, thoughtfully made with artisanal perfection and breathable natural textiles.',
  heroImage: '/images/hero-new-couture.jpg',
  cardImage: '/images/collection-kurtis.jpg',
  cardBadge: 'Curated by Vidhya',
  cardSubtitle: '48 Handcrafted Pieces',
  showPromoBanner: true,
  promoBadge: 'Festive Offer',
  promoText: 'Enjoy 15% off on all handcrafted Chanderi and Silk Kurtis. Use code: KURTI15',
  promoCtaText: 'Shop Kurtis',
  promoCtaLink: '/shop/kurtis',
  showCategoryStrip: true,
  showSidebar: true,
  productsMode: 'custom',
  products: [
    {
      id: 'kp-1',
      name: 'Kutch Ajrakh Modal Silk Kurti',
      category: 'KURTIS',
      price: 4999,
      originalPrice: 5999,
      discount: 17,
      image: '/images/collection-kurtis.jpg',
      href: '/product/kutch-ajrakh-modal-silk-kurti',
      isNew: true,
      isVidhyasPick: true,
      fabric: 'Silk',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    },
    {
      id: 'kp-2',
      name: 'Pristine White Shadow Work Lucknowi Kurti',
      category: 'KURTIS',
      price: 3999,
      originalPrice: 4799,
      discount: 17,
      image: '/images/collection-lehengas.jpg',
      href: '/product/pristine-white-shadow-work-lucknowi-kurti',
      isNew: true,
      isVidhyasPick: false,
      fabric: 'Cotton',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    },
    {
      id: 'kp-3',
      name: 'Hand Block Printed Kurti',
      category: 'KURTIS',
      price: 2499,
      originalPrice: 3299,
      discount: 24,
      image: '/images/collection-kurtis.jpg',
      href: '/product/hand-block-printed-kurti',
      isNew: true,
      isVidhyasPick: false,
      fabric: 'Cotton',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    },
    {
      id: 'kp-4',
      name: 'Velvet Kurti Set',
      category: 'KURTIS',
      price: 6999,
      originalPrice: 8499,
      discount: 18,
      image: '/images/cat-sarees.jpg',
      href: '/product/velvet-kurti-set',
      isNew: true,
      isVidhyasPick: true,
      fabric: 'Velvet',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    },
    {
      id: 'kp-5',
      name: 'Chanderi Cotton Kurti',
      category: 'KURTIS',
      price: 3199,
      originalPrice: 3999,
      discount: 20,
      image: '/images/cat-kurtis.jpg',
      href: '/product/chanderi-cotton-kurti',
      isNew: true,
      isVidhyasPick: false,
      fabric: 'Chanderi',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    },
    {
      id: 'kp-6',
      name: 'Gota Patti Kurta',
      category: 'KURTIS',
      price: 4299,
      originalPrice: 5299,
      discount: 19,
      image: '/images/cat-lehengas.jpg',
      href: '/product/gota-patti-kurta',
      isNew: true,
      isVidhyasPick: false,
      fabric: 'Cotton',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    },
  ],
  showStylingGuide: true,
  stylingBadge: 'COUTURE NOTES & STYLING',
  stylingTitle: "Vidhya's Styling Guide for Kurtis",
  stylingNote:
    'Our kurtis are cut from pure breathable Chanderi, Mulmul and Tussar silk. For a contemporary festive look, pair straight-cut kurtis with cigarette pants, or flared anarkalis with statement jhumkas.',
  stylingImage: '/images/vidhya-story.jpg',
  highlights: [
    {
      title: 'Handloom Textiles',
      description: 'Woven on authentic wooden looms using pure Chanderi silk and combed mulmul cotton.',
    },
    {
      title: 'Artisanal Block Prints',
      description: 'Hand-block printed by master artisans using organic azo-free earthen dyes.',
    },
    {
      title: 'Tailored Silhouettes',
      description: 'Comfortable relaxed drapes with thoughtful internal seam allowances for a bespoke fit.',
    },
  ],
  metaTitle: 'Designer Kurtis and Tunics Online | Angelika Fashions',
  metaDescription:
    'Shop handcrafted Indian ethnic kurtis, anarkalis and tunics by Vidhya at Angelika Fashions. Pure Chanderi silk and mulmul cotton with express delivery.',
};

const PRESET_HERO_IMAGES = [
  { label: 'Hero Couture Drape', url: '/images/hero-new-couture.jpg' },
  { label: 'Kurtis Collection', url: '/images/collection-kurtis.jpg' },
  { label: 'Boutique Workshop', url: '/images/artisan-workshop.jpg' },
  { label: 'Cat Kurtis Portrait', url: '/images/cat-kurtis.jpg' },
  { label: 'Vidhya Boutique', url: '/images/vidhya-story.jpg' },
];

const PRESET_CARD_IMAGES = [
  { label: 'Kurtis Featured Card', url: '/images/collection-kurtis.jpg' },
  { label: 'Cat Kurtis Boutique', url: '/images/cat-kurtis.jpg' },
  { label: 'Hero Couture Drape', url: '/images/hero-new-couture.jpg' },
  { label: 'Artisan Workshop', url: '/images/artisan-workshop.jpg' },
];

export function KurtisPageEditor({ onCancel, onSaved }: KurtisPageEditorProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<
    'products' | 'hero' | 'announcement' | 'navigation' | 'sidebar' | 'seo'
  >('products');
  const [productSearch, setProductSearch] = useState('');
  const [expandedProductIndex, setExpandedProductIndex] = useState<number | null>(0);
  const [formData, setData] = useState<KurtisPageContent>(DEFAULT_KURTIS_CONTENT);

  useEffect(() => {
    let isMounted = true;
    const fetchContent = async () => {
      try {
        const res = await fetch('/api/admin/content');
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.content?.['kurtis-page'] && isMounted) {
            const raw = json.content['kurtis-page'];
            const hasSavedKP = Boolean((raw as Record<string, unknown> | undefined)?.['_updated_at']);
            setData({
              badge: raw.badge || DEFAULT_KURTIS_CONTENT.badge,
              title: raw.title || DEFAULT_KURTIS_CONTENT.title,
              description: raw.description || DEFAULT_KURTIS_CONTENT.description,
              heroImage: raw.heroImage || DEFAULT_KURTIS_CONTENT.heroImage,
              cardImage: raw.cardImage || DEFAULT_KURTIS_CONTENT.cardImage,
              cardBadge: raw.cardBadge || DEFAULT_KURTIS_CONTENT.cardBadge,
              cardSubtitle: raw.cardSubtitle || DEFAULT_KURTIS_CONTENT.cardSubtitle,
              showPromoBanner: raw.showPromoBanner !== undefined ? Boolean(raw.showPromoBanner) : true,
              promoBadge: raw.promoBadge || DEFAULT_KURTIS_CONTENT.promoBadge,
              promoText: raw.promoText || DEFAULT_KURTIS_CONTENT.promoText,
              promoCtaText: raw.promoCtaText || DEFAULT_KURTIS_CONTENT.promoCtaText,
              promoCtaLink: raw.promoCtaLink || DEFAULT_KURTIS_CONTENT.promoCtaLink,
              showCategoryStrip: raw.showCategoryStrip !== undefined ? Boolean(raw.showCategoryStrip) : true,
              showSidebar: raw.showSidebar !== undefined ? Boolean(raw.showSidebar) : true,
              productsMode: raw.productsMode || 'custom',
              products:
                Array.isArray(raw.products) && raw.products.length > 0
                  ? raw.products
                  : DEFAULT_KURTIS_CONTENT.products,
              showStylingGuide: raw.showStylingGuide !== undefined ? Boolean(raw.showStylingGuide) : true,
              stylingBadge: raw.stylingBadge || DEFAULT_KURTIS_CONTENT.stylingBadge,
              stylingTitle: raw.stylingTitle || DEFAULT_KURTIS_CONTENT.stylingTitle,
              stylingNote: raw.stylingNote || DEFAULT_KURTIS_CONTENT.stylingNote,
              stylingImage: raw.stylingImage || DEFAULT_KURTIS_CONTENT.stylingImage,
              highlights:
                Array.isArray(raw.highlights) && (raw.highlights.length > 0 || hasSavedKP)
                  ? raw.highlights
                  : DEFAULT_KURTIS_CONTENT.highlights,
              metaTitle: raw.metaTitle || DEFAULT_KURTIS_CONTENT.metaTitle,
              metaDescription: raw.metaDescription || DEFAULT_KURTIS_CONTENT.metaDescription,
            });
          }
        }
      } catch (err) {
        console.error('Failed to load kurtis-page data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    fetchContent();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: 'kurtis-page',
          data: formData,
        }),
      });
      const json = await res.json();
      if (json.success) {
        const nextSection = json.content?.['kurtis-page'] || formData;
        setData(nextSection);
        setStatusMessage({
          type: 'success',
          text: '✓ All Kurtis Page updates saved live! Refresh /shop/kurtis to see changes.',
        });
        if (onSaved) onSaved(nextSection);
      } else {
        setStatusMessage({
          type: 'error',
          text: json.error || 'Failed to save changes. Please try again.',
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

  // Product manipulation helpers
  const handleUpdateProduct = (index: number, field: keyof KurtisProductItem, value: any) => {
    setData((prev) => {
      const updated = [...prev.products];
      const current = updated[index];
      if (!current) return prev;

      const target: KurtisProductItem = { ...current, [field]: value };

      if (field === 'price' || field === 'originalPrice') {
        const price = Number(field === 'price' ? value : target.price);
        const orig = Number(field === 'originalPrice' ? value : target.originalPrice);
        if (orig > price && price > 0) {
          target.discount = Math.round(((orig - price) / orig) * 100);
        } else {
          target.discount = 0;
        }
      }

      updated[index] = target;
      return { ...prev, products: updated };
    });
  };

  const handleAddProduct = () => {
    const newId = `kp-${Date.now()}`;
    const newProduct: KurtisProductItem = {
      id: newId,
      name: 'New Handcrafted Kurti',
      category: 'KURTIS',
      price: 3499,
      originalPrice: 4299,
      discount: 19,
      image: '/images/collection-kurtis.jpg',
      href: `/product/${newId}`,
      isNew: true,
      isVidhyasPick: false,
      fabric: 'Cotton',
      rating: 4.8,
      reviewCount: 12,
      inStock: true,
    };
    setData((prev) => ({
      ...prev,
      products: [newProduct, ...prev.products],
    }));
    setExpandedProductIndex(0);
  };

  const handleRemoveProduct = (index: number) => {
    const item = formData.products[index];
    if (confirm(`Are you sure you want to delete "${item?.name || 'this kurti'}" from the catalog?`)) {
      setData((prev) => ({
        ...prev,
        products: prev.products.filter((_, i) => i !== index),
      }));
    }
  };

  const handleDuplicateProduct = (index: number) => {
    const target = formData.products[index];
    if (!target) return;
    const duplicated: KurtisProductItem = {
      ...target,
      id: `kp-${Date.now()}`,
      name: `${target.name} (Copy)`,
      href: target.href ? `${target.href}-copy` : `/product/kurti-copy-${Math.floor(Math.random() * 1000)}`,
    };
    setData((prev) => {
      const updated = [...prev.products];
      updated.splice(index + 1, 0, duplicated);
      return { ...prev, products: updated };
    });
    setExpandedProductIndex(index + 1);
  };

  const handleMoveProduct = (index: number, direction: 'up' | 'down') => {
    setData((prev) => {
      const updated = [...prev.products];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= updated.length) return prev;
      const itemToMove = updated[index];
      if (!itemToMove) return prev;
      updated.splice(index, 1);
      updated.splice(targetIndex, 0, itemToMove);
      return { ...prev, products: updated };
    });
    setExpandedProductIndex(direction === 'up' ? index - 1 : index + 1);
  };

  const handleHighlightChange = (index: number, field: keyof KurtisHighlightItem, val: string) => {
    setData((prev) => {
      const updated = [...(prev.highlights || [])];
      const current = updated[index] || { title: '', description: '' };
      updated[index] = { ...current, [field]: val };
      return { ...prev, highlights: updated };
    });
  };

  const handleAddHighlight = () => {
    setData((prev) => ({
      ...prev,
      highlights: [
        ...(prev.highlights || []),
        { title: 'New Craftsmanship Pillar', description: 'Describe fabric craft or bespoke finishing.' },
      ],
    }));
  };

  const handleRemoveHighlight = (index: number) => {
    setData((prev) => ({
      ...prev,
      highlights: (prev.highlights || []).filter((_, i) => i !== index),
    }));
  };

  const handleMoveHighlight = (index: number, direction: 'up' | 'down') => {
    setData((prev) => {
      const updated = [...(prev.highlights || [])];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      const item = updated[index];
      const target = updated[targetIndex];
      if (!item || !target) return prev;
      updated[index] = target;
      updated[targetIndex] = item;
      return { ...prev, highlights: updated };
    });
  };

  const handleSyncLiveDb = async () => {
    try {
      setIsSyncing(true);
      setStatusMessage(null);
      const res = await fetch('/api/admin/content?syncLive=kurtis-page');
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.content?.['kurtis-page']?.products)) {
        setData((prev) => ({
          ...prev,
          products: json.content['kurtis-page'].products,
        }));
        setStatusMessage({
          type: 'success',
          text: `Loaded ${json.content['kurtis-page'].products.length} live Kurtis from the database. Review or reorder and click "Save Changes".`,
        });
      } else {
        setStatusMessage({ type: 'error', text: json.error || 'Could not sync live DB kurtis.' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Network error while syncing.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const filteredProducts = formData.products.filter((p) => {
    if (!productSearch) return true;
    const q = productSearch.toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.fabric || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.href || '').toLowerCase().includes(q)
    );
  });

  if (isLoading) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="w-8 h-8 mx-auto border-2 border-[var(--color-gold)] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-[var(--color-slate)]">Loading Kurtis Page settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Sticky Action Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-whisper)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-xl font-semibold text-[var(--color-ink)] font-display">
              Kurtis Page
            </h2>
            <Badge
              variant="outline"
              className="text-[11px] uppercase bg-[var(--color-gold-light)] text-[var(--color-gold)] border-[var(--color-gold)]/40 font-mono"
            >
              /shop/kurtis
            </Badge>
          </div>
          <p className="text-xs text-[var(--color-slate)]">
            Manage the hero banner, announcement strip, navigation &amp; styling guide, SEO metadata, and all {(formData.products || []).length} kurtis.
          </p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Link
            href="/shop/kurtis"
            target="_blank"
            className="text-xs font-medium text-[var(--color-slate)] hover:text-[var(--color-ink)] px-3 py-2 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] hover:bg-[var(--color-snow)] transition-colors inline-flex items-center gap-1.5 shadow-2xs"
          >
            <span>Live Page</span>
            <span>↗</span>
          </Link>
          {onCancel && (
            <Button variant="outline" size="sm" onClick={onCancel} disabled={isSaving}>
              Cancel
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="shadow-xs font-semibold"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      {/* Status Notification */}
      {statusMessage && (
        <div
          className={cn(
            'p-3.5 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-2 border shadow-2xs',
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          )}
        >
          <div className="flex items-center gap-2">
            <span>{statusMessage.type === 'success' ? '✓' : '⚠️'}</span>
            <span>{statusMessage.text}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-xs font-semibold hover:underline"
          >
            ✕
          </button>
        </div>
      )}

      {/* Editor Sub-Tabs Navigation (Unified with Salwars/Lehengas/Sarees/Dupattas) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-whisper)] pb-3">
        {[
          { id: 'products', label: `Products Catalog (${(formData.products || []).length})`, icon: '👗' },
          { id: 'hero', label: 'Hero Banner & Card', icon: '✨' },
          { id: 'announcement', label: 'Announcement Bar', icon: '📢' },
          { id: 'navigation', label: 'Collections Strip', icon: '🧭' },
          { id: 'sidebar', label: 'Sidebar & Styling', icon: '🏷️' },
          { id: 'seo', label: 'SEO Metadata', icon: '🔍' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer',
              activeTab === tab.id
                ? 'bg-[var(--color-ink)] text-white font-semibold shadow-xs'
                : 'bg-[var(--color-snow)] text-[var(--color-slate)] hover:text-[var(--color-ink)] hover:bg-[var(--color-whisper)]'
            )}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: PRODUCTS CATALOG                                                   */}
      {/* ========================================================================= */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          {/* Subheader & Search */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-[var(--color-snow)] rounded-xl border border-[var(--color-whisper)]">
            <div>
              <h3 className="font-semibold text-sm text-[var(--color-ink)] flex items-center gap-2">
                <span>Kurti Pieces</span>
                <span className="text-xs font-mono font-normal text-[var(--color-slate)]">
                  ({formData.products.length} configured)
                </span>
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Click any product to expand details, update photo, pricing, or reorder.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                value={formData.productsMode || 'custom'}
                onChange={(e) =>
                  setData((prev) => ({
                    ...prev,
                    productsMode: e.target.value as 'custom' | 'database',
                  }))
                }
                aria-label="Product source mode"
                className="text-xs px-2.5 h-9 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
              >
                <option value="custom">Mode: Custom CMS</option>
                <option value="database">Mode: Live DB</option>
              </select>
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search by name, fabric..."
                className="text-xs px-3 h-9 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] w-full sm:w-48 focus:outline-none focus:border-[var(--color-gold)]"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncLiveDb}
                disabled={isSyncing}
                className="shrink-0 h-9 text-xs"
              >
                {isSyncing ? 'Syncing...' : '↻ Sync Live DB'}
              </Button>
              <Button variant="primary" size="sm" onClick={handleAddProduct} className="shrink-0 h-9 font-semibold">
                + Add Kurti
              </Button>
            </div>
          </div>

          {filteredProducts.length === 0 && (
            <div className="p-8 text-center text-xs text-[var(--color-slate)] bg-[var(--color-snow)] rounded-xl border border-dashed border-[var(--color-whisper)]">
              No kurtis found matching &ldquo;{productSearch}&rdquo;.
            </div>
          )}

          {/* Product Cards List */}
          <div className="space-y-4">
            {filteredProducts.map((product) => {
              const originalIndex = formData.products.findIndex((p) => p.id === product.id);
              const i = originalIndex !== -1 ? originalIndex : 0;
              const isExpanded = expandedProductIndex === i;

              return (
                <div
                  key={product.id || i}
                  className={cn(
                    'rounded-xl border transition-all overflow-hidden bg-[var(--color-white)]',
                    isExpanded
                      ? 'border-[var(--color-gold)] shadow-sm'
                      : 'border-[var(--color-whisper)] hover:border-[var(--color-gold)]/40 shadow-2xs'
                  )}
                >
                  {/* Card Header (Clickable Accordion) */}
                  <div
                    onClick={() => setExpandedProductIndex(isExpanded ? null : i)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 cursor-pointer hover:bg-[var(--color-snow)]/60 transition-colors select-none"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[var(--color-ink)] text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>

                      <div className="w-10 h-12 rounded-lg overflow-hidden bg-[var(--color-whisper)] shrink-0 border border-[var(--color-whisper)]">
                        {product.image ? (
                          <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[var(--color-mist)]">👗</div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-sm text-[var(--color-ink)] truncate">
                            {product.name || 'Untitled Kurti'}
                          </h4>
                          {product.isNew && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[var(--color-gold-light)] text-[var(--color-gold)]">
                              NEW
                            </span>
                          )}
                          {product.isVidhyasPick && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
                              ★ Vidhya&apos;s Pick
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--color-slate)] mt-0.5">
                          <span className="font-semibold text-[var(--color-ink)]">₹{Number(product.price).toLocaleString()}</span>
                          {product.originalPrice && (
                            <span className="ml-1.5 line-through text-[var(--color-mist)] text-[11px]">
                              ₹{Number(product.originalPrice).toLocaleString()}
                            </span>
                          )}
                          {product.discount ? (
                            <span className="ml-1.5 text-rose-600 font-semibold text-[11px]">
                              (-{product.discount}%)
                            </span>
                          ) : null}
                          <span className="mx-2 text-[var(--color-mist)]">·</span>
                          <span>{product.fabric || 'Cotton'}</span>
                          <span className="mx-2 text-[var(--color-mist)]">·</span>
                          <span>{product.inStock !== false ? 'In Stock' : 'Out of Stock'}</span>
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 self-end sm:self-auto shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => handleMoveProduct(i, 'up')}
                        title="Move Up"
                        className="w-7 h-7 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] hover:bg-[var(--color-snow)] text-[var(--color-ink)] disabled:opacity-30 text-xs flex items-center justify-center"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={i === formData.products.length - 1}
                        onClick={() => handleMoveProduct(i, 'down')}
                        title="Move Down"
                        className="w-7 h-7 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] hover:bg-[var(--color-snow)] text-[var(--color-ink)] disabled:opacity-30 text-xs flex items-center justify-center"
                      >
                        ▼
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateProduct(i)}
                        title="Duplicate"
                        className="px-2.5 h-7 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] hover:bg-[var(--color-snow)] text-[var(--color-ink)] text-xs font-medium"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveProduct(i)}
                        title="Delete"
                        className="px-2.5 h-7 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium"
                      >
                        Delete
                      </button>
                      <span className="text-xs text-[var(--color-slate)] ml-1 font-mono">
                        {isExpanded ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>

                  {/* Expanded Card Body */}
                  {isExpanded && (
                    <div className="p-5 border-t border-[var(--color-whisper)] bg-[var(--color-snow)]/40 space-y-5">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                        {/* Column 1: Kurti Photo Uploader */}
                        <div className="md:col-span-4 xl:col-span-3 space-y-1">
                          <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                            Kurti Photo
                          </label>
                          <KurtisImageUploader
                            imageUrl={product.image || ''}
                            onChange={(url) => handleUpdateProduct(i, 'image', url)}
                            aspectRatio="aspect-[3/4]"
                            title={product.name}
                            target="kurtis-product"
                          />
                        </div>

                        {/* Column 2: Product Details */}
                        <div className="md:col-span-8 xl:col-span-9 space-y-4">
                          {/* 1. Identity */}
                          <div className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-white)] space-y-3">
                            <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gold)] pb-1 border-b border-[var(--color-whisper)]">
                              1. Title &amp; Product Route
                            </h5>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <AdminFormField
                                label="Kurti Title"
                                value={product.name}
                                onChange={(val) => handleUpdateProduct(i, 'name', val)}
                                placeholder="Kutch Ajrakh Modal Silk Kurti"
                              />
                              <AdminFormField
                                label="Product Link (href)"
                                value={product.href || ''}
                                onChange={(val) => handleUpdateProduct(i, 'href', val)}
                                placeholder="/product/kutch-ajrakh-modal-silk-kurti"
                              />
                            </div>
                          </div>

                          {/* 2. Pricing & Discount */}
                          <div className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-white)] space-y-3">
                            <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gold)] pb-1 border-b border-[var(--color-whisper)]">
                              2. Pricing &amp; Fabric
                            </h5>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <AdminFormField
                                label="Sale Price (₹)"
                                type="number"
                                prefix="₹"
                                value={product.price}
                                onChange={(val) => handleUpdateProduct(i, 'price', Number(val))}
                              />
                              <AdminFormField
                                label="Original Price (₹)"
                                type="number"
                                prefix="₹"
                                value={product.originalPrice || ''}
                                onChange={(val) => handleUpdateProduct(i, 'originalPrice', Number(val))}
                              />
                              <AdminFormField
                                label="Discount (%)"
                                type="number"
                                value={product.discount ?? ''}
                                onChange={(val) => handleUpdateProduct(i, 'discount', Number(val))}
                                helperText="Auto-computed from prices"
                              />
                              <AdminFormField
                                label="Fabric"
                                value={product.fabric || ''}
                                onChange={(val) => handleUpdateProduct(i, 'fabric', val)}
                                placeholder="Silk, Cotton, Chanderi"
                              />
                            </div>
                          </div>

                          {/* 3. Ratings & Merchandising Toggles */}
                          <div className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-white)] space-y-3">
                            <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gold)] pb-1 border-b border-[var(--color-whisper)]">
                              3. Ratings &amp; Storefront Badges
                            </h5>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                              <AdminFormField
                                label="Category Tag"
                                value={product.category}
                                onChange={(val) => handleUpdateProduct(i, 'category', val)}
                                placeholder="KURTIS"
                              />
                              <AdminFormField
                                label="Rating ★ (1.0 - 5.0)"
                                type="number"
                                value={product.rating ?? 4.8}
                                onChange={(val) => handleUpdateProduct(i, 'rating', Number(val))}
                              />
                              <AdminFormField
                                label="Review Count"
                                type="number"
                                value={product.reviewCount ?? 12}
                                onChange={(val) => handleUpdateProduct(i, 'reviewCount', Number(val))}
                              />
                            </div>

                            <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-[var(--color-whisper)]">
                              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[var(--color-ink)] select-none">
                                <input
                                  type="checkbox"
                                  checked={product.inStock ?? true}
                                  onChange={(e) => handleUpdateProduct(i, 'inStock', e.target.checked)}
                                  className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] focus:ring-[var(--color-gold)] w-4 h-4 cursor-pointer"
                                />
                                <span>In Stock (Available for Purchase)</span>
                              </label>

                              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[var(--color-ink)] select-none">
                                <input
                                  type="checkbox"
                                  checked={product.isNew ?? false}
                                  onChange={(e) => handleUpdateProduct(i, 'isNew', e.target.checked)}
                                  className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] focus:ring-[var(--color-gold)] w-4 h-4 cursor-pointer"
                                />
                                <span>Mark as New Arrival</span>
                              </label>

                              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[var(--color-ink)] select-none">
                                <input
                                  type="checkbox"
                                  checked={product.isVidhyasPick ?? false}
                                  onChange={(e) => handleUpdateProduct(i, 'isVidhyasPick', e.target.checked)}
                                  className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] focus:ring-[var(--color-gold)] w-4 h-4 cursor-pointer"
                                />
                                <span>⭐ Mark as Vidhya&apos;s Pick</span>
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: HERO BANNER & CURATED CARD                                         */}
      {/* ========================================================================= */}
      {activeTab === 'hero' && (
        <div className="space-y-5">
          <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-4">
            <h3 className="font-semibold text-sm text-[var(--color-ink)] pb-2 border-b border-[var(--color-whisper)]">
              Hero Header &amp; Ambient Background
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AdminFormField
                label="Eyebrow Badge"
                value={formData.badge}
                placeholder="HANDCRAFTED LUXURY EDIT"
                onChange={(val) => setData((prev) => ({ ...prev, badge: val }))}
              />
              <AdminFormField
                label="Page Headline"
                value={formData.title}
                placeholder="Kurtis"
                onChange={(val) => setData((prev) => ({ ...prev, title: val }))}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                Hero Subtitle / Description
              </label>
              <textarea
                rows={3}
                value={formData.description}
                placeholder="Discover our complete range of handcrafted Indian ethnic kurtis..."
                onChange={(e) => setData((prev) => ({ ...prev, description: e.target.value }))}
                className="w-full text-xs p-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)] focus:ring-1 focus:ring-[var(--color-gold)]"
              />
            </div>

            <div className="space-y-2 pt-2">
              <label className="block text-xs font-semibold text-[var(--color-ink)]">
                Ambient Background Image
              </label>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5">
                  <KurtisImageUploader
                    imageUrl={formData.heroImage}
                    onChange={(url) => setData((prev) => ({ ...prev, heroImage: url }))}
                    aspectRatio="aspect-[16/9]"
                    title="Hero Background"
                    target="kurtis-hero"
                  />
                </div>
                <div className="md:col-span-7 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-slate)]">
                    Quick Presets
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_HERO_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setData((prev) => ({ ...prev, heroImage: preset.url }))}
                        className={cn(
                          'px-2.5 py-1.5 text-[11px] rounded-lg border transition-all cursor-pointer',
                          formData.heroImage === preset.url
                            ? 'border-[var(--color-gold)] bg-[var(--color-gold)]/10 text-[var(--color-ink)] font-semibold'
                            : 'border-[var(--color-whisper)] bg-[var(--color-snow)] text-[var(--color-slate)] hover:bg-white'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Curated by Vidhya Floating Showcase Card */}
          <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-4">
            <div className="pb-3 border-b border-[var(--color-whisper)]">
              <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                &ldquo;Curated by Vidhya&rdquo; Floating Showcase Card
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Featured editorial card configuration for Kurtis.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AdminFormField
                label="Card Badge / Tag"
                value={formData.cardBadge}
                placeholder="CURATED BY VIDHYA"
                onChange={(val) => setData((prev) => ({ ...prev, cardBadge: val }))}
              />
              <AdminFormField
                label="Piece Count / Subtitle"
                value={formData.cardSubtitle}
                placeholder="48 Handcrafted Pieces"
                onChange={(val) => setData((prev) => ({ ...prev, cardSubtitle: val }))}
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--color-ink)]">
                Featured Card Image
              </label>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5">
                  <KurtisImageUploader
                    imageUrl={formData.cardImage}
                    onChange={(url) => setData((prev) => ({ ...prev, cardImage: url }))}
                    aspectRatio="aspect-[4/3]"
                    title="Featured Card Photo"
                    target="kurtis-card"
                  />
                </div>
                <div className="md:col-span-7 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-slate)]">
                    Quick Presets
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_CARD_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setData((prev) => ({ ...prev, cardImage: preset.url }))}
                        className={cn(
                          'px-2.5 py-1.5 text-[11px] rounded-lg border transition-all cursor-pointer',
                          formData.cardImage === preset.url
                            ? 'border-[var(--color-gold)] bg-[var(--color-gold)]/10 text-[var(--color-ink)] font-semibold'
                            : 'border-[var(--color-whisper)] bg-[var(--color-snow)] text-[var(--color-slate)] hover:bg-white'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ANNOUNCEMENT BAR                                                   */}
      {/* ========================================================================= */}
      {activeTab === 'announcement' && (
        <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-whisper)]">
            <div>
              <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                Promotional Announcement Bar
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Promotional strip banner settings for /shop/kurtis.
              </p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={formData.showPromoBanner}
                onChange={(e) => setData((prev) => ({ ...prev, showPromoBanner: e.target.checked }))}
                className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] w-4 h-4 cursor-pointer"
              />
              <span>Enable Strip</span>
            </label>
          </div>

          {formData.showPromoBanner && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <AdminFormField
                  label="Offer Badge"
                  value={formData.promoBadge}
                  placeholder="FESTIVE OFFER"
                  onChange={(val) => setData((prev) => ({ ...prev, promoBadge: val }))}
                />
                <AdminFormField
                  label="Button Text"
                  value={formData.promoCtaText}
                  placeholder="Shop Kurtis"
                  onChange={(val) => setData((prev) => ({ ...prev, promoCtaText: val }))}
                />
              </div>

              <AdminFormField
                label="Headline Announcement"
                value={formData.promoText}
                placeholder="Enjoy 15% off on all handcrafted Chanderi and Silk Kurtis. Use code: KURTI15"
                onChange={(val) => setData((prev) => ({ ...prev, promoText: val }))}
              />

              <AdminFormField
                label="Button Destination Link"
                value={formData.promoCtaLink}
                placeholder="/shop/kurtis"
                onChange={(val) => setData((prev) => ({ ...prev, promoCtaLink: val }))}
              />
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: COLLECTIONS STRIP                                                  */}
      {/* ========================================================================= */}
      {activeTab === 'navigation' && (
        <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-whisper)]">
            <div>
              <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                Collections Quick-Browse Strip
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Controls visibility of the top horizontal collection strip on /shop/kurtis.
              </p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={formData.showCategoryStrip}
                onChange={(e) => setData((prev) => ({ ...prev, showCategoryStrip: e.target.checked }))}
                className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] w-4 h-4 cursor-pointer"
              />
              <span>Enable Strip</span>
            </label>
          </div>

          <div className="p-4 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] text-xs text-[var(--color-slate)] space-y-1">
            <p className="font-semibold text-[var(--color-ink)]">Synced Category Quick-Browse Strip</p>
            <p>
              The strip items dynamically sync with active categories in <strong>Products → Categories</strong> and global shop navigation. Toggle above to show or hide the strip on /shop/kurtis.
            </p>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: SIDEBAR & STYLING GUIDE                                            */}
      {/* ========================================================================= */}
      {activeTab === 'sidebar' && (
        <div className="space-y-5">
          {/* Sidebar Filters Card */}
          <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-whisper)]">
              <div>
                <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                  Filter Sidebar &amp; Drawer
                </h3>
                <p className="text-xs text-[var(--color-slate)]">
                  Controls visibility of the Filters drawer (Category, Fabric, Color, Size, Price Range) on /shop/kurtis.
                </p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[var(--color-ink)]">
                <input
                  type="checkbox"
                  checked={formData.showSidebar}
                  onChange={(e) => setData((prev) => ({ ...prev, showSidebar: e.target.checked }))}
                  className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] w-4 h-4 cursor-pointer"
                />
                <span>Enable Filters</span>
              </label>
            </div>
          </div>

          {/* Vidhya's Styling Guide & Highlights Card (Live at bottom of /shop/kurtis) */}
          <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-whisper)]">
              <div>
                <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                  Vidhya&apos;s Styling Guide &amp; Craftsmanship Highlights
                </h3>
                <p className="text-xs text-[var(--color-slate)]">
                  Editorial styling advice block, portrait, and craftsmanship pillars rendered on /shop/kurtis.
                </p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[var(--color-ink)]">
                <input
                  type="checkbox"
                  checked={formData.showStylingGuide}
                  onChange={(e) => setData((prev) => ({ ...prev, showStylingGuide: e.target.checked }))}
                  className="rounded border-[var(--color-whisper)] text-[var(--color-gold)] w-4 h-4 cursor-pointer"
                />
                <span>Enable Section</span>
              </label>
            </div>

            {formData.showStylingGuide && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <AdminFormField
                    label="Eyebrow Badge"
                    value={formData.stylingBadge}
                    placeholder="COUTURE NOTES & STYLING"
                    onChange={(val) => setData((prev) => ({ ...prev, stylingBadge: val }))}
                  />
                  <AdminFormField
                    label="Styling Guide Title"
                    value={formData.stylingTitle}
                    placeholder="Vidhya's Styling Guide for Kurtis"
                    onChange={(val) => setData((prev) => ({ ...prev, stylingTitle: val }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                    Editorial Note / Styling Advice
                  </label>
                  <textarea
                    rows={3}
                    value={formData.stylingNote}
                    placeholder="Our kurtis are cut from pure breathable Chanderi, Mulmul and Tussar silk..."
                    onChange={(e) => setData((prev) => ({ ...prev, stylingNote: e.target.value }))}
                    className="w-full text-xs p-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)] focus:ring-1 focus:ring-[var(--color-gold)]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start pt-1">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                      Boutique / Stylist Photo
                    </label>
                    <KurtisImageUploader
                      imageUrl={formData.stylingImage || ''}
                      onChange={(url) => setData((prev) => ({ ...prev, stylingImage: url }))}
                      aspectRatio="aspect-[4/3]"
                      title="Styling Guide Portrait"
                      target="kurtis-styling"
                    />
                  </div>
                  <div className="md:col-span-8 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink)]">
                        Craftsmanship Pillars ({(formData.highlights || []).length})
                      </span>
                      <button
                        type="button"
                        onClick={handleAddHighlight}
                        className="text-xs font-semibold text-[var(--color-gold-text)] hover:underline cursor-pointer"
                      >
                        + Add Pillar
                      </button>
                    </div>

                    <div className="space-y-3">
                      {(formData.highlights || []).map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)] space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-[var(--color-gold)] uppercase tracking-wider">
                              Pillar #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveHighlight(idx, 'up')}
                                title="Move Up"
                                className="w-6 h-6 rounded border border-[var(--color-whisper)] bg-white hover:bg-[var(--color-snow)] text-[var(--color-ink)] disabled:opacity-30 text-[10px] flex items-center justify-center"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                disabled={idx === (formData.highlights || []).length - 1}
                                onClick={() => handleMoveHighlight(idx, 'down')}
                                title="Move Down"
                                className="w-6 h-6 rounded border border-[var(--color-whisper)] bg-white hover:bg-[var(--color-snow)] text-[var(--color-ink)] disabled:opacity-30 text-[10px] flex items-center justify-center"
                              >
                                ▼
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveHighlight(idx)}
                                className="text-[11px] text-rose-600 hover:underline cursor-pointer pl-1"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                          <AdminFormField
                            label="Title"
                            value={item.title}
                            onChange={(val) => handleHighlightChange(idx, 'title', val)}
                            placeholder="e.g. Handloom Textiles"
                          />
                          <div>
                            <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                              Description
                            </label>
                            <textarea
                              rows={2}
                              value={item.description}
                              onChange={(e) => handleHighlightChange(idx, 'description', e.target.value)}
                              className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-whisper)] bg-white text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: SEO METADATA                                                       */}
      {/* ========================================================================= */}
      {activeTab === 'seo' && (
        <div className="space-y-5">
          <div className="p-5 border border-[var(--color-whisper)] rounded-2xl bg-[var(--color-white)] space-y-4">
            <div className="pb-3 border-b border-[var(--color-whisper)]">
              <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                SEO Search Engine Optimization
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Meta title and meta description tags shown on Google search results and browser tabs for /shop/kurtis.
              </p>
            </div>

            <AdminFormField
              label="Meta Browser Title"
              value={formData.metaTitle}
              placeholder="Designer Kurtis and Tunics Online | Angelika Fashions"
              helperText={`${(formData.metaTitle || '').length} / 60 recommended characters`}
              onChange={(val) => setData((prev) => ({ ...prev, metaTitle: val }))}
            />

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                Meta Description
              </label>
              <textarea
                rows={3}
                value={formData.metaDescription}
                placeholder="Shop handcrafted Indian ethnic kurtis, anarkalis and tunics by Vidhya at Angelika Fashions..."
                onChange={(e) => setData((prev) => ({ ...prev, metaDescription: e.target.value }))}
                className="w-full text-xs p-3 rounded-lg border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)] focus:ring-1 focus:ring-[var(--color-gold)]"
              />
              <p className="text-[10px] text-[var(--color-slate)] mt-1">
                {(formData.metaDescription || '').length} / 160 recommended characters
              </p>
            </div>

            {/* Live Search Preview */}
            <div className="p-4 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-slate)] mb-1.5">
                Search Engine Preview
              </p>
              <p className="text-sm font-medium text-[#1a0dab] truncate">
                {formData.metaTitle || 'Designer Kurtis and Tunics Online | Angelika Fashions'}
              </p>
              <p className="text-[11px] text-[#006621] font-mono">
                https://angelikafashions.com/shop/kurtis
              </p>
              <p className="text-xs text-[#545454] line-clamp-2">
                {formData.metaDescription ||
                  'Shop handcrafted Indian ethnic kurtis, anarkalis and tunics by Vidhya at Angelika Fashions.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Save Bar */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--color-whisper)]">
        <p className="text-xs text-[var(--color-slate)]">
          {(formData.products || []).length} total kurti pieces configured
        </p>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button variant="outline" size="sm" onClick={onCancel} disabled={isSaving}>
              Cancel
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={handleSave} disabled={isSaving} className="font-semibold">
            {isSaving ? 'Saving Changes...' : 'Save All Changes'}
          </Button>
        </div>
      </div>
    </div>
  );
}
