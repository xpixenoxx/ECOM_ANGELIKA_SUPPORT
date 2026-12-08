'use server';

import { OPS_ADMIN_ROLES, logAdminAction, requireAdminRole } from '@/lib/supabase/admin-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { safeRevalidatePath } from '@/lib/utils/revalidate';
import {
  getCouponVisibilityRegistry,
  hydrateCouponListVisibility,
  hydrateCouponVisibility,
  isMissingCouponVisibilityColumnError,
  saveCouponVisibilityEntry,
} from '@/lib/services/coupon-visibility-store';
import {
  normalizeCouponVisibility,
  type CouponVisibility,
} from '@/lib/utils/coupon-access';

export type DashboardTimeRange = '7d' | '30d' | '90d' | 'all';

export interface DashboardData {
  timeRange?: DashboardTimeRange;
  stats: {
    totalRevenue: number;
    totalOrders: number;
    totalCustomers: number;
    activeProducts: number;
    pendingOrders: number;
    lowStockCount: number;
    revenueChange: number;
    ordersChange: number;
  };
  recentOrders: Array<{
    id: string;
    order_number: string;
    email: string;
    status: string;
    payment_status: string;
    total_amount: number;
    currency: string;
    created_at: string;
  }>;
  ordersByStatus: Array<{ status: string; count: number }>;
  lowStockItems: Array<{
    product_name: string;
    sku: string;
    size: string;
    inventory_quantity: number;
    low_stock_threshold: number;
    product_id?: string;
  }>;
  revenueByDay: Array<{ date: string; revenue: number; ordersCount?: number }>;
}

