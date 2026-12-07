-- ============================================================
-- Migration: Homepage Showcase Categories in Admin Categories
-- Adds Party Wear Dresses, Office Wear 3-Piece, Co-ord Sets,
-- Daily Wear Sarees, Office Wear Sarees, Party Wear Sarees,
-- and Women's Frocks to public.categories idempotently.
-- ============================================================

INSERT INTO categories (slug, name, description, image_url, sort_order, is_active)
VALUES
  ('party-wear-dresses', 'Party Wear Dresses', 'Festive & Evening Ensembles', '/images/category-showcase/showcase-party-wear-dresses.jpg', 10, true),
  ('office-wear-3piece', 'Office Wear 3-Piece', 'Contemporary Formal Sets', '/images/category-showcase/showcase-office-wear-3piece.jpg', 11, true),
  ('coord-sets', 'Co-ord Sets', 'Modern Matching Ensembles', '/images/category-showcase/showcase-coord-sets.jpg', 12, true),
  ('daily-wear-sarees', 'Daily Wear Sarees', 'Lightweight Tissue & Cotton', '/images/category-showcase/showcase-daily-wear-sarees.jpg', 13, true),
  ('office-wear-sarees', 'Office Wear Sarees', 'Sophisticated Silk Drapes', '/images/category-showcase/showcase-office-wear-sarees.jpg', 14, true),
  ('party-wear-sarees', 'Party Wear Sarees', 'Pure Kanjivaram & Banarasi', '/images/category-showcase/showcase-party-wear-sarees.jpg', 15, true),
  ('womens-frocks', 'Women''s Frocks', 'Flared Anarkalis & Gowns', '/images/category-showcase/showcase-womens-frocks.jpg', 16, true)
ON CONFLICT (slug) DO UPDATE SET
  name        = EXCLUDED.name,
  description = EXCLUDED.description,
  image_url   = EXCLUDED.image_url,
  sort_order  = EXCLUDED.sort_order,
  is_active   = EXCLUDED.is_active;
