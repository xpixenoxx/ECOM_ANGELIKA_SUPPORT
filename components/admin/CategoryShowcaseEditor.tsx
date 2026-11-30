'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUp, ArrowDown, Trash2, Plus, Upload, Check, AlertTriangle, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';
import type { CategoriesContent, CategoryCollectionItem } from '@/lib/actions/site-content-types';

interface CategoryShowcaseEditorProps {
  onCancel?: () => void;
  onSaved?: (data: CategoriesContent) => void;
}

export const DEFAULT_CATEGORIES: CategoriesContent = {
  badge: 'Curated Collections',
  title: 'Shop by Category',
  subtitle: 'Discover our complete range of premium ethnic wear, each category handcrafted with timeless artisanal detail.',
  items: [
    {
      id: 'party-wear-dresses',
      title: 'Party Wear Dresses',
      image: '/images/category-showcase/showcase-party-wear-dresses.jpg',
      href: '/shop?occasion=party',
      row: 1,
    },
    {
      id: 'office-wear-3piece',
      title: 'Office Wear 3-Piece',
      image: '/images/category-showcase/showcase-office-wear-3piece.jpg',
      href: '/shop/salwars?occasion=office',
      row: 1,
    },
    {
      id: 'coord-sets',
      title: 'Co-ord Sets',
      image: '/images/category-showcase/showcase-coord-sets.jpg',
      href: '/shop/kurtis?type=coord-sets',
      row: 1,
    },
    {
      id: 'lehengas',
      title: 'Lehengas',
      image: '/images/category-showcase/showcase-lehengas.jpg',
      href: '/shop/lehengas',
      row: 2,
    },
    {
      id: 'daily-wear-sarees',
      title: 'Daily Wear Sarees',
      image: '/images/category-showcase/showcase-daily-wear-sarees.jpg',
      href: '/shop/sarees?occasion=casual',
      row: 3,
    },
    {
      id: 'office-wear-sarees',
      title: 'Office Wear Sarees',
      image: '/images/category-showcase/showcase-office-wear-sarees.jpg',
      href: '/shop/sarees?occasion=office',
      row: 3,
    },
    {
      id: 'party-wear-sarees',
      title: 'Party Wear Sarees',
      image: '/images/category-showcase/showcase-party-wear-sarees.jpg',
      href: '/shop/sarees?occasion=party',
      row: 4,
    },
    {
      id: 'womens-frocks',
      title: "Women's Frocks",
      image: '/images/category-showcase/showcase-womens-frocks.jpg',
      href: '/shop/salwars?type=anarkali',
      row: 5,
    },
  ],
};

function getCardLayoutInfo(index: number) {
  if (index < 3) {
    return {
      row: 1,
      role: 'Row 1 — 3-Column Top Grid',
      aspect: 'aspect-[507/658]',
      badge: '3-Col Top Grid',
    };
  }
  if (index === 3) {
    return {
      row: 2,
      role: 'Row 2 — Full-Width Grand Banner',
      aspect: 'aspect-[1521/658]',
      badge: 'Full Width Banner',
    };
  }
  if (index < 6) {
    return {
      row: 3,
      role: 'Row 3 — 2-Column Side-by-Side Grid',
      aspect: 'aspect-[760/658]',
      badge: '2-Col Grid',
    };
  }
  if (index === 6) {
    return {
      row: 4,
      role: 'Row 4 — Full-Width Grand Banner',
      aspect: 'aspect-[1521/658]',
      badge: 'Full Width Banner',
    };
  }
  return {
    row: 5,
    role: 'Row 5 — Full-Width Grand Banner',
    aspect: 'aspect-[1521/658]',
    badge: 'Full Width Banner',
  };
}

