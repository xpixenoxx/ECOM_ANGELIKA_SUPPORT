/**
 * Server-Only Loyalty Engine (NO `'use server';` directive so internal helpers
 * are never exposed as public HTTP Server Actions).
 *
 * Canonical monetary rule: 1 Loyalty Point = ₹1.
 */

import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  DEFAULT_DIRECT_CHECKOUT_REDEMPTION,
  DEFAULT_EARNING_RULES,
  DEFAULT_REDEMPTION_RULES,
  LOYALTY_POINT_VALUE_INR,
  LOYALTY_TIERS,
  getUserReferralCode,
  type DirectCheckoutRedemptionConfig,
  type LoyaltyEarningRule,
  type LoyaltyProgramConfig,
  type LoyaltyRedemptionRule,
  type LoyaltyTransactionType,
  type OrderPendingLoyaltyReward,
  type PendingOrderLoyaltyItem,
} from '@/lib/actions/loyalty-types';
import type { Json } from '@/types/database';

export const LOYALTY_SETTINGS_BLOCK_KEY = 'loyalty_program_settings';
export const DEFAULT_RETURN_WINDOW_DAYS = 7;

export function extractOrderLoyaltyReward(metadata: unknown): OrderPendingLoyaltyReward | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return null;
  }
  const meta = metadata as Record<string, unknown>;
  const raw = meta['loyalty_points_reward'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const r = raw as Record<string, unknown>;
  const st = typeof r['status'] === 'string' ? r['status'].toLowerCase() : '';
  if (st !== 'pending' && st !== 'credited' && st !== 'voided') {
    return null;
  }
  return {
    status: st,
    points: Math.max(0, Math.floor(Number(r['points'] || 0))),
    eligible_amount_inr: Math.max(0, Number(r['eligible_amount_inr'] || 0)),
    return_window_days: Math.max(0, Math.floor(Number(r['return_window_days'] ?? DEFAULT_RETURN_WINDOW_DAYS))),
    unlocks_at: typeof r['unlocks_at'] === 'string' ? r['unlocks_at'] : null,
    created_at: typeof r['created_at'] === 'string' ? r['created_at'] : '',
    credited_at: typeof r['credited_at'] === 'string' ? r['credited_at'] : null,
    voided_at: typeof r['voided_at'] === 'string' ? r['voided_at'] : null,
    void_reason: typeof r['void_reason'] === 'string' ? r['void_reason'] : null,
  };
}

function parseMetaRecord(metadata: unknown): Record<string, unknown> {
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    return { ...(metadata as Record<string, unknown>) };
  }
  return {};
}

function computePurchasePointsFromRule(
  eligibleAmountInr: number,
  rule: LoyaltyEarningRule | undefined
): number {
  if (!rule || !rule.isActive || rule.pointsPerAmount <= 0 || rule.amount <= 0 || eligibleAmountInr <= 0) {
    return 0;
  }
  return Math.floor(
    (Number(eligibleAmountInr) / rule.amount) *
      rule.pointsPerAmount *
      (rule.multiplier > 0 ? rule.multiplier : 1)
  );
}

async function resolveOrderReturnWindowDaysInternal(orderId: string): Promise<number> {
  try {
    const itemsTable: any = supabaseAdmin.from('order_items');
    const prodsTable: any = supabaseAdmin.from('products');
    if (
      !itemsTable ||
      typeof itemsTable.select !== 'function' ||
      !prodsTable ||
      typeof prodsTable.select !== 'function'
    ) {
      return DEFAULT_RETURN_WINDOW_DAYS;
    }

    const { data: orderItems } = await itemsTable
      .select('product_id')
      .eq('order_id', orderId);

    const productIds = Array.from(
      new Set(
        (Array.isArray(orderItems) ? orderItems : [])
          .map((it: any) => it?.product_id)
          .filter(Boolean)
      )
    );

    if (productIds.length === 0) {
      return DEFAULT_RETURN_WINDOW_DAYS;
    }

    const { data: products } = await prodsTable
      .select('id, tags')
      .in('id', productIds);

    const windows: number[] = [];
    for (const p of Array.isArray(products) ? products : []) {
      const tags = Array.isArray(p?.tags) ? p.tags : [];
      const tag = tags.find((t: unknown) => typeof t === 'string' && t.startsWith('return-days:'));
      if (typeof tag === 'string') {
        const parsed = parseInt(tag.replace('return-days:', ''), 10);
        windows.push(Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_RETURN_WINDOW_DAYS);
      } else {
        windows.push(DEFAULT_RETURN_WINDOW_DAYS);
      }
    }

    return windows.length > 0 ? Math.max(...windows) : DEFAULT_RETURN_WINDOW_DAYS;
  } catch {
    return DEFAULT_RETURN_WINDOW_DAYS;
  }
}

function cloneDefaultConfig(): LoyaltyProgramConfig {
  return {
    pointValueInr: LOYALTY_POINT_VALUE_INR,
    earningRules: DEFAULT_EARNING_RULES.map((r) => ({ ...r })),
    redemptionRules: DEFAULT_REDEMPTION_RULES.map((r) => ({ ...r })),
    directCheckoutRedemption: { ...DEFAULT_DIRECT_CHECKOUT_REDEMPTION },
  };
}

function clampInt(val: unknown, fallback: number, min: number, max = 1_000_000): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function clampMultiplier(val: unknown, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(100, Math.round(num * 100) / 100);
}

