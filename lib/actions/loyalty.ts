'use server';

import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { OPS_ADMIN_ROLES, isAdminRole, logAdminAction, requireAdminRole } from '@/lib/supabase/admin-auth';
import { safeRevalidatePath } from '@/lib/utils/revalidate';
import { sanitizePostgrestSearchTerm } from '@/lib/validators/commerce';
import {
  applyLoyaltyPointsMatch,
  awardOrderPurchasePointsInternal,
  calculateTierFromPoints,
  extractOrderLoyaltyReward,
  getLoyaltyProgramConfig,
  getMatchingDbTypesForFilter,
  insertLoyaltyTransactionSafe,
  isLoyaltyTierConstraintError,
  normalizeDbTxType,
  reconcileLoyaltyProgramInternal,
  resolveLifetimeTierInternal,
  saveLoyaltyProgramConfig,
  settleMaturedPendingOrderLoyaltyPointsInternal,
  toDbCompatibleTier,
} from '@/lib/services/loyalty-engine';
import {
  LoyaltyTransaction,
  LoyaltyTier,
  LoyaltyEarningRule,
  LoyaltyRedemptionRule,
  LoyaltyProgramConfig,
  LoyaltyStats,
  CustomerLoyaltyProfile,
  LoyaltyListResult,
  LoyaltyMutationResult,
  LoyaltyTransactionType,
  ReconcileLoyaltyResult,
  LOYALTY_TIERS,
  LOYALTY_TRANSACTION_TYPES,
} from './loyalty-types';

// ============================================
// SERVER ACTIONS - LOYALTY
// ============================================

/**
 * Get loyalty statistics for admin dashboard
 */
