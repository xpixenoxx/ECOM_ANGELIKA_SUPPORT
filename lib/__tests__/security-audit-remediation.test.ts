import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  contentBlocksMap,
  profilesMap,
  mockAdminUpdate,
  mockGenerateLink,
  mockVerifyOtp,
  mockGetUser,
  mockRequireAdminRole,
  mockGetAdminClient,
} = vi.hoisted(() => ({
  contentBlocksMap: new Map<string, any>(),
  profilesMap: new Map<string, any>(),
  mockAdminUpdate: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockVerifyOtp: vi.fn(),
  mockGetUser: vi.fn(),
  mockRequireAdminRole: vi.fn(),
  mockGetAdminClient: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(() => ({
    get: (name: string) => {
      if (name.toLowerCase() === 'cf-connecting-ip') return '203.0.113.42';
      return null;
    },
  })),
  cookies: vi.fn(() => ({
    get: vi.fn(() => null),
    set: vi.fn(),
    delete: vi.fn(),
    getAll: vi.fn(() => []),
  })),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock('@/lib/email/resend', () => ({
  sendEmailViaResend: vi.fn(async () => ({ success: true, id: 'resend_mock' })),
  isResendConfigured: vi.fn(() => true),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
      verifyOtp: mockVerifyOtp,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => ({
            order: vi.fn(async () => ({ data: [], error: null })),
          })),
        })),
      })),
    })),
  })),
  createPublicClient: vi.fn(),
}));

vi.mock('@/lib/supabase/admin-auth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/supabase/admin-auth')>(
    '@/lib/supabase/admin-auth'
  );
  return {
    ...actual,
    requireAdminRole: (...args: any[]) => mockRequireAdminRole(...args),
    getAdminClient: (...args: any[]) => mockGetAdminClient(...args),
    logAdminAction: vi.fn(async () => {}),
  };
});

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        generateLink: (...args: any[]) => mockGenerateLink(...args),
        createUser: vi.fn(),
      },
    },
    from: vi.fn((table: string) => {
      if (table === 'content_blocks') {
        return {
          upsert: vi.fn(async (row: any) => {
            contentBlocksMap.set(row.key, { id: `cb_${row.key}`, ...row });
            return { data: row, error: null };
          }),
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                if (filters['key']) {
                  return { data: contentBlocksMap.get(filters['key']) || null, error: null };
                }
                return { data: null, error: null };
              }),
            };
            return chain;
          }),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (col: string, val: any) => {
              if (col === 'id') {
                for (const [k, v] of contentBlocksMap.entries()) {
                  if (v.id === val) {
                    contentBlocksMap.set(k, { ...v, ...patch });
                  }
                }
              }
              return { error: null };
            }),
          })),
          delete: vi.fn(() => ({
            eq: vi.fn(async (col: string, val: any) => {
              if (col === 'key') contentBlocksMap.delete(val);
              if (col === 'id') {
                for (const [k, v] of contentBlocksMap.entries()) {
                  if (v.id === val) contentBlocksMap.delete(k);
                }
              }
              return { error: null };
            }),
          })),
        };
      }

      if (table === 'profiles') {
        return {
          select: vi.fn(() => {
            let targetEmail = '';
            const chain: any = {
              ilike: vi.fn((_col: string, val: string) => {
                targetEmail = String(val).toLowerCase();
                return chain;
              }),
              maybeSingle: vi.fn(async () => ({
                data: profilesMap.get(targetEmail) || null,
                error: null,
              })),
            };
            return chain;
          }),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (col: string, val: any) => {
              mockAdminUpdate(patch, col, val);
              return { error: null };
            }),
          })),
        };
      }

      if (table === 'store_settings') {
        return {
          select: vi.fn(() => ({
            limit: vi.fn(() => ({
              maybeSingle: vi.fn(async () => ({ data: { id: 'settings_1' }, error: null })),
            })),
          })),
        };
      }

      return {
        select: vi.fn(() => ({ maybeSingle: vi.fn(async () => ({ data: null, error: null })) })),
      };
    }),
  },
}));