function sanitizeEarningRules(rawList: unknown): LoyaltyEarningRule[] {
  const incoming = Array.isArray(rawList) ? rawList : [];
  const byId = new Map<string, Record<string, any>>();
  for (const entry of incoming) {
    if (entry && typeof entry === 'object' && typeof (entry as any)['id'] === 'string') {
      byId.set(String((entry as any)['id']), entry as Record<string, any>);
    }
  }

  return DEFAULT_EARNING_RULES.map((def) => {
    const raw = byId.get(def.id);
    if (!raw) return { ...def };
    return {
      ...def,
      name:
        typeof raw['name'] === 'string' && raw['name'].trim()
          ? raw['name'].trim().slice(0, 80)
          : def.name,
      description:
        typeof raw['description'] === 'string' && raw['description'].trim()
          ? raw['description'].trim().slice(0, 240)
          : def.description,
      pointsPerAmount: clampInt(raw['pointsPerAmount'], def.pointsPerAmount, 0, 100_000),
      amount: clampInt(raw['amount'], def.amount, 1, 1_000_000),
      multiplier: clampMultiplier(raw['multiplier'], def.multiplier),
      isActive: typeof raw['isActive'] === 'boolean' ? raw['isActive'] : def.isActive,
    };
  });
}

function sanitizeRedemptionRules(rawList: unknown): LoyaltyRedemptionRule[] {
  const incoming = Array.isArray(rawList) ? rawList : [];
  if (incoming.length === 0) {
    return DEFAULT_REDEMPTION_RULES.map((r) => ({ ...r }));
  }

  const byId = new Map<string, Record<string, any>>();
  for (const entry of incoming) {
    if (entry && typeof entry === 'object' && typeof (entry as any)['id'] === 'string') {
      byId.set(String((entry as any)['id']), entry as Record<string, any>);
    }
  }

  const result = DEFAULT_REDEMPTION_RULES.map((def) => {
    const raw = byId.get(def.id);
    if (!raw) return { ...def };
    return {
      ...def,
      name:
        typeof raw['name'] === 'string' && raw['name'].trim()
          ? raw['name'].trim().slice(0, 80)
          : def.name,
      description:
        typeof raw['description'] === 'string' && raw['description'].trim()
          ? raw['description'].trim().slice(0, 240)
          : def.description,
      pointsRequired: clampInt(raw['pointsRequired'], def.pointsRequired, 1, 1_000_000),
      rewardValue: clampInt(raw['rewardValue'], def.rewardValue, 0, 100_000),
      minOrderAmount: clampInt(raw['minOrderAmount'], def.minOrderAmount ?? 0, 0, 1_000_000),
      isActive: typeof raw['isActive'] === 'boolean' ? raw['isActive'] : def.isActive,
    };
  });

  // Preserve any custom rules already stored alongside the built-ins
  const defaultIds = new Set(DEFAULT_REDEMPTION_RULES.map((r) => r.id));
  for (const entry of incoming) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, any>;
    const id = typeof raw['id'] === 'string' ? raw['id'].trim() : '';
    if (!id || defaultIds.has(id)) continue;
    result.push({
      id,
      name: typeof raw['name'] === 'string' && raw['name'].trim() ? raw['name'].trim().slice(0, 80) : id,
      description: typeof raw['description'] === 'string' ? raw['description'].trim().slice(0, 240) : '',
      pointsRequired: clampInt(raw['pointsRequired'], 100, 1, 1_000_000),
      rewardType:
        raw['rewardType'] === 'discount_percent' ||
        raw['rewardType'] === 'free_shipping' ||
        raw['rewardType'] === 'gift' ||
        raw['rewardType'] === 'coupon'
          ? raw['rewardType']
          : 'discount_fixed',
      rewardValue: clampInt(raw['rewardValue'], 0, 0, 100_000),
      minOrderAmount: clampInt(raw['minOrderAmount'], 0, 0, 1_000_000),
      validFrom: typeof raw['validFrom'] === 'string' ? raw['validFrom'] : '',
      validUntil: typeof raw['validUntil'] === 'string' ? raw['validUntil'] : null,
      isActive: typeof raw['isActive'] === 'boolean' ? raw['isActive'] : true,
    });
  }

  return result;
}

function sanitizeDirectCheckoutConfig(raw: unknown): DirectCheckoutRedemptionConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_DIRECT_CHECKOUT_REDEMPTION };
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled:
      typeof obj['enabled'] === 'boolean'
        ? obj['enabled']
        : DEFAULT_DIRECT_CHECKOUT_REDEMPTION.enabled,
    minPointsToRedeem: clampInt(
      obj['minPointsToRedeem'],
      DEFAULT_DIRECT_CHECKOUT_REDEMPTION.minPointsToRedeem,
      1,
      100_000
    ),
    maxOrderPercent: clampInt(
      obj['maxOrderPercent'],
      DEFAULT_DIRECT_CHECKOUT_REDEMPTION.maxOrderPercent,
      1,
      100
    ),
  };
}

export function calculateTierFromPoints(points: number): string {
  const safe = Math.max(0, Math.floor(Number(points) || 0));
  for (let i = LOYALTY_TIERS.length - 1; i >= 0; i--) {
    const tier = LOYALTY_TIERS[i];
    if (tier && safe >= tier.minPoints) {
      return tier.name;
    }
  }
  return 'bronze';
}