export async function getLoyaltyStats(): Promise<LoyaltyStats> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      throw new Error(auth.error || 'Unauthorized');
    }
    const supabase = supabaseAdmin;

    try {
      await settleMaturedPendingOrderLoyaltyPointsInternal();
    } catch {
      // Non-fatal stats refresh
    }

    const config = await getLoyaltyProgramConfig();
    const liveTiers = config.tiers || LOYALTY_TIERS;

    // Load all profiles once so admin/staff accounts are cleanly excluded from member metrics
    const { data: allProfiles } = await supabase
      .from('profiles')
      .select('id, role, full_name, email, loyalty_tier, loyalty_points');

    const profileRows = Array.isArray(allProfiles) ? allProfiles : [];
    const profileById = new Map<string, { full_name: string | null; email: string | null; role: string | null; loyalty_tier: string | null; loyalty_points: number | null }>();
    const members: Array<{ id: string; loyalty_tier: string | null; loyalty_points: number | null }> = [];
    const memberIdSet = new Set<string>();

    for (const p of profileRows) {
      if (!p?.id) continue;
      const uid = String(p.id);
      profileById.set(uid, {
        full_name: p.full_name ?? null,
        email: p.email ?? null,
        role: p.role ?? null,
        loyalty_tier: p.loyalty_tier ?? null,
        loyalty_points: p.loyalty_points ?? null,
      });
      if (!isAdminRole(p.role)) {
        memberIdSet.add(uid);
        members.push({
          id: uid,
          loyalty_tier: p.loyalty_tier ?? null,
          loyalty_points: p.loyalty_points ?? null,
        });
      }
    }

    const totalMembers = members.length;

    // Active members in last 90 days (non-cancelled order OR loyalty activity, intersected with non-admin members)
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const [{ data: recentOrders }, { data: recentTxUsers }] = await Promise.all([
      supabase
        .from('orders')
        .select('user_id, status')
        .gte('created_at', ninetyDaysAgo)
        .not('user_id', 'is', null),
      supabase
        .from('loyalty_transactions')
        .select('user_id')
        .gte('created_at', ninetyDaysAgo),
    ]);

    const activeMemberIds = new Set<string>();
    for (const o of Array.isArray(recentOrders) ? recentOrders : []) {
      const uid = o?.user_id ? String(o.user_id) : '';
      const st = String((o as any)?.status || '').toLowerCase();
      if (uid && memberIdSet.has(uid) && st !== 'cancelled' && st !== 'returned' && st !== 'rto') {
        activeMemberIds.add(uid);
      }
    }
    for (const t of Array.isArray(recentTxUsers) ? recentTxUsers : []) {
      const uid = t?.user_id ? String(t.user_id) : '';
      if (uid && memberIdSet.has(uid)) {
        activeMemberIds.add(uid);
      }
    }
    const activeMembers = activeMemberIds.size;

    // Scan loyalty ledger cleanly
    const { data: transactions } = await supabase
      .from('loyalty_transactions')
      .select('id, user_id, points, type, description, order_id, expires_at, created_at')
      .order('created_at', { ascending: false })
      .limit(5000);

    const txRows = Array.isArray(transactions) ? transactions : [];
    let rawIssued = 0;
    let rawReversedEarned = 0;
    let rawRedeemed = 0;
    let rawRestoredRedeemed = 0;
    let pointsExpiringSoon = 0;
    const lifetimeEarnedByUser = new Map<string, number>();

    const nowMs = Date.now();
    const thirtyDaysMs = nowMs + 30 * 24 * 60 * 60 * 1000;

    for (const t of txRows) {
      const pts = Math.trunc(Number(t?.points || 0));
      const typeStr = String(t?.type || '');
      const descStr = String(t?.description || '');
      const uid = t?.user_id ? String(t.user_id) : '';

      if (pts > 0) {
        const isRestoredSpend = typeStr === 'adjust' && descStr.includes('Restored loyalty points');
        if (
          typeStr.startsWith('earn') ||
          typeStr === 'signup' ||
          typeStr === 'referral' ||
          typeStr === 'review' ||
          (typeStr === 'adjust' && !isRestoredSpend)
        ) {
          rawIssued += pts;
          if (uid) {
            lifetimeEarnedByUser.set(uid, (lifetimeEarnedByUser.get(uid) || 0) + pts);
          }
        } else if (isRestoredSpend) {
          rawRestoredRedeemed += pts;
        }

        if (t?.expires_at) {
          const expMs = new Date(t.expires_at).getTime();
          if (Number.isFinite(expMs) && expMs > nowMs && expMs <= thirtyDaysMs) {
            pointsExpiringSoon += pts;
          }
        }
      } else if (pts < 0) {
        const absPts = Math.abs(pts);
        const isReversedEarn = typeStr === 'adjust' && descStr.includes('Reversed earned points');
        if (typeStr.startsWith('redeem')) {
          rawRedeemed += absPts;
        } else if (isReversedEarn) {
          rawReversedEarned += absPts;
          if (uid) {
            lifetimeEarnedByUser.set(uid, Math.max(0, (lifetimeEarnedByUser.get(uid) || 0) - absPts));
          }
        }
      }
    }

    const totalPointsIssued = Math.max(0, rawIssued - rawReversedEarned);
    const totalPointsRedeemed = Math.max(0, rawRedeemed - rawRestoredRedeemed);

    // Tier Distribution computed dynamically against live thresholds & lifetime earned points
    const tierDistribution: Record<string, number> = {
      bronze: 0,
      silver: 0,
      gold: 0,
      platinum: 0,
    };
    for (const t of liveTiers) {
      if (!(t.name in tierDistribution)) {
        tierDistribution[t.name] = 0;
      }
    }

    let totalCurrentBalance = 0;
    for (const p of members) {
      const currentPts = Math.max(0, Math.floor(Number(p.loyalty_points ?? 0)));
      totalCurrentBalance += currentPts;
      const lifetimePts = Math.max(lifetimeEarnedByUser.get(p.id) || 0, currentPts);
      const tier = calculateTierFromPoints(lifetimePts, liveTiers);
      tierDistribution[tier] = (tierDistribution[tier] || 0) + 1;
    }

    const avgPointsPerMember = totalMembers > 0
      ? Math.round(totalCurrentBalance / totalMembers)
      : 0;

    // Hydrate top 10 recent transactions with profile info so Overview never renders "Unknown"
    const recentTransactions: LoyaltyTransaction[] = txRows.slice(0, 10).map((tx: any) => {
      const prof = tx?.user_id ? profileById.get(String(tx.user_id)) : undefined;
      return {
        ...tx,
        type: normalizeDbTxType(tx.type, tx.description),
        profiles: prof
          ? { full_name: prof.full_name, email: prof.email }
          : null,
      };
    });

    // Sum pending purchase points waiting on return/cancellation window
    let pendingOrderPoints = 0;
    try {
      const { data: openOrders } = await supabase
        .from('orders')
        .select('user_id, status, metadata')
        .not('status', 'in', '("cancelled","returned","rto")')
        .limit(500);
      for (const ord of openOrders || []) {
        const uid = (ord as any)?.user_id ? String((ord as any).user_id) : '';
        if (uid && !memberIdSet.has(uid)) continue;
        const reward = extractOrderLoyaltyReward((ord as any)?.metadata);
        if (reward?.status === 'pending') {
          pendingOrderPoints += reward.points;
        }
      }
    } catch {
      pendingOrderPoints = 0;
    }

    return {
      totalMembers,
      activeMembers,
      totalPointsIssued,
      totalPointsRedeemed,
      avgPointsPerMember,
      tierDistribution,
      pointsExpiringSoon,
      pendingOrderPoints,
      recentTransactions,
    };
  } catch (error) {
    console.error('Get loyalty stats error:', error);
    return {
      totalMembers: 0,
      activeMembers: 0,
      totalPointsIssued: 0,
      totalPointsRedeemed: 0,
      avgPointsPerMember: 0,
      tierDistribution: { bronze: 0, silver: 0, gold: 0, platinum: 0 },
      pointsExpiringSoon: 0,
      pendingOrderPoints: 0,
      recentTransactions: [],
    };
  }
}

