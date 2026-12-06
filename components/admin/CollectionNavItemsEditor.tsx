'use client';

import React from 'react';
import type { SalwarsCollectionNavItem } from '@/lib/actions/site-content-types';

interface CollectionNavItemsEditorProps {
  items: SalwarsCollectionNavItem[];
  onChange: (nextItems: SalwarsCollectionNavItem[]) => void;
  renderImageInput: (value: string, onChange: (url: string) => void) => React.ReactNode;
}

/**
 * Shared CRUD & positioning editor (Add, Edit, Delete, Move Up/Down)
 * for storefront Collection Quick-Browse Strip navigation pills.
 */
export function CollectionNavItemsEditor({
  items,
  onChange,
  renderImageInput,
}: CollectionNavItemsEditorProps) {
  const safeItems = Array.isArray(items) ? items : [];

  const handleAdd = () => {
    onChange([
      ...safeItems,
      {
        slug: 'new-collection',
        name: 'New Collection',
        image: '/images/collection-kurtis.jpg',
        href: '/shop',
      },
    ]);
  };

  const handleUpdate = (
    index: number,
    field: keyof SalwarsCollectionNavItem,
    value: string
  ) => {
    const updated = [...safeItems];
    const current = updated[index];
    if (!current) return;
    updated[index] = { ...current, [field]: value };
    onChange(updated);
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const updated = [...safeItems];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const item = updated[index];
    const target = updated[targetIndex];
    if (!item || !target) return;
    updated[index] = target;
    updated[targetIndex] = item;
    onChange(updated);
  };

  const handleRemove = (index: number) => {
    onChange(safeItems.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gold)]">
          Navigation Items ({safeItems.length})
        </h4>
        <button
          type="button"
          onClick={handleAdd}
          className="text-xs font-semibold text-[var(--color-gold-text)] hover:underline cursor-pointer"
        >
          + Add Collection Pill
        </button>
      </div>

      {safeItems.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-[var(--color-whisper)] bg-[var(--color-snow)]/50 text-xs text-[var(--color-slate)]">
          No collection pills configured. Click &ldquo;+ Add Collection Pill&rdquo; to create one.
        </div>
      ) : (
        <div className="space-y-3">
          {safeItems.map((item, idx) => (
            <div
              key={`${item.slug || 'nav'}-${idx}`}
              className="p-3.5 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)]/60 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[var(--color-ink)] flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[var(--color-ink)] text-white text-[10px] font-mono inline-flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span>{item.name || 'Collection Pill'}</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, 'up')}
                    title="Move Left / Up"
                    className="w-7 h-7 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] hover:bg-[var(--color-snow)] text-[var(--color-ink)] disabled:opacity-30 text-xs flex items-center justify-center"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={idx === safeItems.length - 1}
                    onClick={() => handleMove(idx, 'down')}
                    title="Move Right / Down"
                    className="w-7 h-7 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] hover:bg-[var(--color-snow)] text-[var(--color-ink)] disabled:opacity-30 text-xs flex items-center justify-center"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    title="Delete Pill"
                    className="px-2 h-7 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[10px] font-semibold text-rose-700"
                  >
                    ✕ Delete
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => handleUpdate(idx, 'name', e.target.value)}
                  placeholder="Collection Name"
                  className="w-full text-xs font-semibold px-2.5 py-1.5 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-ink)]"
                />
                <input
                  type="text"
                  value={item.href}
                  onChange={(e) => handleUpdate(idx, 'href', e.target.value)}
                  placeholder="/shop/..."
                  className="w-full text-[11px] px-2.5 py-1.5 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-slate)] font-mono"
                />
                <input
                  type="text"
                  value={item.slug}
                  onChange={(e) => handleUpdate(idx, 'slug', e.target.value)}
                  placeholder="slug (e.g. kurtis)"
                  className="w-full text-[11px] px-2.5 py-1.5 rounded border border-[var(--color-whisper)] bg-[var(--color-white)] text-[var(--color-slate)] font-mono"
                />
              </div>

              {renderImageInput(item.image, (url) => handleUpdate(idx, 'image', url))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
