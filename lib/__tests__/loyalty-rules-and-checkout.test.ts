import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  profilesMap,
  contentBlocksMap,
  ordersMap,
  orderItemsList,
  productsMap,
  returnsList,
  transactionsList,
  mockRequireAdminRole,
} = vi.hoisted(() => ({
  profilesMap: new Map<string, any>(),
  contentBlocksMap: new Map<string, any>(),
  ordersMap: new Map<string, any>(),
  orderItemsList: [] as any[],
  productsMap: new Map<string, any>(),
  returnsList: [] as any[],
  transactionsList: [] as any[],
  mockRequireAdminRole: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: null } })) },
  })),
}));

vi.mock('@/lib/supabase/admin-auth', () => ({
  OPS_ADMIN_ROLES: ['super_admin', 'admin', 'ops_manager'],
  requireAdminRole: (...args: any[]) => mockRequireAdminRole(...args),
  logAdminAction: vi.fn(async () => {}),
}));

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: vi.fn((table: string) => {
      if (table === 'content_blocks') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                const found = contentBlocksMap.get(filters['key']);
                return { data: found ?? null, error: null };
              }),
            };
            return chain;
          }),
          insert: vi.fn(async (row: any) => {
            const created = { id: `cb_${contentBlocksMap.size + 1}`, ...row };
            contentBlocksMap.set(row.key, created);
            return { error: null };
          }),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (_col: string, id: string) => {
              for (const [k, v] of contentBlocksMap.entries()) {
                if (v.id === id) {
                  contentBlocksMap.set(k, { ...v, ...patch });
                }
              }
              return { error: null };
            }),
          })),
        };
      }

      if (table === 'orders') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const filterRows = () =>
              Array.from(ordersMap.values()).filter((o) =>
                Object.entries(filters).every(([k, v]) => o[k] === v)
              );
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              order: vi.fn(() => chain),
              limit: vi.fn(() => chain),
              maybeSingle: vi.fn(async () => {
                const rows = filterRows();
                return { data: rows[0] ?? null, error: null };
              }),
              then: (resolve: any) => resolve({ data: filterRows(), error: null }),
            };
            return chain;
          }),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (_col: string, id: string) => {
              const existing = ordersMap.get(id);
              if (existing) ordersMap.set(id, { ...existing, ...patch });
              return { error: null };
            }),
          })),
        };
      }

      if (table === 'order_items') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              then: (resolve: any) =>
                resolve({
                  data: orderItemsList.filter((it) =>
                    Object.entries(filters).every(([k, v]) => it[k] === v)
                  ),
                  error: null,
                }),
            };
            return chain;
          }),
        };
      }

      if (table === 'products') {
        return {
          select: vi.fn(() => {
            let idsFilter: string[] | null = null;
            const chain: any = {
              in: vi.fn((_col: string, vals: string[]) => {
                idsFilter = vals;
                return chain;
              }),
              then: (resolve: any) => {
                const rows = Array.from(productsMap.values()).filter(
                  (p) => !idsFilter || idsFilter.includes(p.id)
                );
                return resolve({ data: rows, error: null });
              },
            };
            return chain;
          }),
        };
      }

      if (table === 'returns') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              then: (resolve: any) =>
                resolve({
                  data: returnsList.filter((r) =>
                    Object.entries(filters).every(([k, v]) => r[k] === v)
                  ),
                  error: null,
                }),
            };
            return chain;
          }),
        };
      }

      if (table === 'profiles') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const neqFilters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              neq: vi.fn((col: string, val: any) => {
                neqFilters[col] = val;
                return chain;
              }),
              limit: vi.fn(async () => {
                const rows = Array.from(profilesMap.values()).filter((p) =>
                  Object.entries(neqFilters).every(([k, v]) => p[k] !== v)
                );
                return { data: rows, error: null };
              }),
              maybeSingle: vi.fn(async () => {
                const found = Array.from(profilesMap.values()).find((p) =>
                  Object.entries(filters).every(([k, v]) => p[k] === v)
                );
                return { data: found ?? null, error: null };
              }),
              single: vi.fn(async () => {
                const found = Array.from(profilesMap.values()).find((p) =>
                  Object.entries(filters).every(([k, v]) => p[k] === v)
                );
                return { data: found ?? null, error: found ? null : { message: 'Not found' } };
              }),
            };
            return chain;
          }),
          update: vi.fn((patch: any) => {
            const filters: Record<string, any> = {};
            let returnedRows: any[] = [];
            const apply = () => {
              const found = Array.from(profilesMap.values()).find((p) =>
                Object.entries(filters).every(([k, v]) => p[k] === v)
              );
              if (found) {
                const updated = { ...found, ...patch };
                profilesMap.set(found.id, updated);
                returnedRows = [updated];
                return { error: null };
              }
              returnedRows = [];
              return { error: null };
            };
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              select: vi.fn(() => {
                apply();
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                if (returnedRows.length === 0 && Object.keys(filters).length > 0) {
                  apply();
                }
                return { data: returnedRows[0] ?? null, error: null };
              }),
              then: (resolve: any) => resolve(apply()),
            };
            return chain;
          }),
        };
      }

      if (table === 'loyalty_transactions') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const ilikeFilters: Array<{ col: string; needle: string }> = [];
            let gtZeroCol = '';

            const filterRows = () =>
              transactionsList.filter((tx) => {
                if (!Object.entries(filters).every(([k, v]) => tx[k] === v)) return false;
                if (gtZeroCol && !(Number(tx[gtZeroCol] || 0) > 0)) return false;
                for (const il of ilikeFilters) {
                  const rawNeedle = il.needle.replace(/^%|%$/g, '').toLowerCase();
                  if (!String(tx[il.col] || '').toLowerCase().includes(rawNeedle)) return false;
                }
                return true;
              });

            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              gt: vi.fn((col: string) => {
                gtZeroCol = col;
                return chain;
              }),
              ilike: vi.fn((col: string, needle: string) => {
                ilikeFilters.push({ col, needle });
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                const rows = filterRows();
                return { data: rows[0] ?? null, error: null };
              }),
              then: (resolve: any) => resolve({ data: filterRows(), error: null }),
            };
            return chain;
          }),
          insert: vi.fn(async (row: any) => {
            transactionsList.push({
              id: `ltx_${transactionsList.length + 1}`,
              created_at: new Date().toISOString(),
              ...row,
            });
            return { error: null };
          }),
        };
      }

      return {};
    }),
  },
}));