export async function getDashboardData(timeRange: DashboardTimeRange = '30d'): Promise<DashboardData> {
  const auth = await requireAdminRole(OPS_ADMIN_ROLES);
  if (!auth.authorized) {
    throw new Error(auth.error || 'Unauthorized');
  }
  const supabase = supabaseAdmin;
  const now = new Date();

  let days = 30;
  if (timeRange === '7d') days = 7;
  else if (timeRange === '90d') days = 90;
  else if (timeRange === 'all') days = 0;

  const startDate = days > 0 ? new Date(now.getTime() - days * 24 * 60 * 60 * 1000) : null;
  const prevStartDate = days > 0 ? new Date(now.getTime() - 2 * days * 24 * 60 * 60 * 1000) : null;
  const prevEndDate = startDate;

  let currentOrdersQuery = supabase
    .from('orders')
    .select('id, total_amount, status, payment_status, created_at');
  if (startDate) {
    currentOrdersQuery = currentOrdersQuery.gte('created_at', startDate.toISOString());
  }

  let prevOrdersQuery = supabase
    .from('orders')
    .select('id, total_amount, status, created_at');
  if (prevStartDate && prevEndDate) {
    prevOrdersQuery = prevOrdersQuery
      .gte('created_at', prevStartDate.toISOString())
      .lt('created_at', prevEndDate.toISOString());
  }

  const [
    ordersRes,
    prevOrdersRes,
    customersRes,
    productsRes,
    pendingRes,
    recentOrdersRes,
    variantsRes,
  ] = await Promise.all([
    currentOrdersQuery,
    days > 0 ? prevOrdersQuery : Promise.resolve({ data: [], error: null }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', ['pending', 'confirmed']),
    supabase
      .from('orders')
      .select('id, order_number, email, status, payment_status, total_amount, currency, created_at')
      .order('created_at', { ascending: false })
      .limit(7),
    supabase
      .from('product_variants')
      .select('id, product_id, inventory_quantity, low_stock_threshold, size, products(id, name, sku)')
      .lte('inventory_quantity', 10)
      .order('inventory_quantity', { ascending: true }),
  ]);

  const orders = ordersRes.data || [];
  const prevOrders = (prevOrdersRes as any)?.data || [];

  // Exclude cancelled orders from revenue calculation
  const validOrders = orders.filter(o => o.status !== 'cancelled');
  const validPrevOrders = prevOrders.filter((o: any) => o.status !== 'cancelled');

  const totalRevenue = validOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const prevRevenue = validPrevOrders.reduce((sum: number, o: any) => sum + Number(o.total_amount || 0), 0);

  let revenueChange = 0;
  if (prevRevenue > 0) {
    revenueChange = ((totalRevenue - prevRevenue) / prevRevenue) * 100;
  } else if (totalRevenue > 0 && days > 0) {
    revenueChange = 100;
  }

  let ordersChange = 0;
  if (prevOrders.length > 0) {
    ordersChange = ((orders.length - prevOrders.length) / prevOrders.length) * 100;
  } else if (orders.length > 0 && days > 0) {
    ordersChange = 100;
  }

  // Orders by status
  const statusOrder = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];
  const statusMap: Record<string, number> = {};
  orders.forEach(o => {
    const s = o.status || 'pending';
    statusMap[s] = (statusMap[s] || 0) + 1;
  });
  const ordersByStatus = Object.entries(statusMap)
    .sort(([a], [b]) => {
      const idxA = statusOrder.indexOf(a);
      const idxB = statusOrder.indexOf(b);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    })
    .map(([status, count]) => ({ status, count }));

  // Revenue by day (last 7 days breakdown for chart)
  const revenueByDay: Array<{ date: string; revenue: number; ordersCount: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    const isoDatePrefix = d.toISOString().split('T')[0] || '';

    const matchingDayOrders = validOrders.filter(o => {
      if (!o.created_at) return false;
      const orderD = new Date(o.created_at);
      const oYear = orderD.getFullYear();
      const oMonth = String(orderD.getMonth() + 1).padStart(2, '0');
      const oDay = String(orderD.getDate()).padStart(2, '0');
      const oDateStr = `${oYear}-${oMonth}-${oDay}`;
      return oDateStr === dateStr || o.created_at.startsWith(isoDatePrefix);
    });

    const dayRevenue = matchingDayOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    revenueByDay.push({
      date: dateStr,
      revenue: dayRevenue,
      ordersCount: matchingDayOrders.length,
    });
  }

  // Low stock
  const lowStockItems = (variantsRes.data || [])
    .filter((v: any) => Number(v.inventory_quantity ?? 0) <= Number(v.low_stock_threshold || 5))
    .map((v: any) => ({
      product_name: v.products?.name || 'Unknown Product',
      sku: v.products?.sku || '',
      size: v.size || '',
      inventory_quantity: Number(v.inventory_quantity ?? 0),
      low_stock_threshold: Number(v.low_stock_threshold || 5),
      product_id: v.product_id || v.products?.id,
    }));

  return {
    timeRange,
    stats: {
      totalRevenue,
      totalOrders: orders.length,
      totalCustomers: customersRes.count || 0,
      activeProducts: productsRes.count || 0,
      pendingOrders: pendingRes.count || 0,
      lowStockCount: lowStockItems.length,
      revenueChange: Math.round(revenueChange * 10) / 10,
      ordersChange: Math.round(ordersChange * 10) / 10,
    },
    recentOrders: recentOrdersRes.data || [],
    ordersByStatus,
    lowStockItems,
    revenueByDay,
  };
}

// Coupons
export interface Coupon {
  id: string;
  code: string;
  name: string;
  type: 'percentage' | 'fixed';
  value: number;
  min_order_amount: number | null;
  max_discount_amount: number | null;
  usage_limit: number | null;
  usage_count: number;
  user_limit: number | null;
  valid_from: string | null;
  valid_until: string | null;
  first_order_only: boolean;
  is_active: boolean;
  visibility: CouponVisibility;
  assigned_user_id: string | null;
  assigned_username: string | null;
  created_at: string;
}

export interface CouponAssignableCustomer {
  id: string;
  full_name: string | null;
  email: string;
}

function normalizeCouponRow(row: any): Coupon {
  const visibility = normalizeCouponVisibility(row?.visibility);
  return {
    ...row,
    visibility,
    assigned_user_id: visibility === 'private' ? (row?.assigned_user_id ?? null) : null,
    assigned_username: visibility === 'private' ? (row?.assigned_username ?? null) : null,
  } as Coupon;
}

function revalidateCouponPaths() {
  safeRevalidatePath('/admin/products/coupons');
  safeRevalidatePath('/');
  safeRevalidatePath('/cart');
  safeRevalidatePath('/checkout');
}

