import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockGetUser, mockFrom } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
}));

// Deliberately throw if raw next/cache revalidatePath is invoked directly outside request context
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(() => {
    throw new Error('staticGenerationAsyncStorage missing');
  }),
  revalidateTag: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: (...args: any[]) => mockFrom(...args),
  },
}));

vi.mock('@/lib/utils/rate-limit', () => ({
  checkRateLimitAsync: vi.fn(async () => ({ allowed: true, remaining: 14, resetAt: Date.now() + 60000 })),
}));

import { createOrderReceiptToken } from '@/lib/utils/order-access-token';
import { submitCustomerOrderReview } from '@/lib/actions/customer-orders';

describe('Post-Payment Customer Order Review Flow', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env['ORDER_TOKEN_SECRET'] = 'test_order_token_secret_for_reviews_123456';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('allows verified review immediately once payment is received (paid & confirmed) and handles guest receipt tokens safely', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });

    const orderId = '11111111-1111-4111-8111-111111111111';
    const productId = '22222222-2222-4222-8222-222222222222';
    const orderItemId = '33333333-3333-4333-8333-333333333333';
    const customerEmail = 'ananya@example.com';
    const receiptToken = createOrderReceiptToken(orderId, customerEmail);

    const mockOrder = {
      id: orderId,
      order_number: 'AF-TEST-101',
      user_id: null,
      email: customerEmail,
      status: 'confirmed',
      payment_status: 'paid',
      shipping_address: { firstName: 'Ananya', lastName: 'Rao' },
      order_items: [{ id: orderItemId, product_id: productId, product_name: 'Mulberry Silk Saree' }],
    };

    const insertedReview = {
      id: 'rev-1',
      rating: 5,
      title: 'Exquisite drape',
      body: 'Loved the craftsmanship and swift Razorpay confirmation.',
      quality_rating: 5,
      fit_rating: 5,
      created_at: new Date().toISOString(),
    };

    mockFrom.mockImplementation((table: string) => {
      if (table === 'orders') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: mockOrder, error: null }),
        };
      }
      if (table === 'products') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: { slug: 'mulberry-silk-saree' }, error: null }),
        };
      }
      if (table === 'reviews') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: insertedReview, error: null }),
          }),
        };
      }
      return {};
    });

    const result = await submitCustomerOrderReview({
      orderId,
      orderItemId,
      productId,
      rating: 5,
      title: 'Exquisite drape',
      body: 'Loved the craftsmanship and swift Razorpay confirmation.',
      receiptToken,
    });

    expect(result.success).toBe(true);
    expect(result.review?.id).toBe('rev-1');
    expect(result.review?.rating).toBe(5);
  });

  it('rejects reviews for unpaid pending or cancelled orders', async () => {
    const userId = '44444444-4444-4444-8444-444444444444';
    mockGetUser.mockResolvedValue({
      data: { user: { id: userId, email: 'ananya@example.com' } },
    });

    const orderId = '11111111-1111-4111-8111-111111111112';
    const orderItemId = '33333333-3333-4333-8333-333333333334';

    mockFrom.mockImplementation((table: string) => {
      if (table === 'orders') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: orderId,
              order_number: 'AF-TEST-102',
              user_id: userId,
              email: 'ananya@example.com',
              status: 'pending',
              payment_status: 'pending',
              order_items: [{ id: orderItemId, product_id: '22222222-2222-4222-8222-222222222222' }],
            },
            error: null,
          }),
        };
      }
      return {};
    });

    const unpaidRes = await submitCustomerOrderReview({
      orderId,
      orderItemId,
      productId: '22222222-2222-4222-8222-222222222222',
      rating: 4,
      title: 'Pending payment',
      body: 'Should not succeed before payment.',
    });

    expect(unpaidRes.success).toBe(false);
    expect(unpaidRes.error).toMatch(/once payment is received or after delivery/i);
  });
});
