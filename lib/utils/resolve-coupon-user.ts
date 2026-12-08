import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import type { CouponUserIdentity } from './coupon-access';

export async function resolveCouponUserById(
  userId?: string | null,
  fallbackEmail?: string | null,
  fallbackFullName?: string | null
): Promise<CouponUserIdentity | null> {
  if (!userId) return null;

  try {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name')
      .eq('id', userId)
      .maybeSingle();

    return {
      id: userId,
      email: profile?.email || fallbackEmail || null,
      full_name: profile?.full_name || fallbackFullName || null,
    };
  } catch {
    return {
      id: userId,
      email: fallbackEmail || null,
      full_name: fallbackFullName || null,
    };
  }
}

export async function resolveSessionCouponUserIdentity(): Promise<CouponUserIdentity | null> {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user?.id) return null;

    const metaName =
      (user.user_metadata?.['full_name'] as string | undefined) ||
      (user.user_metadata?.['name'] as string | undefined) ||
      null;

    return resolveCouponUserById(user.id, user.email || null, metaName);
  } catch {
    return null;
  }
}
