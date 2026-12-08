import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isCouponAccessibleToUser,
  normalizeCouponVisibility,
} from '@/lib/utils/coupon-access';
import {
  hydrateCouponVisibility,
  isMissingCouponVisibilityColumnError,
} from '@/lib/services/coupon-visibility-store';

const {
  mockCouponRows,
  mockProfileRows,
  mockContentBlocks,
  simulateUnmigratedCouponSchema,
  mockOrderCount,
  mockRedemptionCount,
  mockSessionUser,
  mockRequireAdminRole,
  mockAdminDbFrom,
} = vi.hoisted(() => ({
  mockCouponRows: new Map<string, any>(),
  mockProfileRows: new Map<string, any>(),
  mockContentBlocks: new Map<string, any>(),
  simulateUnmigratedCouponSchema: { value: false },
  mockOrderCount: { value: 0 },
  mockRedemptionCount: { value: 0 },
  mockSessionUser: { current: null as any },
  mockRequireAdminRole: vi.fn(),
  mockAdminDbFrom: vi.fn(),
}));

vi.mock('@/lib/env', () => ({
  hasValidSupabaseConfig: () => true,
  hasValidServiceRoleKey: () => true,
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: mockSessionUser.current },
        error: null,
      })),
    },
  }),
}));

vi.mock('@/lib/supabase/admin-auth', () => ({
  OPS_ADMIN_ROLES: ['admin', 'owner', 'manager'],
  requireAdminRole: mockRequireAdminRole,
  logAdminAction: vi.fn(async () => {}),
}));

vi.mock('@/lib/utils/revalidate', () => ({
  safeRevalidatePath: vi.fn(),
  safeRevalidateTag: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: mockAdminDbFrom,
  },
}));

import { GET as getPublicCouponsRoute } from '@/app/api/coupons/route';
import { POST as validateCouponRoute } from '@/app/api/coupons/validate/route';
import { createCoupon, getCoupons, updateCoupon } from '@/lib/actions/admin-dashboard';

function setupAdminDbMock() {
  mockAdminDbFrom.mockImplementation((table: string) => {
    if (table === 'profiles') {
      const state: { eqCol?: string; eqVal?: string } = {};
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn(async () => ({
          data: Array.from(mockProfileRows.values()),
          error: null,
        })),
        eq: vi.fn((col: string, val: string) => {
          state.eqCol = col;
          state.eqVal = val;
          return chain;
        }),
        maybeSingle: vi.fn(async () => {
          if (state.eqCol === 'id' && state.eqVal) {
            return { data: mockProfileRows.get(state.eqVal) ?? null, error: null };
          }
          return { data: null, error: null };
        }),
      };
      return chain;
    }

    if (table === 'coupons') {
      const state: { eqCol?: string; eqVal?: string; neqVal?: string } = {};
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn((col: string, val: any) => {
          state.eqCol = col;
          state.eqVal = val;
          return chain;
        }),
        neq: vi.fn((_col: string, val: any) => {
          state.neqVal = val;
          return chain;
        }),
        order: vi.fn(async () => {
          let rows = Array.from(mockCouponRows.values());
          if (state.eqCol === 'is_active') {
            rows = rows.filter((r) => Boolean(r.is_active) === Boolean(state.eqVal));
          }
          return { data: rows, error: null };
        }),
        maybeSingle: vi.fn(async () => {
          if (state.eqCol === 'code' && state.eqVal) {
            const found = Array.from(mockCouponRows.values()).find(
              (r) =>
                String(r.code).toUpperCase() === String(state.eqVal).toUpperCase() &&
                (!state.neqVal || r.id !== state.neqVal)
            );
            return { data: found ?? null, error: null };
          }
          if (state.eqCol === 'id' && state.eqVal) {
            return { data: mockCouponRows.get(state.eqVal) ?? null, error: null };
          }
          return { data: null, error: null };
        }),
        insert: vi.fn((row: any) => ({
          select: vi.fn(() => ({
            single: vi.fn(async () => {
              if (
                simulateUnmigratedCouponSchema.value &&
                ('assigned_user_id' in row || 'assigned_username' in row || 'visibility' in row)
              ) {
                return {
                  data: null,
                  error: {
                    message:
                      "Could not find the 'assigned_user_id' column of 'coupons' in the schema cache",
                  },
                };
              }
              const id = `coupon-${mockCouponRows.size + 1}`;
              const saved = { id, created_at: new Date().toISOString(), ...row };
              mockCouponRows.set(id, saved);
              return { data: saved, error: null };
            }),
          })),
        })),
        update: vi.fn((patch: any) => ({
          eq: vi.fn((_col: string, id: string) => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => {
                if (
                  simulateUnmigratedCouponSchema.value &&
                  ('assigned_user_id' in patch || 'assigned_username' in patch || 'visibility' in patch)
                ) {
                  return {
                    data: null,
                    error: {
                      message:
                        "Could not find the 'assigned_user_id' column of 'coupons' in the schema cache",
                    },
                  };
                }
                const existing = mockCouponRows.get(id);
                const updated = { ...existing, ...patch };
                mockCouponRows.set(id, updated);
                return { data: updated, error: null };
              }),
            })),
          })),
        })),
      };
      return chain;
    }

    if (table === 'content_blocks') {
      const state: { key?: string } = {};
      const chain: any = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn((col: string, val: any) => {
          if (col === 'key') state.key = String(val);
          return chain;
        }),
        maybeSingle: vi.fn(async () => ({
          data: state.key ? (mockContentBlocks.get(state.key) ?? null) : null,
          error: null,
        })),
        insert: vi.fn(async (row: any) => {
          const created = { id: `cb-${mockContentBlocks.size + 1}`, ...row };
          mockContentBlocks.set(row.key, created);
          return { error: null };
        }),
        update: vi.fn((patch: any) => ({
          eq: vi.fn(async (_col: string, id: string) => {
            for (const [k, v] of mockContentBlocks.entries()) {
              if (v.id === id) {
                mockContentBlocks.set(k, { ...v, ...patch });
              }
            }
            return { error: null };
          }),
        })),
      };
      return chain;
    }

    if (table === 'coupon_redemptions') {
      const chain: any = {
        select: vi.fn(async () => ({ count: mockRedemptionCount.value, error: null })),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
      };
      chain.select = vi.fn(() => chain);
      chain.eq = vi.fn(() => chain);
      chain.in = vi.fn(() => ({
        eq: vi.fn(async () => ({ count: mockRedemptionCount.value, error: null })),
      }));
      return chain;
    }

    if (table === 'orders') {
      const chain: any = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        neq: vi.fn(async () => ({ count: mockOrderCount.value, error: null })),
      };
      return chain;
    }

    return {};
  });
}

