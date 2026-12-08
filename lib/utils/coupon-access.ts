export type CouponVisibility = 'public' | 'private';

export interface CouponAccessRecord {
  visibility?: string | null;
  assigned_user_id?: string | null;
  assigned_username?: string | null;
  is_active?: boolean;
  valid_from?: string | null;
  valid_until?: string | null;
  usage_limit?: number | null;
  usage_count?: number | null;
}

export interface CouponUserIdentity {
  id?: string | null;
  email?: string | null;
  full_name?: string | null;
}

export function normalizeCouponVisibility(value?: string | null): CouponVisibility {
  return typeof value === 'string' && value.trim().toLowerCase() === 'private'
    ? 'private'
    : 'public';
}

export function isCouponAccessibleToUser(
  coupon: CouponAccessRecord,
  user?: CouponUserIdentity | null
): boolean {
  if (normalizeCouponVisibility(coupon.visibility) === 'public') {
    return true;
  }

  if (!user?.id) {
    return false;
  }

  if (coupon.assigned_user_id) {
    return coupon.assigned_user_id === user.id;
  }

  const assignedUsername =
    typeof coupon.assigned_username === 'string'
      ? coupon.assigned_username.trim().toLowerCase()
      : '';

  if (!assignedUsername) {
    return false;
  }

  const userEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  const userFullName =
    typeof user.full_name === 'string' ? user.full_name.trim().toLowerCase() : '';
  const emailHandle = userEmail ? userEmail.split('@')[0]?.trim().toLowerCase() || '' : '';

  return (
    (Boolean(userEmail) && assignedUsername === userEmail) ||
    (Boolean(userFullName) && assignedUsername === userFullName) ||
    (Boolean(emailHandle) && assignedUsername === emailHandle)
  );
}

export function isCouponActiveNow(
  coupon: CouponAccessRecord,
  now: Date = new Date()
): boolean {
  if (coupon.is_active === false) {
    return false;
  }
  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return false;
  }
  if (coupon.valid_until && new Date(coupon.valid_until) < now) {
    return false;
  }
  if (
    typeof coupon.usage_limit === 'number' &&
    coupon.usage_limit > 0 &&
    Number(coupon.usage_count ?? 0) >= coupon.usage_limit
  ) {
    return false;
  }
  return true;
}