function formatCouponMutationError(message?: string): string {
  const msg = message || 'Coupon operation failed';
  if (
    msg.includes('visibility') ||
    msg.includes('assigned_user_id') ||
    msg.includes('assigned_username')
  ) {
    return `${msg} — please run supabase/migrations/20261208_coupon_visibility_and_assignment.sql on Supabase first.`;
  }
  return msg;
}

async function resolveAssignedCustomerForCoupon(
  assignedUserId?: string | null,
  assignedUsername?: string | null
): Promise<
  | { ok: true; userId: string; username: string }
  | { ok: false; error: string }
> {
  const cleanId = typeof assignedUserId === 'string' ? assignedUserId.trim() : '';
  const cleanInput = typeof assignedUsername === 'string' ? assignedUsername.trim() : '';

  if (cleanId) {
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email')
      .eq('id', cleanId)
      .maybeSingle();

    if (error || !profile) {
      return { ok: false, error: 'Selected customer account was not found.' };
    }
    return {
      ok: true,
      userId: profile.id,
      username: cleanInput || profile.full_name?.trim() || profile.email,
    };
  }

  if (!cleanInput) {
    return { ok: false, error: 'Please assign a username for a private coupon.' };
  }

  const { data: profiles, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, email')
    .limit(500);

  if (error) {
    return { ok: false, error: `Could not verify customer username: ${error.message}` };
  }

  const needle = cleanInput.toLowerCase();
  const matches = (profiles || []).filter((p: any) => {
    const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
    const fullName = typeof p.full_name === 'string' ? p.full_name.trim().toLowerCase() : '';
    const handle = email ? email.split('@')[0]?.trim().toLowerCase() || '' : '';
    return email === needle || fullName === needle || handle === needle;
  });

  if (matches.length === 1 && matches[0]) {
    const match = matches[0];
    return {
      ok: true,
      userId: match.id,
      username: match.full_name?.trim() || match.email,
    };
  }

  if (matches.length > 1) {
    return {
      ok: false,
      error: `Multiple customers match "${cleanInput}". Please pick the exact customer from the list or enter their email.`,
    };
  }

  return {
    ok: false,
    error: `No registered customer found for username "${cleanInput}".`,
  };
}

export async function getCouponAssignableCustomers(): Promise<CouponAssignableCustomer[]> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) return [];

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email')
      .order('full_name', { ascending: true })
      .limit(500);

    if (error) {
      console.error('getCouponAssignableCustomers error:', error);
      return [];
    }

    return (data as CouponAssignableCustomer[]) || [];
  } catch (err) {
    console.error('getCouponAssignableCustomers unexpected error:', err);
    return [];
  }
}

export async function getCoupons(): Promise<Coupon[]> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) return [];
    const { data, error } = await supabaseAdmin
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('getCoupons error:', error);
      return [];
    }
    const hydrated = await hydrateCouponListVisibility((data as any[]) || []);
    return hydrated.map(normalizeCouponRow);
  } catch (err) {
    console.error('getCoupons error:', err);
    return [];
  }
}