export async function getLoyaltyProgramConfig(): Promise<LoyaltyProgramConfig> {
  const fallback = cloneDefaultConfig();
  try {
    const cbTable: any = supabaseAdmin.from('content_blocks');
    if (!cbTable || typeof cbTable.select !== 'function') {
      return fallback;
    }

    const { data, error } = await cbTable
      .select('content')
      .eq('key', LOYALTY_SETTINGS_BLOCK_KEY)
      .maybeSingle();

    if (error || !data?.content || typeof data.content !== 'object' || Array.isArray(data.content)) {
      return fallback;
    }

    const raw = data.content as Record<string, unknown>;
    return {
      pointValueInr: LOYALTY_POINT_VALUE_INR,
      earningRules: sanitizeEarningRules(raw['earningRules']),
      redemptionRules: sanitizeRedemptionRules(raw['redemptionRules']),
      directCheckoutRedemption: sanitizeDirectCheckoutConfig(raw['directCheckoutRedemption']),
    };
  } catch {
    return fallback;
  }
}

export async function saveLoyaltyProgramConfig(
  input: Partial<LoyaltyProgramConfig>
): Promise<{ success: boolean; config?: LoyaltyProgramConfig; error?: string }> {
  try {
    const current = await getLoyaltyProgramConfig();
    const nextConfig: LoyaltyProgramConfig = {
      pointValueInr: LOYALTY_POINT_VALUE_INR,
      earningRules:
        input.earningRules !== undefined
          ? sanitizeEarningRules(input.earningRules)
          : current.earningRules,
      redemptionRules:
        input.redemptionRules !== undefined
          ? sanitizeRedemptionRules(input.redemptionRules)
          : current.redemptionRules,
      directCheckoutRedemption:
        input.directCheckoutRedemption !== undefined
          ? sanitizeDirectCheckoutConfig(input.directCheckoutRedemption)
          : current.directCheckoutRedemption,
    };

    const cbTable: any = supabaseAdmin.from('content_blocks');
    const { data: existingBlock } = await cbTable
      .select('id')
      .eq('key', LOYALTY_SETTINGS_BLOCK_KEY)
      .maybeSingle();

    const nowIso = new Date().toISOString();
    if (existingBlock?.id) {
      const { error } = await cbTable
        .update({
          content: nextConfig as unknown as Json,
          is_active: true,
          updated_at: nowIso,
        })
        .eq('id', existingBlock.id);
      if (error) {
        return { success: false, error: error.message || 'Failed to update loyalty settings' };
      }
    } else {
      const { error } = await cbTable.insert({
        key: LOYALTY_SETTINGS_BLOCK_KEY,
        type: 'settings',
        title: 'Loyalty Program Rules & Settings',
        content: nextConfig as unknown as Json,
        is_active: true,
        updated_at: nowIso,
      });
      if (error) {
        return { success: false, error: error.message || 'Failed to save loyalty settings' };
      }
    }

    return { success: true, config: nextConfig };
  } catch (err: any) {
    console.error('saveLoyaltyProgramConfig error:', err);
    return { success: false, error: err?.message || 'Failed to save loyalty rules' };
  }
}

export async function resolveLifetimeTierInternal(
  userId: string,
  fallbackPoints: number
): Promise<string> {
  try {
    const txTable: any = supabaseAdmin.from('loyalty_transactions');
    if (txTable && typeof txTable.select === 'function') {
      const { data: rows } = await txTable
        .select('points')
        .eq('user_id', userId)
        .gt('points', 0);

      if (Array.isArray(rows) && rows.length > 0) {
        const lifetimeEarned = rows.reduce(
          (sum: number, row: any) => sum + Math.max(0, Number(row?.points || 0)),
          0
        );
        return calculateTierFromPoints(Math.max(lifetimeEarned, fallbackPoints));
      }
    }
  } catch {
    // Non-fatal in minimal test mocks
  }
  return calculateTierFromPoints(fallbackPoints);
}

export async function creditLoyaltyPointsInternal(params: {
  userId: string;
  points: number;
  type: LoyaltyTransactionType;
  description: string;
  orderId?: string;
  dedupMatch?: string;
}): Promise<{ success: boolean; pointsAwarded: number; newBalance?: number; error?: string }> {
  const pointsToCredit = Math.floor(Number(params.points) || 0);
  if (!params.userId || pointsToCredit <= 0) {
    return { success: true, pointsAwarded: 0 };
  }

  try {
    const txTable: any = supabaseAdmin.from('loyalty_transactions');

    // Idempotency checks before crediting
    if (txTable && typeof txTable.select === 'function') {
      if (params.orderId && params.type === 'earn_purchase') {
        const { data: existingOrderTx } = await txTable
          .select('id')
          .eq('order_id', params.orderId)
          .eq('type', 'earn_purchase')
          .maybeSingle();
        if (existingOrderTx?.id) {
          return { success: true, pointsAwarded: 0 };
        }
      }

      if (params.type === 'earn_signup') {
        const { data: existingSignupTx } = await txTable
          .select('id')
          .eq('user_id', params.userId)
          .eq('type', 'earn_signup')
          .maybeSingle();
        if (existingSignupTx?.id) {
          return { success: true, pointsAwarded: 0 };
        }
      }

      if (params.dedupMatch) {
        const { data: existingMatch } = await txTable
          .select('id, description')
          .eq('user_id', params.userId)
          .eq('type', params.type)
          .ilike('description', `%${params.dedupMatch}%`)
          .maybeSingle();
        if (existingMatch?.id) {
          return { success: true, pointsAwarded: 0 };
        }
      }
    }

    // Optimistic concurrency increment on profiles.loyalty_points
    const profTable: any = supabaseAdmin.from('profiles');
    if (!profTable || typeof profTable.select !== 'function') {
      return { success: true, pointsAwarded: 0 };
    }
    let updatedBalance: number | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: prof } = await profTable
        .select('id, loyalty_points, loyalty_tier')
        .eq('id', params.userId)
        .maybeSingle();

      if (!prof) {
        return { success: false, pointsAwarded: 0, error: 'Profile not found' };
      }

      const currentPoints = Math.max(0, Number(prof.loyalty_points ?? 0));
      const nextPoints = currentPoints + pointsToCredit;
      const lifetimeTier = await resolveLifetimeTierInternal(params.userId, nextPoints);

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('profiles')
        .update({
          loyalty_points: nextPoints,
          loyalty_tier: lifetimeTier,
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.userId)
        .eq('loyalty_points', currentPoints)
        .select('id, loyalty_points')
        .maybeSingle();

      if (!updErr && updated) {
        updatedBalance = nextPoints;
        break;
      }
    }

    if (updatedBalance === null) {
      return { success: false, pointsAwarded: 0, error: 'Could not update loyalty balance concurrently' };
    }

    const { error: txErr } = await supabaseAdmin.from('loyalty_transactions').insert({
      user_id: params.userId,
      points: pointsToCredit,
      type: params.type,
      description: params.description.slice(0, 250),
      order_id: params.orderId || null,
    });

    if (txErr) {
      console.error('[creditLoyaltyPointsInternal] ledger insert error:', txErr.message);
      return { success: false, pointsAwarded: 0, error: txErr.message };
    }

    return { success: true, pointsAwarded: pointsToCredit, newBalance: updatedBalance };
  } catch (err: any) {
    console.error('[creditLoyaltyPointsInternal] unexpected error:', err);
    return { success: false, pointsAwarded: 0, error: err?.message || 'Credit failed' };
  }
}