/**
 * Get loyalty transactions with filters (including search and inclusive dateTo)
 */
export async function getLoyaltyTransactions(
  page = 1,
  limit = 20,
  filters?: {
    userId?: string;
    type?: LoyaltyTransactionType;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }
): Promise<LoyaltyListResult> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }
    const supabase = supabaseAdmin;

    const cleanSearch = filters?.search ? sanitizePostgrestSearchTerm(filters.search) : '';
    let matchedUserIds: string[] = [];
    if (cleanSearch) {
      const { data: matchedProfiles } = await supabase
        .from('profiles')
        .select('id')
        .or(`full_name.ilike.%${cleanSearch}%,email.ilike.%${cleanSearch}%`)
        .limit(100);
      matchedUserIds = (matchedProfiles || [])
        .map((p: any) => p?.id)
        .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);
    }

    let query = supabase
      .from('loyalty_transactions')
      .select('*, profiles!loyalty_transactions_user_id_fkey(full_name, email)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (filters?.userId) {
      query = query.eq('user_id', filters.userId);
    }
    if (filters?.type) {
      const dbTypes = getMatchingDbTypesForFilter(filters.type);
      if (dbTypes.length > 1 && typeof (query as any).in === 'function') {
        query = (query as any).in('type', dbTypes);
      } else {
        query = query.eq('type', filters.type);
      }
    }
    if (filters?.dateFrom) {
      query = query.gte('created_at', filters.dateFrom);
    }
    if (filters?.dateTo) {
      const dateToIso = /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)
        ? `${filters.dateTo}T23:59:59.999Z`
        : filters.dateTo;
      query = query.lte('created_at', dateToIso);
    }
    if (cleanSearch) {
      if (matchedUserIds.length > 0) {
        query = query.or(`description.ilike.%${cleanSearch}%,user_id.in.(${matchedUserIds.join(',')})`);
      } else {
        query = query.ilike('description', `%${cleanSearch}%`);
      }
    }

    const { data: transactions, error, count } = await query;

    if (error) {
      return { success: false, error: error.message };
    }

    const rows = Array.isArray(transactions) ? (transactions as LoyaltyTransaction[]) : [];
    const missingProfileUserIds = Array.from(
      new Set(
        rows
          .filter((tx) => tx?.user_id && !tx.profiles)
          .map((tx) => String(tx.user_id))
      )
    );

    if (missingProfileUserIds.length > 0) {
      const { data: fallbackProfiles } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .in('id', missingProfileUserIds);
      const fallbackMap = new Map<string, { full_name: string | null; email: string | null }>();
      for (const fp of fallbackProfiles || []) {
        if (fp?.id) {
          fallbackMap.set(String(fp.id), {
            full_name: fp.full_name ?? null,
            email: fp.email ?? null,
          });
        }
      }
      for (const tx of rows) {
        if (!tx.profiles && tx.user_id && fallbackMap.has(tx.user_id)) {
          tx.profiles = fallbackMap.get(tx.user_id) || null;
        }
      }
    }

    for (const tx of rows) {
      tx.type = normalizeDbTxType(tx.type, tx.description);
    }

    return {
      success: true,
      transactions: rows,
      total: count || 0,
    };
  } catch (error) {
    console.error('Get loyalty transactions error:', error);
    return { success: false, error: 'Failed to fetch transactions' };
  }
}

