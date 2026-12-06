'use server';

import { createPublicClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { hasValidSupabaseConfig, getServiceHealthFlags, type ServiceHealthFlags } from '@/lib/env';
import { CONTENT_ADMIN_ROLES, OWNER_ADMIN_ROLES, logAdminAction, requireAdminRole } from '@/lib/supabase/admin-auth';
import {
  ExtendedSettingsSchema,
  SafeUrlOrPathSchema,
  StoreSettingsUpdateSchema,
  TaxSettingsSchema,
} from '@/lib/validators/commerce';
import type { Json } from '@/types/database';
import { unstable_cache } from 'next/cache';
import { safeRevalidatePath, safeRevalidateTag } from '@/lib/utils/revalidate';
import { defaultHeroData, type HomepageHeroData } from './homepage-hero-types';
import { DEFAULT_SITE_CONTENT } from '@/lib/services/content/defaults';
import type { FooterContent } from './site-content-types';
import {
  extractDynamicCategoryFilters,
  type DynamicCategoryFilters,
} from '@/lib/utils/product-filters';

export interface StoreShellCategory {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  sort_order: number | null;
}

export interface StoreShellData {
  settings: StoreSettings | null;
  navbarItems: NavbarItem[];
  heroData: HomepageHeroData;
  footerContent: FooterContent | undefined;
  storeCategories: StoreShellCategory[];
  dynamicCategoryFilters: Record<string, DynamicCategoryFilters>;
}

const STORE_SHELL_TTL_MS = 45_000;
let cachedStoreShell: { data: StoreShellData; expiresAt: number } | null = null;

export async function invalidateStoreShellCache(): Promise<void> {
  cachedStoreShell = null;
}

/**
 * Lightweight, isolate-cached storefront shell loader used by StoreLayout.
 * Replaces 5 overlapping queries (including full-catalog CMS sync) with 1 parallel batch
 * of 4 small metadata queries, cutting storefront SSR latency dramatically.
 */
export async function getStoreShellData(): Promise<StoreShellData> {
  const now = Date.now();
  if (cachedStoreShell && cachedStoreShell.expiresAt > now) {
    return cachedStoreShell.data;
  }

  let heroData: HomepageHeroData = { ...defaultHeroData };
  let footerContent: FooterContent | undefined = DEFAULT_SITE_CONTENT.footer
    ? { ...DEFAULT_SITE_CONTENT.footer }
    : undefined;
  let settings: StoreSettings | null = null;
  let navbarItems: NavbarItem[] = [];
  let storeCategories: StoreShellCategory[] = [];
  let dynamicCategoryFilters: Record<string, DynamicCategoryFilters> = {};

  if (hasValidSupabaseConfig()) {
    try {
      const supabase = createPublicClient();
      const [settingsRes, navRes, blocksRes, categoriesRes, productsRes] = await Promise.all([
        supabase.from('store_settings').select('*').limit(1).maybeSingle(),
        supabase.from('navbar_items').select('*').order('sort_order', { ascending: true }),
        supabase
          .from('content_blocks')
          .select('key, content')
          .in('key', ['homepage_hero', 'footer'])
          .eq('is_active', true),
        supabase
          .from('categories')
          .select('id, name, slug, is_active, sort_order')
          .order('sort_order', { ascending: true }),
        supabase
          .from('products')
          .select('category_id, fabric, occasion, tags')
          .eq('is_active', true),
      ]);

      if (!settingsRes.error && settingsRes.data) {
        settings = settingsRes.data as StoreSettings;
      }

      if (!navRes.error && Array.isArray(navRes.data)) {
        navbarItems = navRes.data as NavbarItem[];
      }

      if (!categoriesRes.error && Array.isArray(categoriesRes.data)) {
        storeCategories = categoriesRes.data as StoreShellCategory[];
      }

      if (!productsRes.error && Array.isArray(productsRes.data) && storeCategories.length > 0) {
        dynamicCategoryFilters = extractDynamicCategoryFilters(
          productsRes.data,
          storeCategories
        );
      }

      if (!blocksRes.error && Array.isArray(blocksRes.data)) {
        for (const row of blocksRes.data) {
          if (row.key === 'homepage_hero' && row.content && typeof row.content === 'object') {
            heroData = { ...heroData, ...(row.content as Record<string, any>) };
          } else if (row.key === 'footer' && row.content && typeof row.content === 'object') {
            footerContent = {
              ...(DEFAULT_SITE_CONTENT.footer || ({} as FooterContent)),
              ...(row.content as Record<string, any>),
            } as FooterContent;
          }
        }
      }

      if (settings) {
        if (settings.site_name) heroData.brandName = settings.site_name;
        if (settings.site_tagline) heroData.brandTagline = settings.site_tagline;
        if (settings.logo_url) heroData.logoUrl = settings.logo_url;
        if (settings.contact_whatsapp) heroData.conciergeWhatsApp = settings.contact_whatsapp;
      }

      const activeNav = navbarItems.filter((item) => item.is_active);
      if (activeNav.length > 0) {
        heroData.navigation = activeNav.map((item) => ({
          id: item.id,
          label: item.label,
          href: item.href,
          is_active: item.is_active ?? true,
        }));
      }
    } catch (err) {
      console.warn('getStoreShellData fallback triggered:', err);
    }
  }

  heroData.conciergeTitle =
    (typeof heroData.conciergeTitle === 'string'
      ? heroData.conciergeTitle.replace(/conciergesss/gi, 'Concierge').replace(/sss$/gi, '').trim()
      : '') || "Vidhya's Concierge";

  heroData.conciergeSubtitle =
    (typeof heroData.conciergeSubtitle === 'string'
      ? heroData.conciergeSubtitle.replace(/chatsss/gi, 'Chat').replace(/sss$/gi, '').trim()
      : '') || 'Bespoke Styling Chat';

  const result: StoreShellData = {
    settings,
    navbarItems,
    heroData,
    footerContent,
    storeCategories,
    dynamicCategoryFilters,
  };

  cachedStoreShell = { data: result, expiresAt: now + STORE_SHELL_TTL_MS };
  return result;
}

export interface StoreSettings {
  id: string;
  site_name: string;
  site_tagline: string;
  logo_url: string | null;
  favicon_url: string | null;
  announcement_bar_enabled: boolean;
  announcement_bar_text: string;
  announcement_bar_link: string;
  announcement_bar_bg_color: string;
  announcement_bar_text_color: string;
  contact_email: string;
  contact_phone: string;
  contact_whatsapp: string;
  address: string;
  social_instagram: string;
  social_facebook: string;
  social_whatsapp: string;
  social_youtube: string;
  currency: string;
  currency_symbol: string;
  free_shipping_threshold: number;
  cod_max_amount: number;
  return_policy_days: number;
  meta_title: string;
  meta_description: string;
  updated_at: string;
}

export interface NavbarItem {
  id: string;
  label: string;
  href: string;
  parent_id: string | null;
  sort_order: number;
  is_active: boolean;
  badge_text: string | null;
  badge_color: string;
  created_at: string;
  updated_at: string;
}

export async function getStoreSettings(): Promise<StoreSettings | null> {
  if (!hasValidSupabaseConfig()) return null;
  const supabase = createPublicClient();
  const { data, error } = await supabase.from('store_settings').select('*').limit(1).maybeSingle();
  if (error) return null;
  return data as StoreSettings | null;
}

export async function updateStoreSettings(
  id: string,
  updates: Partial<Omit<StoreSettings, 'id' | 'updated_at'>>
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(OWNER_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Forbidden' };
  }
  const parsed = StoreSettingsUpdateSchema.safeParse(updates);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid store settings input.',
    };
  }
  const { error } = await supabaseAdmin
    .from('store_settings')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { success: false, error: error.message };
  await logAdminAction({
    actorId: auth.userId,
    action: 'update_store_settings',
    entityType: 'store_settings',
    entityId: id,
    afterState: updates,
  });
  invalidateStoreShellCache();
  safeRevalidateTag('store-settings');
  safeRevalidatePath('/admin/settings');
  safeRevalidatePath('/contact');
  safeRevalidatePath('/');
  return { success: true };
}

