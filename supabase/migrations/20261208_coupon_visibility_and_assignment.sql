-- ============================================================================
-- Migration: Coupon Visibility (Public vs Private Assigned to Username)
-- Adds visibility, assigned_user_id, and assigned_username to public.coupons
-- and enforces private-coupon access inside reserve_coupon_for_order.
-- ============================================================================

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS assigned_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_username text NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'coupons_visibility_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons DROP CONSTRAINT coupons_visibility_check;
  END IF;

  ALTER TABLE public.coupons
    ADD CONSTRAINT coupons_visibility_check CHECK (visibility IN ('public', 'private'));
END $$;

CREATE INDEX IF NOT EXISTS idx_coupons_visibility_active
  ON public.coupons (visibility, is_active);

CREATE INDEX IF NOT EXISTS idx_coupons_assigned_user_id
  ON public.coupons (assigned_user_id);

CREATE INDEX IF NOT EXISTS idx_coupons_assigned_username_lower
  ON public.coupons (LOWER(assigned_username));

-- Enforce private coupon visibility atomically during order reservation
CREATE OR REPLACE FUNCTION public.reserve_coupon_for_order(
  p_code text,
  p_order_id uuid,
  p_subtotal numeric,
  p_user_id uuid DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_ttl_minutes integer DEFAULT 15
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  c public.coupons%ROWTYPE;
  v_discount numeric := 0;
  v_user_redemptions integer := 0;
  v_prior_orders integer := 0;
  v_existing public.coupon_redemptions%ROWTYPE;
  v_profile_email text := NULL;
  v_profile_name text := NULL;
  v_assigned_username text := NULL;
BEGIN
  SELECT * INTO v_existing
  FROM public.coupon_redemptions
  WHERE order_id = p_order_id AND status IN ('reserved', 'confirmed');

  IF FOUND THEN
    SELECT * INTO c FROM public.coupons WHERE id = v_existing.coupon_id;
    RETURN jsonb_build_object(
      'id', c.id,
      'code', c.code,
      'type', c.type,
      'value', c.value,
      'discount_amount', v_existing.discount_amount
    );
  END IF;

  SELECT * INTO c
  FROM public.coupons
  WHERE UPPER(code) = UPPER(TRIM(p_code))
  FOR UPDATE;

  IF NOT FOUND OR NOT c.is_active THEN
    RAISE EXCEPTION 'COUPON_INVALID:Coupon is invalid or inactive';
  END IF;

  IF COALESCE(c.visibility, 'public') = 'private' THEN
    IF p_user_id IS NULL THEN
      RAISE EXCEPTION 'COUPON_PRIVATE_FORBIDDEN:This coupon is private and not available for your account';
    END IF;

    IF c.assigned_user_id IS NOT NULL THEN
      IF p_user_id <> c.assigned_user_id THEN
        RAISE EXCEPTION 'COUPON_PRIVATE_FORBIDDEN:This coupon is private and not available for your account';
      END IF;
    ELSE
      SELECT email, full_name INTO v_profile_email, v_profile_name
      FROM public.profiles
      WHERE id = p_user_id;

      v_assigned_username := NULLIF(LOWER(TRIM(COALESCE(c.assigned_username, ''))), '');
      IF v_assigned_username IS NULL OR NOT (
        v_assigned_username = LOWER(TRIM(COALESCE(v_profile_email, '')))
        OR v_assigned_username = LOWER(TRIM(COALESCE(v_profile_name, '')))
        OR v_assigned_username = LOWER(TRIM(split_part(COALESCE(v_profile_email, ''), '@', 1)))
      ) THEN
        RAISE EXCEPTION 'COUPON_PRIVATE_FORBIDDEN:This coupon is private and not available for your account';
      END IF;
    END IF;
  END IF;

  IF c.valid_from IS NOT NULL AND c.valid_from::timestamptz > now() THEN
    RAISE EXCEPTION 'COUPON_NOT_STARTED:Coupon is not active yet';
  END IF;

  IF c.valid_until IS NOT NULL AND c.valid_until::timestamptz < now() THEN
    RAISE EXCEPTION 'COUPON_EXPIRED:Coupon has expired';
  END IF;

  IF c.usage_limit IS NOT NULL AND c.usage_count >= c.usage_limit THEN
    RAISE EXCEPTION 'COUPON_EXHAUSTED:Coupon usage limit reached';
  END IF;

  IF c.min_order_amount IS NOT NULL AND p_subtotal < c.min_order_amount THEN
    RAISE EXCEPTION 'COUPON_MIN_ORDER:Minimum order of Rs. % required', c.min_order_amount;
  END IF;

  IF c.user_limit IS NOT NULL AND c.user_limit > 0 AND (p_user_id IS NOT NULL OR p_email IS NOT NULL) THEN
    SELECT COUNT(*) INTO v_user_redemptions
    FROM public.coupon_redemptions cr
    WHERE cr.coupon_id = c.id
      AND cr.status IN ('reserved', 'confirmed')
      AND (
        (p_user_id IS NOT NULL AND cr.user_id = p_user_id)
        OR (p_email IS NOT NULL AND LOWER(cr.email) = LOWER(TRIM(p_email)))
      );

    IF v_user_redemptions >= c.user_limit THEN
      RAISE EXCEPTION 'COUPON_USER_LIMIT:You have already used this coupon the maximum number of times';
    END IF;
  END IF;

  IF COALESCE(c.first_order_only, false) AND (p_user_id IS NOT NULL OR p_email IS NOT NULL) THEN
    SELECT COUNT(*) INTO v_prior_orders
    FROM public.orders o
    WHERE o.id != p_order_id
      AND o.status != 'cancelled'
      AND (
        (p_user_id IS NOT NULL AND o.user_id = p_user_id)
        OR (p_email IS NOT NULL AND LOWER(o.email) = LOWER(TRIM(p_email)))
      );

    IF v_prior_orders > 0 THEN
      RAISE EXCEPTION 'COUPON_FIRST_ORDER_ONLY:This coupon is valid only on your first order';
    END IF;
  END IF;

  IF c.type = 'percentage' THEN
    v_discount := ROUND(p_subtotal * (c.value / 100.0));
    IF c.max_discount_amount IS NOT NULL AND v_discount > c.max_discount_amount THEN
      v_discount := c.max_discount_amount;
    END IF;
  ELSIF c.type = 'fixed' THEN
    v_discount := c.value;
  ELSE
    v_discount := 0;
  END IF;

  v_discount := LEAST(v_discount, p_subtotal);

  UPDATE public.coupons
  SET usage_count = usage_count + 1
  WHERE id = c.id;

  INSERT INTO public.coupon_redemptions (
    coupon_id, order_id, user_id, email, discount_amount, status, expires_at
  ) VALUES (
    c.id, p_order_id, p_user_id, LOWER(TRIM(p_email)), v_discount, 'reserved',
    now() + (GREATEST(1, p_ttl_minutes) || ' minutes')::interval
  );

  RETURN jsonb_build_object(
    'id', c.id,
    'code', c.code,
    'type', c.type,
    'value', c.value,
    'discount_amount', v_discount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_coupon_for_order(text, uuid, numeric, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_coupon_for_order(text, uuid, numeric, uuid, text, integer) TO service_role;
