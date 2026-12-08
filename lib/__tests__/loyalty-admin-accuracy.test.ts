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
  legacyConstraintState,
} = vi.hoisted(() => ({
  profilesMap: new Map<string, any>(),
  contentBlocksMap: new Map<string, any>(),
  ordersMap: new Map<string, any>(),
  orderItemsList: [] as any[],
  productsMap: new Map<string, any>(),
  returnsList: [] as any[],
  transactionsList: [] as any[],
  mockRequireAdminRole: vi.fn(),
  legacyConstraintState: { enabled: false },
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

vi.mock('@/lib/supabase/admin-auth', async () => {
  const { isAdminRole, OPS_ADMIN_ROLES } = await import('@/lib/supabase/rbac');
  return {
    OPS_ADMIN_ROLES,
    isAdminRole,
    requireAdminRole: (...args: any[]) => mockRequireAdminRole(...args),
    logAdminAction: vi.fn(async () => {}),
  };
});

function parseOrClause(clause: string): Array<Record<string, any>> {
  // Supports "full_name.ilike.%q%,email.ilike.%q%" and "description.ilike.%q%,user_id.in.(u1,u2)"
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  for (const ch of clause) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);

  return parts.map((part) => {
    const idx1 = part.indexOf('.');
    const idx2 = part.indexOf('.', idx1 + 1);
    const col = part.slice(0, idx1);
    const op = part.slice(idx1 + 1, idx2);
    const val = part.slice(idx2 + 1);
    return { col, op, val };
  });
}

function matchesOr(row: any, clause: string): boolean {
  const branches = parseOrClause(clause);
  return branches.some(({ col, op, val }) => {
    const cell = row?.[col];
    if (op === 'ilike') {
      const needle = val.replace(/^%|%$/g, '').toLowerCase();
      return String(cell || '').toLowerCase().includes(needle);
    }
    if (op === 'in') {
      const inner = val.replace(/^\(|\)$/g, '');
      const ids = inner ? inner.split(',').map((s: string) => s.trim()) : [];
      return ids.includes(String(cell || ''));
    }
    return false;
  });
}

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
            const eqFilters: Record<string, any> = {};
            const notNullCols: string[] = [];
            const notInStatus: string[] = [];
            let gteCreatedAt: string | null = null;
            let rowLimit = Infinity;

            const filterRows = () =>
              Array.from(ordersMap.values())
                .filter((o) => {
                  if (!Object.entries(eqFilters).every(([k, v]) => o[k] === v)) return false;
                  for (const col of notNullCols) {
                    if (o[col] === null || o[col] === undefined) return false;
                  }
                  if (notInStatus.includes(String(o.status || '').toLowerCase())) return false;
                  if (gteCreatedAt && String(o.created_at || '') < gteCreatedAt) return false;
                  return true;
                })
                .slice(0, rowLimit);

            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                eqFilters[col] = val;
                return chain;
              }),
              not: vi.fn((col: string, op: string, val: any) => {
                if (op === 'is' && val === null) {
                  notNullCols.push(col);
                } else if (op === 'in' && col === 'status' && typeof val === 'string') {
                  const inner = val.replace(/^\(|\)$/g, '').replace(/"/g, '');
                  notInStatus.push(...inner.split(',').map((s) => s.trim().toLowerCase()));
                }
                return chain;
              }),
              gte: vi.fn((_col: string, val: string) => {
                gteCreatedAt = val;
                return chain;
              }),
              order: vi.fn(() => chain),
              limit: vi.fn((n: number) => {
                rowLimit = n;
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
            const eqFilters: Record<string, any> = {};
            const neqFilters: Record<string, any> = {};
            let inIds: string[] | null = null;
            let orClause: string | null = null;
            let rowLimit = Infinity;

            const filterRows = () =>
              Array.from(profilesMap.values())
                .filter((p) => {
                  if (!Object.entries(eqFilters).every(([k, v]) => p[k] === v)) return false;
                  if (!Object.entries(neqFilters).every(([k, v]) => p[k] !== v)) return false;
                  if (inIds && !inIds.includes(p.id)) return false;
                  if (orClause && !matchesOr(p, orClause)) return false;
                  return true;
                })
                .slice(0, rowLimit);

            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                eqFilters[col] = val;
                return chain;
              }),
              neq: vi.fn((col: string, val: any) => {
                neqFilters[col] = val;
                return chain;
              }),
              in: vi.fn((_col: string, vals: string[]) => {
                inIds = vals;
                return chain;
              }),
              or: vi.fn((clause: string) => {
                orClause = clause;
                return chain;
              }),
              order: vi.fn(() => chain),
              limit: vi.fn((n: number) => {
                rowLimit = n;
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                const rows = filterRows();
                return { data: rows[0] ?? null, error: null };
              }),
              single: vi.fn(async () => {
                const rows = filterRows();
                return { data: rows[0] ?? null, error: rows[0] ? null : { message: 'Not found' } };
              }),
              then: (resolve: any) => resolve({ data: filterRows(), error: null }),
            };
            return chain;
          }),
          update: vi.fn((patch: any) => {
            const eqFilters: Record<string, any> = {};
            const isNullCols: string[] = [];
            let returnedRows: any[] = [];
            let applied = false;

            const apply = () => {
              if (applied) return { error: null };
              applied = true;
              if (
                legacyConstraintState.enabled &&
                patch &&
                'loyalty_tier' in patch &&
                !['silver', 'gold', 'platinum'].includes(String(patch.loyalty_tier || ''))
              ) {
                returnedRows = [];
                return {
                  error: {
                    code: '23514',
                    message:
                      'new row for relation "profiles" violates check constraint "profiles_loyalty_tier_check"',
                  },
                };
              }
              const found = Array.from(profilesMap.values()).find((p) => {
                if (!Object.entries(eqFilters).every(([k, v]) => p[k] === v)) return false;
                for (const col of isNullCols) {
                  if (p[col] !== null && p[col] !== undefined) return false;
                }
                return true;
              });
              if (found) {
                const updated = { ...found, ...patch };
                profilesMap.set(found.id, updated);
                returnedRows = [updated];
              } else {
                returnedRows = [];
              }
              return { error: null };
            };

            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                eqFilters[col] = val;
                return chain;
              }),
              is: vi.fn((col: string, val: any) => {
                if (val === null) isNullCols.push(col);
                return chain;
              }),
              select: vi.fn(() => {
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                const res = apply();
                return { data: returnedRows[0] ?? null, error: res.error };
              }),
              then: (resolve: any) => resolve(apply()),
            };
            return chain;
          }),
        };
      }

      if (table === 'loyalty_transactions') {
        return {
          select: vi.fn((selectCols?: string) => {
            const filters: Record<string, any> = {};
            const inFilters: Record<string, any[]> = {};
            const ilikeFilters: Array<{ col: string; needle: string }> = [];
            let orClause: string | null = null;
            let gtZeroCol = '';
            let gteCreatedAt: string | null = null;
            let lteCreatedAt: string | null = null;
            let rangeBounds: [number, number] | null = null;
            let rowLimit = Infinity;
            const includeProfileJoin = typeof selectCols === 'string' && selectCols.includes('profiles!');

            const filterRows = () => {
              let rows = transactionsList.filter((tx) => {
                if (!Object.entries(filters).every(([k, v]) => tx[k] === v)) return false;
                if (!Object.entries(inFilters).every(([k, vals]) => vals.includes(tx[k]))) return false;
                if (gtZeroCol && !(Number(tx[gtZeroCol] || 0) > 0)) return false;
                if (gteCreatedAt && String(tx.created_at || '') < gteCreatedAt) return false;
                if (lteCreatedAt && String(tx.created_at || '') > lteCreatedAt) return false;
                if (orClause && !matchesOr(tx, orClause)) return false;
                for (const il of ilikeFilters) {
                  const rawNeedle = il.needle.replace(/^%|%$/g, '').toLowerCase();
                  if (!String(tx[il.col] || '').toLowerCase().includes(rawNeedle)) return false;
                }
                return true;
              });

              rows = [...rows].sort((a, b) =>
                String(b.created_at || '').localeCompare(String(a.created_at || ''))
              );

              if (includeProfileJoin) {
                rows = rows.map((tx) => {
                  const p = profilesMap.get(tx.user_id);
                  return {
                    ...tx,
                    profiles: p ? { full_name: p.full_name, email: p.email } : null,
                  };
                });
              }

              return rows;
            };

            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              in: vi.fn((col: string, vals: any[]) => {
                inFilters[col] = vals;
                return chain;
              }),
              gt: vi.fn((col: string) => {
                gtZeroCol = col;
                return chain;
              }),
              gte: vi.fn((_col: string, val: string) => {
                gteCreatedAt = val;
                return chain;
              }),
              lte: vi.fn((_col: string, val: string) => {
                lteCreatedAt = val;
                return chain;
              }),
              ilike: vi.fn((col: string, needle: string) => {
                ilikeFilters.push({ col, needle });
                return chain;
              }),
              or: vi.fn((clause: string) => {
                orClause = clause;
                return chain;
              }),
              order: vi.fn(() => chain),
              limit: vi.fn((n: number) => {
                rowLimit = n;
                return chain;
              }),
              range: vi.fn((from: number, to: number) => {
                rangeBounds = [from, to];
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                const rows = filterRows();
                return { data: rows[0] ?? null, error: null };
              }),
              then: (resolve: any) => {
                const all = filterRows();
                const sliced = rangeBounds
                  ? all.slice(rangeBounds[0], rangeBounds[1] + 1)
                  : all.slice(0, rowLimit);
                return resolve({ data: sliced, count: all.length, error: null });
              },
            };
            return chain;
          }),
          insert: vi.fn(async (row: any) => {
            const allowedLegacyTypes = ['earn', 'redeem', 'expire', 'adjust', 'referral', 'review', 'signup'];
            if (legacyConstraintState.enabled && !allowedLegacyTypes.includes(String(row?.type || ''))) {
              return {
                error: {
                  code: '23514',
                  message:
                    'new row for relation "loyalty_transactions" violates check constraint "loyalty_transactions_type_check"',
                },
              };
            }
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

import {
  addLoyaltyPoints,
  deductLoyaltyPoints,
  getLoyaltyStats,
  getLoyaltyTransactions,
  reconcileLoyaltyProgramAction,
  updateLoyaltyProgramRulesAction,
  getLoyaltyTiers,
} from '@/lib/actions/loyalty';
import {
  awardSignupAndReferralPointsInternal,
  calculateTierFromPoints,
  creditLoyaltyPointsInternal,
  getLoyaltyProgramConfig,
  reserveLoyaltyPointsForOrderInternal,
} from '@/lib/services/loyalty-engine';
import { getUserReferralCode, LOYALTY_TIERS } from '@/lib/actions/loyalty-types';

describe('Admin Loyalty Program 100% Accuracy & Operations', () => {
  beforeEach(() => {
    legacyConstraintState.enabled = false;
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
      email: 'admin@angelikafashions.com',
      status: 200,
    });
  });

  it('safely credits profiles where loyalty_points is SQL NULL', async () => {
    profilesMap.set('cust-null', {
      id: 'cust-null',
      email: 'asha@example.com',
      full_name: 'Asha Rao',
      role: 'customer',
      loyalty_points: null,
      loyalty_tier: 'Bronze',
    });

    const internalRes = await creditLoyaltyPointsInternal({
      userId: 'cust-null',
      points: 100,
      type: 'earn_signup',
      description: 'Welcome bonus',
    });

    expect(internalRes.success).toBe(true);
    expect(internalRes.newBalance).toBe(100);
    expect(profilesMap.get('cust-null').loyalty_points).toBe(100);
    expect(profilesMap.get('cust-null').loyalty_tier).toBe('bronze');

    // Also verify admin addLoyaltyPoints works from null
    profilesMap.set('cust-null-2', {
      id: 'cust-null-2',
      email: 'meera@example.com',
      full_name: 'Meera Nair',
      role: null,
      loyalty_points: null,
      loyalty_tier: null,
    });

    const adminRes = await addLoyaltyPoints('cust-null-2', 250, 'earn_manual', 'VIP Goodwill');
    expect(adminRes.success).toBe(true);
    expect(profilesMap.get('cust-null-2').loyalty_points).toBe(250);
    expect(transactionsList.some((t) => t.user_id === 'cust-null-2' && t.points === 250)).toBe(true);
  });

  it('prevents over-deduction and writes zero ledger row on insufficient balance', async () => {
    profilesMap.set('cust-low', {
      id: 'cust-low',
      email: 'kavya@example.com',
      full_name: 'Kavya Sen',
      role: 'customer',
      loyalty_points: 80,
      loyalty_tier: 'bronze',
    });

    const res = await deductLoyaltyPoints('cust-low', 150, 'Excessive deduction');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/cannot deduct 150 points/i);
    expect(profilesMap.get('cust-low').loyalty_points).toBe(80);
    expect(transactionsList.length).toBe(0);
  });

  it('computes 100% accurate getLoyaltyStats() excluding admins, fixing stale tiers, and separating issued/redeemed', async () => {
    profilesMap.set('admin-1', {
      id: 'admin-1',
      email: 'hemanth@pixenox.com',
      full_name: 'Admin Owner',
      role: 'admin',
      loyalty_points: 9999,
      loyalty_tier: 'platinum',
    });
    profilesMap.set('designer-1', {
      id: 'designer-1',
      email: 'design@angelikafashions.com',
      full_name: 'Studio Designer',
      role: 'designer',
      loyalty_points: 500,
      loyalty_tier: 'silver',
    });
    // Non-admin member with role=customer & stale DB tier 'Silver' (actual pts = 200 -> bronze)
    profilesMap.set('c1', {
      id: 'c1',
      email: 'priya@example.com',
      full_name: 'Priya Sharma',
      role: 'customer',
      loyalty_points: 200,
      loyalty_tier: 'Silver',
    });
    // Non-admin member with role=null (like OAuth/older signups) & 1200 pts (-> silver)
    profilesMap.set('c2', {
      id: 'c2',
      email: 'diya@example.com',
      full_name: 'Diya Verma',
      role: null,
      loyalty_points: 1200,
      loyalty_tier: 'Bronze',
    });

    const recentDate = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const soonExpiry = new Date(Date.now() + 10 * 86_400_000).toISOString();

    ordersMap.set('ord-1', {
      id: 'ord-1',
      user_id: 'c1',
      status: 'delivered',
      created_at: recentDate,
      metadata: {
        loyalty_points_reward: {
          status: 'pending',
          points: 45,
          eligible_amount_inr: 4500,
          return_window_days: 7,
          unlocks_at: soonExpiry,
          created_at: recentDate,
        },
      },
    });
    ordersMap.set('ord-cancelled', {
      id: 'ord-cancelled',
      user_id: 'c2',
      status: 'cancelled',
      created_at: recentDate,
      metadata: {},
    });

    transactionsList.push(
      {
        id: 't1',
        user_id: 'c1',
        points: 300,
        type: 'earn_purchase',
        description: 'Earned from order',
        expires_at: soonExpiry,
        created_at: recentDate,
      },
      {
        id: 't2',
        user_id: 'c1',
        points: -100,
        type: 'redeem_discount',
        description: 'Redeemed 100 pts on order',
        expires_at: null,
        created_at: recentDate,
      },
      {
        id: 't3',
        user_id: 'c1',
        points: 100,
        type: 'adjust',
        description: 'Restored loyalty points for order ORD-X',
        expires_at: null,
        created_at: recentDate,
      },
      {
        id: 't4',
        user_id: 'c2',
        points: 1200,
        type: 'earn_manual',
        description: 'Loyalty migration credit',
        expires_at: null,
        created_at: recentDate,
      }
    );

    const stats = await getLoyaltyStats();

    expect(stats.totalMembers).toBe(2); // Excludes admin & designer, includes role: null
    expect(stats.activeMembers).toBe(2); // c1 via order+tx, c2 via tx (<= totalMembers)
    expect(stats.totalPointsIssued).toBe(1500); // 300 + 1200 (restored 100 is not double-counted as issued)
    expect(stats.totalPointsRedeemed).toBe(0); // 100 redeemed minus 100 restored
    expect(stats.avgPointsPerMember).toBe(700); // (200 + 1200) / 2
    expect(stats.pendingOrderPoints).toBe(45);
    expect(stats.pointsExpiringSoon).toBe(300);
    expect(stats.tierDistribution).toEqual({
      bronze: 1,
      silver: 1,
      gold: 0,
      platinum: 0,
    });
    expect(stats.recentTransactions.length).toBe(4);
    expect(stats.recentTransactions[0]?.profiles?.email).toBeTruthy();
  });

  it('filters transactions accurately by customer search and inclusive dateTo', async () => {
    profilesMap.set('u1', { id: 'u1', full_name: 'Ananya Sen', email: 'ananya@example.com', role: 'customer', loyalty_points: 50 });
    profilesMap.set('u2', { id: 'u2', full_name: 'Rohan Das', email: 'rohan@example.com', role: 'customer', loyalty_points: 50 });

    transactionsList.push(
      { id: 't-a', user_id: 'u1', points: 50, type: 'earn_signup', description: 'Welcome bonus', created_at: '2026-12-08T18:30:00.000Z' },
      { id: 't-b', user_id: 'u2', points: 50, type: 'earn_signup', description: 'Welcome bonus', created_at: '2026-12-08T10:00:00.000Z' }
    );

    const res = await getLoyaltyTransactions(1, 20, {
      search: 'Ananya',
      dateFrom: '2026-12-08',
      dateTo: '2026-12-08',
    });

    expect(res.success).toBe(true);
    expect(res.total).toBe(1);
    expect(res.transactions?.[0]?.user_id).toBe('u1');
    expect(res.transactions?.[0]?.profiles?.full_name).toBe('Ananya Sen');
  });

  it('reconciles legacy orders (backfill + settle matured) and syncs stale DB profile tiers', async () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString();
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();

    profilesMap.set('c-legacy', {
      id: 'c-legacy',
      email: 'legacy@example.com',
      full_name: 'Legacy Shopper',
      role: 'customer',
      loyalty_points: 0,
      loyalty_tier: 'Silver', // synced during Step B settlement
    });
    profilesMap.set('c-stale-tier', {
      id: 'c-stale-tier',
      email: 'stale@example.com',
      full_name: 'Stale Tier Member',
      role: 'customer',
      loyalty_points: 50,
      loyalty_tier: 'Silver', // no new orders; fixed directly by Step C tier sync
    });

    // Matured delivered prepaid order missing loyalty metadata
    ordersMap.set('ord-legacy-matured', {
      id: 'ord-legacy-matured',
      order_number: 'AF-LEG-1',
      user_id: 'c-legacy',
      status: 'delivered',
      payment_method: 'razorpay',
      payment_status: 'paid',
      total_amount: 10000, // 1 pt per ₹100 -> 100 pts
      delivered_at: tenDaysAgo,
      created_at: tenDaysAgo,
      metadata: {},
    });

    // Recent COD order within return window (should stay pending!)
    ordersMap.set('ord-legacy-pending', {
      id: 'ord-legacy-pending',
      order_number: 'AF-LEG-2',
      user_id: 'c-legacy',
      status: 'delivered',
      payment_method: 'cod',
      payment_status: 'pending',
      total_amount: 5000, // 50 pending pts
      delivered_at: twoDaysAgo,
      created_at: twoDaysAgo,
      metadata: {},
    });

    const res = await reconcileLoyaltyProgramAction();
    expect(res.success).toBe(true);
    expect(res.backfilledOrders).toBe(2);
    expect(res.settledOrders).toBe(1);
    expect(res.creditedPoints).toBe(100);
    expect(res.syncedTiers).toBeGreaterThanOrEqual(1);

    expect(profilesMap.get('c-legacy').loyalty_points).toBe(100);
    expect(profilesMap.get('c-legacy').loyalty_tier).toBe('bronze');
    expect(profilesMap.get('c-stale-tier').loyalty_tier).toBe('bronze');
    expect(ordersMap.get('ord-legacy-matured').metadata.loyalty_points_reward.status).toBe('credited');
    expect(ordersMap.get('ord-legacy-pending').metadata.loyalty_points_reward.status).toBe('pending');
  });

  it('persists admin-edited tier thresholds and evaluates calculateTierFromPoints dynamically', async () => {
    const customTiers = LOYALTY_TIERS.map((t) =>
      t.name === 'silver' ? { ...t, label: 'Silver Atelier', minPoints: 200 } : { ...t }
    );

    const saveRes = await updateLoyaltyProgramRulesAction({ tiers: customTiers });
    expect(saveRes.success).toBe(true);

    const cfg = await getLoyaltyProgramConfig();
    const tiers = await getLoyaltyTiers();
    expect(cfg.tiers?.find((t) => t.name === 'silver')?.minPoints).toBe(200);
    expect(tiers.find((t) => t.name === 'bronze')?.maxPoints).toBe(199);
    expect(tiers.find((t) => t.name === 'silver')?.label).toBe('Silver Atelier');
    expect(calculateTierFromPoints(250, tiers)).toBe('silver');
  });

  it('awards referral & signup points and logs ledger rows under strict legacy Postgres CHECK constraints (23514)', async () => {
    legacyConstraintState.enabled = true;

    const referrerId = '4938fe99-c0df-410e-8aef-fc7162cffa12';
    const newUserId = 'ec0c4900-0207-4fc8-9949-b1a8ce75c108';

    profilesMap.set(referrerId, {
      id: referrerId,
      email: 'hemanth@pixenox.com',
      full_name: 'Hemanth',
      role: 'admin',
      loyalty_points: 0,
      loyalty_tier: 'silver',
    });
    profilesMap.set(newUserId, {
      id: newUserId,
      email: 'twihasri@gmail.com',
      full_name: 'Twiha',
      role: 'customer',
      loyalty_points: 0,
      loyalty_tier: 'silver',
    });

    const refCode = getUserReferralCode(referrerId);
    expect(refCode).toBe('REF-4938FE99');

    const award = await awardSignupAndReferralPointsInternal({
      newUserId,
      newUserEmail: 'twihasri@gmail.com',
      referralCode: refCode,
    });

    expect(award.signupPointsAwarded).toBe(100);
    expect(award.referralPointsAwarded).toBe(200);
    expect(award.referrerUserId).toBe(referrerId);
    expect(profilesMap.get(newUserId).loyalty_points).toBe(100);
    expect(profilesMap.get(referrerId).loyalty_points).toBe(200);
    expect(profilesMap.get(newUserId).loyalty_tier).toBe('silver');
    expect(profilesMap.get(referrerId).loyalty_tier).toBe('silver');

    // Legacy constraint types stored cleanly & deduplicated on repeat call
    const signupTx = transactionsList.find((t) => t.user_id === newUserId && t.type === 'signup');
    const referralTx = transactionsList.find((t) => t.user_id === referrerId && t.type === 'referral');
    expect(signupTx?.points).toBe(100);
    expect(referralTx?.points).toBe(200);

    const dupAward = await awardSignupAndReferralPointsInternal({
      newUserId,
      newUserEmail: 'twihasri@gmail.com',
      referralCode: refCode,
    });
    expect(dupAward.signupPointsAwarded).toBe(0);
    expect(dupAward.referralPointsAwarded).toBe(0);
    expect(profilesMap.get(referrerId).loyalty_points).toBe(200);

    // Verify stats, filter normalization, admin manual adjustment, and checkout redemption under strict constraints
    const refFilter = await getLoyaltyTransactions(1, 20, { type: 'earn_referral' });
    expect(refFilter.success).toBe(true);
    expect(refFilter.total).toBe(1);
    expect(refFilter.transactions?.[0]?.type).toBe('earn_referral');

    const stats = await getLoyaltyStats();
    expect(stats.totalPointsIssued).toBe(300);

    const manualAdd = await addLoyaltyPoints(newUserId, 50, 'earn_manual', 'Studio courtesy bonus');
    expect(manualAdd.success).toBe(true);
    expect(profilesMap.get(newUserId).loyalty_points).toBe(150);

    const reserveRes = await reserveLoyaltyPointsForOrderInternal({
      userId: referrerId,
      orderId: 'ord-ref-use-1',
      orderNumber: 'AF-REF-1',
      requestedPoints: 200,
      maxRedeemableInr: 1500,
      paymentMethod: 'cod',
    });
    expect(reserveRes.success).toBe(true);
    expect(reserveRes.pointsRedeemed).toBe(200);
    expect(reserveRes.discountInr).toBe(200);
    expect(profilesMap.get(referrerId).loyalty_points).toBe(0);
  });
});
