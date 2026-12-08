-- =============================================================================
-- Align loyalty CHECK constraints on profiles & loyalty_transactions
-- Idempotent & non-destructive: permits both legacy and canonical values
-- =============================================================================

ALTER TABLE IF EXISTS public.profiles
  DROP CONSTRAINT IF EXISTS profiles_loyalty_tier_check;

ALTER TABLE IF EXISTS public.profiles
  ADD CONSTRAINT profiles_loyalty_tier_check
  CHECK (loyalty_tier IS NULL OR lower(loyalty_tier) IN ('bronze', 'silver', 'gold', 'platinum'));

ALTER TABLE IF EXISTS public.loyalty_transactions
  DROP CONSTRAINT IF EXISTS loyalty_transactions_type_check;

ALTER TABLE IF EXISTS public.loyalty_transactions
  ADD CONSTRAINT loyalty_transactions_type_check
  CHECK (
    type IN (
      'earn',
      'redeem',
      'expire',
      'adjust',
      'referral',
      'review',
      'signup',
      'earn_purchase',
      'earn_signup',
      'earn_review',
      'earn_referral',
      'earn_birthday',
      'earn_social',
      'earn_manual',
      'redeem_discount',
      'redeem_shipping',
      'redeem_gift'
    )
  );
