export type CancellationRequestStatus = 'pending' | 'approved' | 'rejected';

export interface OrderCancellationRequest {
  status: CancellationRequestStatus;
  reason: string;
  requested_at: string;
  requested_by: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  admin_note?: string | null;
}

const VALID_STATUSES = new Set<CancellationRequestStatus>(['pending', 'approved', 'rejected']);

export function extractCancellationRequest(metadata: unknown): OrderCancellationRequest | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return null;
  }

  const record = metadata as Record<string, unknown>;
  const raw = record['cancellation_request'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const req = raw as Record<string, unknown>;
  const statusVal = typeof req['status'] === 'string' ? req['status'].toLowerCase() : '';
  if (!VALID_STATUSES.has(statusVal as CancellationRequestStatus)) {
    return null;
  }

  const reason = typeof req['reason'] === 'string' ? req['reason'] : '';
  const requested_at = typeof req['requested_at'] === 'string' ? req['requested_at'] : '';
  const requested_by = typeof req['requested_by'] === 'string' ? req['requested_by'] : '';
  const reviewed_at = typeof req['reviewed_at'] === 'string' ? req['reviewed_at'] : null;
  const reviewed_by = typeof req['reviewed_by'] === 'string' ? req['reviewed_by'] : null;
  const admin_note = typeof req['admin_note'] === 'string' ? req['admin_note'] : null;

  return {
    status: statusVal as CancellationRequestStatus,
    reason,
    requested_at,
    requested_by,
    reviewed_at,
    reviewed_by,
    admin_note,
  };
}

export function hasPendingCancellationRequest(metadata: unknown): boolean {
  return extractCancellationRequest(metadata)?.status === 'pending';
}