/**
 * Get customer loyalty profile
 */
export async function getCustomerLoyaltyProfile(userId: string): Promise<CustomerLoyaltyProfile | null> {
  try {
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return null;
    }

    if (user.id !== userId) {
      const auth = await requireAdminRole(OPS_ADMIN_ROLES);
      if (!auth.authorized) {
        return null;
      }
    }

    const reader = supabaseAdmin;
    // Get customer profile
    const { data: customer } = await reader
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (!customer) return null;

    // Get transactions
    const { data: transactions } = await supabase
      .from('loyalty_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    const currentPoints = customer.loyalty_points || 0;
    const tier = customer.loyalty_tier || 'bronze';

    // Calculate tier progress
    const fallbackTier = LOYALTY_TIERS[0] ?? { name: 'bronze', label: 'Bronze', minPoints: 0, maxPoints: 999, benefits: [], color: 'var(--color-bronze)', icon: '🥉' };
    const currentTier = LOYALTY_TIERS.find(t => t.name === tier) || fallbackTier;
    const nextTier = LOYALTY_TIERS.find(t => t.minPoints > currentTier.minPoints);

    let tierProgress = 0;
    let pointsToNextTier = 0;

    if (nextTier) {
      const tierRange = nextTier.minPoints - currentTier.minPoints;
      const pointsInTier = currentPoints - currentTier.minPoints;
      tierProgress = Math.min(100, Math.max(0, (pointsInTier / tierRange) * 100));
      pointsToNextTier = nextTier.minPoints - currentPoints;
    }

    // Calculate lifetime points
    let lifetimePointsEarned = 0;
    let lifetimePointsRedeemed = 0;

    if (transactions) {
      for (const t of transactions) {
        if (t.points > 0) {
          lifetimePointsEarned += t.points;
        } else {
          lifetimePointsRedeemed += Math.abs(t.points);
        }
      }
    }

    return {
      user: customer,
      currentPoints,
      tier,
      tierProgress,
      pointsToNextTier,
      nextTier: nextTier?.name || null,
      lifetimePointsEarned,
      lifetimePointsRedeemed,
      recentTransactions: transactions || [],
    };
  } catch (error) {
    console.error('Get customer loyalty profile error:', error);
    return null;
  }
}

/**
 * Add loyalty points (admin manual adjustment)
 */