export async function createCoupon(
  data: Omit<Coupon, 'id' | 'usage_count' | 'created_at' | 'visibility' | 'assigned_user_id' | 'assigned_username'> & {
    visibility?: CouponVisibility | string;
    assigned_user_id?: string | null;
    assigned_username?: string | null;
  }
): Promise<{ success: boolean; error?: string; data?: Coupon }> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }
    const code = (data.code || '').trim().toUpperCase();
    if (!code || !/^[A-Z0-9_-]{3,40}$/.test(code)) {
      return { success: false, error: 'Valid coupon code (3-40 chars, A-Z/0-9/_/-) is required' };
    }
    const allowedTypes = new Set(['percentage', 'fixed', 'free_shipping']);
    if (!allowedTypes.has(data.type)) {
      return { success: false, error: 'Invalid coupon type' };
    }
    const numericVal = Number(data.value);
    if (!Number.isFinite(numericVal) || numericVal < 0 || (data.type === 'percentage' && numericVal > 100)) {
      return { success: false, error: 'Coupon value must be non-negative (and <= 100 for percentage discounts)' };
    }

    const visibility = normalizeCouponVisibility(data.visibility);
    let assignedUserId: string | null = null;
    let assignedUsername: string | null = null;
    if (visibility === 'private') {
      const resolved = await resolveAssignedCustomerForCoupon(
        data.assigned_user_id,
        data.assigned_username
      );
      if (!resolved.ok) {
        return { success: false, error: resolved.error };
      }
      assignedUserId = resolved.userId;
      assignedUsername = resolved.username;
    }

    // Check if code already exists
    const { data: existing, error: checkErr } = await supabaseAdmin
      .from('coupons')
      .select('id')
      .eq('code', code)
      .maybeSingle();

    if (checkErr) {
      console.warn('Check coupon existence error:', checkErr);
    }

    if (existing) {
      return { success: false, error: `Coupon code "${code}" already exists` };
    }

    const baseInsertPayload = {
      code,
      name: String(data.name || code).trim().slice(0, 120),
      type: data.type,
      value: numericVal,
      min_order_amount: Math.max(0, Number(data.min_order_amount ?? 0)),
      max_discount_amount: data.max_discount_amount != null ? Math.max(0, Number(data.max_discount_amount)) : null,
      usage_limit: data.usage_limit != null ? Math.max(1, Math.floor(Number(data.usage_limit))) : null,
      user_limit: data.user_limit != null ? Math.max(1, Math.floor(Number(data.user_limit))) : 1,
      first_order_only: Boolean(data.first_order_only),
      is_active: data.is_active !== false,
      usage_count: 0,
      valid_from: data.valid_from ?? new Date().toISOString(),
      valid_until: data.valid_until ?? null,
    };

    let { data: created, error } = await supabaseAdmin
      .from('coupons')
      .insert({
        ...baseInsertPayload,
        visibility,
        assigned_user_id: assignedUserId,
        assigned_username: assignedUsername,
      })
      .select()
      .single();

    let usedFallbackStore = false;
    if (error && isMissingCouponVisibilityColumnError(error.message)) {
      const retryRes = await supabaseAdmin
        .from('coupons')
        .insert(baseInsertPayload)
        .select()
        .single();
      created = retryRes.data;
      error = retryRes.error;
      usedFallbackStore = !error && Boolean(created);
    }

    if (error || !created) {
      console.error('createCoupon error:', error);
      return { success: false, error: formatCouponMutationError(error?.message) };
    }

    if (usedFallbackStore || visibility === 'private') {
      await saveCouponVisibilityEntry(
        code,
        visibility === 'private'
          ? {
              visibility: 'private',
              assigned_user_id: assignedUserId,
              assigned_username: assignedUsername,
            }
          : null
      );
    }

    const hydratedCreated = {
      ...created,
      visibility,
      assigned_user_id: visibility === 'private' ? assignedUserId : null,
      assigned_username: visibility === 'private' ? assignedUsername : null,
    };

    await logAdminAction({
      actorId: auth.userId,
      action: 'create_coupon',
      entityType: 'coupon',
      entityId: hydratedCreated.id,
      afterState: {
        code: hydratedCreated.code,
        type: hydratedCreated.type,
        value: hydratedCreated.value,
        visibility,
        assigned_username: assignedUsername,
      },
    });

    revalidateCouponPaths();
    return { success: true, data: normalizeCouponRow(hydratedCreated) };
  } catch (err: any) {
    console.error('createCoupon unexpected error:', err);
    return { success: false, error: err?.message || 'Failed to create coupon' };
  }
}