describe('Coupon Visibility Helper', () => {
  it('allows public coupons for everyone including guests', () => {
    expect(normalizeCouponVisibility(undefined)).toBe('public');
    expect(isCouponAccessibleToUser({ visibility: 'public' }, null)).toBe(true);
    expect(isCouponAccessibleToUser({ visibility: null }, { id: 'u-1' })).toBe(true);
  });

  it('restricts private coupons exclusively to the assigned user', () => {
    const privateById = {
      visibility: 'private',
      assigned_user_id: 'user-priya',
      assigned_username: 'Priya Sharma',
    };
    expect(isCouponAccessibleToUser(privateById, null)).toBe(false);
    expect(isCouponAccessibleToUser(privateById, { id: 'user-other', email: 'other@example.com' })).toBe(false);
    expect(isCouponAccessibleToUser(privateById, { id: 'user-priya', email: 'priya@example.com' })).toBe(true);

    const privateByUsername = {
      visibility: 'private',
      assigned_user_id: null,
      assigned_username: 'Priya Sharma',
    };
    expect(
      isCouponAccessibleToUser(privateByUsername, {
        id: 'user-priya',
        email: 'priya@example.com',
        full_name: 'priya sharma',
      })
    ).toBe(true);
    expect(
      isCouponAccessibleToUser(privateByUsername, {
        id: 'user-other',
        email: 'ananya@example.com',
        full_name: 'Ananya',
      })
    ).toBe(false);
  });
});