export async function addLoyaltyPoints(
  userId: string,
  points: number,
  type: LoyaltyTransactionType,
  description: string,
  orderId?: string,
  expiresAt?: string
): Promise<LoyaltyMutationResult> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }

    const delta = Math.trunc(Number(points));
    if (!Number.isFinite(delta) || delta === 0) {
      return { success: false, error: 'Points must be a non-zero integer.' };
    }
    const cleanDescription = String(description || '').trim().slice(0, 250);
    if (!cleanDescription) {
      return { success: false, error: 'Description is required.' };
    }

    const supabase = supabaseAdmin;
    let appliedOldPoints = 0;
    let appliedNewPoints = 0;
    let appliedOldTier: string | null = null;
    let updatedOk = false;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: currentProfile, error: readErr } = await supabase
        .from('profiles')
        .select('id, loyalty_points, loyalty_tier')
        .eq('id', userId)
        .maybeSingle();

      if (readErr || !currentProfile) {
        return { success: false, error: readErr?.message || 'Customer profile not found' };
      }

      const rawPoints = currentProfile.loyalty_points;
      const currentPoints = Math.max(0, Math.floor(Number(rawPoints ?? 0)));

      if (delta < 0 && Math.abs(delta) > currentPoints) {
        return {
          success: false,
          error: `Cannot deduct ${Math.abs(delta).toLocaleString('en-IN')} points: customer only has ${currentPoints.toLocaleString('en-IN')} points.`,
        };
      }

      const newPoints = currentPoints + delta;
      const lifetimeTier = await resolveLifetimeTierInternal(userId, newPoints);

      const updateQuery = supabase
        .from('profiles')
        .update({
          loyalty_points: newPoints,
          loyalty_tier: lifetimeTier,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      let { data: updatedProfile, error: updateError } = await applyLoyaltyPointsMatch(
        updateQuery,
        rawPoints
      )
        .select('id')
        .maybeSingle();

      if (updateError && isLoyaltyTierConstraintError(updateError.message)) {
        const retryQuery = supabase
          .from('profiles')
          .update({
            loyalty_points: newPoints,
            loyalty_tier: toDbCompatibleTier(lifetimeTier),
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);
        const retryRes = await applyLoyaltyPointsMatch(retryQuery, rawPoints)
          .select('id')
          .maybeSingle();
        updatedProfile = retryRes.data;
        updateError = retryRes.error;
      }

      if (updateError) {
        return { success: false, error: updateError.message };
      }
      if (updatedProfile) {
        appliedOldPoints = currentPoints;
        appliedNewPoints = newPoints;
        appliedOldTier = currentProfile.loyalty_tier ?? 'bronze';
        updatedOk = true;
        break;
      }
    }

    if (!updatedOk) {
      return { success: false, error: 'Concurrent points update detected. Please retry.' };
    }

    const { error: txError } = await insertLoyaltyTransactionSafe({
      user_id: userId,
      points: delta,
      type,
      description: cleanDescription,
      order_id: orderId || null,
      expires_at: expiresAt || null,
    });

    if (txError) {
      // Compensating rollback so profile balance and transaction ledger stay 100% consistent
      const rollbackTier = appliedOldTier || 'bronze';
      const { error: rbErr } = await supabase
        .from('profiles')
        .update({
          loyalty_points: appliedOldPoints,
          loyalty_tier: rollbackTier,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);
      if (rbErr && isLoyaltyTierConstraintError(rbErr.message)) {
        await supabase
          .from('profiles')
          .update({
            loyalty_points: appliedOldPoints,
            loyalty_tier: toDbCompatibleTier(rollbackTier),
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);
      }
      return { success: false, error: txError.message };
    }

    await logAdminAction({
      actorId: auth.userId,
      action: delta >= 0 ? 'add_loyalty_points' : 'deduct_loyalty_points',
      entityType: 'profile',
      entityId: userId,
      afterState: { points: delta, type, description: cleanDescription, newPoints: appliedNewPoints },
    });

    safeRevalidatePath('/admin/customers/loyalty');
    safeRevalidatePath('/admin/customers');
    safeRevalidatePath('/account/loyalty');
    safeRevalidatePath('/account');

    return { success: true };
  } catch (error) {
    console.error('Add loyalty points error:', error);
    return { success: false, error: 'Failed to add points' };
  }
}

/**
 * Deduct loyalty points (admin manual adjustment)
 */
export async function deductLoyaltyPoints(
  userId: string,
  points: number,
  description: string,
  type: LoyaltyTransactionType = 'adjust'
): Promise<LoyaltyMutationResult> {
  const positivePoints = Math.abs(Math.trunc(Number(points)));
  if (!Number.isFinite(positivePoints) || positivePoints <= 0) {
    return { success: false, error: 'Points to deduct must be greater than zero.' };
  }
  return addLoyaltyPoints(userId, -positivePoints, type, description);
}

export async function getLoyaltyProgramConfigAction(): Promise<LoyaltyProgramConfig> {
  return getLoyaltyProgramConfig();
}

/**
 * Save admin-configured loyalty earning rules, redemption rules, and checkout point settings.
 */
export async function updateLoyaltyProgramRulesAction(
  payload: Partial<LoyaltyProgramConfig>
): Promise<{ success: boolean; config?: LoyaltyProgramConfig; error?: string }> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }

    const res = await saveLoyaltyProgramConfig(payload);
    if (!res.success) {
      return res;
    }

    await logAdminAction({
      actorId: auth.userId,
      action: 'update_loyalty_rules',
      entityType: 'loyalty_settings',
      entityId: 'loyalty_program_settings',
      afterState: res.config as unknown as Record<string, any>,
    });

    safeRevalidatePath('/admin/customers/loyalty');
    safeRevalidatePath('/account/loyalty');
    safeRevalidatePath('/account');
    safeRevalidatePath('/checkout');

    return res;
  } catch (error: any) {
    console.error('updateLoyaltyProgramRulesAction error:', error);
    return { success: false, error: error?.message || 'Failed to update loyalty rules' };
  }
}