export async function getNavbarItems(): Promise<NavbarItem[]> {
  if (!hasValidSupabaseConfig()) return [];
  const supabase = createPublicClient();
  const { data } = await supabase
    .from('navbar_items')
    .select('*')
    .order('sort_order', { ascending: true });
  return (data || []) as NavbarItem[];
}

export async function createNavbarItem(
  item: Pick<NavbarItem, 'label' | 'href' | 'sort_order' | 'badge_text' | 'badge_color' | 'is_active'>
): Promise<{ success: boolean; error?: string; data?: NavbarItem }> {
  const auth = await requireAdminRole(CONTENT_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Forbidden' };
  }
  const parsedHref = SafeUrlOrPathSchema.safeParse(item.href);
  if (!parsedHref.success || !parsedHref.data) {
    return { success: false, error: 'Navigation item link must be a relative path or http(s) URL.' };
  }
  const { data, error } = await supabaseAdmin
    .from('navbar_items')
    .insert({ ...item, href: parsedHref.data })
    .select()
    .single();
  if (error) return { success: false, error: error.message };
  await logAdminAction({
    actorId: auth.userId,
    action: 'create_navbar_item',
    entityType: 'navbar_item',
    entityId: data.id,
    afterState: item,
  });
  invalidateStoreShellCache();
  safeRevalidateTag('navbar-items');
  safeRevalidatePath('/admin/settings');
  safeRevalidatePath('/contact');
  safeRevalidatePath('/');
  return { success: true, data };
}