export async function awardOrderPurchasePointsInternal(params: {
  orderId: string;
  userId: string;
  eligibleAmountInr: number;
}): Promise<{ success: boolean; pointsAwarded: number; error?: string }> {
  try {
    if (!params.orderId || !params.userId || params.eligibleAmountInr <= 0) {
      return { success: true, pointsAwarded: 0 };
    }

    const config = await getLoyaltyProgramConfig();
    const rule = config.earningRules.find((r) => r.id === 'purchase_base');
    if (!rule || !rule.isActive || rule.pointsPerAmount <= 0 || rule.amount <= 0) {
      return { success: true, pointsAwarded: 0 };
    }

    const rawPoints =
      (Number(params.eligibleAmountInr) / rule.amount) *
      rule.pointsPerAmount *
      (rule.multiplier > 0 ? rule.multiplier : 1);
    const points = Math.floor(rawPoints);

    if (points <= 0) {
      return { success: true, pointsAwarded: 0 };
    }

    return creditLoyaltyPointsInternal({
      userId: params.userId,
      points,
      type: 'earn_purchase',
      description: `Earned ${points} pts from order ${params.orderId.slice(-8).toUpperCase()}`,
      orderId: params.orderId,
    });
  } catch (err: any) {
    console.warn('[awardOrderPurchasePointsInternal] warning:', err?.message || err);
    return { success: false, pointsAwarded: 0, error: err?.message };
  }
}

export async function awardSignupAndReferralPointsInternal(params: {
  newUserId: string;
  newUserEmail: string;
  referralCode?: string | null;
}): Promise<{
  signupPointsAwarded: number;
  referralPointsAwarded: number;
  referrerUserId?: string;
}> {
  let signupPointsAwarded = 0;
  let referralPointsAwarded = 0;
  let referrerUserId: string | undefined;

  try {
    if (!params.newUserId) {
      return { signupPointsAwarded: 0, referralPointsAwarded: 0 };
    }

    const config = await getLoyaltyProgramConfig();
    const signupRule = config.earningRules.find((r) => r.id === 'signup_bonus');
    if (signupRule && signupRule.isActive && signupRule.pointsPerAmount > 0) {
      const signupRes = await creditLoyaltyPointsInternal({
        userId: params.newUserId,
        points: Math.floor(signupRule.pointsPerAmount * (signupRule.multiplier > 0 ? signupRule.multiplier : 1)),
        type: 'earn_signup',
        description: 'Welcome signup bonus',
      });
      signupPointsAwarded = signupRes.pointsAwarded;
    }

    const cleanCode = (params.referralCode || '').trim().toUpperCase();
    const referralRule = config.earningRules.find((r) => r.id === 'referral_bonus');
    if (cleanCode && referralRule && referralRule.isActive && referralRule.pointsPerAmount > 0) {
      const { data: candidates } = await supabaseAdmin
        .from('profiles')
        .select('id, email')
        .neq('id', params.newUserId)
        .limit(500);

      const cleanNewEmail = (params.newUserEmail || '').trim().toLowerCase();
      const matchedReferrer = (candidates || []).find((p: any) => {
        if (!p?.id) return false;
        if (cleanNewEmail && String(p.email || '').trim().toLowerCase() === cleanNewEmail) {
          return false;
        }
        return getUserReferralCode(String(p.id)) === cleanCode;
      });

      if (matchedReferrer?.id) {
        referrerUserId = String(matchedReferrer.id);
        const refPts = Math.floor(
          referralRule.pointsPerAmount * (referralRule.multiplier > 0 ? referralRule.multiplier : 1)
        );
        const refRes = await creditLoyaltyPointsInternal({
          userId: referrerUserId,
          points: refPts,
          type: 'earn_referral',
          description: `Referral bonus for inviting user ${params.newUserId}`,
          dedupMatch: params.newUserId,
        });
        referralPointsAwarded = refRes.pointsAwarded;
      }
    }
  } catch (err) {
    console.warn('[awardSignupAndReferralPointsInternal] non-fatal warning:', err);
  }

  return { signupPointsAwarded, referralPointsAwarded, referrerUserId };
}

