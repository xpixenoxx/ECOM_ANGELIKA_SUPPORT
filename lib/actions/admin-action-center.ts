'use server';

import { safeRevalidatePath } from '@/lib/utils/revalidate';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  ALL_ADMIN_ROLES,
  OPS_ADMIN_ROLES,
  OWNER_ADMIN_ROLES,
  logAdminAction,
  requireAdminRole,
  type AdminRole,
} from '@/lib/supabase/admin-auth';
import { getServiceHealthFlags, hasValidSupabaseConfig, type ServiceHealthFlags } from '@/lib/env';
import { canTransitionOrderStatus } from '@/lib/orders/state-machine';
import type { Json } from '@/types/database';

export interface AdminNotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  channel: string;
  status: string;
  created_at: string;
}

export interface AdminInquiryItem {
  blockId: string;
  key: string;
  referenceId: string;
  kind: 'contact' | 'wholesale';
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved';
  submittedAt: string;
}

export interface AdminPendingOrderItem {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string | null;
  total_amount: number;
  email: string;
  phone: string | null;
  created_at: string;
}

export interface AdminLowStockItem {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string | null;
  size: string;
  inventory_quantity: number;
  low_stock_threshold: number;
}

export interface AdminAuditItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
}

export interface AdminActionCenterData {
  role: AdminRole;
  summary: {
    unreadNotifications: number;
    openInquiries: number;
    pendingOrders: number;
    lowStockCount: number;
    totalActionable: number;
  };
  notifications: AdminNotificationItem[];
  inquiries: AdminInquiryItem[];
  pendingOrders: AdminPendingOrderItem[];
  lowStock: AdminLowStockItem[];
  auditLogs: AdminAuditItem[];
  health: ServiceHealthFlags | null;
}

/**
 * Lightweight badge counter for the AdminShell topbar bell icon.
 */
export async function getAdminActionBadgeCount(): Promise<{
  total: number;
  unreadNotifications: number;
  openInquiries: number;
}> {
  const auth = await requireAdminRole(ALL_ADMIN_ROLES);
  if (!auth.authorized || !hasValidSupabaseConfig()) {
    return { total: 0, unreadNotifications: 0, openInquiries: 0 };
  }

  try {
    const canSeeOps = auth.role === 'admin' || auth.role === 'manager';

    const [notifRes, inquiryRes] = await Promise.all([
      supabaseAdmin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('role_target', 'admin')
        .eq('is_read', false),
      canSeeOps
        ? supabaseAdmin
            .from('content_blocks')
            .select('id, content')
            .or('key.like.inquiry_contact_%,key.like.inquiry_wholesale_%')
            .order('updated_at', { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] as any[], error: null }),
    ]);

    const unreadNotifications = notifRes.count || 0;
    const openInquiries = (inquiryRes.data || []).filter((row: any) => {
      const st = String((row.content as any)?.status || 'new').toLowerCase();
      return st !== 'resolved';
    }).length;

    return {
      total: unreadNotifications + openInquiries,
      unreadNotifications,
      openInquiries,
    };
  } catch {
    return { total: 0, unreadNotifications: 0, openInquiries: 0 };
  }
}

/**
 * Unified Admin Action & Notification Center loader.
 * Scopes operational, inquiry, audit, and system-health sections cleanly by RBAC role.
 */