import { calculateOrderTotals } from '@/lib/pricing';
import { getUserReferralCode } from '@/lib/actions/loyalty-types';
import {
  getLoyaltyProgramConfigAction,
  updateLoyaltyProgramRulesAction,
} from '@/lib/actions/loyalty';
import {
  awardOrderPurchasePointsInternal,
  awardReviewPointsInternal,
  awardSignupAndReferralPointsInternal,
  extractOrderLoyaltyReward,
  getLoyaltyProgramConfig,
  getPendingOrderLoyaltyForUserInternal,
  recordPendingOrderLoyaltyPointsInternal,
  refundLoyaltyPointsForOrderInternal,
  reserveLoyaltyPointsForOrderInternal,
  scheduleOrderLoyaltyUnlockOnDeliveryInternal,
  settleMaturedPendingOrderLoyaltyPointsInternal,
} from '@/lib/services/loyalty-engine';

describe('Admin-Editable Loyalty Rules, Pending Return-Window Settlement & Direct Checkout (1 pt = ₹1)', () => {
  const REFERRER_ID = 'aaaa1111-2222-4333-8444-555566667777';
  const NEW_USER_ID = 'bbbb1111-2222-4333-8444-555566668888';

  beforeEach(() => {
    vi.clearAllMocks();
    profilesMap.clear();
    contentBlocksMap.clear();
    ordersMap.clear();
    orderItemsList.length = 0;
    productsMap.clear();
    returnsList.length = 0;
    transactionsList.length = 0;

    mockRequireAdminRole.mockResolvedValue({
      authorized: true,
      userId: 'admin-1',
      role: 'admin',
    });

    profilesMap.set(REFERRER_ID, {
      id: REFERRER_ID,
      email: 'vidhya@example.com',
      loyalty_points: 200,
      loyalty_tier: 'silver',
    });

    profilesMap.set(NEW_USER_ID, {
      id: NEW_USER_ID,
      email: 'ananya@example.com',
      loyalty_points: 0,
      loyalty_tier: 'bronze',
    });
  });

  it('persists admin-edited rules for signup, referrals, order spend, and checkout policy (1 pt = ₹1)', async () => {
    const current = await getLoyaltyProgramConfigAction();
    const updatedEarning = current.earningRules.map((r) => {
      if (r.id === 'purchase_base') return { ...r, pointsPerAmount: 5, amount: 100, multiplier: 1 };
      if (r.id === 'signup_bonus') return { ...r, pointsPerAmount: 150 };
      if (r.id === 'referral_bonus') return { ...r, pointsPerAmount: 300 };
      if (r.id === 'review_bonus') return { ...r, pointsPerAmount: 75 };
      return r;
    });

    const saveRes = await updateLoyaltyProgramRulesAction({
      earningRules: updatedEarning,
      directCheckoutRedemption: {
        enabled: true,
        minPointsToRedeem: 10,
        maxOrderPercent: 80,
      },
    });

    expect(saveRes.success).toBe(true);
    const loaded = await getLoyaltyProgramConfig();
    expect(loaded.pointValueInr).toBe(1);
    expect(loaded.earningRules.find((r) => r.id === 'purchase_base')?.pointsPerAmount).toBe(5);
    expect(loaded.earningRules.find((r) => r.id === 'signup_bonus')?.pointsPerAmount).toBe(150);
    expect(loaded.earningRules.find((r) => r.id === 'referral_bonus')?.pointsPerAmount).toBe(300);
    expect(loaded.directCheckoutRedemption.minPointsToRedeem).toBe(10);
    expect(loaded.directCheckoutRedemption.maxOrderPercent).toBe(80);
  });

  it('holds purchase points as PENDING after order/delivery and credits ONLY after the return period ends with no return/cancellation', async () => {
    const cfg = await getLoyaltyProgramConfigAction();
    await updateLoyaltyProgramRulesAction({
      earningRules: cfg.earningRules.map((r) =>
        r.id === 'purchase_base' ? { ...r, pointsPerAmount: 5, amount: 100, multiplier: 1 } : r
      ),
    });

    productsMap.set('prod-1', { id: 'prod-1', tags: ['return-days:7'] });
    orderItemsList.push({ order_id: 'ord-pending-1', product_id: 'prod-1' });
    ordersMap.set('ord-pending-1', {
      id: 'ord-pending-1',
      order_number: 'ORD-PND-1',
      user_id: NEW_USER_ID,
      status: 'confirmed',
      total_amount: 2400,
      delivered_at: null,
      created_at: new Date().toISOString(),
      metadata: {},
    });

    // 1. Order paid/confirmed -> recorded as PENDING, spendable balance stays 0!
    const pendingRes = await recordPendingOrderLoyaltyPointsInternal({
      orderId: 'ord-pending-1',
      userId: NEW_USER_ID,
      eligibleAmountInr: 2400,
    });
    expect(pendingRes.success).toBe(true);
    expect(pendingRes.pendingPoints).toBe(120);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(0);

    const pendingView = await getPendingOrderLoyaltyForUserInternal(NEW_USER_ID);
    expect(pendingView.pendingPoints).toBe(120);
    expect(pendingView.pendingRewards[0]?.unlocksAt).toBeNull();

    // 2. Order delivered TODAY -> return window ends 7 days from now -> still PENDING!
    const deliveredToday = new Date().toISOString();
    ordersMap.get('ord-pending-1').status = 'delivered';
    ordersMap.get('ord-pending-1').delivered_at = deliveredToday;
    await scheduleOrderLoyaltyUnlockOnDeliveryInternal({
      orderId: 'ord-pending-1',
      deliveredAt: deliveredToday,
    });

    const prematureSettle = await settleMaturedPendingOrderLoyaltyPointsInternal(NEW_USER_ID);
    expect(prematureSettle.settledOrders).toBe(0);
    expect(prematureSettle.creditedPoints).toBe(0);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(0);
    expect(extractOrderLoyaltyReward(ordersMap.get('ord-pending-1').metadata)?.status).toBe('pending');

    // 3. Fast-forward delivery to 8 days ago, BUT customer has an open return request -> still PENDING!
    const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000).toISOString();
    const oneDayAgo = new Date(Date.now() - 1 * 86_400_000).toISOString();
    const ord = ordersMap.get('ord-pending-1');
    ord.delivered_at = eightDaysAgo;
    ord.metadata.loyalty_points_reward.unlocks_at = oneDayAgo;
    returnsList.push({ id: 'ret-open', order_id: 'ord-pending-1', status: 'requested', refund_amount: 2400 });

    const blockedByReturn = await settleMaturedPendingOrderLoyaltyPointsInternal(NEW_USER_ID);
    expect(blockedByReturn.settledOrders).toBe(0);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(0);

    // 4. Return request was rejected & window is over -> settlement credits exact 120 pts idempotently!
    returnsList[0].status = 'rejected';
    const settled = await settleMaturedPendingOrderLoyaltyPointsInternal(NEW_USER_ID);
    expect(settled.settledOrders).toBe(1);
    expect(settled.creditedPoints).toBe(120);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(120);
    expect(extractOrderLoyaltyReward(ordersMap.get('ord-pending-1').metadata)?.status).toBe('credited');

    // Replay settlement does not double-credit
    const settledAgain = await settleMaturedPendingOrderLoyaltyPointsInternal(NEW_USER_ID);
    expect(settledAgain.creditedPoints).toBe(0);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(120);
  });

  it('voids pending order points when an order is cancelled or fully returned', async () => {
    ordersMap.set('ord-void-1', {
      id: 'ord-void-1',
      order_number: 'ORD-VOID-1',
      user_id: NEW_USER_ID,
      status: 'confirmed',
      total_amount: 2000,
      metadata: {},
    });

    await recordPendingOrderLoyaltyPointsInternal({
      orderId: 'ord-void-1',
      userId: NEW_USER_ID,
      eligibleAmountInr: 2000,
    });
    expect((await getPendingOrderLoyaltyForUserInternal(NEW_USER_ID)).pendingPoints).toBe(20);

    await refundLoyaltyPointsForOrderInternal({
      orderId: 'ord-void-1',
      reason: 'Order cancelled',
    });

    expect(extractOrderLoyaltyReward(ordersMap.get('ord-void-1').metadata)?.status).toBe('voided');
    expect((await getPendingOrderLoyaltyForUserInternal(NEW_USER_ID)).pendingPoints).toBe(0);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(0);
  });

  it('awards configured signup + referral bonuses on registration and awards review bonus once per item', async () => {
    const cfg = await getLoyaltyProgramConfigAction();
    await updateLoyaltyProgramRulesAction({
      earningRules: cfg.earningRules.map((r) => {
        if (r.id === 'signup_bonus') return { ...r, pointsPerAmount: 150 };
        if (r.id === 'referral_bonus') return { ...r, pointsPerAmount: 250 };
        if (r.id === 'review_bonus') return { ...r, pointsPerAmount: 40 };
        return r;
      }),
    });

    const refCode = getUserReferralCode(REFERRER_ID);
    const signupAward = await awardSignupAndReferralPointsInternal({
      newUserId: NEW_USER_ID,
      newUserEmail: 'ananya@example.com',
      referralCode: refCode,
    });

    expect(signupAward.signupPointsAwarded).toBe(150);
    expect(signupAward.referralPointsAwarded).toBe(250);
    expect(signupAward.referrerUserId).toBe(REFERRER_ID);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(150);
    expect(profilesMap.get(REFERRER_ID).loyalty_points).toBe(450);

    const rev1 = await awardReviewPointsInternal({
      userId: NEW_USER_ID,
      orderId: 'ord-2001',
      orderItemId: 'item-xyz',
      productName: 'Mulberry Silk Saree',
    });
    expect(rev1.pointsAwarded).toBe(40);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(190);

    const rev2 = await awardReviewPointsInternal({
      userId: NEW_USER_ID,
      orderId: 'ord-2001',
      orderItemId: 'item-xyz',
      productName: 'Mulberry Silk Saree',
    });
    expect(rev2.pointsAwarded).toBe(0);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(190);
  });

  it('matches exact ₹2,000 order with 200 loyalty points -> ₹1,800 payable (both COD and Online) and restores on cancellation', async () => {
    // 1. User has 200 points; order value = 2000 (free shipping at 2999 threshold overridden to 0 for clean ₹2,000 example)
    const onlineBreakdown = calculateOrderTotals({
      items: [{ unitPrice: 2000, quantity: 1 }],
      paymentMethod: 'razorpay',
      freeShippingThreshold: 0,
      loyaltyPointsToRedeem: 200,
    });
    expect(onlineBreakdown.loyaltyDiscountAmount).toBe(200);
    expect(onlineBreakdown.total).toBe(1800);

    const codBreakdown = calculateOrderTotals({
      items: [{ unitPrice: 2000, quantity: 1 }],
      paymentMethod: 'cod',
      freeShippingThreshold: 0,
      codFeeAmount: 0,
      loyaltyPointsToRedeem: 200,
    });
    expect(codBreakdown.loyaltyDiscountAmount).toBe(200);
    expect(codBreakdown.total).toBe(1800);

    // 2. Server reservation deducts 200 points from live profile balance (1 pt = ₹1) without demoting tier
    const rzpReserve = await reserveLoyaltyPointsForOrderInternal({
      userId: REFERRER_ID,
      orderId: 'ord-2k-1',
      orderNumber: 'ORD-2K-1',
      requestedPoints: 200,
      maxRedeemableInr: 2000,
      paymentMethod: 'razorpay',
    });
    expect(rzpReserve.success).toBe(true);
    expect(rzpReserve.pointsRedeemed).toBe(200);
    expect(rzpReserve.discountInr).toBe(200);
    expect(profilesMap.get(REFERRER_ID).loyalty_points).toBe(0);
    expect(profilesMap.get(REFERRER_ID).loyalty_tier).toBe('silver');

    // 3. Cancellation restores the 200 spent points back cleanly
    const restored = await refundLoyaltyPointsForOrderInternal({
      orderId: 'ord-2k-1',
      reason: 'Customer cancellation approved',
    });
    expect(restored.restoredPoints).toBe(200);
    expect(profilesMap.get(REFERRER_ID).loyalty_points).toBe(200);
  });

  it('keeps legacy awardOrderPurchasePointsInternal working directly when invoked by admin', async () => {
    const res1 = await awardOrderPurchasePointsInternal({
      orderId: 'ord-legacy-1',
      userId: NEW_USER_ID,
      eligibleAmountInr: 2000,
    });
    expect(res1.success).toBe(true);
    expect(res1.pointsAwarded).toBe(20);
    expect(profilesMap.get(NEW_USER_ID).loyalty_points).toBe(20);
  });
});