export async function updateNavbarItem(
  id: string,
  updates: Partial<Omit<NavbarItem, 'id' | 'created_at' | 'updated_at'>>
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(CONTENT_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Forbidden' };
  }
  if (updates.href !== undefined) {
    const parsedHref = SafeUrlOrPathSchema.safeParse(updates.href);
    if (!parsedHref.success || !parsedHref.data) {
      return { success: false, error: 'Navigation item link must be a relative path or http(s) URL.' };
    }
    updates = { ...updates, href: parsedHref.data };
  }
  const { error } = await supabaseAdmin
    .from('navbar_items')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { success: false, error: error.message };
  await logAdminAction({
    actorId: auth.userId,
    action: 'update_navbar_item',
    entityType: 'navbar_item',
    entityId: id,
    afterState: updates,
  });
  invalidateStoreShellCache();
  safeRevalidateTag('navbar-items');
  safeRevalidatePath('/admin/settings');
  safeRevalidatePath('/contact');
  safeRevalidatePath('/');
  return { success: true };
}

export async function deleteNavbarItem(id: string): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(CONTENT_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Forbidden' };
  }
  const { error } = await supabaseAdmin.from('navbar_items').delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  await logAdminAction({
    actorId: auth.userId,
    action: 'delete_navbar_item',
    entityType: 'navbar_item',
    entityId: id,
  });
  invalidateStoreShellCache();
  safeRevalidateTag('navbar-items');
  safeRevalidatePath('/admin/settings');
  safeRevalidatePath('/contact');
  safeRevalidatePath('/');
  return { success: true };
}

export async function reorderNavbarItems(
  items: { id: string; sort_order: number }[]
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(CONTENT_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Forbidden' };
  }
  const updates = items.map(({ id, sort_order }) =>
    supabaseAdmin.from('navbar_items').update({ sort_order }).eq('id', id)
  );
  await Promise.all(updates);
  await logAdminAction({
    actorId: auth.userId,
    action: 'reorder_navbar_items',
    entityType: 'navbar_item',
    afterState: { items },
  });
  invalidateStoreShellCache();
  safeRevalidateTag('navbar-items');
  safeRevalidatePath('/admin/settings');
  safeRevalidatePath('/contact');
  safeRevalidatePath('/');
  return { success: true };
}

export interface ExtendedStoreConfig {
  shipping: {
    standardRate: number;
    expressRate: number;
    defaultPartner: string;
    estimatedDays: string;
  };
  payments: {
    codEnabled: boolean;
    codFee: number;
    upiEnabled: boolean;
    intlEnabled: boolean;
  };
  taxes: {
    gstin: string | null;
    pricesIncludeTax: boolean;
    apparelLowRate: number;
    apparelHighRate: number;
    thresholdAmount: number;
  };
  emails: {
    senderName: string;
    senderEmail: string;
    orderConfirmationEnabled: boolean;
    shipmentNotificationEnabled: boolean;
  };
  notifications: {
    orderSound: boolean;
    vipSmsAlert: boolean;
    lowStockAlert: boolean;
    dailyDigest: boolean;
    lowStockThreshold: number;
  };
}