export async function awardReviewPointsInternal(params: {
  userId: string;
  orderId: string;
  orderItemId: string;
  productName?: string;
}): Promise<{ success: boolean; pointsAwarded: number }> {
  try {
    if (!params.userId || !params.orderItemId) {
      return { success: true, pointsAwarded: 0 };
    }
    const config = await getLoyaltyProgramConfig();
    const rule = config.earningRules.find((r) => r.id === 'review_bonus');
    if (!rule || !rule.isActive || rule.pointsPerAmount <= 0) {
      return { success: true, pointsAwarded: 0 };
    }

    const points = Math.floor(rule.pointsPerAmount * (rule.multiplier > 0 ? rule.multiplier : 1));
    const res = await creditLoyaltyPointsInternal({
      userId: params.userId,
      points,
      type: 'earn_review',
      description: `Review bonus for ${params.productName ? params.productName.slice(0, 60) : 'order'} [item:${params.orderItemId}]`,
      orderId: params.orderId,
      dedupMatch: `[item:${params.orderItemId}]`,
    });
    return { success: res.success, pointsAwarded: res.pointsAwarded };
  } catch {
    return { success: false, pointsAwarded: 0 };
  }
}

export async function reserveLoyaltyPointsForOrderInternal(params: {
  userId: string;
  orderId: string;
  orderNumber: string;
  requestedPoints: number;
  maxRedeemableInr: number;
  paymentMethod: 'razorpay' | 'cod';
}): Promise<{
  success: boolean;
  pointsRedeemed: number;
  discountInr: number;
  error?: string;
}> {
  const requested = Math.floor(Number(params.requestedPoints) || 0);
  if (requested <= 0) {
    return { success: true, pointsRedeemed: 0, discountInr: 0 };
  }

  try {
    const config = await getLoyaltyProgramConfig();
    const checkoutCfg = config.directCheckoutRedemption;
    if (!checkoutCfg.enabled) {
      return {
        success: false,
        pointsRedeemed: 0,
        discountInr: 0,
        error: 'Redeeming loyalty points directly at checkout is currently disabled.',
      };
    }

    const percentCap = Math.floor(
      (Math.max(0, params.maxRedeemableInr) * checkoutCfg.maxOrderPercent) / 100
    );
    const gatewayCap =
      params.paymentMethod === 'razorpay'
        ? Math.max(0, Math.floor(params.maxRedeemableInr) - 1)
        : Math.max(0, Math.floor(params.maxRedeemableInr));

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: profile, error: profErr } = await supabaseAdmin
        .from('profiles')
        .select('id, loyalty_points, loyalty_tier')
        .eq('id', params.userId)
        .maybeSingle();

      if (profErr || !profile) {
        return {
          success: false,
          pointsRedeemed: 0,
          discountInr: 0,
          error: 'Could not verify your loyalty points balance.',
        };
      }

      const availableBalance = Math.max(0, Math.floor(Number(profile.loyalty_points ?? 0)));
      if (availableBalance <= 0) {
        return {
          success: false,
          pointsRedeemed: 0,
          discountInr: 0,
          error: 'You do not have enough loyalty points to redeem on this order.',
        };
      }

      const maxAllowed = Math.min(availableBalance, percentCap, gatewayCap);
      const pointsToRedeem = Math.min(requested, maxAllowed);

      if (pointsToRedeem < checkoutCfg.minPointsToRedeem) {
        return {
          success: false,
          pointsRedeemed: 0,
          discountInr: 0,
          error: `Minimum ${checkoutCfg.minPointsToRedeem} loyalty points required to redeem on this order.`,
        };
      }

      const nextPoints = availableBalance - pointsToRedeem;
      const { data: updated, error: updErr } = await supabaseAdmin
        .from('profiles')
        .update({
          loyalty_points: nextPoints,
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.userId)
        .eq('loyalty_points', availableBalance)
        .select('id')
        .maybeSingle();

      if (!updErr && updated) {
        const discountInr = pointsToRedeem * LOYALTY_POINT_VALUE_INR;
        const { error: txErr } = await supabaseAdmin.from('loyalty_transactions').insert({
          user_id: params.userId,
          points: -pointsToRedeem,
          type: 'redeem_discount',
          description: `Redeemed ${pointsToRedeem} pts (₹${discountInr}) on order ${params.orderNumber}`,
          order_id: params.orderId,
        });

        if (txErr) {
          await supabaseAdmin
            .from('profiles')
            .update({ loyalty_points: availableBalance, updated_at: new Date().toISOString() })
            .eq('id', params.userId);
          return {
            success: false,
            pointsRedeemed: 0,
            discountInr: 0,
            error: txErr.message || 'Failed to record loyalty point redemption.',
          };
        }

        return {
          success: true,
          pointsRedeemed: pointsToRedeem,
          discountInr,
        };
      }
    }

    return {
      success: false,
      pointsRedeemed: 0,
      discountInr: 0,
      error: 'Loyalty balance changed concurrently. Please try again.',
    };
  } catch (err: any) {
    console.error('[reserveLoyaltyPointsForOrderInternal] error:', err);
    return {
      success: false,
      pointsRedeemed: 0,
      discountInr: 0,
      error: err?.message || 'Failed to reserve loyalty points.',
    };
  }
}

