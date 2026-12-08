'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { Coupon, CouponAssignableCustomer } from '@/lib/actions/admin-dashboard';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Copy,
  Check,
  X,
  Tag,
  AlertCircle,
  Globe,
  Lock,
  UserCheck,
} from 'lucide-react';
import { AdminSectionInfo } from '@/components/admin/AdminSectionInfo';
import toast from 'react-hot-toast';

const EMPTY_FORM = {
  code: '',
  name: '',
  type: 'percentage' as 'percentage' | 'fixed',
  value: '' as string | number,
  min_order_amount: '',
  max_discount_amount: '',
  usage_limit: '',
  user_limit: '',
  valid_from: '',
  valid_until: '',
  first_order_only: false,
  is_active: true,
  visibility: 'public' as 'public' | 'private',
  assigned_user_id: '',
  assigned_username: '',
};

interface Props {
  initialCoupons: Coupon[];
  customers?: CouponAssignableCustomer[];
}

export default function CouponsClient({ initialCoupons, customers = [] }: Props) {
  const [coupons, setCoupons] = useState<Coupon[]>(initialCoupons);
  const [search, setSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = coupons.filter((c) => {
    if (visibilityFilter !== 'all' && (c.visibility || 'public') !== visibilityFilter) {
      return false;
    }
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      (c.assigned_username || '').toLowerCase().includes(q)
    );
  });

  const matchingCustomers = customers
    .filter((cust) => {
      const q = form.assigned_username.trim().toLowerCase();
      if (!q) return true;
      return (
        (cust.full_name || '').toLowerCase().includes(q) ||
        cust.email.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  function openCreate() {
    setEditingCoupon(null);
    setForm({ ...EMPTY_FORM });
    setShowCustomerSuggestions(false);
    setFormError(null);
    setShowModal(true);
  }

  function openEdit(c: Coupon) {
    setEditingCoupon(c);
    setForm({
      code: c.code,
      name: c.name,
      type: c.type,
      value: c.value,
      min_order_amount: c.min_order_amount ? String(c.min_order_amount) : '',
      max_discount_amount: c.max_discount_amount ? String(c.max_discount_amount) : '',
      usage_limit: c.usage_limit ? String(c.usage_limit) : '',
      user_limit: c.user_limit ? String(c.user_limit) : '',
      valid_from: c.valid_from ? c.valid_from.slice(0, 10) : '',
      valid_until: c.valid_until ? c.valid_until.slice(0, 10) : '',
      first_order_only: c.first_order_only,
      is_active: c.is_active,
      visibility: c.visibility === 'private' ? 'private' : 'public',
      assigned_user_id: c.assigned_user_id || '',
      assigned_username: c.assigned_username || '',
    });
    setShowCustomerSuggestions(false);
    setFormError(null);
    setShowModal(true);
  }

  async function handleSave() {
    setFormError(null);

    const cleanCode = form.code.trim().toUpperCase();
    if (!cleanCode) { setFormError('Coupon code is required.'); toast.error('Coupon code is required'); return; }
    if (cleanCode.length < 3) { setFormError('Coupon code must be at least 3 characters.'); toast.error('Coupon code must be at least 3 characters'); return; }
    if (!/^[A-Z0-9_-]+$/.test(cleanCode)) { setFormError('Code can only contain letters, numbers, hyphens, and underscores.'); toast.error('Invalid coupon code format'); return; }

    const cleanName = form.name.trim();
    if (!cleanName) { setFormError('Coupon name is required.'); toast.error('Coupon name is required'); return; }

    const val = Number(form.value);
    if (isNaN(val) || val <= 0) { setFormError('Discount value must be greater than 0.'); toast.error('Discount value must be greater than 0'); return; }
    if (form.type === 'percentage' && val > 100) { setFormError('Percentage discount cannot exceed 100%.'); toast.error('Percentage discount cannot exceed 100%'); return; }

    const minOrder = form.min_order_amount ? Number(form.min_order_amount) : null;
    if (minOrder !== null && (isNaN(minOrder) || minOrder < 0)) { setFormError('Minimum order amount must be a positive number.'); toast.error('Invalid minimum order amount'); return; }

    const maxDiscount = form.max_discount_amount ? Number(form.max_discount_amount) : null;
    if (maxDiscount !== null && (isNaN(maxDiscount) || maxDiscount <= 0)) { setFormError('Maximum discount cap must be greater than 0.'); toast.error('Invalid maximum discount cap'); return; }

    const usageLimit = form.usage_limit ? Number(form.usage_limit) : null;
    if (usageLimit !== null && (isNaN(usageLimit) || usageLimit < 1)) { setFormError('Total usage limit must be at least 1.'); toast.error('Invalid total usage limit'); return; }

    const userLimit = form.user_limit ? Number(form.user_limit) : null;
    if (userLimit !== null && (isNaN(userLimit) || userLimit < 1)) { setFormError('Per-user limit must be at least 1.'); toast.error('Invalid per-user limit'); return; }

    if (form.valid_from && form.valid_until && new Date(form.valid_until) < new Date(form.valid_from)) {
      setFormError('Valid until date must be on or after valid from date.');
      toast.error('Valid until date cannot be earlier than valid from date');
      return;
    }

    const cleanAssignedUsername = form.assigned_username.trim();
    if (form.visibility === 'private' && !cleanAssignedUsername && !form.assigned_user_id) {
      setFormError('Please assign a username or customer account for a private coupon.');
      toast.error('Username is required for private coupons');
      return;
    }

    setSaving(true);
    // Convert date strings (YYYY-MM-DD) to IST-aware ISO timestamps:
    // valid_from → start of that day in IST (00:00:00 IST = 18:30:00 UTC previous day)
    // valid_until → end of that day in IST (23:59:59 IST = 18:29:59 UTC same day)
    const toISTStartOfDay = (d: string) => {
      // d = "YYYY-MM-DD"; IST is UTC+5:30, so midnight IST = 18:30 UTC previous day
      return new Date(`${d}T00:00:00+05:30`).toISOString();
    };
    const toISTEndOfDay = (d: string) => {
      return new Date(`${d}T23:59:59+05:30`).toISOString();
    };

    const payload = {
      code: cleanCode,
      name: cleanName,
      type: form.type,
      value: val,
      min_order_amount: minOrder,
      max_discount_amount: maxDiscount,
      usage_limit: usageLimit,
      user_limit: userLimit,
      valid_from: form.valid_from ? toISTStartOfDay(form.valid_from) : null,
      valid_until: form.valid_until ? toISTEndOfDay(form.valid_until) : null,
      first_order_only: Boolean(form.first_order_only),
      is_active: Boolean(form.is_active),
      visibility: form.visibility,
      assigned_user_id: form.visibility === 'private' ? (form.assigned_user_id || null) : null,
      assigned_username: form.visibility === 'private' ? cleanAssignedUsername : null,
    };

    try {
      if (editingCoupon) {
        const res = await fetch('/api/admin/coupons', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          body: JSON.stringify({ id: editingCoupon.id, ...payload }),
        });
        const json = await res.json();
        if (!json.success) {
          setFormError(json.error || 'Failed to update coupon');
          toast.error(json.error || 'Failed to update coupon');
          setSaving(false);
          return;
        }
        const updatedCoupon: Coupon = json.data || { ...editingCoupon, ...payload };
        setCoupons(prev => prev.map(c => c.id === editingCoupon.id ? updatedCoupon : c));
        toast.success(`✅ Coupon "${payload.code}" updated successfully!`);
      } else {
        const res = await fetch('/api/admin/coupons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.success || !json.data) {
          setFormError(json.error || 'Failed to create coupon');
          toast.error(json.error || 'Failed to create coupon');
          setSaving(false);
          return;
        }
        setCoupons(prev => [json.data, ...prev]);
        toast.success(`✅ Coupon "${payload.code}" created successfully!`);
      }
      setShowModal(false);
    } catch (err: any) {
      setFormError(err?.message || 'An unexpected error occurred');
      toast.error('An unexpected error occurred. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(id: string, active: boolean) {
    const prevStatus = !active;
    setTogglingId(id);
    // Optimistic update
    setCoupons(prev => prev.map(c => c.id === id ? { ...c, is_active: active } : c));
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ action: 'toggle', id, is_active: active }),
      });
      const json = await res.json();
      if (!json.success) {
        setCoupons(prev => prev.map(c => c.id === id ? { ...c, is_active: prevStatus } : c));
        toast.error(json.error || 'Failed to change coupon status');
      } else {
        toast.success(active ? '✅ Coupon activated' : '✅ Coupon deactivated');
      }
    } catch {
      setCoupons(prev => prev.map(c => c.id === id ? { ...c, is_active: prevStatus } : c));
      toast.error('Failed to change coupon status');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete(id: string, code: string) {
    if (!confirm(`Are you sure you want to delete coupon "${code}"? This action cannot be undone.`)) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'Cache-Control': 'no-store' },
      });
      const json = await res.json();
      if (!json.success) {
        toast.error(json.error || 'Failed to delete coupon');
      } else {
        setCoupons(prev => prev.filter(c => c.id !== id));
        toast.success(`✅ Coupon "${code}" deleted successfully`);
      }
    } catch {
      toast.error('Failed to delete coupon. Please try again.');
    } finally {
      setDeleting(null);
    }
  }

  function copyCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopied(code);
      toast.success(`Coupon "${code}" copied to clipboard!`);
      setTimeout(() => setCopied(null), 2000);
    }
  }

  function formatDiscount(c: Coupon) {
    if (c.type === 'percentage') return `${c.value}% off`;
    if (c.type === 'fixed') return `₹${c.value} off`;
    return 'Free shipping';
  }

  function isExpired(c: Coupon) {
    // A coupon expires only after the full day in IST has passed
    if (!c.valid_until) return false;
    return new Date(c.valid_until) < new Date();
  }

  function formatDate(dateStr: string | null) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-medium" style={{ fontFamily: 'var(--font-display)' }}>Promotional Coupons</h1>
            <AdminSectionInfo
              title="Coupons & Discount Architecture"
              purpose="Create promotional discount vouchers (percentage off or fixed rupee reduction), set minimum order amounts, configure usage limits, and toggle seasonal codes."
              storefrontImpact="Directly validated and applied in the cart drawer promo field and checkout coupon box (/checkout)."
              targets={[
                { name: 'Storefront Checkout', path: '/checkout', description: 'Coupon redemption field' },
                { name: 'Sale & Festive Page', path: '/sale', description: 'Seasonal promotional deals' },
              ]}
            />
          </div>
          <p className="text-sm text-[var(--color-slate)] mt-0.5">{coupons.length} promotional coupons in database</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-[var(--color-gold)] text-white rounded-xl px-5 py-2.5 font-medium text-sm hover:opacity-90 transition-opacity shadow-sm"
        >
          <Plus className="w-4 h-4" /> New Coupon
        </button>
      </div>

      {/* Search & Visibility Filter Bar */}
      <div className="bg-white rounded-2xl border border-[var(--color-whisper)] shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-mist)]" />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by code, name, or assigned username..."
            className="w-full pl-10 pr-4 py-2 border border-[var(--color-whisper)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
          />
        </div>
        <div className="inline-flex items-center gap-1.5 bg-[var(--color-snow)] p-1 rounded-xl border border-[var(--color-whisper)]">
          {(['all', 'public', 'private'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setVisibilityFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                visibilityFilter === tab
                  ? 'bg-[var(--color-ink)] text-white shadow-xs'
                  : 'text-[var(--color-slate)] hover:text-[var(--color-ink)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[var(--color-whisper)] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--color-whisper)] bg-[var(--color-snow)]">
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Code</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Name</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Visibility</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Discount</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Min. Order</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Usage</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Validity</th>
                <th className="text-left px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Status</th>
                <th className="text-right px-5 py-3.5 font-medium text-[var(--color-slate)] text-xs uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-whisper)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-16 text-[var(--color-mist)]">
                    <Tag className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">{search ? 'No coupons match your search.' : 'No coupons yet. Create your first one!'}</p>
                  </td>
                </tr>
              ) : (
                filtered.map(coupon => {
                  const expired = isExpired(coupon);
                  const isDeleting = deleting === coupon.id;
                  const isToggling = togglingId === coupon.id;
                  return (
                    <tr key={coupon.id} className={`hover:bg-[var(--color-snow)] transition-colors ${isDeleting ? 'opacity-50 pointer-events-none' : ''}`}>
                      {/* Code */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <code className="bg-[var(--color-snow)] border border-[var(--color-whisper)] text-[var(--color-gold)] font-mono font-semibold text-xs px-2.5 py-1 rounded-lg tracking-wider">
                            {coupon.code}
                          </code>
                          <button
                            onClick={() => copyCode(coupon.code)}
                            className="text-[var(--color-mist)] hover:text-[var(--color-gold)] transition-colors"
                            title="Copy code"
                          >
                            {copied === coupon.code ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        {coupon.first_order_only && (
                          <span className="mt-1 inline-block text-[10px] bg-purple-50 text-purple-600 border border-purple-100 rounded px-1.5 py-0.5 font-medium">First order only</span>
                        )}
                      </td>

                      {/* Name */}
                      <td className="px-5 py-4 text-[var(--color-ink)] font-medium max-w-[160px] truncate">{coupon.name}</td>

                      {/* Visibility */}
                      <td className="px-5 py-4">
                        {coupon.visibility === 'private' ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg px-2.5 py-0.5 text-xs font-semibold">
                              <Lock className="w-3 h-3" /> Private
                            </span>
                            <p className="text-[11px] text-[var(--color-slate)] truncate max-w-[170px]" title={coupon.assigned_username || undefined}>
                              Assigned to: <span className="font-medium text-[var(--color-ink)]">{coupon.assigned_username || 'Unassigned'}</span>
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg px-2.5 py-0.5 text-xs font-semibold">
                              <Globe className="w-3 h-3" /> Public
                            </span>
                            <p className="text-[11px] text-[var(--color-mist)]">Everyone</p>
                          </div>
                        )}
                      </td>

                      {/* Discount */}
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 border border-green-100 rounded-lg px-2.5 py-1 text-xs font-semibold">
                          {formatDiscount(coupon)}
                        </span>
                        {coupon.max_discount_amount && (
                          <p className="text-[10px] text-[var(--color-mist)] mt-1">Max ₹{coupon.max_discount_amount}</p>
                        )}
                      </td>

                      {/* Min Order */}
                      <td className="px-5 py-4 text-[var(--color-slate)]">
                        {coupon.min_order_amount ? `₹${coupon.min_order_amount.toLocaleString('en-IN')}` : '—'}
                      </td>

                      {/* Usage */}
                      <td className="px-5 py-4 text-[var(--color-slate)]">
                        <span>{coupon.usage_count ?? 0}</span>
                        {coupon.usage_limit && (
                          <span className="text-[var(--color-mist)]"> / {coupon.usage_limit}</span>
                        )}
                        {!coupon.usage_limit && <span className="text-[var(--color-mist)]"> / ∞</span>}
                      </td>

                      {/* Validity */}
                      <td className="px-5 py-4 text-[var(--color-slate)] text-xs">
                        {coupon.valid_from || coupon.valid_until ? (
                          <div className="space-y-0.5">
                            {coupon.valid_from && <div>From: {formatDate(coupon.valid_from)}</div>}
                            {coupon.valid_until && (
                              <div className={expired ? 'text-red-500 font-medium' : ''}>
                                Until: {formatDate(coupon.valid_until)}
                                {expired && ' (Expired)'}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[var(--color-mist)]">No expiry</span>
                        )}
                      </td>

                      {/* Status toggle */}
                      <td className="px-5 py-4">
                        <button
                          onClick={() => handleToggle(coupon.id, !coupon.is_active)}
                          disabled={isToggling}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-60 ${coupon.is_active && !expired ? 'bg-[var(--color-gold)]' : 'bg-gray-300'}`}
                          title={coupon.is_active ? 'Click to deactivate' : 'Click to activate'}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${coupon.is_active ? 'translate-x-6' : 'translate-x-1'}`} />
                        </button>
                        {expired && coupon.is_active && (
                          <p className="text-[10px] text-red-500 mt-1">Expired</p>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEdit(coupon)}
                            className="p-2 text-[var(--color-slate)] hover:text-[var(--color-gold)] hover:bg-[var(--color-snow)] rounded-lg transition-colors"
                            title="Edit coupon"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(coupon.id, coupon.code)}
                            disabled={isDeleting}
                            className="p-2 text-[var(--color-slate)] hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                            title="Delete coupon"
                          >
                            {isDeleting
                              ? <span className="w-4 h-4 border-2 border-red-400 border-t-transparent rounded-full animate-spin inline-block" />
                              : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
              onClick={() => !saving && setShowModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onClick={e => e.stopPropagation()}
            >
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                {/* Modal header */}
                <div className="flex items-center justify-between p-6 border-b border-[var(--color-whisper)]">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[var(--color-gold)]/10 flex items-center justify-center">
                      <Tag className="w-4.5 h-4.5 text-[var(--color-gold)]" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-[var(--color-ink)]" style={{ fontFamily: 'var(--font-display)' }}>
                        {editingCoupon ? 'Edit Coupon' : 'New Coupon'}
                      </h2>
                      <p className="text-xs text-[var(--color-mist)]">
                        {editingCoupon ? `Editing ${editingCoupon.code}` : 'Create a new promotional code'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => !saving && setShowModal(false)}
                    className="p-2 hover:bg-[var(--color-snow)] rounded-lg transition-colors"
                  >
                    <X className="w-5 h-5 text-[var(--color-slate)]" />
                  </button>
                </div>

                {/* Error banner */}
                {formError && (
                  <div className="mx-6 mt-4 flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Modal body */}
                <div className="p-6 space-y-5">
                  {/* Code & Name */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">
                        Coupon Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={form.code}
                        onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                        placeholder="e.g. WELCOME20"
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                      <p className="text-[10px] text-[var(--color-mist)] mt-1">Letters, numbers, hyphens, underscores only</p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">
                        Display Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                        placeholder="e.g. Welcome Discount"
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                    </div>
                  </div>

                  {/* Type & Value */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">
                        Discount Type <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={form.type}
                        onChange={e => setForm(f => ({ ...f, type: e.target.value as 'percentage' | 'fixed' }))}
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      >
                        <option value="percentage">Percentage (%) off</option>
                        <option value="fixed">Fixed (₹) amount off</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">
                        Discount Value <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-mist)] text-sm font-medium">
                          {form.type === 'percentage' ? '%' : '₹'}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max={form.type === 'percentage' ? 100 : undefined}
                          value={form.value}
                          onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
                          placeholder={form.type === 'percentage' ? '10' : '500'}
                          className="w-full border border-[var(--color-whisper)] rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Min Order & Max Discount */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">Minimum Order Amount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.min_order_amount}
                        onChange={e => setForm(f => ({ ...f, min_order_amount: e.target.value }))}
                        placeholder="e.g. 1000 (optional)"
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">Maximum Discount Cap (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.max_discount_amount}
                        onChange={e => setForm(f => ({ ...f, max_discount_amount: e.target.value }))}
                        placeholder="e.g. 2000 (optional)"
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                    </div>
                  </div>

                  {/* Usage Limits */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">Total Usage Limit</label>
                      <input
                        type="number"
                        min="1"
                        value={form.usage_limit}
                        onChange={e => setForm(f => ({ ...f, usage_limit: e.target.value }))}
                        placeholder="Unlimited"
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                      <p className="text-[10px] text-[var(--color-mist)] mt-1">Leave blank for unlimited uses</p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">Per-Customer Limit</label>
                      <input
                        type="number"
                        min="1"
                        value={form.user_limit}
                        onChange={e => setForm(f => ({ ...f, user_limit: e.target.value }))}
                        placeholder="e.g. 1"
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                    </div>
                  </div>

                  {/* Validity Dates */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">Valid From</label>
                      <input
                        type="date"
                        value={form.valid_from}
                        onChange={e => setForm(f => ({ ...f, valid_from: e.target.value }))}
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-slate)] mb-1">Valid Until (Expiry)</label>
                      <input
                        type="date"
                        value={form.valid_until}
                        onChange={e => setForm(f => ({ ...f, valid_until: e.target.value }))}
                        className="w-full border border-[var(--color-whisper)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                      />
                    </div>
                  </div>

                  {/* Toggles */}
                  <div className="pt-2 border-t border-[var(--color-whisper)] space-y-3">
                    <div className="flex items-center justify-between py-1">
                      <div>
                        <span className="text-sm font-medium text-[var(--color-ink)]">Active Status</span>
                        <p className="text-xs text-[var(--color-slate)]">When enabled, customers can apply this coupon at checkout</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, is_active: !f.is_active }))}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.is_active ? 'bg-[var(--color-gold)]' : 'bg-gray-300'}`}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.is_active ? 'translate-x-6' : 'translate-x-1'}`} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between py-1">
                      <div>
                        <span className="text-sm font-medium text-[var(--color-ink)]">First Order Only</span>
                        <p className="text-xs text-[var(--color-slate)]">Restrict redemption exclusively to first-time shoppers</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, first_order_only: !f.first_order_only }))}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.first_order_only ? 'bg-[var(--color-gold)]' : 'bg-gray-300'}`}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.first_order_only ? 'translate-x-6' : 'translate-x-1'}`} />
                      </button>
                    </div>
                  </div>

                  {/* Coupon Visibility (Public vs Private Assigned User) */}
                  <div className="pt-3 border-t border-[var(--color-whisper)] space-y-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-ink)] mb-1">
                        Coupon Visibility
                      </label>
                      <p className="text-xs text-[var(--color-slate)] mb-2.5">
                        Public coupons appear for everyone on the storefront; Private coupons are visible and usable only by the assigned username.
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              visibility: 'public',
                              assigned_user_id: '',
                              assigned_username: '',
                            }))
                          }
                          className={`p-3 rounded-xl border text-left transition-all ${
                            form.visibility === 'public'
                              ? 'border-[var(--color-gold)] bg-[#FAF7F0] ring-1 ring-[var(--color-gold)]'
                              : 'border-[var(--color-whisper)] hover:border-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
                            <Globe className="w-4 h-4 text-emerald-600" />
                            <span>Public</span>
                          </div>
                          <p className="text-[11px] text-[var(--color-slate)] mt-1">
                            Displayed to all users &amp; accessible to everyone
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              visibility: 'private',
                            }))
                          }
                          className={`p-3 rounded-xl border text-left transition-all ${
                            form.visibility === 'private'
                              ? 'border-[var(--color-gold)] bg-[#FAF7F0] ring-1 ring-[var(--color-gold)]'
                              : 'border-[var(--color-whisper)] hover:border-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
                            <Lock className="w-4 h-4 text-amber-700" />
                            <span>Private</span>
                          </div>
                          <p className="text-[11px] text-[var(--color-slate)] mt-1">
                            Visible &amp; usable only by one assigned username
                          </p>
                        </button>
                      </div>
                    </div>

                    {form.visibility === 'private' && (
                      <div className="relative p-3.5 rounded-xl bg-[var(--color-snow)] border border-[var(--color-whisper)] space-y-2">
                        <label
                          htmlFor="coupon-assigned-username"
                          className="block text-xs font-medium text-[var(--color-ink)]"
                        >
                          Assign to Username <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <UserCheck className="w-4 h-4 text-[var(--color-mist)] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="coupon-assigned-username"
                            type="text"
                            value={form.assigned_username}
                            onFocus={() => setShowCustomerSuggestions(true)}
                            onChange={(e) => {
                              setForm((f) => ({
                                ...f,
                                assigned_username: e.target.value,
                                assigned_user_id: '',
                              }));
                              setShowCustomerSuggestions(true);
                            }}
                            placeholder="Enter customer name or email (e.g. priya@example.com)"
                            className="w-full pl-9 pr-3 py-2 border border-[var(--color-whisper)] bg-white rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-gold)]/30 focus:border-[var(--color-gold)]"
                          />
                        </div>
                        <p className="text-[11px] text-[var(--color-slate)]">
                          Only this signed-in customer will see and be able to apply this coupon.
                        </p>

                        {showCustomerSuggestions && matchingCustomers.length > 0 && (
                          <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-[var(--color-whisper)] bg-white shadow-md divide-y divide-[var(--color-whisper)]">
                            {matchingCustomers.map((cust) => (
                              <button
                                key={cust.id}
                                type="button"
                                onClick={() => {
                                  setForm((f) => ({
                                    ...f,
                                    assigned_user_id: cust.id,
                                    assigned_username: cust.full_name?.trim() || cust.email,
                                  }));
                                  setShowCustomerSuggestions(false);
                                }}
                                className="w-full px-3 py-2 text-left hover:bg-[#FAF7F0] flex items-center justify-between gap-2 text-xs transition-colors"
                              >
                                <span className="font-medium text-[var(--color-ink)] truncate">
                                  {cust.full_name?.trim() || cust.email}
                                </span>
                                <span className="text-[11px] text-[var(--color-slate)] truncate">
                                  {cust.email}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal footer */}
                <div className="flex items-center justify-end gap-3 p-6 border-t border-[var(--color-whisper)] bg-[var(--color-snow)] rounded-b-2xl">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    disabled={saving}
                    className="px-4 py-2.5 rounded-lg text-sm font-medium text-[var(--color-slate)] hover:bg-[var(--color-whisper)] transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 bg-[var(--color-gold)] text-white rounded-lg px-5 py-2.5 font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity shadow-sm"
                  >
                    {saving ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving…</span>
                      </>
                    ) : (
                      editingCoupon ? 'Update Coupon' : 'Create Coupon'
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