export async function updateCoupon(id: string, updates: Partial<Coupon>): Promise<{ success: boolean; error?: string; data?: Coupon }> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }
    if (updates.code) {
      const code = updates.code.trim().toUpperCase();
      updates.code = code;

      // Check if code conflicts with another coupon
      const { data: existing } = await supabaseAdmin
        .from('coupons')
        .select('id')
        .eq('code', code)
        .neq('id', id)
        .maybeSingle();

      if (existing) {
        return { success: false, error: `Coupon code "${code}" already exists` };
      }
    }

    const {
      min_order_amount,
      user_limit,
      valid_from,
      visibility: rawVisibility,
      assigned_user_id: rawAssignedUserId,
      assigned_username: rawAssignedUsername,
      id: _ignoredId,
      usage_count: _ignoredUsage,
      created_at: _ignoredCreated,
      ...restUpdates
    } = updates as any;

    if (restUpdates.type && !['percentage', 'fixed', 'free_shipping'].includes(restUpdates.type)) {
      return { success: false, error: 'Invalid coupon type' };
    }
    if (restUpdates.value !== undefined) {
      const nv = Number(restUpdates.value);
      if (!Number.isFinite(nv) || nv < 0 || (restUpdates.type === 'percentage' && nv > 100)) {
        return { success: false, error: 'Invalid coupon value' };
      }
      restUpdates.value = nv;
    }

    const { data: currentRawRow } = await supabaseAdmin
      .from('coupons')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    const registry = await getCouponVisibilityRegistry();
    const currentHydrated = currentRawRow
      ? hydrateCouponVisibility(currentRawRow as Record<string, any>, registry)
      : null;
    const previousCode = currentHydrated?.['code'] ? String(currentHydrated['code']) : null;

    let visibilityPatch: Record<string, any> = {};
    const touchesVisibility =
      rawVisibility !== undefined ||
      rawAssignedUserId !== undefined ||
      rawAssignedUsername !== undefined;

    if (touchesVisibility) {
      let effectiveVisibility: CouponVisibility;
      let existingAssignedId: string | null = null;
      let existingAssignedUsername: string | null = null;

      if (rawVisibility !== undefined) {
        effectiveVisibility = normalizeCouponVisibility(rawVisibility);
        existingAssignedId = currentHydrated?.['assigned_user_id'] ?? null;
        existingAssignedUsername = currentHydrated?.['assigned_username'] ?? null;
      } else {
        effectiveVisibility = normalizeCouponVisibility(currentHydrated?.['visibility']);
        existingAssignedId = currentHydrated?.['assigned_user_id'] ?? null;
        existingAssignedUsername = currentHydrated?.['assigned_username'] ?? null;
      }

      if (effectiveVisibility === 'private') {
        const resolved = await resolveAssignedCustomerForCoupon(
          rawAssignedUserId !== undefined ? rawAssignedUserId : existingAssignedId,
          rawAssignedUsername !== undefined ? rawAssignedUsername : existingAssignedUsername
        );
        if (!resolved.ok) {
          return { success: false, error: resolved.error };
        }
        visibilityPatch = {
          visibility: 'private',
          assigned_user_id: resolved.userId,
          assigned_username: resolved.username,
        };
      } else {
        visibilityPatch = {
          visibility: 'public',
          assigned_user_id: null,
          assigned_username: null,
        };
      }
    }

    const baseUpdates = {
      ...restUpdates,
      ...(min_order_amount !== undefined ? { min_order_amount: Math.max(0, Number(min_order_amount ?? 0)) } : {}),
      ...(user_limit !== undefined ? { user_limit: Math.max(1, Math.floor(Number(user_limit ?? 1))) } : {}),
      ...(valid_from !== undefined ? { valid_from: valid_from ?? new Date().toISOString() } : {}),
    };

    const sanitizedUpdates = {
      ...baseUpdates,
      ...visibilityPatch,
    };

    let { data: updated, error } = await supabaseAdmin
      .from('coupons')
      .update(sanitizedUpdates)
      .eq('id', id)
      .select()
      .single();

    let usedFallbackStore = false;
    if (error && isMissingCouponVisibilityColumnError(error.message)) {
      if (Object.keys(baseUpdates).length > 0) {
        const retryRes = await supabaseAdmin
          .from('coupons')
          .update(baseUpdates)
          .eq('id', id)
          .select()
          .single();
        updated = retryRes.data;
        error = retryRes.error;
      } else {
        updated = currentRawRow;
        error = currentRawRow ? null : ({ message: 'Coupon not found' } as any);
      }
      usedFallbackStore = !error && Boolean(updated);
    }

    if (error || !updated) {
      console.error('updateCoupon error:', error);
      return { success: false, error: formatCouponMutationError(error?.message) };
    }

    const finalVisibility = touchesVisibility
      ? normalizeCouponVisibility(visibilityPatch['visibility'])
      : normalizeCouponVisibility(updated.visibility ?? currentHydrated?.['visibility']);
    const finalAssignedUserId =
      finalVisibility === 'private'
        ? (touchesVisibility
            ? visibilityPatch['assigned_user_id']
            : updated.assigned_user_id ?? currentHydrated?.['assigned_user_id'] ?? null)
        : null;
    const finalAssignedUsername =
      finalVisibility === 'private'
        ? (touchesVisibility
            ? visibilityPatch['assigned_username']
            : updated.assigned_username ?? currentHydrated?.['assigned_username'] ?? null)
        : null;

    if (previousCode && previousCode.toUpperCase() !== String(updated.code).toUpperCase()) {
      await saveCouponVisibilityEntry(previousCode, null);
    }
    if (usedFallbackStore || touchesVisibility || finalVisibility === 'private') {
      await saveCouponVisibilityEntry(
        String(updated.code),
        finalVisibility === 'private'
          ? {
              visibility: 'private',
              assigned_user_id: finalAssignedUserId,
              assigned_username: finalAssignedUsername,
            }
          : null
      );
    }

    const hydratedUpdated = {
      ...updated,
      visibility: finalVisibility,
      assigned_user_id: finalAssignedUserId,
      assigned_username: finalAssignedUsername,
    };

    await logAdminAction({
      actorId: auth.userId,
      action: 'update_coupon',
      entityType: 'coupon',
      entityId: id,
      afterState: {
        code: hydratedUpdated.code,
        is_active: hydratedUpdated.is_active,
        visibility: hydratedUpdated.visibility,
        assigned_username: hydratedUpdated.assigned_username,
      },
    });

    revalidateCouponPaths();
    return { success: true, data: normalizeCouponRow(hydratedUpdated) };
  } catch (err: any) {
    console.error('updateCoupon unexpected error:', err);
    return { success: false, error: err?.message || 'Failed to update coupon' };
  }
}