export async function refundLoyaltyPointsForOrderInternal(params: {
  orderId: string;
  reason?: string;
}): Promise<{ restoredPoints: number; reversedEarnedPoints: number }> {
  let restoredPoints = 0;
  let reversedEarnedPoints = 0;

  try {
    if (!params.orderId) return { restoredPoints: 0, reversedEarnedPoints: 0 };

    // 0. Always void any pending purchase reward on cancelled/rolled-back order
    await voidPendingOrderLoyaltyPointsInternal({
      orderId: params.orderId,
      reason: params.reason || 'Order cancelled',
    });

    const txTable: any = supabaseAdmin.from('loyalty_transactions');
    if (!txTable || typeof txTable.select !== 'function') {
      return { restoredPoints: 0, reversedEarnedPoints: 0 };
    }

    const { data: orderTxs } = await txTable
      .select('id, user_id, points, type, description')
      .eq('order_id', params.orderId);

    const rows = Array.isArray(orderTxs) ? orderTxs : [];
    if (rows.length === 0) {
      return { restoredPoints: 0, reversedEarnedPoints: 0 };
    }

    // 1. Restore spent points if redeemed on this order and not yet restored
    const spentTx = rows.find((r: any) => r.type === 'redeem_discount' && Number(r.points) < 0);
    const alreadyRestored = rows.some(
      (r: any) =>
        r.type === 'adjust' &&
        Number(r.points) > 0 &&
        String(r.description || '').includes('Restored loyalty points')
    );

    if (spentTx && !alreadyRestored) {
      const ptsToRestore = Math.abs(Math.floor(Number(spentTx.points)));
      const creditRes = await creditLoyaltyPointsInternal({
        userId: spentTx.user_id,
        points: ptsToRestore,
        type: 'adjust',
        description: `Restored loyalty points for order ${params.orderId.slice(-8).toUpperCase()}${params.reason ? ` (${params.reason.slice(0, 60)})` : ''}`,
        orderId: params.orderId,
      });
      restoredPoints = creditRes.pointsAwarded;
    }

    // 2. Reverse earned purchase points if credited and not yet reversed
    const earnTx = rows.find((r: any) => r.type === 'earn_purchase' && Number(r.points) > 0);
    const alreadyReversed = rows.some(
      (r: any) =>
        r.type === 'adjust' &&
        Number(r.points) < 0 &&
        String(r.description || '').includes('Reversed earned points')
    );

    if (earnTx && !alreadyReversed) {
      const ptsToDeduct = Math.floor(Number(earnTx.points));
      const { data: prof } = await supabaseAdmin
        .from('profiles')
        .select('id, loyalty_points')
        .eq('id', earnTx.user_id)
        .maybeSingle();

      if (prof && ptsToDeduct > 0) {
        const currentBal = Math.max(0, Number(prof.loyalty_points ?? 0));
        const deducted = Math.min(currentBal, ptsToDeduct);
        const nextBal = currentBal - deducted;

        const { error: updErr } = await supabaseAdmin
          .from('profiles')
          .update({
            loyalty_points: nextBal,
            updated_at: new Date().toISOString(),
          })
          .eq('id', earnTx.user_id);

        if (!updErr && deducted > 0) {
          await supabaseAdmin.from('loyalty_transactions').insert({
            user_id: earnTx.user_id,
            points: -deducted,
            type: 'adjust',
            description: `Reversed earned points for cancelled order ${params.orderId.slice(-8).toUpperCase()}`,
            order_id: params.orderId,
          });
          reversedEarnedPoints = deducted;
        }
      }
    }
  } catch (err) {
    console.warn('[refundLoyaltyPointsForOrderInternal] warning:', err);
  }

  return { restoredPoints, reversedEarnedPoints };
}

/**
 * Records purchase loyalty points in `pending` state inside `orders.metadata.loyalty_points_reward`.
 * Customer's spendable balance is NOT incremented until the order is delivered AND the
 * return/cancellation window expires without cancellation or return refund.
 */
export async function recordPendingOrderLoyaltyPointsInternal(params: {
  orderId: string;
  userId: string;
  eligibleAmountInr: number;
  deliveredAt?: string | null;
  returnWindowDays?: number;
}): Promise<{ success: boolean; pendingPoints: number; reward?: OrderPendingLoyaltyReward }> {
  try {
    if (!params.orderId || !params.userId || params.eligibleAmountInr <= 0) {
      return { success: true, pendingPoints: 0 };
    }

    const ordersTable: any = supabaseAdmin.from('orders');
    if (!ordersTable || typeof ordersTable.select !== 'function') {
      return { success: true, pendingPoints: 0 };
    }

    const { data: orderRow } = await ordersTable
      .select('id, status, delivered_at, metadata')
      .eq('id', params.orderId)
      .maybeSingle();

    if (!orderRow || orderRow.status === 'cancelled' || orderRow.status === 'returned' || orderRow.status === 'rto') {
      return { success: true, pendingPoints: 0 };
    }

    const existing = extractOrderLoyaltyReward(orderRow.metadata);
    if (existing && (existing.status === 'credited' || existing.status === 'voided')) {
      return { success: true, pendingPoints: 0, reward: existing };
    }

    const config = await getLoyaltyProgramConfig();
    const rule = config.earningRules.find((r) => r.id === 'purchase_base');
    const points = existing?.points ?? computePurchasePointsFromRule(params.eligibleAmountInr, rule);
    if (points <= 0) {
      return { success: true, pendingPoints: 0 };
    }

    const windowDays =
      params.returnWindowDays ??
      existing?.return_window_days ??
      (await resolveOrderReturnWindowDaysInternal(params.orderId));

    const effectiveDeliveredAt = params.deliveredAt ?? orderRow.delivered_at ?? null;
    const unlocksAt = effectiveDeliveredAt
      ? new Date(new Date(effectiveDeliveredAt).getTime() + windowDays * 86_400_000).toISOString()
      : existing?.unlocks_at ?? null;

    const nowIso = new Date().toISOString();
    const reward: OrderPendingLoyaltyReward = {
      status: 'pending',
      points,
      eligible_amount_inr: Math.max(0, Number(params.eligibleAmountInr)),
      return_window_days: windowDays,
      unlocks_at: unlocksAt,
      created_at: existing?.created_at || nowIso,
      credited_at: null,
      voided_at: null,
      void_reason: null,
    };

    const nextMeta = parseMetaRecord(orderRow.metadata);
    nextMeta['loyalty_points_reward'] = reward;

    await ordersTable
      .update({
        metadata: nextMeta as unknown as Json,
        updated_at: nowIso,
      })
      .eq('id', params.orderId);

    return { success: true, pendingPoints: points, reward };
  } catch (err) {
    console.warn('[recordPendingOrderLoyaltyPointsInternal] warning:', err);
    return { success: false, pendingPoints: 0 };
  }
}

