'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';

interface LookHotspotItem {
  id?: string;
  product_id: string;
  x_percent: number;
  y_percent: number;
  display_order: number;
}

interface AdminLookRecord {
  id: string;
  name: string;
  lifestyle_image_url: string;
  lifestyle_image_alt: string | null;
  is_active: boolean;
  display_order: number;
  look_hotspots: LookHotspotItem[];
}

interface CatalogProductOption {
  id: string;
  name: string;
  slug: string;
}

interface ShopTheLookEditorProps {
  onCancel?: () => void;
}

export function ShopTheLookEditor({ onCancel }: ShopTheLookEditorProps) {
  const [looks, setLooks] = useState<AdminLookRecord[]>([]);
  const [products, setProducts] = useState<CatalogProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Banner Header Settings (saved to `shop-the-look` content block)
  const [bannerBadge, setBannerBadge] = useState('Curated Ensemble');
  const [bannerSubtitle, setBannerSubtitle] = useState('Click pins on image to explore');
  const [savingBanner, setSavingBanner] = useState(false);

  // Active look editor state (`'new'` or existing look ID or `null`)
  const [editingLookId, setEditingLookId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftAlt, setDraftAlt] = useState('');
  const [draftImage, setDraftImage] = useState('');
  const [draftActive, setDraftActive] = useState(true);
  const [draftHotspots, setDraftHotspots] = useState<LookHotspotItem[]>([]);
  const [savingLook, setSavingLook] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [reordering, setReordering] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const loadAll = async () => {
    try {
      setIsLoading(true);
      const [looksRes, contentRes] = await Promise.all([
        fetch('/api/admin/looks', { headers: { 'Cache-Control': 'no-store' } }),
        fetch('/api/admin/content', { headers: { 'Cache-Control': 'no-store' } }),
      ]);

      const looksJson = await looksRes.json().catch(() => null);
      if (looksRes.ok && looksJson?.success) {
        setLooks(looksJson.looks || []);
        setProducts(looksJson.products || []);
      }

      const contentJson = await contentRes.json().catch(() => null);
      const stl = contentJson?.content?.['shop-the-look'];
      if (stl) {
        if (stl.badge !== undefined) setBannerBadge(stl.badge);
        if (stl.subtitle !== undefined) setBannerSubtitle(stl.subtitle);
      }
    } catch (err) {
      console.error('Failed to load Shop The Look data:', err);
      toast.error('Failed to load Shop The Look data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveBanner = async () => {
    setSavingBanner(true);
    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId: 'shop-the-look',
          data: {
            badge: bannerBadge,
            subtitle: bannerSubtitle,
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success('Shop The Look banner settings saved!');
      } else {
        toast.error(json?.error || 'Failed to save banner settings');
      }
    } catch {
      toast.error('Network error while saving banner settings');
    } finally {
      setSavingBanner(false);
    }
  };

  const openCreateLook = () => {
    setEditingLookId('new');
    setDraftName('');
    setDraftAlt('Curated Ensemble');
    setDraftImage('/images/collection-sarees.jpg');
    setDraftActive(true);
    setDraftHotspots([]);
  };

  const openEditLook = (look: AdminLookRecord) => {
    setEditingLookId(look.id);
    setDraftName(look.name || '');
    setDraftAlt(look.lifestyle_image_alt || '');
    setDraftImage(look.lifestyle_image_url || '');
    setDraftActive(look.is_active !== false);
    setDraftHotspots(
      (look.look_hotspots || []).map((h, i) => ({
        id: h.id,
        product_id: h.product_id,
        x_percent: Number(h.x_percent ?? 50),
        y_percent: Number(h.y_percent ?? 50),
        display_order: i,
      }))
    );
  };

  const handleUploadLookImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('target', 'shop-the-look');
      const res = await fetch('/api/admin/content/upload', { method: 'POST', body: fd });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.url) {
        setDraftImage(json.url);
        toast.success('Lifestyle photo uploaded!');
      } else {
        toast.error(json?.error || 'Image upload failed');
      }
    } catch {
      toast.error('Upload error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 10000) / 100;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 10000) / 100;
    const defaultProdId = products[0]?.id || '';
    if (!defaultProdId) {
      toast.error('No active catalog products found to link to a pin.');
      return;
    }
    setDraftHotspots((prev) => [
      ...prev,
      {
        product_id: defaultProdId,
        x_percent: Math.max(0, Math.min(100, x)),
        y_percent: Math.max(0, Math.min(100, y)),
        display_order: prev.length,
      },
    ]);
  };

  const handleSaveLook = async () => {
    if (!draftName.trim() || !draftImage.trim()) {
      toast.error('Look name and lifestyle image are required.');
      return;
    }
    setSavingLook(true);
    try {
      const isNew = editingLookId === 'new';
      const existingLook = !isNew ? looks.find((l) => l.id === editingLookId) : null;
      const body = {
        ...(isNew ? {} : { id: editingLookId }),
        name: draftName.trim(),
        lifestyle_image_url: draftImage.trim(),
        lifestyle_image_alt: draftAlt.trim() || null,
        is_active: draftActive,
        display_order: existingLook ? existingLook.display_order : looks.length,
        hotspots: draftHotspots
          .filter((h) => h.product_id)
          .map((h, i) => ({
            product_id: h.product_id,
            x_percent: Number(h.x_percent),
            y_percent: Number(h.y_percent),
            display_order: i,
          })),
      };

      const res = await fetch('/api/admin/looks', {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success(isNew ? 'New runway look added live!' : 'Runway look & pins updated live!');
        setEditingLookId(null);
        await loadAll();
      } else {
        toast.error(json?.error || 'Failed to save look');
      }
    } catch {
      toast.error('Network error while saving look');
    } finally {
      setSavingLook(false);
    }
  };

  const handleDeleteLook = async (look: AdminLookRecord) => {
    if (!confirm(`Delete "${look.name}" and all its pins from Shop The Look?`)) return;
    try {
      const res = await fetch(`/api/admin/looks?id=${encodeURIComponent(look.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success(`Deleted "${look.name}"`);
        if (editingLookId === look.id) setEditingLookId(null);
        await loadAll();
      } else {
        toast.error(json?.error || 'Failed to delete look');
      }
    } catch {
      toast.error('Network error while deleting look');
    }
  };

  const handleMoveLook = async (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= looks.length) return;
    const next = [...looks];
    const current = next[idx];
    const target = next[targetIdx];
    if (!current || !target) return;
    next[idx] = target;
    next[targetIdx] = current;
    const updatedWithOrder = next.map((l, i) => ({ ...l, display_order: i }));
    setLooks(updatedWithOrder);

    setReordering(true);
    try {
      const res = await fetch('/api/admin/looks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reorder',
          ids: updatedWithOrder.map((l) => l.id),
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success('Runway look order updated live!');
      } else {
        toast.error(json?.error || 'Failed to save order');
        await loadAll();
      }
    } catch {
      toast.error('Network error while reordering');
      await loadAll();
    } finally {
      setReordering(false);
    }
  };

  const handleToggleActive = async (look: AdminLookRecord) => {
    try {
      const res = await fetch('/api/admin/looks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: look.id,
          name: look.name,
          lifestyle_image_url: look.lifestyle_image_url,
          lifestyle_image_alt: look.lifestyle_image_alt,
          is_active: !look.is_active,
          display_order: look.display_order,
          hotspots: look.look_hotspots.map((h, i) => ({
            product_id: h.product_id,
            x_percent: h.x_percent,
            y_percent: h.y_percent,
            display_order: i,
          })),
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        toast.success(!look.is_active ? `"${look.name}" is now visible` : `"${look.name}" hidden from homepage`);
        await loadAll();
      } else {
        toast.error(json?.error || 'Failed to update visibility');
      }
    } catch {
      toast.error('Network error');
    }
  };

  if (isLoading) {
    return (
      <Card variant="elevated" padding="lg">
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--color-gold)]" />
          <p className="text-xs text-[var(--color-slate)]">Loading Runway Looks &amp; Interactive Pins...</p>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="elevated" padding="lg">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--color-whisper)] pb-4 mb-6">
        <div>
          <Badge variant="outline" className="text-xs mb-2">
            INTERACTIVE HOTSPOTS &amp; RUNWAY LOOKS
          </Badge>
          <CardTitle className="text-[var(--font-display)] text-lg">
            Shop The Look Manager ({looks.length} Looks)
          </CardTitle>
          <p className="text-xs text-[var(--color-slate)] mt-0.5">
            Add, edit, delete, reorder (01, 02, 03...), and place clickable product pins across all homepage Runway Looks.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/admin/looks"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-whisper)] text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-snow)]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Full Looks View</span>
          </Link>
          <Button type="button" variant="primary" size="sm" onClick={openCreateLook}>
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add New Look
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" size="sm" onClick={onCancel}>
              Close
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* 1. Section Header Banner Settings */}
        <div className="p-4 rounded-xl border border-[var(--color-whisper)] bg-[var(--color-snow)]/50 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                Section Header &amp; Instruction Text
              </h3>
              <p className="text-xs text-[var(--color-slate)]">
                Controls the eyebrow badge and subtitle displayed above the Runway Looks carousel on the homepage.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSaveBanner}
              disabled={savingBanner}
              className="border-[var(--color-gold)] text-[var(--color-ink)] shrink-0"
            >
              {savingBanner ? 'Saving...' : 'Save Banner Text'}
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Eyebrow Badge"
              value={bannerBadge}
              placeholder="Curated Ensemble"
              onChange={(e) => setBannerBadge(e.target.value)}
            />
            <Input
              label="Subtitle Instruction"
              value={bannerSubtitle}
              placeholder="Click pins on image to explore"
              onChange={(e) => setBannerSubtitle(e.target.value)}
            />
          </div>
        </div>

        {/* 2. Create / Edit Look & Interactive Pin Panel */}
        {editingLookId && (
          <div className="p-5 rounded-2xl border-2 border-[var(--color-gold)]/50 bg-[#FFFDF9] space-y-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-[var(--color-whisper)] pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-gold)]">
                  {editingLookId === 'new' ? 'Create New Runway Look' : 'Edit Runway Look & Pins'}
                </span>
                <h4 className="text-base font-semibold text-[var(--color-ink)]">
                  {draftName || 'Untitled Look'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingLookId(null)}
                className="p-1.5 rounded-lg text-[var(--color-slate)] hover:text-[var(--color-ink)] hover:bg-[var(--color-whisper)]/60"
                aria-label="Close look editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left: Details & Pins List */}
              <div className="lg:col-span-7 space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input
                    label="Look Title *"
                    value={draftName}
                    placeholder="e.g. Festive Elegance"
                    onChange={(e) => setDraftName(e.target.value)}
                  />
                  <Input
                    label="Subtitle / Ensemble Tag"
                    value={draftAlt}
                    placeholder="e.g. Curated Ensemble"
                    onChange={(e) => setDraftAlt(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--color-ink)]">
                    Lifestyle Model Photo *
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={draftImage}
                      placeholder="/images/collection-sarees.jpg or https://..."
                      onChange={(e) => setDraftImage(e.target.value)}
                      className="flex-1"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleUploadLookImage}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5 mr-1.5" />
                      {uploadingImage ? 'Uploading...' : 'Upload'}
                    </Button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-ink)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draftActive}
                    onChange={(e) => setDraftActive(e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--color-gold)] border-gray-300"
                  />
                  <span>Visible on Homepage (Active)</span>
                </label>

                {/* Hotspots / Pins List */}
                <div className="space-y-2.5 pt-2 border-t border-[var(--color-whisper)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--color-gold)]" />
                      <span>Product Pins ({draftHotspots.length})</span>
                    </span>
                    <span className="text-[11px] text-[var(--color-slate)]">
                      Click anywhere on the preview photo to add a pin
                    </span>
                  </div>

                  {draftHotspots.length === 0 ? (
                    <div className="p-3 rounded-lg border border-dashed border-[var(--color-whisper)] bg-white text-xs text-[var(--color-slate)] text-center">
                      No product pins yet. Click on the preview image to drop Pin #1.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {draftHotspots.map((hs, hIdx) => (
                        <div
                          key={hIdx}
                          className="p-2.5 rounded-xl border border-[var(--color-whisper)] bg-white grid sm:grid-cols-[auto_1fr_76px_76px_auto] gap-2 items-center"
                        >
                          <span className="w-6 h-6 rounded-full bg-[var(--color-ink)] text-white text-[11px] font-bold flex items-center justify-center">
                            {hIdx + 1}
                          </span>
                          <select
                            value={hs.product_id}
                            onChange={(e) => {
                              const next = [...draftHotspots];
                              next[hIdx] = { ...next[hIdx]!, product_id: e.target.value };
                              setDraftHotspots(next);
                            }}
                            className="w-full border border-[var(--color-whisper)] rounded-lg px-2.5 py-1.5 text-xs bg-white text-[var(--color-ink)]"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={hs.x_percent}
                            onChange={(e) => {
                              const next = [...draftHotspots];
                              next[hIdx] = { ...next[hIdx]!, x_percent: Number(e.target.value) };
                              setDraftHotspots(next);
                            }}
                            title="Horizontal X %"
                            className="border border-[var(--color-whisper)] rounded-lg px-2 py-1.5 text-xs text-center"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={hs.y_percent}
                            onChange={(e) => {
                              const next = [...draftHotspots];
                              next[hIdx] = { ...next[hIdx]!, y_percent: Number(e.target.value) };
                              setDraftHotspots(next);
                            }}
                            title="Vertical Y %"
                            className="border border-[var(--color-whisper)] rounded-lg px-2 py-1.5 text-xs text-center"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftHotspots((prev) => prev.filter((_, idx) => idx !== hIdx))
                            }
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                            title="Remove pin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleSaveLook}
                    disabled={savingLook}
                  >
                    <Check className="w-3.5 h-3.5 mr-1.5" />
                    {savingLook ? 'Saving Look...' : 'Save Look & Pins'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingLookId(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>

              {/* Right: Click-to-Place Pin Preview */}
              <div className="lg:col-span-5 space-y-1.5">
                <span className="text-xs font-semibold text-[var(--color-ink)] block">
                  Interactive Pin Canvas (Click to Add Pin)
                </span>
                <div
                  ref={canvasRef}
                  onClick={handleCanvasClick}
                  className="relative aspect-[3/4] w-full rounded-xl overflow-hidden border border-[var(--color-whisper)] bg-zinc-100 cursor-crosshair select-none"
                >
                  {draftImage ? (
                    <img
                      src={draftImage}
                      alt={draftName || 'Look Preview'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[var(--color-slate)]">
                      Add an image URL or upload a photo
                    </div>
                  )}
                  {draftHotspots.map((hs, hIdx) => (
                    <div
                      key={hIdx}
                      style={{ left: `${hs.x_percent}%`, top: `${hs.y_percent}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[var(--color-gold)] text-white text-xs font-bold flex items-center justify-center shadow-lg border-2 border-white pointer-events-none"
                    >
                      {hIdx + 1}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. All Runway Looks List (With Up / Down Positioning, Edit, Visibility & Delete) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">
              Runway Looks Sequence ({looks.length})
            </h3>
            {reordering && (
              <span className="text-xs text-[var(--color-gold)] font-medium animate-pulse">
                Saving new order...
              </span>
            )}
          </div>

          {looks.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-[var(--color-whisper)] bg-white text-center space-y-3">
              <p className="text-xs text-[var(--color-slate)]">
                No Runway Looks configured yet. Add your first Shop The Look ensemble.
              </p>
              <Button type="button" variant="outline" size="sm" onClick={openCreateLook}>
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add First Look
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {looks.map((look, idx) => (
                <div
                  key={look.id}
                  className="p-3.5 rounded-xl border border-[var(--color-whisper)] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[var(--color-gold)]/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-[var(--color-ink)] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="w-12 h-16 rounded-lg overflow-hidden bg-zinc-100 border border-[var(--color-whisper)] shrink-0">
                      {look.lifestyle_image_url && (
                        <img
                          src={look.lifestyle_image_url}
                          alt={look.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--color-ink)] truncate">
                          {look.name}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            look.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                          }`}
                        >
                          {look.is_active ? 'Live' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-slate)] mt-0.5">
                        {look.look_hotspots.length}{' '}
                        {look.look_hotspots.length === 1 ? 'pin linked' : 'pins linked'}
                        {look.lifestyle_image_alt ? ` · ${look.lifestyle_image_alt}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    <button
                      type="button"
                      onClick={() => handleMoveLook(idx, 'up')}
                      disabled={idx === 0 || reordering}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-snow)] hover:bg-[var(--color-whisper)] text-[var(--color-ink)] border border-[var(--color-whisper)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      title="Move look up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>Up</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveLook(idx, 'down')}
                      disabled={idx === looks.length - 1 || reordering}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-snow)] hover:bg-[var(--color-whisper)] text-[var(--color-ink)] border border-[var(--color-whisper)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                      title="Move look down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>Down</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(look)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-snow)] hover:bg-[var(--color-whisper)] text-[var(--color-ink)] border border-[var(--color-whisper)] cursor-pointer"
                      title={look.is_active ? 'Hide from homepage' : 'Show on homepage'}
                    >
                      {look.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{look.is_active ? 'Hide' : 'Show'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditLook(look)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-gold-light)]/50 hover:bg-[var(--color-gold-light)] text-[var(--color-ink)] border border-[var(--color-gold)]/40 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit &amp; Pins</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLook(look)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
