export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  getLoyaltyProgramConfig,
  getPendingOrderLoyaltyForUserInternal,
  settleMaturedPendingOrderLoyaltyPointsInternal,
} from '@/lib/services/loyalty-engine';

/**
 * GET /api/loyalty/config
 *
 * Returns the live admin-configured loyalty earning rules, redemption rules,
 * direct checkout redemption policy (1 Loyalty Point = ₹1), and (if signed in)
 * the customer's authoritative points balance & tier.
 */
export async function GET() {
  try {
    const [config, authResult] = await Promise.all([
      getLoyaltyProgramConfig(),
      (async () => {
        try {
          const supabase = await createClient();
          const { data } = await supabase.auth.getUser();
          return data?.user ?? null;
        } catch {
          return null;
        }
      })(),
    ]);

    let userBalance: number | null = null;
    let userTier: string | null = null;
    let pendingPoints = 0;

    if (authResult?.id) {
      try {
        await settleMaturedPendingOrderLoyaltyPointsInternal(authResult.id);
      } catch {
        // Non-fatal settlement check
      }

      const [profRes, pendingRes] = await Promise.all([
        supabaseAdmin
          .from('profiles')
          .select('loyalty_points, loyalty_tier')
          .eq('id', authResult.id)
          .maybeSingle(),
        getPendingOrderLoyaltyForUserInternal(authResult.id),
      ]);

      const prof = profRes.data;
      if (prof) {
        userBalance = Math.max(0, Math.floor(Number(prof.loyalty_points ?? 0)));
        userTier = prof.loyalty_tier || 'bronze';
      } else {
        userBalance = 0;
        userTier = 'bronze';
      }
      pendingPoints = pendingRes.pendingPoints;
    }

    return NextResponse.json(
      {
        success: true,
        pointValueInr: config.pointValueInr,
        earningRules: config.earningRules,
        redemptionRules: config.redemptionRules,
        directCheckoutRedemption: config.directCheckoutRedemption,
        userBalance,
        userTier,
        pendingPoints,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    console.error('[/api/loyalty/config GET] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load loyalty configuration' },
      { status: 500 }
    );
  }
}
