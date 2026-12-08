import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  ordersMap,
  shipmentsMap,
  returnsMap,
  mockRpc,
  mockAuthUser,
  mockRequireAdminRole,
  mockExecuteGatewayRefundInternal,
  mockCancelShiprocketShipment,
  mockSendOrderCancelledNotification,
} = vi.hoisted(() => ({
  ordersMap: new Map<string, any>(),
  shipmentsMap: new Map<string, any>(),
  returnsMap: new Map<string, any>(),
  mockRpc: vi.fn(),
  mockAuthUser: vi.fn(),
  mockRequireAdminRole: vi.fn(),
  mockExecuteGatewayRefundInternal: vi.fn(),
  mockCancelShiprocketShipment: vi.fn(),
  mockSendOrderCancelledNotification: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => ({
    auth: { getUser: mockAuthUser },
  })),
}));

vi.mock('@/lib/supabase/admin-auth', () => ({
  OPS_ADMIN_ROLES: ['super_admin', 'admin', 'ops_manager'],
  requireAdminRole: (...args: any[]) => mockRequireAdminRole(...args),
  logAdminAction: vi.fn(async () => {}),
}));

vi.mock('@/lib/services/payment-lifecycle', () => ({
  executeGatewayRefundInternal: (...args: any[]) => mockExecuteGatewayRefundInternal(...args),
}));

vi.mock('@/lib/services/logistics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/logistics')>();
  return {
    ...actual,
    cancelShiprocketShipment: (...args: any[]) => mockCancelShiprocketShipment(...args),
  };
});

vi.mock('@/lib/actions/notifications', () => ({
  sendOrderCancelledNotification: (...args: any[]) => mockSendOrderCancelledNotification(...args),
  sendShipmentLifecycleNotification: vi.fn(async () => {}),
}));

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    rpc: (...args: any[]) => mockRpc(...args),
    from: vi.fn((table: string) => {
      if (table === 'orders') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              maybeSingle: vi.fn(async () => {
                const found = Array.from(ordersMap.values()).find((o) =>
                  Object.entries(filters).every(([k, v]) => o[k] === v)
                );
                return { data: found ?? null, error: null };
              }),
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

      if (table === 'shipments') {
        return {
          select: vi.fn(() => {
            const filters: Record<string, any> = {};
            let neqCol = '';
            let neqVal: any;
            const chain: any = {
              eq: vi.fn((col: string, val: any) => {
                filters[col] = val;
                return chain;
              }),
              neq: vi.fn((col: string, val: any) => {
                neqCol = col;
                neqVal = val;
                return chain;
              }),
              order: vi.fn(() => chain),
              limit: vi.fn(() => chain),
              maybeSingle: vi.fn(async () => {
                const found = Array.from(shipmentsMap.values()).find(
                  (s) =>
                    Object.entries(filters).every(([k, v]) => s[k] === v) &&
                    (!neqCol || s[neqCol] !== neqVal)
                );
                return { data: found ?? null, error: null };
              }),
            };
            return chain;
          }),
          update: vi.fn((patch: any) => ({
            eq: vi.fn(async (_col: string, id: string) => {
              const existing = shipmentsMap.get(id);
              if (existing) shipmentsMap.set(id, { ...existing, ...patch });
              return { error: null };
            }),
          })),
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
              maybeSingle: vi.fn(async () => {
                const found = Array.from(returnsMap.values()).find((r) =>
                  Object.entries(filters).every(([k, v]) => r[k] === v)
                );
                return { data: found ?? null, error: null };
              }),
              single: vi.fn(async () => {
                const found = Array.from(returnsMap.values()).find((r) =>
                  Object.entries(filters).every(([k, v]) => r[k] === v)
                );
                return { data: found ?? null, error: found ? null : { message: 'Not found' } };
              }),
            };
            return chain;
          }),
          insert: vi.fn((row: any) => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => {
                const created = { id: `ret-${returnsMap.size + 1}`, ...row };
                returnsMap.set(created.id, created);
                return { data: created, error: null };
              }),
            })),
          })),
          update: vi.fn((patch: any) => ({
            eq: vi.fn((_col: string, id: string) => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => {
                  const existing = returnsMap.get(id);
                  if (!existing) return { data: null, error: { message: 'Not found' } };
                  const updated = { ...existing, ...patch };
                  returnsMap.set(id, updated);
                  return { data: updated, error: null };
                }),
              })),
            })),
          })),
        };
      }

      return {};
    }),
  },
}));

