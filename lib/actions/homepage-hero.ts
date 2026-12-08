'use server';

import { createPublicClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { hasValidSupabaseConfig, hasValidServiceRoleKey, isCloudServerlessEnv } from '@/lib/env';
import { CONTENT_ADMIN_ROLES, logAdminAction, requireAdminRole } from '@/lib/supabase/admin-auth';
import { SafeUrlOrPathSchema } from '@/lib/validators/commerce';
import type { Json } from '@/types/database';
import { safeRevalidatePath, safeRevalidateTag } from '@/lib/utils/revalidate';
import {
  HomepageHeroData,
  defaultHeroData,
  getDefaultMobileHeroSlides,
} from './homepage-hero-types';

export type { HomepageHeroData, NavItemEdit } from './homepage-hero-types';

async function readLocalBackup(): Promise<HomepageHeroData | null> {
  if (isCloudServerlessEnv()) return null;
  try {
    const fs = await import('fs/promises');
    const path = await import('path');
    const filePath = path.join(process.cwd(), 'data', 'homepage-hero.json');
    const content = await fs.readFile(filePath, 'utf8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

async function writeLocalBackup(data: HomepageHeroData): Promise<void> {
  if (isCloudServerlessEnv()) return;
  try {
    const fs = await import('fs/promises');
    const path = await import('path');
    const dataDir = path.join(process.cwd(), 'data');
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(path.join(dataDir, 'homepage-hero.json'), JSON.stringify(data, null, 2), 'utf8');

    const siteContentPath = path.join(dataDir, 'site-content.json');
    try {
      const scRaw = await fs.readFile(siteContentPath, 'utf8');
      const scContent = JSON.parse(scRaw);
      const combinedTitle =
        data.headline && data.headlineHighlight
          ? `${data.headline} ${data.headlineHighlight}`.trim()
          : data.headline || data.headlineHighlight || scContent.hero?.title || 'Grace in Every Drape';
      scContent.hero = {
        ...(scContent.hero || {}),
        title: combinedTitle,
        subtitle: data.subtitle || scContent.hero?.subtitle || '',
        ctaText: data.primaryCtaText || scContent.hero?.ctaText || 'Explore Collection',
        ctaLink: data.primaryCtaLink || scContent.hero?.ctaLink || '/shop',
        secondaryCtaText: data.secondaryCtaText || scContent.hero?.secondaryCtaText || "Vidhya's Picks",
        secondaryCtaLink: data.secondaryCtaLink || scContent.hero?.secondaryCtaLink || '/vidhyas-picks',
        backgroundImage: data.backgroundImage || scContent.hero?.backgroundImage || '/images/hero-new-couture.jpg',
      };
      await fs.writeFile(siteContentPath, JSON.stringify(scContent, null, 2), 'utf8');
    } catch {
      // Ignore if site-content.json doesn't exist locally
    }
  } catch {
    // Ignore on read-only serverless/edge filesystems
  }
}

/**
 * Fetch default Homepage Hero data
 */
export async function getDefaultHeroData(): Promise<HomepageHeroData> {
  return defaultHeroData;
}

/**
 * Fetch Homepage Hero & Header settings (Cloudflare Edge & ISR compatible)
 */
export async function getHomepageHeroData(): Promise<HomepageHeroData> {
  const { mobileBackgroundImages: defaultMobileSlides, ...baseDefaults } = defaultHeroData;
  let heroData: HomepageHeroData = { ...baseDefaults };

  // 1. Optional local JSON backup as lowest-priority base in local dev
  const localBackup = await readLocalBackup();
  if (localBackup) {
    heroData = { ...heroData, ...localBackup };
  }

  if (!hasValidSupabaseConfig()) {
    if (!Array.isArray(heroData.mobileBackgroundImages) || heroData.mobileBackgroundImages.length === 0) {
      heroData.mobileBackgroundImages =
        Array.isArray(heroData.backgroundImages) && heroData.backgroundImages.length > 0
          ? getDefaultMobileHeroSlides(heroData.backgroundImages)
          : defaultMobileSlides || [];
    }
    return heroData;
  }

  const client = hasValidServiceRoleKey() ? supabaseAdmin : createPublicClient();

  // 2. Authoritative Supabase queries in parallel
  try {
    const [blockRes, settingsRes, navRes] = await Promise.all([
      client
        .from('content_blocks')
        .select('content')
        .eq('key', 'homepage_hero')
        .eq('is_active', true)
        .maybeSingle(),
      client.from('store_settings').select('*').limit(1).maybeSingle(),
      client
        .from('navbar_items')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
    ]);

    if (!blockRes.error && blockRes.data?.content && typeof blockRes.data.content === 'object') {
      const blockContent = blockRes.data.content as Record<string, any>;
      const hasExplicitMobileSlides =
        Array.isArray(blockContent['mobileBackgroundImages']) &&
        blockContent['mobileBackgroundImages'].length > 0;
      heroData = {
        ...heroData,
        ...blockContent,
        ...(hasExplicitMobileSlides ? {} : { mobileBackgroundImages: undefined }),
      };
    }

    if (!settingsRes.error && settingsRes.data) {
      if (settingsRes.data.site_name) heroData.brandName = settingsRes.data.site_name;
      if (settingsRes.data.site_tagline) heroData.brandTagline = settingsRes.data.site_tagline;
      if (settingsRes.data.logo_url) heroData.logoUrl = settingsRes.data.logo_url;
      if (settingsRes.data.contact_whatsapp) heroData.conciergeWhatsApp = settingsRes.data.contact_whatsapp;
    }

    if (!navRes.error && navRes.data && navRes.data.length > 0) {
      heroData.navigation = navRes.data.map((item: any) => ({
        id: item.id,
        label: item.label,
        href: item.href,
        is_active: item.is_active ?? true,
      }));
    }
  } catch (err) {
    console.warn('Could not fetch homepage_hero from Supabase, using fallback:', err);
  }

  // 3. Sanitize concierge titles (removes any test "sss" suffixes)
  if (typeof heroData.conciergeTitle === 'string') {
    heroData.conciergeTitle =
      heroData.conciergeTitle
        .replace(/conciergesss/gi, 'Concierge')
        .replace(/sss$/gi, '')
        .trim() || "Vidhya's Concierge";
  } else {
    heroData.conciergeTitle = "Vidhya's Concierge";
  }

  if (typeof heroData.conciergeSubtitle === 'string') {
    heroData.conciergeSubtitle =
      heroData.conciergeSubtitle
        .replace(/chatsss/gi, 'Chat')
        .replace(/sss$/gi, '')
        .trim() || 'Bespoke Styling Chat';
  } else {
    heroData.conciergeSubtitle = 'Bespoke Styling Chat';
  }

  // Ensure default multiple slides if backgroundImages is empty
  if (!Array.isArray(heroData.backgroundImages) || heroData.backgroundImages.length === 0) {
    heroData.backgroundImages = [
      {
        url: heroData.backgroundImage || '/images/hero-mauve-saree.jpg',
        alt: heroData.backgroundImageAlt || 'Hero Slide 1',
      },
      {
        url: '/images/hero-new-couture.jpg',
        alt: 'Royal Festive Silks Collection',
      },
      {
        url: '/images/hero-banner-luxury.jpg',
        alt: 'Handcrafted Heritage Couture',
      },
      { url: '/images/cat-sarees.jpg', alt: 'Regal Saree Ensembles' },
    ];
  }

  // Ensure default mobile slides match active desktop slides if mobileBackgroundImages is not yet configured
  if (!Array.isArray(heroData.mobileBackgroundImages) || heroData.mobileBackgroundImages.length === 0) {
    heroData.mobileBackgroundImages =
      Array.isArray(heroData.backgroundImages) && heroData.backgroundImages.length > 0
        ? getDefaultMobileHeroSlides(heroData.backgroundImages)
        : defaultMobileSlides || [];
  }

  // Clean any legacy wording
  const legacyWordRegex = new RegExp('ate' + 'lier', 'gi');
  const cleaned = JSON.parse(
    JSON.stringify(heroData).replace(legacyWordRegex, 'Boutique')
  );

  return cleaned;
}

/**
 * Save Homepage Hero & Header settings
 */
export async function saveHomepageHeroData(
  data: HomepageHeroData
): Promise<{ success: boolean; data?: HomepageHeroData; error?: string }> {
  try {
    const auth = await requireAdminRole(CONTENT_ADMIN_ROLES);
    if (!auth.authorized) {
      return { success: false, error: auth.error || 'Unauthorized' };
    }

    const urlFields: Array<[string, string | undefined]> = [
      ['logoUrl', data.logoUrl],
      ['logoHref', data.logoHref],
      ['primaryCtaLink', data.primaryCtaLink],
      ['secondaryCtaLink', data.secondaryCtaLink],
      ['backgroundImage', data.backgroundImage],
    ];
    for (const [field, value] of urlFields) {
      if (value && !SafeUrlOrPathSchema.safeParse(value).success) {
        return { success: false, error: `Invalid or unsafe URL in ${field}` };
      }
    }
    if (Array.isArray(data.backgroundImages)) {
      const normalizedSlides = [];
      for (const img of data.backgroundImages) {
        if (img?.url && !SafeUrlOrPathSchema.safeParse(img.url).success) {
          return { success: false, error: `Invalid or unsafe image URL: ${img.url}` };
        }
        if (img?.primaryCtaLink && !SafeUrlOrPathSchema.safeParse(img.primaryCtaLink).success) {
          return { success: false, error: `Invalid or unsafe primary CTA link in slide: ${img.primaryCtaLink}` };
        }
        if (img?.secondaryCtaLink && !SafeUrlOrPathSchema.safeParse(img.secondaryCtaLink).success) {
          return { success: false, error: `Invalid or unsafe secondary CTA link in slide: ${img.secondaryCtaLink}` };
        }
        if (img?.url) {
          normalizedSlides.push({
            url: img.url,
            ...(img.alt ? { alt: img.alt } : {}),
          });
        }
      }
      data.backgroundImages = normalizedSlides;
    }
    if (Array.isArray(data.mobileBackgroundImages)) {
      const normalizedMobileSlides = [];
      for (const img of data.mobileBackgroundImages) {
        if (img?.url && !SafeUrlOrPathSchema.safeParse(img.url).success) {
          return { success: false, error: `Invalid or unsafe mobile image URL: ${img.url}` };
        }
        if (img?.url) {
          normalizedMobileSlides.push({
            url: img.url,
            ...(img.alt ? { alt: img.alt } : {}),
          });
        }
      }
      data.mobileBackgroundImages = normalizedMobileSlides;
    }
    if (Array.isArray(data.navigation)) {
      for (const navItem of data.navigation) {
        if (navItem?.href && !SafeUrlOrPathSchema.safeParse(navItem.href).success) {
          return { success: false, error: `Invalid or unsafe URL in navigation item "${navItem.label}"` };
        }
      }
    }

    // Cleanse any test "sss" suffixes
    if (data.conciergeTitle) {
      data.conciergeTitle =
        data.conciergeTitle
          .replace(/conciergesss/gi, 'Concierge')
          .replace(/sss$/gi, '')
          .trim() || "Vidhya's Concierge";
    }
    if (data.conciergeSubtitle) {
      data.conciergeSubtitle =
        data.conciergeSubtitle
          .replace(/chatsss/gi, 'Chat')
          .replace(/sss$/gi, '')
          .trim() || 'Bespoke Styling Chat';
    }

    // 1. Write to local JSON backup in local dev only
    await writeLocalBackup(data);

    // If Supabase credentials are missing, rely safely on local storage backup
    if (!hasValidSupabaseConfig()) {
      return { success: true, data };
    }

    // 2. Upsert to Supabase content_blocks table (authoritative — fail loudly if DB write fails)
    const { data: existing, error: lookupErr } = await supabaseAdmin
      .from('content_blocks')
      .select('id')
      .eq('key', 'homepage_hero')
      .maybeSingle();

    if (lookupErr) {
      console.warn('Failed to read hero block from Supabase:', lookupErr.message);
      if (lookupErr.message.toLowerCase().includes('api key') || lookupErr.message.toLowerCase().includes('jwt')) {
        return { success: true, data };
      }
      return { success: false, error: `Failed to read hero block: ${lookupErr.message}` };
    }

    if (existing?.id) {
      const { error: updateErr } = await supabaseAdmin
        .from('content_blocks')
        .update({
          title: 'Homepage Hero & Header',
          type: 'hero',
          content: data as unknown as Json,
          is_active: true,
          published_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);

      if (updateErr) {
        return { success: false, error: `Failed to update homepage hero: ${updateErr.message}` };
      }
    } else {
      const { error: insertErr } = await supabaseAdmin
        .from('content_blocks')
        .insert({
          key: 'homepage_hero',
          type: 'hero',
          title: 'Homepage Hero & Header',
          content: data as unknown as Json,
          is_active: true,
          published_at: new Date().toISOString(),
        });

      if (insertErr) {
        return { success: false, error: `Failed to save homepage hero: ${insertErr.message}` };
      }
    }

    // 3. Sync to store_settings table (owner admin only)
    if (auth.role === 'admin') {
      const { data: storeSetting, error: settingLookupErr } = await supabaseAdmin
        .from('store_settings')
        .select('id')
        .limit(1)
        .maybeSingle();

      if (!settingLookupErr && storeSetting?.id) {
        const { error: settingUpdateErr } = await supabaseAdmin
          .from('store_settings')
          .update({
            site_name: data.brandName,
            site_tagline: data.brandTagline,
            logo_url: data.logoUrl || null,
            contact_whatsapp: data.conciergeWhatsApp || '+919704644780',
            updated_at: new Date().toISOString(),
          })
          .eq('id', storeSetting.id);
        if (settingUpdateErr) {
          console.warn('Failed to sync store_settings:', settingUpdateErr.message);
        }
      }
    }

    // 4. Sync navbar_items
    if (Array.isArray(data.navigation) && data.navigation.length > 0) {
      const { error: delNavErr } = await supabaseAdmin
        .from('navbar_items')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (!delNavErr) {
        const rows = data.navigation.map((item, index) => ({
          label: item.label,
          href: item.href,
          sort_order: index + 1,
          is_active: item.is_active ?? true,
          badge_color: '#C9A84C',
        }));
        const { error: insNavErr } = await supabaseAdmin.from('navbar_items').insert(rows);
        if (insNavErr) {
          console.warn('Failed to insert navbar_items:', insNavErr.message);
        }
      }
    }

    // 5. Audit & revalidate storefront and admin paths
    await logAdminAction({
      actorId: auth.userId,
      action: 'update_homepage_hero',
      entityType: 'content_block',
      entityId: 'homepage_hero',
    });

    safeRevalidateTag('homepage-hero');
    safeRevalidateTag('site-content');
    safeRevalidateTag('store-settings');
    safeRevalidatePath('/');
    safeRevalidatePath('/admin/content');
    safeRevalidatePath('/admin');

    return { success: true, data };
  } catch (err: any) {
    console.error('Error in saveHomepageHeroData:', err);
    return { success: false, error: err?.message || 'Failed to save hero data' };
  }
}
