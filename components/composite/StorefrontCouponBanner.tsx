'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, Check, Lock, Sparkles } from 'lucide-react';
import {
  useVisibleCoupons,
  formatCouponOfferLabel,
} from '@/lib/hooks/useVisibleCoupons';

export function StorefrontCouponBanner() {
  const { coupons, loading } = useVisibleCoupons();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (loading || coupons.length === 0) {
    return null;
  }

  const handleCopy = async (code: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(code);
      toast.success(`Coupon "${code}" copied — apply at bag or checkout!`);
      setTimeout(() => setCopiedCode(null), 2200);
    } catch {
      toast.error('Could not copy coupon code.');
    }
  };

  return (
    <section
      aria-label="Available Boutique Offers"
      className="bg-[#FAF8F5] border-y border-[#E5DEC9] py-6 sm:py-7"
    >
      <div className="container-custom px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C9A84C]" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#74590E]">
              Boutique Privileges &amp; Offers
            </span>
          </div>
          <span className="text-xs text-[#6B6256]">
            Tap any code to copy and apply at checkout
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {coupons.map((coupon) => {
            const isCopied = copiedCode === coupon.code;
            return (
              <div
                key={coupon.code}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#DFD5C0] bg-[#F3EFEA]/80 px-4 py-3 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold tracking-wider uppercase text-[#1A1A1A]">
                      {formatCouponOfferLabel(coupon)}
                    </span>
                    {coupon.is_private && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C9A84C]/20 border border-[#C9A84C]/40 px-2 py-0.5 text-[10px] font-semibold text-[#74590E]">
                        <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                        Private · For You
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#5C5347] truncate mt-0.5">
                    {coupon.name}
                    {coupon.min_order_amount > 0
                      ? ` · Min ₹${coupon.min_order_amount.toLocaleString('en-IN')}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(coupon.code)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#C9A84C] bg-[#FAF8F5] hover:bg-[#1A1A1A] hover:text-white hover:border-[#1A1A1A] px-3 py-1.5 text-xs font-mono font-bold tracking-wider text-[#74590E] transition-colors cursor-pointer"
                  aria-label={`Copy coupon code ${coupon.code}`}
                >
                  <span>{coupon.code}</span>
                  {isCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