describe('Storefront Coupon APIs (/api/coupons & /api/coupons/validate)', () => {
  beforeEach(() => {
    mockCouponRows.clear();
    mockProfileRows.clear();
    mockOrderCount.value = 0;
    mockRedemptionCount.value = 0;
    mockSessionUser.current = null;
    setupAdminDbMock();

    mockProfileRows.set('user-priya', {
      id: 'user-priya',
      email: 'priya@example.com',
      full_name: 'Priya Sharma',
    });
    mockProfileRows.set('user-ananya', {
      id: 'user-ananya',
      email: 'ananya@example.com',
      full_name: 'Ananya Rao',
    });

    mockCouponRows.set('c-pub', {
      id: 'c-pub',
      code: 'FESTIVE10',
      name: 'Festive 10%',
      type: 'percentage',
      value: 10,
      min_order_amount: 1000,
      max_discount_amount: 500,
      usage_limit: null,
      usage_count: 0,
      user_limit: 1,
      valid_from: new Date(Date.now() - 60000).toISOString(),
      valid_until: null,
      first_order_only: false,
      is_active: true,
      visibility: 'public',
      assigned_user_id: null,
      assigned_username: null,
    });

    mockCouponRows.set('c-priv', {
      id: 'c-priv',
      code: 'PRIYAVIP',
      name: 'Priya VIP Offer',
      type: 'fixed',
      value: 500,
      min_order_amount: 1000,
      max_discount_amount: null,
      usage_limit: 1,
      usage_count: 0,
      user_limit: 1,
      valid_from: new Date(Date.now() - 60000).toISOString(),
      valid_until: null,
      first_order_only: false,
      is_active: true,
      visibility: 'private',
      assigned_user_id: 'user-priya',
      assigned_username: 'Priya Sharma',
    });
  });

  it('GET /api/coupons hides private coupons from guests and other users, and shows them to the assigned user', async () => {
    // 1. Guest
    mockSessionUser.current = null;
    const guestRes = await getPublicCouponsRoute();
    const guestJson = await guestRes.json();
    expect(guestJson.coupons.map((c: any) => c.code)).toEqual(['FESTIVE10']);

    // 2. Other signed-in user
    mockSessionUser.current = { id: 'user-ananya', email: 'ananya@example.com' };
    const otherRes = await getPublicCouponsRoute();
    const otherJson = await otherRes.json();
    expect(otherJson.coupons.map((c: any) => c.code)).toEqual(['FESTIVE10']);

    // 3. Assigned user
    mockSessionUser.current = { id: 'user-priya', email: 'priya@example.com' };
    const priyaRes = await getPublicCouponsRoute();
    const priyaJson = await priyaRes.json();
    expect(priyaJson.coupons.map((c: any) => c.code)).toEqual(['FESTIVE10', 'PRIYAVIP']);
    const privItem = priyaJson.coupons.find((c: any) => c.code === 'PRIYAVIP');
    expect(privItem.is_private).toBe(true);
    expect(privItem.assigned_user_id).toBeUndefined();
    expect(privItem.assigned_username).toBeUndefined();
  });

  it('POST /api/coupons/validate allows private coupon ONLY for the assigned user', async () => {
    const makeReq = (code: string, subtotal = 2500) =>
      new Request('http://localhost/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal }),
      }) as any;

    // Guest trying private coupon -> 403
    mockSessionUser.current = null;
    const guestPriv = await validateCouponRoute(makeReq('PRIYAVIP'));
    expect(guestPriv.status).toBe(403);
    expect((await guestPriv.json()).valid).toBe(false);

    // Other user trying private coupon -> 403
    mockSessionUser.current = { id: 'user-ananya', email: 'ananya@example.com' };
    const otherPriv = await validateCouponRoute(makeReq('PRIYAVIP'));
    expect(otherPriv.status).toBe(403);
    expect((await otherPriv.json()).valid).toBe(false);

    // Other user trying public coupon -> 200 valid
    const otherPub = await validateCouponRoute(makeReq('FESTIVE10'));
    expect(otherPub.status).toBe(200);
    expect((await otherPub.json()).valid).toBe(true);

    // Assigned user trying private coupon -> 200 valid with discount
    mockSessionUser.current = { id: 'user-priya', email: 'priya@example.com' };
    const priyaPriv = await validateCouponRoute(makeReq('PRIYAVIP'));
    const priyaJson = await priyaPriv.json();
    expect(priyaPriv.status).toBe(200);
    expect(priyaJson.valid).toBe(true);
    expect(priyaJson.coupon.discountAmount).toBe(500);
  });
});