const DEFAULT_EXTENDED_CONFIG: ExtendedStoreConfig = {
  shipping: {
    standardRate: 99,
    expressRate: 249,
    defaultPartner: 'Delhivery Express',
    estimatedDays: '5-7 business days',
  },
  payments: {
    codEnabled: true,
    codFee: 49,
    upiEnabled: true,
    intlEnabled: false,
  },
  taxes: {
    gstin: null,
    pricesIncludeTax: true,
    apparelLowRate: 5,
    apparelHighRate: 12,
    thresholdAmount: 1000,
  },
  emails: {
    senderName: 'Angelika Fashions',
    senderEmail: '',
    orderConfirmationEnabled: true,
    shipmentNotificationEnabled: true,
  },
  notifications: {
    orderSound: true,
    vipSmsAlert: false,
    lowStockAlert: true,
    dailyDigest: true,
    lowStockThreshold: 5,
  },
};

export async function getExtendedStoreSettings(): Promise<{
  success: boolean;
  settingsId: string | null;
  freeShippingThreshold: number;
  codMaxAmount: number;
  extended: ExtendedStoreConfig;
  serviceHealth: ServiceHealthFlags;
  error?: string;
}> {
  const auth = await requireAdminRole(OWNER_ADMIN_ROLES);
  const serviceHealth = getServiceHealthFlags();
  if (!auth.authorized) {
    return {
      success: false,
      settingsId: null,
      freeShippingThreshold: 2999,
      codMaxAmount: 10000,
      extended: DEFAULT_EXTENDED_CONFIG,
      serviceHealth,
      error: auth.error || 'Unauthorized',
    };
  }

  if (!hasValidSupabaseConfig()) {
    return {
      success: true,
      settingsId: null,
      freeShippingThreshold: 2999,
      codMaxAmount: 10000,
      extended: DEFAULT_EXTENDED_CONFIG,
      serviceHealth,
    };
  }

  const [settingsRes, contentBlockRes] = await Promise.all([
    supabaseAdmin
      .from('store_settings')
      .select('id, free_shipping_threshold, cod_max_amount')
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('content_blocks')
      .select('content')
      .eq('key', 'extended_store_settings')
      .maybeSingle(),
  ]);

  if (settingsRes.error || !settingsRes.data) {
    return {
      success: false,
      settingsId: null,
      freeShippingThreshold: 2999,
      codMaxAmount: 10000,
      extended: DEFAULT_EXTENDED_CONFIG,
      serviceHealth,
      error: settingsRes.error?.message,
    };
  }

  const data = settingsRes.data;
  const ext = (contentBlockRes.data?.content && typeof contentBlockRes.data.content === 'object'
    ? contentBlockRes.data.content
    : {}) as Record<string, any>;

  return {
    success: true,
    settingsId: data.id,
    freeShippingThreshold: Number(data.free_shipping_threshold ?? 2999),
    codMaxAmount: Number(data.cod_max_amount ?? 10000),
    extended: {
      shipping: { ...DEFAULT_EXTENDED_CONFIG.shipping, ...(ext['shipping'] || {}) },
      payments: { ...DEFAULT_EXTENDED_CONFIG.payments, ...(ext['payments'] || {}) },
      taxes: { ...DEFAULT_EXTENDED_CONFIG.taxes, ...(ext['taxes'] || {}) },
      emails: { ...DEFAULT_EXTENDED_CONFIG.emails, ...(ext['emails'] || {}) },
      notifications: { ...DEFAULT_EXTENDED_CONFIG.notifications, ...(ext['notifications'] || {}) },
    },
    serviceHealth,
  };
}