export interface LoyaltyMemberOption {
  id: string;
  full_name: string | null;
  email: string;
  loyalty_points: number;
  loyalty_tier: string | null;
}

/**
 * Search registered members for admin manual loyalty point adjustment.
 */
export async function searchLoyaltyMembers(query = ''): Promise<LoyaltyMemberOption[]> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return [];
    }

    const cleanQ = sanitizePostgrestSearchTerm(query || '');
    let dbQuery = supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, loyalty_points, loyalty_tier')
      .order('updated_at', { ascending: false })
      .limit(25);

    if (cleanQ) {
      dbQuery = dbQuery.or(`full_name.ilike.%${cleanQ}%,email.ilike.%${cleanQ}%`);
    }

    const { data, error } = await dbQuery;
    if (error || !Array.isArray(data)) {
      return [];
    }

    return data.map((p: any) => ({
      id: String(p.id),
      full_name: p.full_name || null,
      email: String(p.email || ''),
      loyalty_points: Math.max(0, Math.floor(Number(p.loyalty_points ?? 0))),
      loyalty_tier: p.loyalty_tier || 'bronze',
    }));
  } catch {
    return [];
  }
}

/**
 * Get earning rules
 */
export async function getEarningRules(): Promise<LoyaltyEarningRule[]> {
  const cfg = await getLoyaltyProgramConfig();
  return cfg.earningRules;
}

/**
 * Get redemption rules
 */
export async function getRedemptionRules(): Promise<LoyaltyRedemptionRule[]> {
  const cfg = await getLoyaltyProgramConfig();
  return cfg.redemptionRules;
}

/**
 * Get all loyalty tiers (from live admin config with canonical fallback)
 */
export async function getLoyaltyTiers(): Promise<LoyaltyTier[]> {
  const cfg = await getLoyaltyProgramConfig();
  return cfg.tiers || LOYALTY_TIERS;
}

/**
 * Reconcile pending orders, mature return-window rewards, and stale customer tiers
 */
export async function reconcileLoyaltyProgramAction(): Promise<
  { success: boolean; error?: string } & ReconcileLoyaltyResult
> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return {
        success: false,
        error: auth.error || 'Unauthorized',
        backfilledOrders: 0,
        settledOrders: 0,
        creditedPoints: 0,
        voidedOrders: 0,
        syncedTiers: 0,
      };
    }

    const res = await reconcileLoyaltyProgramInternal();

    await logAdminAction({
      actorId: auth.userId,
      action: 'reconcile_loyalty_program',
      entityType: 'loyalty_settings',
      entityId: 'loyalty_program_settings',
      afterState: res as unknown as Record<string, any>,
    });

    safeRevalidatePath('/admin/customers/loyalty');
    safeRevalidatePath('/admin/customers');
    safeRevalidatePath('/account/loyalty');
    safeRevalidatePath('/account');

    return { success: true, ...res };
  } catch (error: any) {
    console.error('reconcileLoyaltyProgramAction error:', error);
    return {
      success: false,
      error: error?.message || 'Failed to reconcile loyalty program',
      backfilledOrders: 0,
      settledOrders: 0,
      creditedPoints: 0,
      voidedOrders: 0,
      syncedTiers: 0,
    };
  }
}

/**
 * Get transaction types
 */
export async function getTransactionTypes(): Promise<typeof LOYALTY_TRANSACTION_TYPES> {
  return LOYALTY_TRANSACTION_TYPES;
}

/**
 * Process order loyalty points (admin trigger or order completion hook)
 */
export async function processOrderLoyalty(orderId: string, userId: string, amount: number): Promise<LoyaltyMutationResult> {
  try {
    const auth = await requireAdminRole(OPS_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }
    const res = await awardOrderPurchasePointsInternal({
      orderId,
      userId,
      eligibleAmountInr: amount,
    });
    if (!res.success) {
      return { success: false, error: res.error || 'Failed to process loyalty points' };
    }
    return { success: true };
  } catch (error) {
    console.error('Process order loyalty error:', error);
    return { success: false, error: 'Failed to process loyalty points' };
  }
}

