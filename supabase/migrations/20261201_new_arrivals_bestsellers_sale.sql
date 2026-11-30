-- ============================================================
-- Migration: New Arrivals, Best Sellers, Sale categories
-- + is_bestseller column on products
-- + fix store_settings for extended settings support
-- ============================================================

-- 1. Add is_bestseller column to products (safe, idempotent)
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_bestseller boolean NOT NULL DEFAULT false;

-- 2. Insert New Arrivals, Best Sellers, Sale as proper DB categories
--    ON CONFLICT (slug) DO NOTHING ensures idempotency
INSERT INTO categories (slug, name, description, image_url, sort_order, is_active)
VALUES
  ('new-arrivals', 'New Arrivals',  'Latest additions to our collection',  '/images/hero-new-couture.jpg',    6, true),
  ('best-sellers', 'Best Sellers',  'Our most loved pieces',               '/images/hero-banner-luxury.jpg',  7, true),
  ('sale',         'Sale',          'Special prices on selected styles',   '/images/hero-bg.jpg',             8, true)
ON CONFLICT (slug) DO UPDATE SET
  name        = EXCLUDED.name,
  description = EXCLUDED.description,
  sort_order  = EXCLUDED.sort_order,
  is_active   = EXCLUDED.is_active;

-- 3. Ensure store_settings has the flat shipping/cod columns (safe, idempotent)
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS free_shipping_threshold integer NOT NULL DEFAULT 2999;
ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS cod_max_amount          integer NOT NULL DEFAULT 10000;
