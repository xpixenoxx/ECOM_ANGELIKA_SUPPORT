-- Update Angelika Fashions contact/WhatsApp number (+919704644780) and Instagram profile
UPDATE public.store_settings
SET
  contact_phone    = '+919704644780',
  contact_whatsapp = '+919704644780',
  social_whatsapp  = '+919704644780',
  social_instagram = 'https://www.instagram.com/angelika_fashions?cnvx=NzBlcmx5c29hdzA5',
  updated_at       = NOW()
WHERE id = (SELECT id FROM public.store_settings LIMIT 1);

-- Sync CMS content_blocks JSON references cleanly
UPDATE public.content_blocks
SET
  content = REPLACE(
    REPLACE(
      REPLACE(
        REPLACE(
          REPLACE(
            REPLACE(
              REPLACE(
                content::text,
                '917207256690', '919704644780'
              ),
              '72072 56690', '97046 44780'
            ),
            '919876543210', '919704644780'
          ),
          '919999999999', '919704644780'
        ),
        '91XXXXXXXXXX', '919704644780'
      ),
      'https://instagram.com/angelikafashions', 'https://www.instagram.com/angelika_fashions?cnvx=NzBlcmx5c29hdzA5'
    ),
    '"@angelikafashions"', '"@angelika_fashions"'
  )::jsonb,
  updated_at = NOW()
WHERE content::text ~* '(917207256690|72072 56690|919876543210|919999999999|91XXXXXXXXXX|instagram\.com/angelikafashions|"@angelikafashions")';