export async function deleteCoupon(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }

    const { data: toDelete } = await supabaseAdmin
      .from('coupons')
      .select('code')
      .eq('id', id)
      .maybeSingle();

    const { error } = await supabaseAdmin
      .from('coupons')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('deleteCoupon error:', error);
      return { success: false, error: error.message };
    }

    if (toDelete?.code) {
      await saveCouponVisibilityEntry(toDelete.code, null);
    }

    await logAdminAction({
      actorId: auth.userId,
      action: 'delete_coupon',
      entityType: 'coupon',
      entityId: id,
    });

    revalidateCouponPaths();
    return { success: true };
  } catch (err: any) {
    console.error('deleteCoupon unexpected error:', err);
    return { success: false, error: err?.message || 'Failed to delete coupon' };
  }
}

export async function toggleCouponActive(id: string, is_active: boolean): Promise<{ success: boolean; error?: string }> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }

    const { error } = await supabaseAdmin
      .from('coupons')
      .update({ is_active })
      .eq('id', id);

    if (error) {
      console.error('toggleCouponActive error:', error);
      return { success: false, error: error.message };
    }

    await logAdminAction({
      actorId: auth.userId,
      action: 'toggle_coupon_active',
      entityType: 'coupon',
      entityId: id,
      afterState: { is_active },
    });

    revalidateCouponPaths();
    return { success: true };
  } catch (err: any) {
    console.error('toggleCouponActive unexpected error:', err);
    return { success: false, error: err?.message || 'Failed to toggle coupon status' };
  }
}

// Keep old functions for backward compat
export async function getDashboardStats() { return (await getDashboardData()).stats; }
export async function getRecentOrders(limit = 5) { return (await getDashboardData()).recentOrders.slice(0, limit); }
export async function getTopProducts(_limit = 5) { return []; }
export async function getLowStockProducts(_limit = 5) { return (await getDashboardData()).lowStockItems.slice(0, _limit); }
export async function getOrdersByStatus() { return (await getDashboardData()).ordersByStatus; }