describe('Admin Coupon Visibility Actions', () => {
  beforeEach(() => {
    mockCouponRows.clear();
    mockProfileRows.clear();
    setupAdminDbMock();
    mockRequireAdminRole.mockResolvedValue({ authorized: true, userId: 'admin-1', role: 'admin' });
    mockProfileRows.set('user-priya', {
      id: 'user-priya',
      email: 'priya@example.com',
      full_name: 'Priya Sharma',
    });
  });

  it('requires a valid customer username for private coupons and clears assignment when switched to public', async () => {
    const missingRes = await createCoupon({
      code: 'NOPRIV',
      name: 'No User',
      type: 'fixed',
      value: 200,
      min_order_amount: 500,
      max_discount_amount: null,
      usage_limit: null,
      user_limit: 1,
      valid_from: null,
      valid_until: null,
      first_order_only: false,
      is_active: true,
      visibility: 'private',
      assigned_user_id: null,
      assigned_username: 'unknown_user',
    });
    expect(missingRes.success).toBe(false);
    expect(missingRes.error).toMatch(/No registered customer found/i);

    const created = await createCoupon({
      code: 'PRIYA500',
      name: 'Priya Private',
      type: 'fixed',
      value: 500,
      min_order_amount: 1000,
      max_discount_amount: null,
      usage_limit: 1,
      user_limit: 1,
      valid_from: null,
      valid_until: null,
      first_order_only: false,
      is_active: true,
      visibility: 'private',
      assigned_user_id: null,
      assigned_username: 'Priya Sharma',
    });
    expect(created.success).toBe(true);
    expect(created.data?.visibility).toBe('private');
    expect(created.data?.assigned_user_id).toBe('user-priya');
    expect(created.data?.assigned_username).toBe('Priya Sharma');

    const switchedPublic = await updateCoupon(created.data!.id, { visibility: 'public' });
    expect(switchedPublic.success).toBe(true);
    expect(switchedPublic.data?.visibility).toBe('public');
    expect(switchedPublic.data?.assigned_user_id).toBeNull();
    expect(switchedPublic.data?.assigned_username).toBeNull();
  });

  it('creates, lists, validates, and enforces private coupons seamlessly even on unmigrated coupons table schema', async () => {
    expect(
      isMissingCouponVisibilityColumnError(
        "Could not find the 'assigned_user_id' column of 'coupons' in the schema cache"
      )
    ).toBe(true);

    mockContentBlocks.clear();
    simulateUnmigratedCouponSchema.value = true;

    const created = await createCoupon({
      code: 'HEMANTH10',
      name: 'Hemanth Private Coupon',
      type: 'percentage',
      value: 10,
      min_order_amount: 500,
      max_discount_amount: null,
      usage_limit: 5,
      user_limit: 1,
      valid_from: null,
      valid_until: null,
      first_order_only: false,
      is_active: true,
      visibility: 'private',
      assigned_user_id: null,
      assigned_username: 'Priya Sharma',
    });

    expect(created.success).toBe(true);
    expect(created.data?.visibility).toBe('private');
    expect(created.data?.assigned_user_id).toBe('user-priya');
    expect(created.data?.assigned_username).toBe('Priya Sharma');

    // Stored coupons row had no visibility columns; hydration restores it cleanly
    const listed = await getCoupons();
    expect(listed.find((c) => c.code === 'HEMANTH10')?.visibility).toBe('private');
    expect(listed.find((c) => c.code === 'HEMANTH10')?.assigned_username).toBe('Priya Sharma');

    // Hydrate helper prioritizes native columns when present and falls back when absent
    const hydratedFromFallback = hydrateCouponVisibility(
      { code: 'HEMANTH10', value: 10 },
      { HEMANTH10: { visibility: 'private', assigned_user_id: 'user-priya', assigned_username: 'Priya Sharma' } }
    );
    expect(hydratedFromFallback.visibility).toBe('private');

    // Storefront visibility & validation respect fallback private registry
    mockSessionUser.current = null;
    const guestRes = await (await getPublicCouponsRoute()).json();
    expect(guestRes.coupons.map((c: any) => c.code)).not.toContain('HEMANTH10');

    mockSessionUser.current = { id: 'user-priya', email: 'priya@example.com' };
    const priyaRes = await (await getPublicCouponsRoute()).json();
    expect(priyaRes.coupons.map((c: any) => c.code)).toContain('HEMANTH10');

    const req = new Request('https://angelikafashions.com/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'HEMANTH10', subtotal: 2000 }),
    });
    const valRes = await validateCouponRoute(req as any);
    expect(valRes.status).toBe(200);
    expect((await valRes.json()).valid).toBe(true);

    // Switching back to public on unmigrated schema clears registry cleanly
    const toPublic = await updateCoupon(created.data!.id, { visibility: 'public' });
    expect(toPublic.success).toBe(true);
    expect(toPublic.data?.visibility).toBe('public');
    simulateUnmigratedCouponSchema.value = false;
  });
});