function CategoryImagePicker({
  imageUrl,
  onChange,
  aspectRatio = 'aspect-[4/3]',
  cardTitle,
  index,
}: {
  imageUrl: string;
  onChange: (url: string) => void;
  aspectRatio?: string;
  cardTitle: string;
  index: number;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setMsg('Uploading...');

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('target', `showcase-${index + 1}-${cardTitle.toLowerCase().replace(/[^a-z0-9]/g, '-')}`);

      const res = await fetch('/api/admin/content/upload', {
        method: 'POST',
        body: fd,
      });

      const json = await res.json();
      if (json.success && json.url) {
        onChange(json.url);
        setMsg('✓ Image uploaded');
        setTimeout(() => setMsg(null), 3000);
      } else {
        setMsg('✕ Upload failed: ' + (json.error || 'Check storage permissions'));
        setTimeout(() => setMsg(null), 4000);
      }
    } catch {
      setMsg('✕ Upload error: Please verify network connection and storage setup');
      setTimeout(() => setMsg(null), 4000);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-[var(--color-ink,#111111)] block">
        Card Photography
      </label>

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        {/* Image Preview Thumbnail */}
        <div className={cn('relative w-32 shrink-0 rounded-xl overflow-hidden border border-[var(--color-whisper,#E5E5E5)] bg-black/5 shadow-2xs', aspectRatio)}>
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={cardTitle || 'Category'}
              fill
              unoptimized
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--color-slate,#666666)]">
              No Image
            </div>
          )}
        </div>

        {/* Upload Action & URL Input */}
        <div className="flex-1 w-full space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-ink,#111111)] hover:bg-[var(--color-gold,#C9A84C)] text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploading ? 'Uploading...' : 'Upload From Device'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFile}
            />
            {msg && <span className="text-xs text-emerald-600 font-medium">{msg}</span>}
          </div>

          <Input
            value={imageUrl}
            placeholder="Image URL or uploaded path (/images/...)"
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}

export function CategoryShowcaseEditor({ onCancel, onSaved }: CategoryShowcaseEditorProps) {
  const [data, setData] = useState<CategoriesContent>(DEFAULT_CATEGORIES);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch current saved content on mount
  useEffect(() => {
    let isMounted = true;
    async function loadContent() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/admin/content');
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.content?.categories) {
            const raw = json.content.categories;
            const rawItems = Array.isArray(raw.items) && raw.items.length > 0
              ? raw.items.slice(0, 8)
              : DEFAULT_CATEGORIES.items;

            const items = rawItems.map((item: any, idx: number) => {
              const defaultItem = DEFAULT_CATEGORIES.items[idx] || DEFAULT_CATEGORIES.items[0]!;
              const isOldLegacy = idx === 0 && item?.title === 'Kurtis';
              if (isOldLegacy) {
                return defaultItem;
              }
              return {
                id: item.id || defaultItem.id || `card-${idx + 1}`,
                title: item.title ?? defaultItem.title,
                image: item.image || defaultItem.image,
                href: item.href || defaultItem.href,
                row: item.row ?? (idx < 3 ? 1 : idx === 3 ? 2 : idx < 6 ? 3 : idx === 6 ? 4 : 5),
              };
            });

            if (isMounted) {
              setData({
                badge: raw.badge || DEFAULT_CATEGORIES.badge,
                title: raw.title || DEFAULT_CATEGORIES.title,
                subtitle: raw.subtitle || DEFAULT_CATEGORIES.subtitle,
                items,
              });
            }
          }
        }
      } catch (err) {
        console.error('Failed to load category showcase data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadContent();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCardFieldChange = (index: number, key: keyof CategoryCollectionItem, value: any) => {
    setData((prev) => {
      const current = prev.items[index] ?? DEFAULT_CATEGORIES.items[index] ?? DEFAULT_CATEGORIES.items[0]!;
      const updatedItem: CategoryCollectionItem = {
        ...current,
        [key]: value,
      };
      const items = [...prev.items];
      items[index] = updatedItem;
      return { ...prev, items };
    });
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    setData((prev) => {
      const items = [...prev.items];
      const temp = items[index - 1]!;
      items[index - 1] = items[index]!;
      items[index] = temp;
      // Re-assign row indices
      items.forEach((item, idx) => {
        item.row = idx < 3 ? 1 : idx === 3 ? 2 : idx < 6 ? 3 : idx === 6 ? 4 : 5;
      });
      return { ...prev, items };
    });
  };

  const handleMoveDown = (index: number) => {
    if (index >= data.items.length - 1) return;
    setData((prev) => {
      const items = [...prev.items];
      const temp = items[index + 1]!;
      items[index + 1] = items[index]!;
      items[index] = temp;
      // Re-assign row indices
      items.forEach((item, idx) => {
        item.row = idx < 3 ? 1 : idx === 3 ? 2 : idx < 6 ? 3 : idx === 6 ? 4 : 5;
      });
      return { ...prev, items };
    });
  };

  const handleDeleteCard = (index: number) => {
    if (data.items.length <= 1) {
      alert('You must keep at least 1 collection card on the homepage.');
      return;
    }
    const itemTitle = data.items[index]?.title || `Card #${index + 1}`;
    if (!confirm(`Are you sure you want to remove "${itemTitle}"? You can re-add it anytime up to 8 cards total.`)) {
      return;
    }
    setData((prev) => {
      const items = prev.items.filter((_, idx) => idx !== index);
      items.forEach((item, idx) => {
        item.row = idx < 3 ? 1 : idx === 3 ? 2 : idx < 6 ? 3 : idx === 6 ? 4 : 5;
      });
      return { ...prev, items };
    });
  };

  const handleAddCard = () => {
    if (data.items.length >= 8) {
      alert('Maximum 8 collection cards are supported for the editorial layout.');
      return;
    }
    const nextIdx = data.items.length;
    const defaultTemplate = DEFAULT_CATEGORIES.items[nextIdx] || DEFAULT_CATEGORIES.items[0]!;
    const newCard: CategoryCollectionItem = {
      id: `collection-${Date.now()}`,
      title: `Collection ${nextIdx + 1}`,
      image: defaultTemplate.image || '/images/placeholder.jpg',
      href: defaultTemplate.href || '/shop',
      row: nextIdx < 3 ? 1 : nextIdx === 3 ? 2 : nextIdx < 6 ? 3 : nextIdx === 6 ? 4 : 5,
    };
    setData((prev) => ({
      ...prev,
      items: [...prev.items, newCard],
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: 'categories',
          data,
        }),
      });

      const result = await res.json();
      if (result.success) {
        setSaveStatus({
          type: 'success',
          message: 'Collection cards saved successfully! Your changes are live on the homepage.',
        });
        if (onSaved) onSaved(data);
      } else {
        setSaveStatus({
          type: 'error',
          message: result.error || 'Failed to save changes. Please try again.',
        });
      }
    } catch (err: any) {
      setSaveStatus({
        type: 'error',
        message: err.message || 'Network error while saving.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-[var(--color-gold,#C9A84C)] border-t-transparent animate-spin" />
        <p className="text-xs text-[var(--color-slate,#666666)] font-medium">Loading Collection Cards...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header bar with Save Button & Add Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-[var(--color-whisper,#E5E5E5)]">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--color-ink,#111111)]">
              Home Screen Collection Cards
            </h2>
            <Badge variant="gold" size="sm">
              {data.items.length} of 8 Cards
            </Badge>
          </div>
          <p className="text-xs text-[var(--color-slate,#666666)] mt-0.5">
            Manage the large visual collection cards on the homepage. Use Move Up/Down to reorder, upload fresh photography, or add/delete up to 8 cards total.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {data.items.length < 8 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddCard}
              className="flex items-center gap-1.5 text-xs text-[var(--color-ink,#111111)] border-[var(--color-gold,#C9A84C)] hover:bg-[var(--color-gold,#C9A84C)]/10"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--color-gold,#C9A84C)]" />
              <span>Add Card ({data.items.length}/8)</span>
            </Button>
          )}
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="min-w-[120px]"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      {/* Save Status Notification */}
      <AnimatePresence>
        {saveStatus && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={cn(
              'p-3.5 rounded-xl text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border shadow-xs',
              saveStatus.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-rose-50 text-rose-900 border-rose-200'
            )}
          >
            <div className="flex items-center gap-2">
              <span>{saveStatus.type === 'success' ? '✓' : '⚠️'}</span>
              <span className="font-medium">{saveStatus.message}</span>
            </div>
            {saveStatus.type === 'success' && (
              <Link
                href="/"
                target="_blank"
                className="font-semibold text-emerald-800 underline hover:text-emerald-950 inline-flex items-center gap-1 shrink-0"
              >
                <span>View Live Homepage ↗</span>
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cards List with Up/Down/Delete Controls */}
      <div className="space-y-4">
        {data.items.map((item, idx) => {
          const layoutInfo = getCardLayoutInfo(idx);
          const isFirst = idx === 0;
          const isLast = idx === data.items.length - 1;

          return (
            <div
              key={item.id || idx}
              className="p-4 sm:p-5 bg-white rounded-2xl border border-[var(--color-whisper,#E5E5E5)] shadow-xs space-y-4 transition-all hover:border-[var(--color-gold,#C9A84C)]/50"
            >
              {/* Card Header with Order # and Action Buttons */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-whisper,#E5E5E5)]">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="w-6 h-6 rounded-full bg-[var(--color-ink,#111111)] text-white text-xs font-bold flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-[var(--color-ink,#111111)]">
                    {item.title || `Collection Card #${idx + 1}`}
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--color-snow,#F5F5F0)] text-[var(--color-gold,#C9A84C)] border border-[var(--color-gold,#C9A84C)]/30">
                    {layoutInfo.role}
                  </span>
                </div>

                {/* Reorder and Delete Actions */}
                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleMoveUp(idx)}
                    disabled={isFirst}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-snow,#F5F5F0)] hover:bg-[var(--color-whisper,#E5E5E5)] text-[var(--color-ink,#111111)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Move this card up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>Up</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMoveDown(idx)}
                    disabled={isLast}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-snow,#F5F5F0)] hover:bg-[var(--color-whisper,#E5E5E5)] text-[var(--color-ink,#111111)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Move this card down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Down</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteCard(idx)}
                    disabled={data.items.length <= 1}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-30 disabled:pointer-events-none transition-colors ml-1"
                    title="Delete this card"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Form Fields: Title, Link, Photo */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--color-ink,#111111)] block mb-1">
                      Collection Card Title (Visible on Image)
                    </label>
                    <Input
                      value={item.title || ''}
                      placeholder="e.g. Party Wear Dresses"
                      onChange={(e) => handleCardFieldChange(idx, 'title', e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[var(--color-ink,#111111)] block mb-1">
                      Destination Link URL
                    </label>
                    <Input
                      value={item.href || ''}
                      placeholder="/shop?occasion=party"
                      onChange={(e) => handleCardFieldChange(idx, 'href', e.target.value)}
                    />
                    <span className="text-[10px] text-[var(--color-slate,#666666)] mt-0.5 block">
                      Target page path when customer clicks this card (e.g. /shop/sarees, /shop?occasion=party)
                    </span>
                  </div>
                </div>

                <div>
                  <CategoryImagePicker
                    imageUrl={item.image || ''}
                    onChange={(url) => handleCardFieldChange(idx, 'image', url)}
                    cardTitle={item.title || 'Collection'}
                    index={idx}
                    aspectRatio={layoutInfo.aspect}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Card Footer Button */}
      {data.items.length < 8 && (
        <button
          type="button"
          onClick={handleAddCard}
          className="w-full py-3.5 rounded-2xl border-2 border-dashed border-[var(--color-gold,#C9A84C)]/40 hover:border-[var(--color-gold,#C9A84C)] bg-[var(--color-snow,#F5F5F0)]/40 hover:bg-[var(--color-gold,#C9A84C)]/5 text-[var(--color-ink,#111111)] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[var(--color-gold,#C9A84C)]" />
          <span>Add New Collection Card ({data.items.length} of 8 Total)</span>
        </button>
      )}

      {/* Footer Save Button */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--color-whisper,#E5E5E5)]">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}

        <div className="flex items-center gap-3 ml-auto">
          <Link
            href="/"
            target="_blank"
            className="text-xs text-[var(--color-slate,#666666)] hover:text-[var(--color-ink,#111111)] underline flex items-center gap-1"
          >
            <span>View Live Storefront</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
          <Button
            type="button"
            variant="primary"
            onClick={handleSave}
            disabled={isSaving}
            className="min-w-[130px]"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </div>
  );
}
