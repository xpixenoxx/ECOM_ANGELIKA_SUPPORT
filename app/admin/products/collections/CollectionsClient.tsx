'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { adminApiFetch } from '@/lib/utils/admin-fetch';
import { cn } from '@/lib/utils/cn';
import type { HomepageProductCard } from '@/lib/actions/homepage-types';
import type {
  HomepageCollectionProductItem,
  HomepageCustomCollectionSection,
  NewArrivalsContent,
  VidhyasPicksSection,
} from '@/lib/actions/site-content-types';

export interface CatalogPickerProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number | null;
  discount?: number;
  image: string;
  isVidhyasPick?: boolean;
}

interface CollectionsClientProps {
  initialVidhyasPicks?: VidhyasPicksSection;
  initialNewArrivals?: NewArrivalsContent;
  initialCustomSections: HomepageCustomCollectionSection[];
  catalogProducts: CatalogPickerProduct[];
  liveVidhyasPicks: HomepageProductCard[];
  liveNewArrivals: HomepageProductCard[];
}

type SelectedKey = 'vidhyas-picks' | 'new-arrivals' | string;

function cardToCollectionItem(p: HomepageProductCard): HomepageCollectionProductItem {
  const price = Number(p.price) || 0;
  const orig = p.compare_at_price ? Number(p.compare_at_price) : null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category?.name || 'Collection',
    price,
    originalPrice: orig,
    discount: p.discount || 0,
    image: p.images?.[0]?.url || '/images/collection-kurtis.jpg',
    isVidhyasPick: Boolean(p.is_vidyas_pick),
    featured: true,
  };
}