/**
 * Redeem loyalty points for reward
 */
export async function redeemLoyaltyPoints(
  userId: string,
  redemptionRuleId: string,
  orderId?: string
): Promise<LoyaltyMutationResult> {
  try {
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: 'Unauthorized' };
    }

    // Users can only redeem for themselves unless admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, loyalty_points')
      .eq('id', user.id)
      .single();

    if (!profile) {
      return { success: false, error: 'User not found' };
    }

    const targetUserId = profile.role === 'admin' && userId !== user.id ? userId : user.id;

    // Get the redemption rule
    const rules = await getRedemptionRules();
    const rule = rules.find(r => r.id === redemptionRuleId);

    if (!rule || !rule.isActive) {
      return { success: false, error: 'Invalid redemption rule' };
    }

    // Use supabaseAdmin with optimistic concurrency so direct customer RLS updates can never alter loyalty_points
    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('loyalty_points, loyalty_tier')
      .eq('id', targetUserId)
      .single();

    const rawPoints = targetProfile?.loyalty_points;
    const currentPoints = Math.max(0, Math.floor(Number(rawPoints ?? 0)));

    if (currentPoints < rule.pointsRequired) {
      return { success: false, error: 'Insufficient points' };
    }

    // Check tier eligibility
    if (rule.applicableTiers && rule.applicableTiers.length > 0) {
      if (!targetProfile || !rule.applicableTiers.includes(targetProfile.loyalty_tier || 'bronze')) {
        return { success: false, error: 'Your tier is not eligible for this reward' };
      }
    }

    // Atomically deduct points using optimistic concurrency (NULL-safe)
    const newPoints = Math.max(0, currentPoints - rule.pointsRequired);
    const lifetimeTier = await resolveLifetimeTierInternal(targetUserId, newPoints);

    const updateQuery = supabaseAdmin
      .from('profiles')
      .update({
        loyalty_points: newPoints,
        loyalty_tier: lifetimeTier,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetUserId);

    let { data: updatedProfile, error: updateError } = await applyLoyaltyPointsMatch(
      updateQuery,
      rawPoints
    )
      .select('id')
      .maybeSingle();

    if (updateError && isLoyaltyTierConstraintError(updateError.message)) {
      const retryQuery = supabaseAdmin
        .from('profiles')
        .update({
          loyalty_points: newPoints,
          loyalty_tier: toDbCompatibleTier(lifetimeTier),
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetUserId);
      const retryRes = await applyLoyaltyPointsMatch(retryQuery, rawPoints)
        .select('id')
        .maybeSingle();
      updatedProfile = retryRes.data;
      updateError = retryRes.error;
    }

    if (updateError || !updatedProfile) {
      return { success: false, error: updateError?.message || 'Points balance changed. Please try again.' };
    }

    // Create redemption transaction
    const { error: txError } = await insertLoyaltyTransactionSafe({
      user_id: targetUserId,
      points: -rule.pointsRequired,
      type: rule.rewardType === 'free_shipping' ? 'redeem_shipping' :
            rule.rewardType === 'gift' ? 'redeem_gift' : 'redeem_discount',
      description: `Redeemed: ${rule.name}`,
      order_id: orderId || null,
    });

    if (txError) {
      // Compensating rollback if transaction insert failed
      const rollbackTier = targetProfile?.loyalty_tier || 'bronze';
      const { error: rbErr } = await supabaseAdmin
        .from('profiles')
        .update({ loyalty_points: currentPoints, loyalty_tier: rollbackTier })
        .eq('id', targetUserId);
      if (rbErr && isLoyaltyTierConstraintError(rbErr.message)) {
        await supabaseAdmin
          .from('profiles')
          .update({ loyalty_points: currentPoints, loyalty_tier: toDbCompatibleTier(rollbackTier) })
          .eq('id', targetUserId);
      }
      return { success: false, error: txError.message };
    }

    safeRevalidatePath('/account/loyalty');
    safeRevalidatePath('/admin/customers/loyalty');

    return { success: true };
  } catch (error) {
    console.error('Redeem loyalty points error:', error);
    return { success: false, error: 'Failed to redeem points' };
  }
}