import {
  cancelCustomerOrder,
  requestCustomerOrderCancellation,
  submitCustomerReturnRequest,
} from '@/lib/actions/customer-orders';
import {
  approveCancellationRequest,
  rejectCancellationRequest,
} from '@/lib/actions/admin-orders';
import { updateReturnStatus } from '@/lib/actions/returns';

describe('Order Cancel & Return Request -> Admin Approval Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ordersMap.clear();
    shipmentsMap.clear();
    returnsMap.clear();

    mockRpc.mockResolvedValue({ data: null, error: null });
    mockAuthUser.mockResolvedValue({
      data: { user: { id: 'cust-1', email: 'customer@example.com' } },
      error: null,
    });
    mockRequireAdminRole.mockResolvedValue({
      authorized: false,
      userId: null,
      error: 'Unauthorized',
    });
    mockExecuteGatewayRefundInternal.mockResolvedValue({ success: true, refundId: 'rfnd_123' });
    mockCancelShiprocketShipment.mockResolvedValue({ success: true });
    mockSendOrderCancelledNotification.mockResolvedValue(undefined);

    const ORDER_UUID = '11111111-1111-4111-8111-111111111111';
    ordersMap.set(ORDER_UUID, {
      id: ORDER_UUID,
      order_number: 'ORD-ANG-1001',
      user_id: 'cust-1',
      email: 'customer@example.com',
      status: 'confirmed',
      payment_status: 'paid',
      payment_method: 'razorpay',
      total_amount: 4999,
      tracking_number: 'AWB1001',
      tracking_url: 'https://shiprocket.co/tracking/AWB1001',
      metadata: {},
      order_items: [
        {
          id: 'item-1',
          order_id: ORDER_UUID,
          product_id: null,
          product_name: 'Ivory Modal Silk Kurti',
          quantity: 1,
          unit_price: 4999,
          total_price: 4999,
        },
      ],
    });

    shipmentsMap.set('ship-1', {
      id: 'ship-1',
      order_id: ORDER_UUID,
      shiprocket_order_id: '9001',
      awb_code: 'AWB1001',
      shipment_status: 'awb_assigned',
    });
  });

  const ORDER_ID = '11111111-1111-4111-8111-111111111111';

  it('creates a pending cancellation request without cancelling the order, releasing stock, or refunding', async () => {
    const res = await requestCustomerOrderCancellation(ORDER_ID, 'Ordered wrong size');

    expect(res.success).toBe(true);
    expect(res.requestStatus).toBe('pending');
    expect(res.cancellationRequest?.status).toBe('pending');
    expect(res.cancellationRequest?.reason).toBe('Ordered wrong size');

    const stored = ordersMap.get(ORDER_ID);
    expect(stored.status).toBe('confirmed');
    expect(stored.metadata.cancellation_request.status).toBe('pending');
    expect(mockCancelShiprocketShipment).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockExecuteGatewayRefundInternal).not.toHaveBeenCalled();
    expect(mockSendOrderCancelledNotification).not.toHaveBeenCalled();
  });

  it('prevents duplicate cancellation requests while a request is pending', async () => {
    const first = await cancelCustomerOrder('ORD-ANG-1001', 'First request');
    expect(first.success).toBe(true);

    const second = await requestCustomerOrderCancellation(ORDER_ID, 'Second request');
    expect(second.success).toBe(false);
    expect(second.error).toMatch(/already pending admin approval/i);
  });

  it('blocks non-admin callers from approving or rejecting cancellation requests', async () => {
    await requestCustomerOrderCancellation(ORDER_ID, 'Need to cancel');

    mockRequireAdminRole.mockResolvedValue({ authorized: false, userId: null, error: 'Unauthorized' });

    const approveRes = await approveCancellationRequest(ORDER_ID, 'Trying bypass');
    expect(approveRes.success).toBe(false);
    expect(approveRes.error).toMatch(/Unauthorized/i);

    const rejectRes = await rejectCancellationRequest(ORDER_ID, 'Trying bypass');
    expect(rejectRes.success).toBe(false);
    expect(rejectRes.error).toMatch(/Unauthorized/i);

    expect(ordersMap.get(ORDER_ID).status).toBe('confirmed');
  });

  it('executes Shiprocket cancel, inventory release, gateway refund, and notification when admin approves', async () => {
    await requestCustomerOrderCancellation(ORDER_ID, 'Event postponed');

    mockRequireAdminRole.mockResolvedValue({
      authorized: true,
      userId: 'admin-1',
      role: 'admin',
    });

    const approveRes = await approveCancellationRequest(ORDER_ID, 'Verified before dispatch');
    expect(approveRes.success).toBe(true);
    expect(approveRes.refundInitiated).toBe(true);
    expect(approveRes.cancellationRequest?.status).toBe('approved');
    expect(approveRes.cancellationRequest?.admin_note).toBe('Verified before dispatch');

    const stored = ordersMap.get(ORDER_ID);
    expect(stored.status).toBe('cancelled');
    expect(stored.tracking_number).toBeNull();
    expect(stored.metadata.cancellation_request.status).toBe('approved');
    expect(shipmentsMap.get('ship-1').shipment_status).toBe('cancelled');
    expect(mockCancelShiprocketShipment).toHaveBeenCalledWith({
      shiprocketOrderId: '9001',
      awbCode: 'AWB1001',
    });
    expect(mockRpc).toHaveBeenCalledWith('release_order_inventory', { p_order_id: ORDER_ID });
    expect(mockExecuteGatewayRefundInternal).toHaveBeenCalledTimes(1);
    expect(mockSendOrderCancelledNotification).toHaveBeenCalledWith(ORDER_ID, 'Event postponed');
  });

  it('keeps order active without cancelling shipment or stock when admin rejects cancellation request', async () => {
    await requestCustomerOrderCancellation(ORDER_ID, 'Changed mind');

    mockRequireAdminRole.mockResolvedValue({
      authorized: true,
      userId: 'admin-1',
      role: 'admin',
    });

    const rejectRes = await rejectCancellationRequest(ORDER_ID, 'Already packed for pickup');
    expect(rejectRes.success).toBe(true);
    expect(rejectRes.cancellationRequest?.status).toBe('rejected');
    expect(rejectRes.cancellationRequest?.admin_note).toBe('Already packed for pickup');

    const stored = ordersMap.get(ORDER_ID);
    expect(stored.status).toBe('confirmed');
    expect(stored.metadata.cancellation_request.status).toBe('rejected');
    expect(mockCancelShiprocketShipment).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockExecuteGatewayRefundInternal).not.toHaveBeenCalled();
  });

  it('requires admin approval for customer return requests (customer starts as requested; admin approves/rejects)', async () => {
    const order = ordersMap.get(ORDER_ID);
    order.status = 'delivered';

    const returnReq = await submitCustomerReturnRequest({
      orderId: ORDER_ID,
      orderItemId: 'item-1',
      type: 'return',
      reason: 'size',
      reasonDetail: 'Slightly loose fit',
      pickupAddress: {
        name: 'Priya Sharma',
        phone: '9876543210',
        address: '12 Heritage Lane',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
      },
    });

    expect(returnReq.success).toBe(true);
    expect(returnReq.returnRecord?.status).toBe('requested');
    expect(mockExecuteGatewayRefundInternal).not.toHaveBeenCalled();

    const retId = returnReq.returnRecord!.id;

    // Non-admin cannot approve return
    mockRequireAdminRole.mockResolvedValue({
      authorized: false,
      userId: null,
      error: 'Unauthorized',
    });
    const denied = await updateReturnStatus(retId, 'approved', 'Should fail');
    expect(denied.success).toBe(false);
    expect(returnsMap.get(retId).status).toBe('requested');

    // Admin approves return (note: updateReturnStatus and getReturn both check requireAdminRole)
    mockRequireAdminRole.mockResolvedValue({
      authorized: true,
      userId: 'admin-1',
      role: 'admin',
    });
    const approved = await updateReturnStatus(retId, 'approved', 'Eligible within return policy');
    expect(approved.success).toBe(true);
    expect(approved.return?.status).toBe('approved');
  });
});