describe('Security Audit Remediation Regression Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    contentBlocksMap.clear();
    profilesMap.clear();
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockRequireAdminRole.mockResolvedValue({
      authorized: false,
      error: 'Forbidden: Staff role required',
      userId: 'cust-1',
      email: 'customer@example.com',
      role: 'customer',
    });
    mockGetAdminClient.mockResolvedValue({
      supabase: {
        from: vi.fn(),
      },
      isAdmin: true,
      userId: 'admin-1',
      role: 'admin',
    });
  });

  it('CRIT-01: payments.ts does not export confirmAndMarkOrderPaid, handleRazorpayWebhook, or legacy Stripe actions, and executeGatewayRefund enforces OPS_ADMIN_ROLES', async () => {
    const paymentActions = (await import('@/lib/actions/payments')) as Record<string, unknown>;
    expect(paymentActions['confirmAndMarkOrderPaid']).toBeUndefined();
    expect(paymentActions['handleRazorpayWebhook']).toBeUndefined();
    expect(paymentActions['createStripePaymentIntent']).toBeUndefined();
    expect(paymentActions['verifyStripePayment']).toBeUndefined();

    const refundRes = await (paymentActions['executeGatewayRefund'] as any)({
      orderId: '11111111-1111-4111-8111-111111111111',
      reason: 'Customer requested cancellation',
    });
    expect(refundRes.success).toBe(false);
    expect(String(refundRes.error || '')).toMatch(/forbidden|unauthorized|staff/i);
  });

  it('CRIT-03a: checkout OTP never downgrades admin role and never mints email session on unlinked mobile OTP', async () => {
    const { sendCheckoutOtp, verifyCheckoutOtpAndSignIn } = await import('@/lib/actions/checkout-otp');

    // Case 1: Existing admin account verifying checkout OTP retains admin role & receives zero profile downgrade or magiclink session
    profilesMap.set('founder@angelikafashions.com', {
      id: 'admin-uuid-1',
      full_name: 'Founder',
      phone: '9876543210',
      role: 'admin',
    });

    const sentAdmin = await sendCheckoutOtp({
      email: 'founder@angelikafashions.com',
      phone: '9876543210',
      fullName: 'Founder',
    });
    expect(sentAdmin.success).toBe(true);

    const { sendEmailViaResend } = await import('@/lib/email/resend');
    const lastCall = vi.mocked(sendEmailViaResend).mock.calls.at(-1)?.[0];
    const otpMatch = String(lastCall?.text || '').match(/\b(\d{6})\b/);
    expect(otpMatch?.[1]).toBeTruthy();
    const adminOtp = otpMatch?.[1] || '';

    const adminVerify = await verifyCheckoutOtpAndSignIn({
      email: 'founder@angelikafashions.com',
      phone: '9876543210',
      otp: adminOtp,
    });
    expect(adminVerify.success).toBe(true);
    expect(adminVerify.checkoutVerificationToken).toBeTruthy();
    expect(mockAdminUpdate).not.toHaveBeenCalled();
    expect(mockGenerateLink).not.toHaveBeenCalled();

    // Case 2: Mobile SMS OTP for a victim customer email whose phone doesn't match NEVER mints magiclink session
    profilesMap.set('victim@example.com', {
      id: 'victim-uuid-1',
      full_name: 'Victim Patron',
      phone: '9111111111',
      role: 'customer',
    });

    const prevEnv = process.env.NODE_ENV;
    (process.env as any).NODE_ENV = 'test';
    const otpKey = 'otp_checkout_victim_example_com';
    await sendCheckoutOtp({
      email: 'victim@example.com',
      phone: '9888888888',
      fullName: 'Attacker Name',
    });
    const stored = contentBlocksMap.get(otpKey);
    expect(stored).toBeDefined();
    stored.content.deliveryChannel = 'mobile';
    contentBlocksMap.set(otpKey, stored);

    const lastVictimEmail = vi.mocked(sendEmailViaResend).mock.calls.at(-1)?.[0];
    const victimOtpMatch = String(lastVictimEmail?.text || '').match(/\b(\d{6})\b/);
    expect(victimOtpMatch?.[1]).toBeTruthy();
    const victimOtp = victimOtpMatch?.[1] || '';

    const victimVerify = await verifyCheckoutOtpAndSignIn({
      email: 'victim@example.com',
      phone: '9888888888',
      otp: victimOtp,
    });
    expect(victimVerify.success).toBe(true);
    expect(mockGenerateLink).not.toHaveBeenCalled();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
    (process.env as any).NODE_ENV = prevEnv;
  });

  it('CRIT-03b: 6-digit passwordless login OTP blocks admin/staff accounts', async () => {
    const { sendLoginOtp } = await import('@/lib/actions/auth-otp');
    profilesMap.set('ops@angelikafashions.com', {
      id: 'staff-1',
      full_name: 'Boutique Manager',
      role: 'manager',
    });

    const res = await sendLoginOtp('ops@angelikafashions.com');
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/staff accounts|admin portal/i);
    expect(contentBlocksMap.has('otp_login_ops_angelikafashions_com')).toBe(false);
  });

  it('CRIT-03c & MED-06: createOrder rejects duplicate variant_id totals > 10 and unverified guest COD orders', async () => {
    const { createOrder } = await import('@/lib/actions/checkout');
    const dupVariantId = '22222222-2222-4222-8222-222222222222';

    const unverifiedCod = await createOrder({
      email: 'guest@example.com',
      phone: '9876543210',
      paymentMethod: 'cod',
      shippingAddress: {
        firstName: 'Aarav',
        lastName: 'Sharma',
        address1: '12 Jubilee Hills Road',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500033',
        country: 'India',
        phone: '9876543210',
      },
      items: [
        {
          id: 'item-1',
          product_id: '33333333-3333-4333-8333-333333333333',
          variant_id: dupVariantId,
          product_name: 'Kanjivaram Silk Saree',
          size: 'Free Size',
          color: 'Gold',
          color_hex: '#C9A84C',
          quantity: 1,
          price: 1500000,
          image: '/images/logo.png',
          is_vidyas_pick: true,
          inventory_quantity: 20,
          max_quantity: 10,
        },
      ],
    });
    expect(unverifiedCod.success).toBe(false);
    expect(String(unverifiedCod.error || '')).toMatch(/otp verification/i);

    const { createCheckoutVerificationToken } = await import('@/lib/utils/order-access-token');
    const token = createCheckoutVerificationToken('guest@example.com', '9876543210');

    const dupSumOrder = await createOrder({
      email: 'guest@example.com',
      phone: '9876543210',
      paymentMethod: 'cod',
      checkoutVerificationToken: token,
      shippingAddress: {
        firstName: 'Aarav',
        lastName: 'Sharma',
        address1: '12 Jubilee Hills Road',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500033',
        country: 'India',
        phone: '9876543210',
      },
      items: [
        {
          id: 'item-2a',
          product_id: '33333333-3333-4333-8333-333333333333',
          variant_id: dupVariantId,
          product_name: 'Kanjivaram Silk Saree',
          size: 'Free Size',
          color: 'Gold',
          color_hex: '#C9A84C',
          quantity: 6,
          price: 1500000,
          image: '/images/logo.png',
          is_vidyas_pick: true,
          inventory_quantity: 20,
          max_quantity: 10,
        },
        {
          id: 'item-2b',
          product_id: '33333333-3333-4333-8333-333333333333',
          variant_id: dupVariantId,
          product_name: 'Kanjivaram Silk Saree',
          size: 'Free Size',
          color: 'Gold',
          color_hex: '#C9A84C',
          quantity: 6,
          price: 1500000,
          image: '/images/logo.png',
          is_vidyas_pick: true,
          inventory_quantity: 20,
          max_quantity: 10,
        },
      ],
    });
    expect(dupSumOrder.success).toBe(false);
    expect(String(dupSumOrder.error || '')).toMatch(/between 1 and 10/i);
  });

  it('CRIT-04: reserved internal content_blocks keys are rejected from admin CMS mutations', async () => {
    const { isReservedSystemBlockKey } = await import('@/lib/utils/content-block-guard');
    expect(isReservedSystemBlockKey('otp_login_user_example_com')).toBe(true);
    expect(isReservedSystemBlockKey('inquiry_123')).toBe(true);
    expect(isReservedSystemBlockKey('circle_sub_test')).toBe(true);
    expect(isReservedSystemBlockKey('homepage_hero_banner')).toBe(false);

    const { createContentBlock } = await import('@/lib/actions/content-blocks');
    const res = await createContentBlock({
      key: 'otp_login_stolen',
      title: 'Attempted overwrite',
      type: 'custom',
      content: { title: 'x' },
      is_active: true,
    });
    expect(res.success).toBe(false);
    expect(String(res.error || '')).toMatch(/reserved/i);
  });

  it('HIGH-05: CSRF verifySameOrigin rejects missing Origin/Referer on POST and ignores spoofed x-forwarded-host', async () => {
    const { verifySameOrigin } = await import('@/lib/utils/csrf');

    const missingOriginReq = new Request('https://angelikafashions.com/api/admin/orders', {
      method: 'POST',
      headers: { host: 'angelikafashions.com' },
    });
    expect(verifySameOrigin(missingOriginReq).ok).toBe(false);

    const spoofedFwdHostReq = new Request('https://angelikafashions.com/api/admin/orders', {
      method: 'POST',
      headers: {
        host: 'angelikafashions.com',
        'x-forwarded-host': 'evil.attacker.com',
        origin: 'https://evil.attacker.com',
      },
    });
    expect(verifySameOrigin(spoofedFwdHostReq).ok).toBe(false);

    const validReq = new Request('https://angelikafashions.com/api/admin/orders', {
      method: 'POST',
      headers: {
        host: 'angelikafashions.com',
        origin: 'https://angelikafashions.com',
      },
    });
    expect(verifySameOrigin(validReq).ok).toBe(true);
  });

  it('MED-04: retired Stripe endpoints return 410 Gone', async () => {
    const { POST } = await import('@/app/api/payments/create-stripe-intent/route');
    const response = await POST();
    expect(response.status).toBe(410);
  });
});