/**
 * Starts the return-window countdown on delivery (`unlocks_at = delivered_at + return_window_days`).
 * If return window is 0 days (final sale), immediately triggers settlement.
 */
export async function scheduleOrderLoyaltyUnlockOnDeliveryInternal(params: {
  orderId: string;
  deliveredAt?: string;
}): Promise<{ success: boolean; unlocksAt?: string | null }> {
  try {
    if (!params.orderId) return { success: true, unlocksAt: null };
    const ordersTable: any = supabaseAdmin.from('orders');
    if (!ordersTable || typeof ordersTable.select !== 'function') {
      return { success: true, unlocksAt: null };
    }

    const { data: orderRow } = await ordersTable
      .select('id, user_id, total_amount, status, delivered_at, metadata')
      .eq('id', params.orderId)
      .maybeSingle();

    if (!orderRow || !orderRow.user_id || orderRow.status === 'cancelled' || orderRow.status === 'returned' || orderRow.status === 'rto') {
      return { success: true, unlocksAt: null };
    }

    const existing = extractOrderLoyaltyReward(orderRow.metadata);
    if (existing && (existing.status === 'credited' || existing.status === 'voided')) {
      return { success: true, unlocksAt: existing.unlocks_at };
    }

    const deliveredIso = params.deliveredAt || orderRow.delivered_at || new Date().toISOString();
    const res = await recordPendingOrderLoyaltyPointsInternal({
      orderId: orderRow.id,
      userId: orderRow.user_id,
      eligibleAmountInr: existing?.eligible_amount_inr || Number(orderRow.total_amount || 0),
      deliveredAt: deliveredIso,
      returnWindowDays: existing?.return_window_days,
    });

    if (res.reward && res.reward.return_window_days === 0) {
      await settleMaturedPendingOrderLoyaltyPointsInternal(orderRow.user_id);
    }

    return { success: true, unlocksAt: res.reward?.unlocks_at ?? null };
  } catch (err) {
    console.warn('[scheduleOrderLoyaltyUnlockOnDeliveryInternal] warning:', err);
    return { success: false, unlocksAt: null };
  }
}

export async function voidPendingOrderLoyaltyPointsInternal(params: {
  orderId: string;
  reason?: string;
}): Promise<{ voided: boolean }> {
  try {
    if (!params.orderId) return { voided: false };
    const ordersTable: any = supabaseAdmin.from('orders');
    if (!ordersTable || typeof ordersTable.select !== 'function') {
      return { voided: false };
    }

    const { data: orderRow } = await ordersTable
      .select('id, metadata')
      .eq('id', params.orderId)
      .maybeSingle();

    if (!orderRow) return { voided: false };
    const existing = extractOrderLoyaltyReward(orderRow.metadata);
    if (!existing || existing.status !== 'pending') {
      return { voided: false };
    }

    const nowIso = new Date().toISOString();
    const nextMeta = parseMetaRecord(orderRow.metadata);
    nextMeta['loyalty_points_reward'] = {
      ...existing,
      status: 'voided',
      voided_at: nowIso,
      void_reason: params.reason ? params.reason.slice(0, 200) : 'Order cancelled or returned',
    };

    await ordersTable
      .update({
        metadata: nextMeta as unknown as Json,
        updated_at: nowIso,
      })
      .eq('id', orderRow.id);

    return { voided: true };
  } catch {
    return { voided: false };
  }
}

/**
 * Releases pending purchase points into spendable balance ONLY for delivered orders
 * whose return/cancellation window has expired and which have no open or full-refund returns.
 */
