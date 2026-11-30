'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  Bell,
  Inbox,
  ShoppingBag,
  AlertTriangle,
  ShieldCheck,
  Check,
  CheckCheck,
  RefreshCw,
  ExternalLink,
  Mail,
  MessageSquare,
  Sliders,
  Package,
  Truck,
  RotateCcw,
  FileText,
  Settings,
  Cloud,
} from 'lucide-react';
import {
  markNotificationReadAction,
  markAllNotificationsReadAction,
  updateInquiryStatusAction,
  quickUpdateOrderStatusAction,
  type AdminActionCenterData,
} from '@/lib/actions/admin-action-center';
import { canAccessAdminPath } from '@/lib/supabase/rbac';

type TabId = 'notifications' | 'inquiries' | 'orders' | 'inventory' | 'system';

function formatRelativeDate(iso: string): string {
  try {
    const dt = new Date(iso);
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function ActionCenterClient({ initialData }: { initialData: AdminActionCenterData }) {
  const router = useRouter();
  const [data, setData] = useState<AdminActionCenterData>(initialData);
  const [activeTab, setActiveTab] = useState<TabId>('notifications');
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [inquiryFilter, setInquiryFilter] = useState<'open' | 'all' | 'resolved'>('open');
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  const isOps = data.role === 'admin' || data.role === 'manager';
  const isOwner = data.role === 'admin';

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
    toast.success('Action Center refreshed');
  };

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    try {
      const res = await markNotificationReadAction(id);
      if (!res.success) {
        toast.error(res.error || 'Could not update notification');
        return;
      }
      setData((prev) => {
        const notifications = prev.notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n));
        const unreadNotifications = notifications.filter((n) => !n.is_read).length;
        return {
          ...prev,
          notifications,
          summary: {
            ...prev.summary,
            unreadNotifications,
            totalActionable:
              unreadNotifications +
              prev.summary.openInquiries +
              prev.summary.pendingOrders +
              prev.summary.lowStockCount,
          },
        };
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setBusyId('mark-all');
    try {
      const res = await markAllNotificationsReadAction();
      if (!res.success) {
        toast.error(res.error || 'Could not mark all notifications read');
        return;
      }
      setData((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, is_read: true })),
        summary: {
          ...prev.summary,
          unreadNotifications: 0,
          totalActionable:
            prev.summary.openInquiries + prev.summary.pendingOrders + prev.summary.lowStockCount,
        },
      }));
      toast.success('All admin notifications marked as read');
    } finally {
      setBusyId(null);
    }
  };

  const handleInquiryStatus = async (blockId: string, nextStatus: 'new' | 'in_progress' | 'resolved') => {
    setBusyId(blockId);
    try {
      const res = await updateInquiryStatusAction(blockId, nextStatus);
      if (!res.success) {
        toast.error(res.error || 'Could not update inquiry status');
        return;
      }
      setData((prev) => {
        const inquiries = prev.inquiries.map((inq) =>
          inq.blockId === blockId ? { ...inq, status: nextStatus } : inq
        );
        const openInquiries = inquiries.filter((i) => i.status !== 'resolved').length;
        return {
          ...prev,
          inquiries,
          summary: {
            ...prev.summary,
            openInquiries,
            totalActionable:
              prev.summary.unreadNotifications +
              openInquiries +
              prev.summary.pendingOrders +
              prev.summary.lowStockCount,
          },
        };
      });
      toast.success(`Inquiry marked as ${nextStatus.replace('_', ' ')}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickOrder = async (orderId: string, nextStatus: 'confirmed' | 'processing') => {
    setBusyId(orderId);
    try {
      const res = await quickUpdateOrderStatusAction(orderId, nextStatus);
      if (!res.success) {
        toast.error(res.error || 'Could not update order');
        return;
      }
      setData((prev) => ({
        ...prev,
        pendingOrders: prev.pendingOrders.map((o) =>
          o.id === orderId ? { ...o, status: nextStatus } : o
        ),
      }));
      toast.success(`Order moved to ${nextStatus}`);
    } finally {
      setBusyId(null);
    }
  };

  const filteredNotifications =
    notifFilter === 'unread'
      ? data.notifications.filter((n) => !n.is_read)
      : data.notifications;

  const filteredInquiries =
    inquiryFilter === 'open'
      ? data.inquiries.filter((i) => i.status !== 'resolved')
      : inquiryFilter === 'resolved'
        ? data.inquiries.filter((i) => i.status === 'resolved')
        : data.inquiries;

  const quickLinks = [
    { href: '/admin/orders', label: 'All Orders', icon: ShoppingBag },
    { href: '/admin/orders/shipments', label: 'Shipments', icon: Truck },
    { href: '/admin/orders/returns', label: 'Returns', icon: RotateCcw },
    { href: '/admin/products', label: 'Products', icon: Package },
    { href: '/admin/content', label: 'Pages CMS', icon: FileText },
    { href: '/admin/settings', label: 'Store Settings', icon: Settings },
    { href: '/admin/settings/notifications', label: 'Alert Rules', icon: Sliders },
  ].filter((item) => canAccessAdminPath(data.role, item.href));

  const tabs: Array<{ id: TabId; label: string; count?: number; visible: boolean }> = [
    { id: 'notifications', label: 'Notifications', count: data.summary.unreadNotifications, visible: true },
    { id: 'inquiries', label: 'Client Inquiries', count: data.summary.openInquiries, visible: isOps },
    { id: 'orders', label: 'Active Orders', count: data.summary.pendingOrders, visible: isOps },
    { id: 'inventory', label: 'Low Stock', count: data.summary.lowStockCount, visible: isOps },
    { id: 'system', label: 'Cloud & Audit', visible: isOwner },
  ];

  const healthItems = data.health
    ? [
        {
          label: 'Cloudflare Edge Runtime',
          ok: data.health.cloudflareEdgeRuntime,
          detail: data.health.cloudflareEdgeRuntime ? 'Running on Cloudflare Edge' : 'Local Node.js Dev Server',
          neutralWhenFalse: true,
        },
        {
          label: 'Cloudflare RATE_LIMIT_KV',
          ok: data.health.cloudflareRateLimitKvBound,
          detail: data.health.cloudflareRateLimitKvBound ? 'KV Binding Active' : 'In-Memory Fallback (Bind KV in CF)',
        },
        {
          label: 'Supabase Database',
          ok: data.health.supabaseConfigured,
          detail: data.health.supabaseConfigured ? 'Connected' : 'Missing URL / Anon Key',
        },
        {
          label: 'Supabase Service Role',
          ok: data.health.serviceRoleConfigured,
          detail: data.health.serviceRoleConfigured ? 'Server Admin Active' : 'Missing Service Role Key',
        },
        {
          label: 'Razorpay Gateway',
          ok: data.health.razorpayConfigured && !data.health.razorpayModeMismatch,
          detail: data.health.razorpayModeMismatch
            ? 'Mode Mismatch (Check Keys)'
            : data.health.razorpayConfigured
              ? `Ready (${data.health.razorpayLiveMode ? 'LIVE' : 'TEST'} Mode)`
              : 'Not Configured',
        },
        {
          label: 'Razorpay Webhook Secret',
          ok: data.health.razorpayWebhookConfigured,
          detail: data.health.razorpayWebhookConfigured ? 'HMAC Verified' : 'Missing Secret',
        },
        {
          label: 'Shiprocket Logistics v2',
          ok: data.health.shiprocketConfigured,
          detail: data.health.shiprocketConfigured ? 'API Credentials Ready' : 'Missing Credentials',
        },
        {
          label: 'Shiprocket Webhook',
          ok: data.health.shiprocketWebhookConfigured,
          detail: data.health.shiprocketWebhookConfigured ? 'x-api-key Active' : 'Missing Token',
        },
        {
          label: 'Resend Transactional Email',
          ok: data.health.resendConfigured,
          detail: data.health.resendConfigured ? 'Configured' : 'Dev Fallback Mode',
        },
      ]
    : [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-medium text-[var(--color-ink,#161310)] font-display">
              Admin Action &amp; Notification Center
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#FAF3E0] text-[#74590E] border border-[#E6D4A3]">
              {data.role}
            </span>
          </div>
          <p className="text-sm text-[var(--color-slate,#5C5349)] mt-1">
            Manage notifications, client inquiries, active orders, inventory alerts, and Cloudflare/Supabase health from one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isPending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--color-whisper,#E5DDD0)] bg-white hover:border-[#C9A84C] text-xs font-semibold text-[#161310] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPending ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {canAccessAdminPath(data.role, '/admin/settings/notifications') && (
            <Link
              href="/admin/settings/notifications"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161310] hover:bg-[#2B251E] text-[#FAF8F5] text-xs font-semibold transition-colors"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Alert Rules</span>
            </Link>
          )}
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap gap-2">
        {quickLinks.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C] text-xs font-medium text-[#2E2924] transition-colors"
            >
              <Icon className="w-3.5 h-3.5 text-[#74590E]" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* KPI Action Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`text-left p-5 rounded-2xl border bg-white transition-all cursor-pointer ${
            activeTab === 'notifications' ? 'border-[#C9A84C] ring-2 ring-[#C9A84C]/20' : 'border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#6B6257]">Unread Alerts</span>
            <Bell className="w-4 h-4 text-[#74590E]" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-[#161310]">{data.summary.unreadNotifications}</p>
          <p className="mt-1 text-xs text-[#6B6257]">{data.notifications.length} recent total</p>
        </button>

        {isOps && (
          <button
            type="button"
            onClick={() => setActiveTab('inquiries')}
            className={`text-left p-5 rounded-2xl border bg-white transition-all cursor-pointer ${
              activeTab === 'inquiries' ? 'border-[#C9A84C] ring-2 ring-[#C9A84C]/20' : 'border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B6257]">Open Inquiries</span>
              <Inbox className="w-4 h-4 text-[#74590E]" />
            </div>
            <p className="mt-2 text-3xl font-semibold text-[#161310]">{data.summary.openInquiries}</p>
            <p className="mt-1 text-xs text-[#6B6257]">Contact &amp; wholesale desk</p>
          </button>
        )}

        {isOps && (
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`text-left p-5 rounded-2xl border bg-white transition-all cursor-pointer ${
              activeTab === 'orders' ? 'border-[#C9A84C] ring-2 ring-[#C9A84C]/20' : 'border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B6257]">Active Orders</span>
              <ShoppingBag className="w-4 h-4 text-[#74590E]" />
            </div>
            <p className="mt-2 text-3xl font-semibold text-[#161310]">{data.summary.pendingOrders}</p>
            <p className="mt-1 text-xs text-[#6B6257]">Pending / confirmed / processing</p>
          </button>
        )}

        {isOps && (
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`text-left p-5 rounded-2xl border bg-white transition-all cursor-pointer ${
              activeTab === 'inventory' ? 'border-[#C9A84C] ring-2 ring-[#C9A84C]/20' : 'border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B6257]">Low Stock</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <p className="mt-2 text-3xl font-semibold text-[#161310]">{data.summary.lowStockCount}</p>
            <p className="mt-1 text-xs text-[#6B6257]">Variants at or below 5 units</p>
          </button>
        )}
      </div>

      {/* Unified Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--color-whisper,#E5DDD0)] pb-3">
        {tabs
          .filter((t) => t.visible)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#161310] text-[#FAF8F5]'
                  : 'bg-white border border-[var(--color-whisper,#E5DDD0)] text-[#4A433B] hover:border-[#C9A84C]'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    activeTab === tab.id ? 'bg-[#C9A84C] text-[#161310]' : 'bg-[#FAF3E0] text-[#74590E]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
      </div>

      {/* TAB 1: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-white rounded-2xl border border-[var(--color-whisper,#E5DDD0)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--color-whisper,#E5DDD0)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNotifFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  notifFilter === 'all' ? 'bg-[#F3EFEA] text-[#161310]' : 'text-[#6B6257] hover:text-[#161310]'
                }`}
              >
                All ({data.notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setNotifFilter('unread')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  notifFilter === 'unread' ? 'bg-[#F3EFEA] text-[#161310]' : 'text-[#6B6257] hover:text-[#161310]'
                }`}
              >
                Unread ({data.summary.unreadNotifications})
              </button>
            </div>

            {data.summary.unreadNotifications > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={busyId === 'mark-all'}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#74590E] hover:underline cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6B6257]">
              No {notifFilter === 'unread' ? 'unread ' : ''}admin notifications right now.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-whisper,#E5DDD0)]">
              {filteredNotifications.map((item) => (
                <div
                  key={item.id}
                  className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    item.is_read ? 'bg-white' : 'bg-[#FFFDF8]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!item.is_read && (
                        <span className="h-2 w-2 rounded-full bg-[#C9A84C] shrink-0" aria-hidden="true" />
                      )}
                      <span className="text-sm font-semibold text-[#161310]">{item.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-[#F3EFEA] text-[#5C5349]">
                        {item.type}
                      </span>
                    </div>
                    {item.message && <p className="text-xs text-[#4A433B] leading-relaxed">{item.message}</p>}
                    <p className="text-[11px] text-[#8A8177]">{formatRelativeDate(item.created_at)}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.link && (
                      <Link
                        href={item.link}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C] text-xs font-medium text-[#161310]"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item.id)}
                        disabled={busyId === item.id}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#161310] text-white text-xs font-medium hover:bg-[#2B251E] cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        <span>Mark Read</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CLIENT INQUIRIES */}
      {activeTab === 'inquiries' && isOps && (
        <div className="bg-white rounded-2xl border border-[var(--color-whisper,#E5DDD0)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--color-whisper,#E5DDD0)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['open', 'all', 'resolved'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInquiryFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    inquiryFilter === f ? 'bg-[#F3EFEA] text-[#161310]' : 'text-[#6B6257] hover:text-[#161310]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <span className="text-xs text-[#6B6257]">
              Captures submissions from /contact &amp; /wholesale
            </span>
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6B6257]">
              No {inquiryFilter === 'all' ? '' : inquiryFilter + ' '}client inquiries found.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-whisper,#E5DDD0)]">
              {filteredInquiries.map((inq) => {
                const digits = (inq.phone || '').replace(/\D/g, '');
                const waDigits = digits.length === 10 ? `91${digits}` : digits;
                return (
                  <div key={inq.blockId} className="p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#161310]">{inq.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#F3EFEA] text-[#5C5349]">
                            {inq.kind}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              inq.status === 'resolved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : inq.status === 'in_progress'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {inq.status.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] font-mono text-[#8A8177]">{inq.referenceId}</span>
                        </div>
                        <p className="text-xs text-[#5C5349] mt-1">
                          {inq.email}
                          {inq.phone ? ` · ${inq.phone}` : ''} · Topic: <strong>{inq.subject}</strong>
                        </p>
                      </div>
                      <span className="text-[11px] text-[#8A8177] shrink-0">
                        {formatRelativeDate(inq.submittedAt)}
                      </span>
                    </div>

                    {inq.message && (
                      <p className="text-sm text-[#2E2924] bg-[#FAF8F5] border border-[#EFE9DF] rounded-xl p-3.5 leading-relaxed whitespace-pre-wrap">
                        {inq.message}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {waDigits.length >= 10 && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                            `Namaste ${inq.name}, this is Angelika Fashions Concierge following up on your inquiry (${inq.referenceId}).`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WhatsApp Reply</span>
                        </a>
                      )}

                      {inq.email && (
                        <a
                          href={`mailto:${inq.email}?subject=${encodeURIComponent(
                            `Re: Angelika Fashions Concierge (${inq.referenceId})`
                          )}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C] text-xs font-medium text-[#161310]"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Email Reply</span>
                        </a>
                      )}

                      {inq.status !== 'in_progress' && inq.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => handleInquiryStatus(inq.blockId, 'in_progress')}
                          disabled={busyId === inq.blockId}
                          className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                        >
                          Mark In Progress
                        </button>
                      )}

                      {inq.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() => handleInquiryStatus(inq.blockId, 'resolved')}
                          disabled={busyId === inq.blockId}
                          className="px-3 py-1.5 rounded-lg bg-[#161310] text-white text-xs font-semibold hover:bg-[#2B251E] cursor-pointer disabled:opacity-50"
                        >
                          Mark Resolved
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleInquiryStatus(inq.blockId, 'new')}
                          disabled={busyId === inq.blockId}
                          className="px-3 py-1.5 rounded-lg border border-[var(--color-whisper,#E5DDD0)] text-xs font-medium text-[#5C5349] hover:text-[#161310] cursor-pointer disabled:opacity-50"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACTIVE ORDERS */}
      {activeTab === 'orders' && isOps && (
        <div className="bg-white rounded-2xl border border-[var(--color-whisper,#E5DDD0)] overflow-hidden">
          {data.pendingOrders.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6B6257]">
              All caught up—no pending or processing orders awaiting action.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-whisper,#E5DDD0)]">
              {data.pendingOrders.map((order) => (
                <div
                  key={order.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#161310]">
                        {order.order_number}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#FAF3E0] text-[#74590E]">
                        {order.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#F3EFEA] text-[#4A433B]">
                        {order.payment_status} {order.payment_method ? `· ${order.payment_method}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C5349] mt-1">
                      ₹{order.total_amount.toLocaleString('en-IN')} · {order.email}
                      {order.phone ? ` · ${order.phone}` : ''} · {formatRelativeDate(order.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {order.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleQuickOrder(order.id, 'confirmed')}
                        disabled={busyId === order.id}
                        className="px-3 py-1.5 rounded-lg bg-[#161310] text-white text-xs font-semibold hover:bg-[#2B251E] cursor-pointer disabled:opacity-50"
                      >
                        Confirm Order
                      </button>
                    )}
                    {order.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleQuickOrder(order.id, 'processing')}
                        disabled={busyId === order.id}
                        className="px-3 py-1.5 rounded-lg bg-[#74590E] text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        Start Processing
                      </button>
                    )}
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C] text-xs font-medium text-[#161310]"
                    >
                      <span>Manage / Ship</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: LOW STOCK */}
      {activeTab === 'inventory' && isOps && (
        <div className="bg-white rounded-2xl border border-[var(--color-whisper,#E5DDD0)] overflow-hidden">
          {data.lowStock.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#6B6257]">
              No active variants are currently at or below the low-stock threshold.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-whisper,#E5DDD0)]">
              {data.lowStock.map((v) => (
                <div
                  key={v.variantId}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#161310]">{v.productName}</p>
                    <p className="text-xs text-[#5C5349] mt-0.5">
                      Size: <strong>{v.size}</strong> · Alert Threshold: {v.low_stock_threshold}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        v.inventory_quantity === 0
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {v.inventory_quantity} left
                    </span>
                    <Link
                      href="/admin/products/inventory"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--color-whisper,#E5DDD0)] hover:border-[#C9A84C] text-xs font-medium text-[#161310]"
                    >
                      <span>Restock</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CLOUDFLARE & SYSTEM HEALTH + AUDIT LOG */}
      {activeTab === 'system' && isOwner && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[var(--color-whisper,#E5DDD0)] p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-[#161310] flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#74590E]" />
                <span>Cloudflare Edge, Supabase &amp; Integration Health</span>
              </h2>
              <a
                href="/api/health"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#74590E] hover:underline inline-flex items-center gap-1"
              >
                <span>Inspect /api/health</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {healthItems.map((h) => (
                <div
                  key={h.label}
                  className="p-4 rounded-xl border border-[var(--color-whisper,#E5DDD0)] bg-[#FAF8F5] flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#161310]">{h.label}</p>
                    <p className="text-[11px] text-[#5C5349] mt-0.5">{h.detail}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                      h.ok
                        ? 'bg-emerald-50 text-emerald-700'
                        : h.neutralWhenFalse
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {h.ok ? 'OK' : h.neutralWhenFalse ? 'LOCAL' : 'CHECK'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[var(--color-whisper,#E5DDD0)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--color-whisper,#E5DDD0)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#74590E]" />
              <h2 className="text-base font-semibold text-[#161310]">Recent Admin Audit Trail</h2>
            </div>
            {data.auditLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B6257]">No recent audit log entries.</div>
            ) : (
              <div className="divide-y divide-[var(--color-whisper,#E5DDD0)]">
                {data.auditLogs.map((log) => (
                  <div key={log.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[#161310]">{log.action}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F3EFEA] text-[#5C5349]">{log.entity_type}</span>
                      {log.entity_id && <span className="font-mono text-[#8A8177]">{log.entity_id}</span>}
                    </div>
                    <span className="text-[#8A8177] shrink-0">{formatRelativeDate(log.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