export async function getAdminActionCenterData(): Promise<AdminActionCenterData | null> {
  const auth = await requireAdminRole(ALL_ADMIN_ROLES);
  if (!auth.authorized || !auth.role) return null;

  const isOwner = OWNER_ADMIN_ROLES.includes(auth.role);
  const isOps = OPS_ADMIN_ROLES.includes(auth.role);

  if (!hasValidSupabaseConfig()) {
    return {
      role: auth.role,
      summary: {
        unreadNotifications: 0,
        openInquiries: 0,
        pendingOrders: 0,
        lowStockCount: 0,
        totalActionable: 0,
      },
      notifications: [],
      inquiries: [],
      pendingOrders: [],
      lowStock: [],
      auditLogs: [],
      health: isOwner ? getServiceHealthFlags() : null,
    };
  }

  const [notifRes, inquiryRes, ordersRes, variantsRes, auditRes] = await Promise.all([
    supabaseAdmin
      .from('notifications')
      .select('id, type, title, message, link, is_read, channel, status, created_at')
      .eq('role_target', 'admin')
      .order('created_at', { ascending: false })
      .limit(40),
    isOps
      ? supabaseAdmin
          .from('content_blocks')
          .select('id, key, content, updated_at')
          .or('key.like.inquiry_contact_%,key.like.inquiry_wholesale_%')
          .order('updated_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] as any[], error: null }),
    isOps
      ? supabaseAdmin
          .from('orders')
          .select('id, order_number, status, payment_status, payment_method, total_amount, email, phone, created_at')
          .in('status', ['pending', 'confirmed', 'processing'])
          .order('created_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as any[], error: null }),
    isOps
      ? supabaseAdmin
          .from('product_variants')
          .select('id, product_id, size, inventory_quantity, low_stock_threshold, products(name, slug)')
          .eq('is_active', true)
          .lte('inventory_quantity', 5)
          .order('inventory_quantity', { ascending: true })
          .limit(25)
      : Promise.resolve({ data: [] as any[], error: null }),
    isOwner
      ? supabaseAdmin
          .from('admin_audit_log')
          .select('id, action, entity_type, entity_id, created_at')
          .order('created_at', { ascending: false })
          .limit(25)
      : Promise.resolve({ data: [] as any[], error: null }),
  ]);

  const notifications: AdminNotificationItem[] = (notifRes.data || []).map((n: any) => ({
    id: n.id,
    type: n.type || 'general',
    title: n.title || n.type || 'Notification',
    message: n.message || '',
    link: n.link || null,
    is_read: Boolean(n.is_read),
    channel: n.channel || 'in_app',
    status: n.status || 'sent',
    created_at: n.created_at,
  }));

  const inquiries: AdminInquiryItem[] = (inquiryRes.data || []).map((row: any) => {
    const c = (row.content && typeof row.content === 'object' ? row.content : {}) as Record<string, any>;
    const rawStatus = String(c['status'] || 'new').toLowerCase();
    const status: 'new' | 'in_progress' | 'resolved' =
      rawStatus === 'resolved' ? 'resolved' : rawStatus === 'in_progress' ? 'in_progress' : 'new';
    const kind: 'contact' | 'wholesale' =
      c['kind'] === 'wholesale' || String(row.key || '').startsWith('inquiry_wholesale_')
        ? 'wholesale'
        : 'contact';

    return {
      blockId: row.id,
      key: row.key,
      referenceId: String(c['referenceId'] || row.key),
      kind,
      name: String(c['name'] || c['contactName'] || 'Client'),
      email: String(c['email'] || ''),
      phone: c['phone'] ? String(c['phone']) : null,
      subject: String(c['subject'] || c['inquiryType'] || (kind === 'wholesale' ? 'Wholesale Inquiry' : 'General Concierge')),
      message: String(c['message'] || c['notes'] || ''),
      status,
      submittedAt: String(c['submittedAt'] || row.updated_at || new Date().toISOString()),
    };
  });

  const pendingOrders: AdminPendingOrderItem[] = (ordersRes.data || []).map((o: any) => ({
    id: o.id,
    order_number: o.order_number,
    status: o.status,
    payment_status: o.payment_status,
    payment_method: o.payment_method || null,
    total_amount: Number(o.total_amount || 0),
    email: o.email || '',
    phone: o.phone || null,
    created_at: o.created_at,
  }));

  const lowStock: AdminLowStockItem[] = (variantsRes.data || [])
    .filter((v: any) => Number(v.inventory_quantity ?? 0) <= Math.max(5, Number(v.low_stock_threshold ?? 5)))
    .map((v: any) => {
      const prod = Array.isArray(v.products) ? v.products[0] : v.products;
      return {
        variantId: v.id,
        productId: v.product_id,
        productName: prod?.name || 'Unnamed Product',
        productSlug: prod?.slug || null,
        size: v.size || 'Free Size',
        inventory_quantity: Number(v.inventory_quantity ?? 0),
        low_stock_threshold: Number(v.low_stock_threshold ?? 5),
      };
    });

  const auditLogs: AdminAuditItem[] = (auditRes.data || []).map((a: any) => ({
    id: a.id,
    action: a.action,
    entity_type: a.entity_type,
    entity_id: a.entity_id || null,
    created_at: a.created_at,
  }));

  const unreadNotifications = notifications.filter((n) => !n.is_read).length;
  const openInquiries = inquiries.filter((i) => i.status !== 'resolved').length;
  const pendingOrdersCount = pendingOrders.length;
  const lowStockCount = lowStock.length;

  return {
    role: auth.role,
    summary: {
      unreadNotifications,
      openInquiries,
      pendingOrders: pendingOrdersCount,
      lowStockCount,
      totalActionable: unreadNotifications + openInquiries + pendingOrdersCount + lowStockCount,
    },
    notifications,
    inquiries,
    pendingOrders,
    lowStock,
    auditLogs,
    health: isOwner ? getServiceHealthFlags() : null,
  };
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(ALL_ADMIN_ROLES);
  if (!auth.authorized) return { success: false, error: auth.error || 'Unauthorized' };

  const { error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('role_target', 'admin');

  if (error) return { success: false, error: error.message };
  safeRevalidatePath('/admin/actions');
  return { success: true };
}

export async function markAllNotificationsReadAction(): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(ALL_ADMIN_ROLES);
  if (!auth.authorized) return { success: false, error: auth.error || 'Unauthorized' };

  const { error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true })
    .eq('role_target', 'admin')
    .eq('is_read', false);

  if (error) return { success: false, error: error.message };
  await logAdminAction({
    actorId: auth.userId,
    action: 'mark_all_notifications_read',
    entityType: 'notifications',
  });
  safeRevalidatePath('/admin/actions');
  return { success: true };
}

export async function updateInquiryStatusAction(
  blockId: string,
  nextStatus: 'new' | 'in_progress' | 'resolved'
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(OPS_ADMIN_ROLES);
  if (!auth.authorized) return { success: false, error: auth.error || 'Forbidden' };

  if (nextStatus !== 'new' && nextStatus !== 'in_progress' && nextStatus !== 'resolved') {
    return { success: false, error: 'Invalid inquiry status value.' };
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('content_blocks')
    .select('id, key, content')
    .eq('id', blockId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { success: false, error: 'Inquiry record not found.' };
  }
  if (!existing.key.startsWith('inquiry_contact_') && !existing.key.startsWith('inquiry_wholesale_')) {
    return { success: false, error: 'Target record is not an inquiry entry.' };
  }

  const currentContent = (
    existing.content && typeof existing.content === 'object' && !Array.isArray(existing.content)
      ? existing.content
      : {}
  ) as Record<string, any>;

  const updatedContent = {
    ...currentContent,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
    updatedBy: auth.email || auth.userId,
  };

  const { error: updateErr } = await supabaseAdmin
    .from('content_blocks')
    .update({
      content: updatedContent as unknown as Json,
      updated_at: new Date().toISOString(),
    })
    .eq('id', blockId);

  if (updateErr) return { success: false, error: updateErr.message };

  await logAdminAction({
    actorId: auth.userId,
    action: `inquiry_status_${nextStatus}`,
    entityType: 'inquiry',
    entityId: existing.key,
    beforeState: { status: currentContent['status'] || 'new' },
    afterState: { status: nextStatus },
  });

  safeRevalidatePath('/admin/actions');
  return { success: true };
}

export async function quickUpdateOrderStatusAction(
  orderId: string,
  nextStatus: 'confirmed' | 'processing'
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(OPS_ADMIN_ROLES);
  if (!auth.authorized) return { success: false, error: auth.error || 'Forbidden' };

  if (nextStatus !== 'confirmed' && nextStatus !== 'processing') {
    return { success: false, error: 'Quick status updates only support confirmed or processing.' };
  }

  const { data: order, error: fetchErr } = await supabaseAdmin
    .from('orders')
    .select('id, order_number, status, payment_method, payment_status')
    .eq('id', orderId)
    .maybeSingle();

  if (fetchErr || !order) {
    return { success: false, error: 'Order not found.' };
  }
  if (!canTransitionOrderStatus(order.status, nextStatus)) {
    return { success: false, error: `Cannot transition order from ${order.status} to ${nextStatus}.` };
  }
  if (order.payment_method !== 'cod' && order.payment_status !== 'paid') {
    return { success: false, error: 'Prepaid orders must be paid before confirmation or processing.' };
  }

  const { error: updateErr } = await supabaseAdmin
    .from('orders')
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);

  if (updateErr) return { success: false, error: updateErr.message };

  await logAdminAction({
    actorId: auth.userId,
    action: `quick_order_${nextStatus}`,
    entityType: 'orders',
    entityId: order.order_number || orderId,
    beforeState: { status: order.status },
    afterState: { status: nextStatus },
  });

  safeRevalidatePath('/admin/actions');
  safeRevalidatePath('/admin/orders');
  safeRevalidatePath('/admin');
  return { success: true };
}