export async function settleMaturedPendingOrderLoyaltyPointsInternal(
  userId?: string
): Promise<{ settledOrders: number; creditedPoints: number; voidedOrders: number }> {
  let settledOrders = 0;
  let creditedPoints = 0;
  let voidedOrders = 0;

  try {
    const ordersTable: any = supabaseAdmin.from('orders');
    if (!ordersTable || typeof ordersTable.select !== 'function') {
      return { settledOrders: 0, creditedPoints: 0, voidedOrders: 0 };
    }

    let query = ordersTable
      .select('id, order_number, user_id, status, total_amount, delivered_at, metadata')
      .eq('status', 'delivered');

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data: deliveredOrders, error } = await query;
    if (error || !Array.isArray(deliveredOrders)) {
      return { settledOrders: 0, creditedPoints: 0, voidedOrders: 0 };
    }

    const returnsTable: any = supabaseAdmin.from('returns');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    for (const order of deliveredOrders) {
      if (!order?.id || !order?.user_id) continue;
      const reward = extractOrderLoyaltyReward(order.metadata);
      if (!reward || reward.status !== 'pending' || reward.points <= 0) continue;

      const unlocksAtIso =
        reward.unlocks_at ||
        (order.delivered_at
          ? new Date(
              new Date(order.delivered_at).getTime() +
                (reward.return_window_days ?? DEFAULT_RETURN_WINDOW_DAYS) * 86_400_000
            ).toISOString()
          : null);

      if (!unlocksAtIso) continue;
      const unlockMs = new Date(unlocksAtIso).getTime();
      if (!Number.isFinite(unlockMs) || nowMs < unlockMs) {
        continue; // Still within return/cancellation period -> stays pending
      }

      // Inspect any returns tied to this order
      let orderReturns: any[] = [];
      if (returnsTable && typeof returnsTable.select === 'function') {
        const { data: retRows } = await returnsTable
          .select('id, status, refund_amount')
          .eq('order_id', order.id);
        if (Array.isArray(retRows)) {
          orderReturns = retRows;
        }
      }

      const hasOpenReturn = orderReturns.some((r: any) =>
        ['requested', 'approved', 'picked_up', 'received', 'inspected'].includes(
          String(r?.status || '').toLowerCase()
        )
      );
      if (hasOpenReturn) {
        continue; // Hold points as pending while return review/inspection is open
      }

      const refundedTotal = orderReturns
        .filter((r: any) => String(r?.status || '').toLowerCase() === 'refunded')
        .reduce((sum: number, r: any) => sum + Math.max(0, Number(r?.refund_amount || 0)), 0);

      const baseAmount = Math.max(
        1,
        Number(reward.eligible_amount_inr || order.total_amount || 0)
      );
      const keptAmount = Math.max(0, baseAmount - refundedTotal);
      const finalPoints =
        refundedTotal > 0
          ? keptAmount <= 0
            ? 0
            : Math.floor((reward.points * keptAmount) / baseAmount)
          : reward.points;

      const nextMeta = parseMetaRecord(order.metadata);

      if (finalPoints <= 0) {
        nextMeta['loyalty_points_reward'] = {
          ...reward,
          status: 'voided',
          voided_at: nowIso,
          void_reason: 'Order returned and refunded',
        };
        await ordersTable
          .update({
            metadata: nextMeta as unknown as Json,
            updated_at: nowIso,
          })
          .eq('id', order.id);
        voidedOrders += 1;
        continue;
      }

      const creditRes = await creditLoyaltyPointsInternal({
        userId: String(order.user_id),
        points: finalPoints,
        type: 'earn_purchase',
        orderId: String(order.id),
        description: `Earned ${finalPoints} pts from order ${order.order_number || String(order.id).slice(-8).toUpperCase()} (return window completed)`,
      });

      if (creditRes.success) {
        nextMeta['loyalty_points_reward'] = {
          ...reward,
          points: finalPoints,
          status: 'credited',
          credited_at: nowIso,
        };
        await ordersTable
          .update({
            metadata: nextMeta as unknown as Json,
            updated_at: nowIso,
          })
          .eq('id', order.id);
        settledOrders += 1;
        creditedPoints += creditRes.pointsAwarded;
      }
    }
  } catch (err) {
    console.warn('[settleMaturedPendingOrderLoyaltyPointsInternal] warning:', err);
  }

  return { settledOrders, creditedPoints, voidedOrders };
}

export async function getPendingOrderLoyaltyForUserInternal(userId: string): Promise<{
  pendingPoints: number;
  pendingRewards: PendingOrderLoyaltyItem[];
}> {
  try {
    if (!userId) return { pendingPoints: 0, pendingRewards: [] };
    const ordersTable: any = supabaseAdmin.from('orders');
    if (!ordersTable || typeof ordersTable.select !== 'function') {
      return { pendingPoints: 0, pendingRewards: [] };
    }

    const { data: userOrders, error } = await ordersTable
      .select('id, order_number, status, delivered_at, created_at, metadata')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !Array.isArray(userOrders)) {
      return { pendingPoints: 0, pendingRewards: [] };
    }

    let pendingPoints = 0;
    const pendingRewards: PendingOrderLoyaltyItem[] = [];

    for (const order of userOrders) {
      const st = String(order?.status || '').toLowerCase();
      if (st === 'cancelled' || st === 'returned' || st === 'rto') continue;

      const reward = extractOrderLoyaltyReward(order?.metadata);
      if (!reward || reward.status !== 'pending' || reward.points <= 0) continue;

      pendingPoints += reward.points;
      pendingRewards.push({
        orderId: String(order.id),
        orderNumber: String(order.order_number || String(order.id).slice(-8).toUpperCase()),
        orderStatus: String(order.status || 'pending'),
        points: reward.points,
        returnWindowDays: reward.return_window_days,
        unlocksAt: reward.unlocks_at,
        createdAt: String(order.created_at || reward.created_at || ''),
      });
    }

    return { pendingPoints, pendingRewards };
  } catch {
    return { pendingPoints: 0, pendingRewards: [] };
  }
}