function getCollectionItemKey(item: { id?: string; slug?: string; name?: string }): string {
  const cleanSlug = (item.slug || '').replace(/^\/product\//, '').trim().toLowerCase();
  if (cleanSlug) return cleanSlug;
  const cleanId = (item.id || '').trim().toLowerCase();
  if (cleanId) return cleanId;
  return (item.name || '').trim().toLowerCase();
}

function deduplicateCollectionItems<T extends { id?: string; slug?: string; name?: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = getCollectionItemKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function normalizeExistingItems(rawItems: any[] | undefined): HomepageCollectionProductItem[] {
  if (!Array.isArray(rawItems)) return [];
  const mapped = rawItems.map((item, idx) => {
    const price = Number(String(item.price ?? 0).replace(/[^0-9.]/g, '')) || 0;
    const origRaw = item.originalPrice ?? item.compare_at_price ?? null;
    const orig = origRaw ? Number(String(origRaw).replace(/[^0-9.]/g, '')) || null : null;
    const rawSlug = (item.slug || item.href?.replace(/^\/product\//, '') || `item-${idx + 1}`).replace(/^\/product\//, '');
    return {
      id: item.id || `item-${idx + 1}`,
      slug: rawSlug,
      name: item.name || '',
      category: typeof item.category === 'string' ? item.category : item.category?.name || 'Collection',
      price,
      originalPrice: orig,
      discount:
        item.discount ??
        (orig && price > 0 && orig > price ? Math.round(((orig - price) / orig) * 100) : 0),
      image: item.image || '/images/collection-kurtis.jpg',
      isVidhyasPick: Boolean(item.isVidhyasPick ?? item.is_vidyas_pick),
      featured: item.featured !== false,
    };
  });
  return deduplicateCollectionItems(mapped);
}

export default function CollectionsClient({
  initialVidhyasPicks,
  initialNewArrivals,
  initialCustomSections,
  catalogProducts,
  liveVidhyasPicks,
  liveNewArrivals,
}: CollectionsClientProps) {
  const router = useRouter();

  const [selectedKey, setSelectedKey] = useState<SelectedKey>('vidhyas-picks');
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');

  // Built-in: Vidhya's Picks state
  const [vpState, setVpState] = useState<{
    enabled: boolean;
    mode: 'custom' | 'database';
    badge: string;
    title: string;
    titleHighlight: string;
    subtitle: string;
    ctaText: string;
    ctaLink: string;
    items: HomepageCollectionProductItem[];
  }>(() => ({
    enabled: initialVidhyasPicks?.enabled !== false,
    mode: initialVidhyasPicks?.mode === 'custom' ? 'custom' : 'database',
    badge: initialVidhyasPicks?.badge ?? "VIDHYA'S PICKS",
    title: initialVidhyasPicks?.title ?? 'Handpicked by Vidhya',
    titleHighlight: initialVidhyasPicks?.titleHighlight ?? 'Vidhya',
    subtitle: initialVidhyasPicks?.subtitle ?? '',
    ctaText: initialVidhyasPicks?.ctaText ?? 'View All Picks',
    ctaLink: initialVidhyasPicks?.ctaLink ?? '/vidhyas-picks',
    items:
      Array.isArray(initialVidhyasPicks?.items) && initialVidhyasPicks.items.length > 0
        ? normalizeExistingItems(initialVidhyasPicks.items)
        : liveVidhyasPicks.map(cardToCollectionItem),
  }));

  // Built-in: Fresh from the Boutique (new-arrivals) state
  const [naState, setNaState] = useState<{
    enabled: boolean;
    mode: 'auto' | 'custom';
    badge: string;
    heading: string;
    headingHighlight: string;
    ctaText: string;
    ctaLink: string;
    items: HomepageCollectionProductItem[];
  }>(() => ({
    enabled: initialNewArrivals?.enabled !== false,
    mode: initialNewArrivals?.mode === 'custom' ? 'custom' : 'auto',
    badge: initialNewArrivals?.badge ?? 'Latest Drops',
    heading: initialNewArrivals?.heading ?? 'Fresh from the Boutique',
    headingHighlight: '',
    ctaText: initialNewArrivals?.ctaText ?? 'View All New',
    ctaLink: initialNewArrivals?.ctaLink ?? '/new-arrivals',
    items:
      Array.isArray(initialNewArrivals?.items) && initialNewArrivals.items.length > 0
        ? normalizeExistingItems(initialNewArrivals.items)
        : liveNewArrivals.map(cardToCollectionItem),
  }));

  // Custom homepage collection sections
  const [customSections, setCustomSections] = useState<HomepageCustomCollectionSection[]>(
    () => initialCustomSections || []
  );

  const selectedCustomSection = useMemo(
    () => customSections.find((s) => s.id === selectedKey) || null,
    [customSections, selectedKey]
  );

  const availableCategories = useMemo(() => {
    const cats = new Set<string>(['All']);
    for (const p of catalogProducts) {
      if (p.category) cats.add(p.category);
    }
    return Array.from(cats);
  }, [catalogProducts]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogProducts.filter((p) => {
      if (filterCategory !== 'All' && p.category !== filterCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });
  }, [catalogProducts, filterCategory, searchQuery]);

  async function saveCustomSectionsToServer(nextSections: HomepageCustomCollectionSection[], successText: string) {
    setSaving(true);
    const res = await adminApiFetch('/api/admin/content', {
      method: 'POST',
      body: {
        sectionId: 'homepage-collections',
        data: {
          sections: nextSections,
          _updated_at: new Date().toISOString(),
        },
      },
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'Failed to save homepage collections.');
      return false;
    }
    toast.success(successText);
    router.refresh();
    return true;
  }

  async function handleSaveSelected() {
    if (selectedKey === 'vidhyas-picks') {
      setSaving(true);
      const res = await adminApiFetch('/api/admin/content', {
        method: 'POST',
        body: {
          sectionId: 'vidhyas-picks',
          data: {
            enabled: vpState.enabled,
            mode: vpState.mode,
            hasCustomItems: vpState.mode === 'custom',
            badge: vpState.badge.trim(),
            title: vpState.title.trim() || 'Handpicked by Vidhya',
            titleHighlight: vpState.titleHighlight.trim(),
            subtitle: vpState.subtitle.trim(),
            ctaText: vpState.ctaText.trim(),
            ctaLink: vpState.ctaLink.trim() || '/vidhyas-picks',
            items: deduplicateCollectionItems(vpState.items).map((item) => ({
              ...item,
              featured: item.featured !== false,
              badge: "VIDHYA'S PICK",
            })),
            _updated_at: new Date().toISOString(),
          },
        },
      });
      setSaving(false);
      if (!res.success) {
        toast.error(res.error || "Failed to save Vidhya's Picks.");
        return;
      }
      toast.success("Vidhya's Picks updated on homepage.");
      router.refresh();
      return;
    }

    if (selectedKey === 'new-arrivals') {
      setSaving(true);
      const res = await adminApiFetch('/api/admin/content', {
        method: 'POST',
        body: {
          sectionId: 'new-arrivals',
          data: {
            enabled: naState.enabled,
            mode: naState.mode,
            badge: naState.badge.trim(),
            heading: naState.heading.trim() || 'Fresh from the Boutique',
            headingHighlight: '',
            ctaText: naState.ctaText.trim(),
            ctaLink: naState.ctaLink.trim() || '/new-arrivals',
            items: deduplicateCollectionItems(naState.items).map((item) => ({
              ...item,
              featured: item.featured !== false,
              href: `/product/${item.slug}`,
            })),
            _updated_at: new Date().toISOString(),
          },
        },
      });
      setSaving(false);
      if (!res.success) {
        toast.error(res.error || 'Failed to save Fresh from the Boutique.');
        return;
      }
      toast.success('Fresh from the Boutique updated on homepage.');
      router.refresh();
      return;
    }

    if (selectedCustomSection && !selectedCustomSection.title.trim()) {
      toast.error('Please enter a Section Title.');
      return;
    }

    const normalizedCustomSections = customSections.map((section) => ({
      ...section,
      items: deduplicateCollectionItems(section.items).map((item) => ({
        ...item,
        featured: item.featured !== false,
      })),
    }));

    await saveCustomSectionsToServer(
      normalizedCustomSections,
      `"${selectedCustomSection?.title || 'Collection'}" saved and synced to homepage.`
    );
  }

  function handleAddCustomSection() {
    const newId = `col-${Date.now()}`;
    const nextSection: HomepageCustomCollectionSection = {
      id: newId,
      enabled: true,
      badge: 'Curated Edit',
      title: 'Festive Favorites',
      titleHighlight: 'Favorites',
      subtitle: '',
      ctaText: 'View All',
      ctaLink: `/collections/${newId}`,
      style: 'editorial',
      placement: 'after-new-arrivals',
      items: [],
    };
    setCustomSections((prev) => [...prev, nextSection]);
    setSelectedKey(newId);
    toast.success('New collection section created — pick products and click Save.');
  }

  function updateSelectedCustom(patch: Partial<HomepageCustomCollectionSection>) {
    setCustomSections((prev) =>
      prev.map((s) => (s.id === selectedKey ? { ...s, ...patch } : s))
    );
  }

  async function handleToggleCustomVisibility(id: string) {
    const next = customSections.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
    setCustomSections(next);
    await saveCustomSectionsToServer(next, 'Section visibility updated on homepage.');
  }

  async function handleMoveCustom(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= customSections.length) return;
    const next = [...customSections];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setCustomSections(next);
    await saveCustomSectionsToServer(next, 'Collection order updated.');
  }

  async function handleDeleteCustom(section: HomepageCustomCollectionSection) {
    if (!confirm(`Delete collection section "${section.title}"?`)) return;
    const next = customSections.filter((s) => s.id !== section.id);
    setCustomSections(next);
    if (selectedKey === section.id) {
      setSelectedKey(next[0]?.id || 'vidhyas-picks');
    }
    await saveCustomSectionsToServer(next, `Deleted "${section.title}".`);
  }

  // Active item list helpers for whichever section is currently selected
  const currentItems: HomepageCollectionProductItem[] =
    selectedKey === 'vidhyas-picks'
      ? vpState.items
      : selectedKey === 'new-arrivals'
        ? naState.items
        : selectedCustomSection?.items || [];

  const isCuratedEditable =
    selectedKey === 'vidhyas-picks'
      ? vpState.mode === 'custom'
      : selectedKey === 'new-arrivals'
        ? naState.mode === 'custom'
        : true;

  function setCurrentItems(updater: (items: HomepageCollectionProductItem[]) => HomepageCollectionProductItem[]) {
    if (selectedKey === 'vidhyas-picks') {
      setVpState((s) => ({ ...s, items: updater(s.items) }));
    } else if (selectedKey === 'new-arrivals') {
      setNaState((s) => ({ ...s, items: updater(s.items) }));
    } else if (selectedCustomSection) {
      updateSelectedCustom({ items: updater(selectedCustomSection.items) });
    }
  }

  function toggleProductInCurrent(product: CatalogPickerProduct) {
    const prodKey = getCollectionItemKey(product);
    setCurrentItems((items) => {
      const exists = items.some(
        (i) => i.id === product.id || getCollectionItemKey(i) === prodKey
      );
      if (exists) {
        return items.filter(
          (i) => i.id !== product.id && getCollectionItemKey(i) !== prodKey
        );
      }
      return [
        ...items,
        {
          id: product.id,
          slug: product.slug,
          name: product.name,
          category: product.category,
          price: product.price,
          originalPrice: product.originalPrice ?? null,
          discount: product.discount || 0,
          image: product.image,
          isVidhyasPick: Boolean(product.isVidhyasPick),
          featured: true,
        },
      ];
    });
  }

  function toggleFeatured(index: number) {
    setCurrentItems((items) =>
      items.map((item, idx) =>
        idx === index
          ? { ...item, featured: item.featured !== false ? false : true }
          : item
      )
    );
  }

  function moveItem(index: number, delta: -1 | 1) {
    setCurrentItems((items) => {
      const target = index + delta;
      if (target < 0 || target >= items.length) return items;
      const copy = [...items];
      const [moved] = copy.splice(index, 1);
      if (!moved) return items;
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  function removeItem(idOrSlug: string) {
    setCurrentItems((items) => items.filter((i) => i.id !== idOrSlug && i.slug !== idOrSlug));
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Layers className="w-6 h-6 text-[#A4832E]" />
            <h1
              className="text-2xl font-medium text-[#1A1A1A]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Homepage Collections
            </h1>
          </div>
          <p className="text-sm text-[#6B6258] mt-1">
            Manage &ldquo;Handpicked by Vidhya&rdquo;, &ldquo;Fresh from the Boutique&rdquo;, and add new curated collection sections to the storefront homepage.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs uppercase tracking-wider font-medium border border-[#DFD5C8] rounded-lg bg-white text-[#1A1A1A] hover:border-[#C9A84C] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Homepage
          </Link>
          <button
            type="button"
            onClick={handleAddCustomSection}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-wider font-semibold rounded-lg bg-[#1A1A1A] text-white hover:bg-black transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Collection Section
          </button>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Sidebar: Built-in + Custom Sections */}
        <div className="bg-white border border-[#EAE2D6] rounded-xl p-4 space-y-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A7065] mb-2.5">
              Core Homepage Sections
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setSelectedKey('vidhyas-picks')}
                className={cn(
                  'w-full text-left p-3 rounded-lg border transition-all cursor-pointer',
                  selectedKey === 'vidhyas-picks'
                    ? 'border-[#C9A84C] bg-[#FAF4E8]'
                    : 'border-[#EAE2D6] bg-white hover:border-[#C9A84C]/60'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1A1A1A] truncate">
                    {vpState.title || 'Handpicked by Vidhya'}
                  </span>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-[10px] font-semibold rounded-full',
                      vpState.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-700'
                    )}
                  >
                    {vpState.enabled ? 'Visible' : 'Hidden'}
                  </span>
                </div>
                <p className="text-xs text-[#6B6258] mt-1">
                  {vpState.mode === 'custom'
                    ? `Curated (${vpState.items.length} products)`
                    : 'Auto from flagged Vidhya’s Picks'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedKey('new-arrivals')}
                className={cn(
                  'w-full text-left p-3 rounded-lg border transition-all cursor-pointer',
                  selectedKey === 'new-arrivals'
                    ? 'border-[#C9A84C] bg-[#FAF4E8]'
                    : 'border-[#EAE2D6] bg-white hover:border-[#C9A84C]/60'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1A1A1A] truncate">
                    {naState.heading || 'Fresh from the Boutique'}
                  </span>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-[10px] font-semibold rounded-full',
                      naState.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-700'
                    )}
                  >
                    {naState.enabled ? 'Visible' : 'Hidden'}
                  </span>
                </div>
                <p className="text-xs text-[#6B6258] mt-1">
                  {naState.mode === 'custom'
                    ? `Curated (${naState.items.length} products)`
                    : 'Auto latest products'}
                </p>
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-[#EAE2D6]">
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A7065]">
                Added Sections ({customSections.length})
              </p>
              <button
                type="button"
                onClick={handleAddCustomSection}
                className="text-xs font-semibold text-[#8C6A16] hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>

            {customSections.length === 0 ? (
              <p className="text-xs text-[#7A7065] bg-[#FAF8F4] border border-dashed border-[#DFD5C8] rounded-lg p-3 text-center">
                No extra collection sections yet. Click <strong>Add Collection Section</strong> to create one.
              </p>
            ) : (
              <div className="space-y-2">
                {customSections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className={cn(
                      'p-3 rounded-lg border transition-all',
                      selectedKey === sec.id
                        ? 'border-[#C9A84C] bg-[#FAF4E8]'
                        : 'border-[#EAE2D6] bg-white hover:border-[#C9A84C]/60'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedKey(sec.id)}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#1A1A1A] truncate">
                          {sec.title || 'Untitled Collection'}
                        </span>
                        <span
                          className={cn(
                            'px-2 py-0.5 text-[10px] font-semibold rounded-full shrink-0',
                            sec.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-700'
                          )}
                        >
                          {sec.enabled ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B6258] mt-0.5">
                        {sec.items.length} products · {sec.style === 'editorial' ? 'Editorial' : 'Minimal'}
                      </p>
                    </button>

                    <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-[#EAE2D6]/70">
                      <button
                        type="button"
                        onClick={() => handleMoveCustom(idx, -1)}
                        disabled={idx === 0 || saving}
                        title="Move Up"
                        className="p-1 text-[#6B6258] hover:text-[#1A1A1A] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveCustom(idx, 1)}
                        disabled={idx === customSections.length - 1 || saving}
                        title="Move Down"
                        className="p-1 text-[#6B6258] hover:text-[#1A1A1A] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCustomVisibility(sec.id)}
                        disabled={saving}
                        title={sec.enabled ? 'Hide from homepage' : 'Show on homepage'}
                        className="p-1 text-[#6B6258] hover:text-[#1A1A1A] cursor-pointer"
                      >
                        {sec.enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(sec)}
                        disabled={saving}
                        title="Delete section"
                        className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Workspace: Editor & Live Product Picker */}
        <div className="space-y-6">
          {/* Section Configuration Card */}
          <div className="bg-white border border-[#EAE2D6] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#EAE2D6]">
              <div>
                <h2 className="text-lg font-semibold text-[#1A1A1A]">
                  {selectedKey === 'vidhyas-picks'
                    ? "Vidhya's Picks Section Settings"
                    : selectedKey === 'new-arrivals'
                      ? 'Fresh from the Boutique Settings'
                      : `Custom Section: ${selectedCustomSection?.title || 'Untitled'}`}
                </h2>
                <p className="text-xs text-[#6B6258]">
                  Configure visibility, headings, source mode, and curated products for this homepage section.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSaveSelected}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs uppercase tracking-wider font-semibold rounded-lg bg-[#1A1A1A] text-white hover:bg-black disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>

            {/* Visibility + Mode */}
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1A1A1A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={
                    selectedKey === 'vidhyas-picks'
                      ? vpState.enabled
                      : selectedKey === 'new-arrivals'
                        ? naState.enabled
                        : Boolean(selectedCustomSection?.enabled)
                  }
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (selectedKey === 'vidhyas-picks') setVpState((s) => ({ ...s, enabled: checked }));
                    else if (selectedKey === 'new-arrivals') setNaState((s) => ({ ...s, enabled: checked }));
                    else if (selectedCustomSection) updateSelectedCustom({ enabled: checked });
                  }}
                  className="h-4 w-4 rounded border-[#DFD5C8] accent-[#1A1A1A]"
                />
                Show section on homepage
              </label>

              {(selectedKey === 'vidhyas-picks' || selectedKey === 'new-arrivals') && (
                <div className="flex items-center gap-2 bg-[#FAF8F4] p-1 rounded-lg border border-[#EAE2D6]">
                  <button
                    type="button"
                    onClick={() =>
                      selectedKey === 'vidhyas-picks'
                        ? setVpState((s) => ({ ...s, mode: 'custom' }))
                        : setNaState((s) => ({ ...s, mode: 'custom' }))
                    }
                    className={cn(
                      'px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer',
                      (selectedKey === 'vidhyas-picks' ? vpState.mode === 'custom' : naState.mode === 'custom')
                        ? 'bg-[#1A1A1A] text-white'
                        : 'text-[#6B6258] hover:text-[#1A1A1A]'
                    )}
                  >
                    Select Products Manually
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      selectedKey === 'vidhyas-picks'
                        ? setVpState((s) => ({ ...s, mode: 'database' }))
                        : setNaState((s) => ({ ...s, mode: 'auto' }))
                    }
                    className={cn(
                      'px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer',
                      (selectedKey === 'vidhyas-picks' ? vpState.mode === 'database' : naState.mode === 'auto')
                        ? 'bg-[#1A1A1A] text-white'
                        : 'text-[#6B6258] hover:text-[#1A1A1A]'
                    )}
                  >
                    Auto from Database
                  </button>
                </div>
              )}
            </div>

            {/* Section Fields */}
            {selectedKey === 'vidhyas-picks' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Eyebrow Badge
                  </label>
                  <input
                    type="text"
                    value={vpState.badge}
                    onChange={(e) => setVpState((s) => ({ ...s, badge: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="VIDHYA'S PICKS"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Gold Highlight Word
                  </label>
                  <input
                    type="text"
                    value={vpState.titleHighlight}
                    onChange={(e) => setVpState((s) => ({ ...s, titleHighlight: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="Vidhya"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Section Title
                  </label>
                  <input
                    type="text"
                    value={vpState.title}
                    onChange={(e) => setVpState((s) => ({ ...s, title: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="Handpicked by Vidhya"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    value={vpState.subtitle}
                    onChange={(e) => setVpState((s) => ({ ...s, subtitle: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="Curated silhouettes selected personally by our founder..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={vpState.ctaText}
                    onChange={(e) => setVpState((s) => ({ ...s, ctaText: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="View All Picks"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Button Link
                  </label>
                  <input
                    type="text"
                    value={vpState.ctaLink}
                    onChange={(e) => setVpState((s) => ({ ...s, ctaLink: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="/vidhyas-picks"
                  />
                </div>
              </div>
            )}

            {selectedKey === 'new-arrivals' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Section Heading
                  </label>
                  <input
                    type="text"
                    value={naState.heading}
                    onChange={(e) => setNaState((s) => ({ ...s, heading: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="Fresh from the Boutique"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={naState.ctaText}
                    onChange={(e) => setNaState((s) => ({ ...s, ctaText: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="View All New"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Button Link
                  </label>
                  <input
                    type="text"
                    value={naState.ctaLink}
                    onChange={(e) => setNaState((s) => ({ ...s, ctaLink: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="/new-arrivals"
                  />
                </div>
              </div>
            )}

            {selectedCustomSection && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Eyebrow Badge
                  </label>
                  <input
                    type="text"
                    value={selectedCustomSection.badge || ''}
                    onChange={(e) => updateSelectedCustom({ badge: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="CURATED EDIT"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Gold Highlight Word
                  </label>
                  <input
                    type="text"
                    value={selectedCustomSection.titleHighlight || ''}
                    onChange={(e) => updateSelectedCustom({ titleHighlight: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="Favorites"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Section Title
                  </label>
                  <input
                    type="text"
                    value={selectedCustomSection.title}
                    onChange={(e) => updateSelectedCustom({ title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="e.g. Festive Saree Edit"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    value={selectedCustomSection.subtitle || ''}
                    onChange={(e) => updateSelectedCustom({ subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Header Style
                  </label>
                  <select
                    value={selectedCustomSection.style}
                    onChange={(e) =>
                      updateSelectedCustom({
                        style: e.target.value === 'minimal' ? 'minimal' : 'editorial',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                  >
                    <option value="editorial">Editorial (Vidhya&apos;s Picks Style)</option>
                    <option value="minimal">Minimal Bar (Fresh from the Boutique Style)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Homepage Placement
                  </label>
                  <select
                    value={selectedCustomSection.placement}
                    onChange={(e) =>
                      updateSelectedCustom({
                        placement:
                          e.target.value === 'after-vidhyas-picks'
                            ? 'after-vidhyas-picks'
                            : 'after-new-arrivals',
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                  >
                    <option value="after-vidhyas-picks">Right after Handpicked by Vidhya</option>
                    <option value="after-new-arrivals">Right after Fresh from the Boutique</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={selectedCustomSection.ctaText || ''}
                    onChange={(e) => updateSelectedCustom({ ctaText: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="View All"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-1">
                    Button Link
                  </label>
                  <input
                    type="text"
                    value={selectedCustomSection.ctaLink || ''}
                    onChange={(e) => updateSelectedCustom({ ctaLink: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    placeholder="/shop"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Curated Product Picker & Selected Order */}
          <div className="bg-white border border-[#EAE2D6] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#1A1A1A] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#A4832E]" />
                  Selected Products ({currentItems.length}) ·{' '}
                  <span className="text-xs font-medium text-[#74590E]">
                    {currentItems.filter((i) => i.featured !== false).length} on Homepage
                  </span>
                </h3>
                <p className="text-xs text-[#6B6258]">
                  {isCuratedEditable
                    ? 'Starred Featured products show on Homepage + View All page; Page Only products show on the View All page.'
                    : 'Currently set to Auto from Database — switch to Select Products Manually to customize the list.'}
                </p>
              </div>
              {!isCuratedEditable && (
                <button
                  type="button"
                  onClick={() =>
                    selectedKey === 'vidhyas-picks'
                      ? setVpState((s) => ({ ...s, mode: 'custom' }))
                      : setNaState((s) => ({ ...s, mode: 'custom' }))
                  }
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#C9A84C] bg-[#FAF4E8] text-[#1A1A1A] hover:bg-[#F3E7CC] cursor-pointer"
                >
                  Switch to Curated &amp; Edit Products
                </button>
              )}
            </div>

            {isCuratedEditable && (
              <>
                {/* Selected Items List */}
                {currentItems.length === 0 ? (
                  <div className="p-6 text-center rounded-lg border border-dashed border-[#DFD5C8] bg-[#FAF8F4] text-xs text-[#6B6258]">
                    No products selected yet. Add products from your catalog below.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {currentItems.map((item, idx) => (
                      <div
                        key={`${item.id}-${idx}`}
                        className="flex items-center gap-3 p-2.5 rounded-lg border border-[#EAE2D6] bg-[#FAF8F4]"
                      >
                        <img
                          src={item.image || '/images/collection-kurtis.jpg'}
                          alt={item.name}
                          className="w-12 h-14 object-cover rounded bg-white shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#1A1A1A] truncate">{item.name}</p>
                          <p className="text-[11px] text-[#6B6258] truncate">
                            {item.category} · ₹{Number(item.price || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFeatured(idx)}
                            className={cn(
                              'inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded border transition-colors cursor-pointer mr-1',
                              item.featured !== false
                                ? 'bg-[#FAF4E8] border-[#C9A84C] text-[#74590E] hover:bg-[#F3E7CC]'
                                : 'bg-white border-[#DFD5C8] text-[#6B6258] hover:border-[#1A1A1A] hover:text-[#1A1A1A]'
                            )}
                            title={
                              item.featured !== false
                                ? 'Featured: Shown on Homepage + View All page'
                                : 'Page Only: Shown on View All page only'
                            }
                          >
                            <Star
                              className={cn(
                                'w-3 h-3',
                                item.featured !== false ? 'fill-[#C9A84C] text-[#A4832E]' : 'text-[#9A9086]'
                              )}
                            />
                            {item.featured !== false ? 'Featured' : 'Page Only'}
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-[#6B6258] hover:text-[#1A1A1A] disabled:opacity-30 cursor-pointer"
                            title="Move earlier"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, 1)}
                            disabled={idx === currentItems.length - 1}
                            className="p-1 text-[#6B6258] hover:text-[#1A1A1A] disabled:opacity-30 cursor-pointer"
                            title="Move later"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="p-1 text-red-600 hover:text-red-800 cursor-pointer"
                            title="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Catalog Product Picker */}
                <div className="pt-4 border-t border-[#EAE2D6] space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#7A7065] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search products by name or category..."
                        className="w-full pl-9 pr-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                      />
                    </div>
                    <select
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                      className="px-3 py-2 text-sm border border-[#DFD5C8] rounded-lg bg-white"
                    >
                      {availableCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {filteredCatalog.map((prod) => {
                      const isAdded = currentItems.some(
                        (i) => i.id === prod.id || i.slug === prod.slug
                      );
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => toggleProductInCurrent(prod)}
                          className={cn(
                            'flex items-center gap-2.5 p-2 rounded-lg border text-left transition-all cursor-pointer',
                            isAdded
                              ? 'border-[#C9A84C] bg-[#FAF4E8]'
                              : 'border-[#EAE2D6] bg-white hover:border-[#C9A84C]/70'
                          )}
                        >
                          <img
                            src={prod.image}
                            alt={prod.name}
                            className="w-10 h-12 object-cover rounded shrink-0 bg-[#FAF8F4]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[#1A1A1A] line-clamp-1">
                              {prod.name}
                            </p>
                            <p className="text-[11px] text-[#6B6258] truncate">
                              {prod.category} · ₹{prod.price.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'px-2 py-1 text-[10px] font-semibold rounded shrink-0',
                              isAdded
                                ? 'bg-[#1A1A1A] text-white'
                                : 'bg-[#FAF8F4] border border-[#DFD5C8] text-[#1A1A1A]'
                            )}
                          >
                            {isAdded ? 'Added' : '+ Add'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
