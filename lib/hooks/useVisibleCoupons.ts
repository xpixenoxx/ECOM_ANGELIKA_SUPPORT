'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/hooks/useAuth';

export interface StorefrontVisibleCoupon {
  code: string;
  name: string;
  type: string;
  value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  valid_until: string | null;
  first_order_only: boolean;
  is_private: boolean;
}

export function formatCouponOfferLabel(coupon: Pick<StorefrontVisibleCoupon, 'type' | 'value'>): string {
  if (coupon.type === 'free_shipping') return 'FREE SHIPPING';
  if (coupon.type === 'percentage') return `${coupon.value}% OFF`;
  return `₹${Number(coupon.value || 0).toLocaleString('en-IN')} OFF`;
}

export function useVisibleCoupons() {
  const { user } = useAuth();
  const [coupons, setCoupons] = useState<StorefrontVisibleCoupon[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetch('/api/coupons', {
      method: 'GET',
      headers: { 'Cache-Control': 'no-store' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (json?.success && Array.isArray(json.coupons)) {
          setCoupons(json.coupons);
        } else {
          setCoupons([]);
        }
      })
      .catch(() => {
        if (active) setCoupons([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  return { coupons, loading };
}
