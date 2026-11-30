-- =============================================================================
-- Angelika Fashions — Security Audit Remediation Migration (2026-11-30)
-- Idempotent & non-destructive hardening for RLS, privilege escalation,
-- storage MIME restrictions, and atomic Postgres rate-limit buckets.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Profiles: Prevent self-service privilege / loyalty escalation
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Trusted backend / SQL superuser / full owner admin may modify protected columns
  IF COALESCE(auth.role(), '') = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'customer';
    NEW.loyalty_points := 0;
    NEW.loyalty_tier := 'Bronze';
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.loyalty_points IS DISTINCT FROM OLD.loyalty_points
       OR NEW.loyalty_tier IS DISTINCT FROM OLD.loyalty_tier THEN
      RAISE EXCEPTION 'Forbidden: role and loyalty attributes can only be changed by administrators'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- ---------------------------------------------------------------------------
-- 2. Content Blocks: Restrict reserved/PII system keys from public SELECT
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.content_blocks ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'content_blocks'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.content_blocks', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "content_blocks_public_published_read"
  ON public.content_blocks
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND key NOT LIKE 'otp\_%' ESCAPE '\'
    AND key NOT LIKE 'inquiry\_%' ESCAPE '\'
    AND key NOT LIKE 'circle\_sub\_%' ESCAPE '\'
    AND key NOT LIKE 'newsletter\_sub\_%' ESCAPE '\'
    AND key NOT LIKE 'circle\_update\_%' ESCAPE '\'
    AND key NOT LIKE 'product\_return\_policy\_%' ESCAPE '\'
    AND key <> 'whatsapp_flows_config'
  );

CREATE POLICY "content_blocks_admin_all"
  ON public.content_blocks
  FOR ALL
  TO authenticated
  USING (public.has_admin_access())
  WITH CHECK (public.has_admin_access());

-- ---------------------------------------------------------------------------
-- 3. Coupons: Restrict direct table SELECT to admin staff only
--    (Storefront coupon validation uses service_role on the server.)
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.coupons ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'coupons'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.coupons', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "coupons_admin_all"
  ON public.coupons
  FOR ALL
  TO authenticated
  USING (public.has_admin_access())
  WITH CHECK (public.has_admin_access());

-- ---------------------------------------------------------------------------
-- 4. Orders & Order Items: Enforce strict owner-or-admin access
-- ---------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.order_items ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.orders', pol.policyname);
  END LOOP;

  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'order_items'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.order_items', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "orders_owner_or_admin_select"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.has_admin_access());

CREATE POLICY "orders_admin_all"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (public.has_admin_access())
  WITH CHECK (public.has_admin_access());

CREATE POLICY "order_items_owner_or_admin_select"
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    public.has_admin_access()
    OR EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_items.order_id
        AND o.user_id = auth.uid()
    )
  );

CREATE POLICY "order_items_admin_all"
  ON public.order_items
  FOR ALL
  TO authenticated
  USING (public.has_admin_access())
  WITH CHECK (public.has_admin_access());

-- ---------------------------------------------------------------------------
-- 5. Storage Buckets & Objects: Raster-only MIME allowlist + admin-only writes
-- ---------------------------------------------------------------------------
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    file_size_limit = COALESCE(file_size_limit, 10485760)
WHERE id IN ('product-images', 'site-assets');

DROP POLICY IF EXISTS "product_images_public_read" ON storage.objects;
CREATE POLICY "product_images_public_read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('product-images', 'site-assets'));

DROP POLICY IF EXISTS "product_images_admin_insert" ON storage.objects;
CREATE POLICY "product_images_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('product-images', 'site-assets')
    AND public.has_admin_access()
  );

DROP POLICY IF EXISTS "product_images_admin_update" ON storage.objects;
CREATE POLICY "product_images_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('product-images', 'site-assets')
    AND public.has_admin_access()
  )
  WITH CHECK (
    bucket_id IN ('product-images', 'site-assets')
    AND public.has_admin_access()
  );

DROP POLICY IF EXISTS "product_images_admin_delete" ON storage.objects;
CREATE POLICY "product_images_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('product-images', 'site-assets')
    AND public.has_admin_access()
  );

-- ---------------------------------------------------------------------------
-- 6. Atomic Multi-Isolate Rate Limiting (Free-tier KV alternative)
-- ---------------------------------------------------------------------------
CREATE UNLOGGED TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key text PRIMARY KEY,
  hit_count integer NOT NULL DEFAULT 1,
  window_expires_at timestamptz NOT NULL
);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_rate_limit_bucket(
  p_key text,
  p_limit integer,
  p_window_ms integer
)
RETURNS TABLE (
  allowed boolean,
  remaining integer,
  reset_at timestamptz,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_window interval := (GREATEST(p_window_ms, 1000) || ' milliseconds')::interval;
  v_count integer;
  v_expires timestamptz;
BEGIN
  IF p_key IS NULL OR length(trim(p_key)) = 0 OR p_limit IS NULL OR p_limit < 1 THEN
    RETURN QUERY SELECT false, 0, v_now, 60;
    RETURN;
  END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, hit_count, window_expires_at)
  VALUES (p_key, 1, v_now + v_window)
  ON CONFLICT (bucket_key) DO UPDATE
    SET hit_count = CASE
          WHEN public.rate_limit_buckets.window_expires_at <= v_now THEN 1
          ELSE public.rate_limit_buckets.hit_count + 1
        END,
        window_expires_at = CASE
          WHEN public.rate_limit_buckets.window_expires_at <= v_now THEN v_now + v_window
          ELSE public.rate_limit_buckets.window_expires_at
        END
  RETURNING hit_count, window_expires_at
  INTO v_count, v_expires;

  -- Opportunistic lightweight cleanup of expired buckets
  DELETE FROM public.rate_limit_buckets
  WHERE window_expires_at < v_now - interval '1 hour'
    AND bucket_key <> p_key;

  RETURN QUERY SELECT
    (v_count <= p_limit),
    GREATEST(p_limit - v_count, 0),
    v_expires,
    GREATEST(CEIL(EXTRACT(EPOCH FROM (v_expires - v_now)))::integer, 1);
END;
$$;

REVOKE ALL ON TABLE public.rate_limit_buckets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_rate_limit_bucket(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit_bucket(text, integer, integer) TO service_role;