export async function saveExtendedStoreSettings(
  section: keyof ExtendedStoreConfig,
  payload: Record<string, unknown> & {
    freeShippingThreshold?: number;
    codMaxAmount?: number;
  }
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdminRole(OWNER_ADMIN_ROLES);
  if (!auth.authorized) {
    return { success: false, error: auth.error || 'Only store owners can modify configuration.' };
  }

  const ALLOWED_SECTIONS = ['shipping', 'payments', 'taxes', 'emails', 'notifications'] as const;
  if (!ALLOWED_SECTIONS.includes(section as any)) {
    return { success: false, error: 'Invalid settings section.' };
  }

  if (section === 'taxes') {
    const parsedTax = TaxSettingsSchema.safeParse(payload);
    if (!parsedTax.success) {
      return {
        success: false,
        error: parsedTax.error.issues[0]?.message || 'Invalid GST / tax settings.',
      };
    }
  } else {
    const { freeShippingThreshold: _f, codMaxAmount: _c, ...restSection } = payload;
    const parsedExt = ExtendedSettingsSchema.safeParse({ [section]: restSection });
    if (!parsedExt.success) {
      return {
        success: false,
        error: parsedExt.error.issues[0]?.message || 'Invalid extended store settings.',
      };
    }
  }

  if (!hasValidSupabaseConfig()) {
    return {
      success: false,
      error: 'Database is not configured. Connect Supabase environment credentials first.',
    };
  }

  const [rowRes, blockRes] = await Promise.all([
    supabaseAdmin
      .from('store_settings')
      .select('id')
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('content_blocks')
      .select('id, content')
      .eq('key', 'extended_store_settings')
      .maybeSingle(),
  ]);

  if (rowRes.error || !rowRes.data) {
    return { success: false, error: rowRes.error?.message || 'Store settings record not found.' };
  }

  const row = rowRes.data;
  const currentExt =
    blockRes.data?.content && typeof blockRes.data.content === 'object'
      ? (blockRes.data.content as Record<string, any>)
      : {};

  const { freeShippingThreshold, codMaxAmount, ...sectionFields } = payload;
  const mergedExt = {
    ...DEFAULT_EXTENDED_CONFIG,
    ...currentExt,
    [section]: {
      ...DEFAULT_EXTENDED_CONFIG[section],
      ...(currentExt[section] || {}),
      ...sectionFields,
    },
  };

  // 1. Save extended config to content_blocks
  if (blockRes.data?.id) {
    const { error: blockUpdateErr } = await supabaseAdmin
      .from('content_blocks')
      .update({
        content: mergedExt as unknown as Json,
        updated_at: new Date().toISOString(),
      })
      .eq('id', blockRes.data.id);
    if (blockUpdateErr) {
      console.warn('Failed to update extended_store_settings content block:', blockUpdateErr.message);
    }
  } else {
    const { error: blockInsertErr } = await supabaseAdmin
      .from('content_blocks')
      .insert({
        key: 'extended_store_settings',
        type: 'settings',
        title: 'Extended Store Settings',
        content: mergedExt as unknown as Json,
        is_active: true,
      });
    if (blockInsertErr) {
      console.warn('Failed to insert extended_store_settings content block:', blockInsertErr.message);
    }
  }

  // 2. Update store_settings table flat columns
  const updateFields: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof freeShippingThreshold === 'number' && !Number.isNaN(freeShippingThreshold) && freeShippingThreshold >= 0) {
    updateFields['free_shipping_threshold'] = freeShippingThreshold;
  }
  if (typeof codMaxAmount === 'number' && !Number.isNaN(codMaxAmount) && codMaxAmount >= 0) {
    updateFields['cod_max_amount'] = codMaxAmount;
  }

  const { error: updateErr } = await supabaseAdmin
    .from('store_settings')
    .update(updateFields)
    .eq('id', row.id);

  if (updateErr) {
    return { success: false, error: updateErr.message };
  }

  await logAdminAction({
    actorId: auth.userId,
    action: `update_store_settings_${section}`,
    entityType: 'store_settings',
    entityId: row.id,
    afterState: payload,
  });

  invalidateStoreShellCache();
  safeRevalidateTag('store-settings');
  safeRevalidatePath('/admin/settings');
  safeRevalidatePath(`/admin/settings/${section}`);
  safeRevalidatePath('/checkout');
  return { success: true };
}
