import { Header } from '@/components/composite/Header';
import { Footer } from '@/components/composite/Footer';
import { AnnouncementBar } from '@/components/composite/AnnouncementBar';
import { WhatsAppFloatButton } from '@/components/composite/WhatsAppFloatButton';
import { StoreChrome } from '@/components/composite/StoreChrome';
import { getStoreShellData } from '@/lib/actions/store-settings';
import { defaultNavigation, type NavItem } from '@/components/composite/header/header-navigation';
import type { DynamicCategoryFilters } from '@/lib/utils/product-filters';
import type { ReactNode } from 'react';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

function mergeDynamicFiltersIntoNavItem(
  baseItem: NavItem,
  slug: string,
  dynamic?: DynamicCategoryFilters
): NavItem {
  if (!dynamic) return baseItem;
  const hasAny =
    dynamic.types.length > 0 ||
    dynamic.lengths.length > 0 ||
    dynamic.occasions.length > 0 ||
    dynamic.fabrics.length > 0;
  if (!hasAny) return baseItem;

  const appendUniqueLinks = (
    existing: Array<{ label: string; href: string }>,
    additions: Array<{ label: string; href: string }>
  ) => {
    const seenHrefs = new Set(existing.map((l) => l.href.toLowerCase()));
    const seenLabels = new Set(existing.map((l) => l.label.toLowerCase()));
    const merged = [...existing];
    for (const add of additions) {
      if (!seenHrefs.has(add.href.toLowerCase()) && !seenLabels.has(add.label.toLowerCase())) {
        merged.push(add);
        seenHrefs.add(add.href.toLowerCase());
        seenLabels.add(add.label.toLowerCase());
      }
    }
    return merged;
  };

  const typeLinks = [
    ...dynamic.lengths.map((l) => ({ label: l.label, href: `/shop/${slug}?length=${encodeURIComponent(l.slug)}` })),
    ...dynamic.types.map((t) => ({ label: t.label, href: `/shop/${slug}?type=${encodeURIComponent(t.slug)}` })),
  ];
  const occasionLinks = dynamic.occasions.map((o) => ({
    label: o.label,
    href: `/shop/${slug}?occasion=${encodeURIComponent(o.slug)}`,
  }));
  const fabricLinks = dynamic.fabrics.map((f) => ({
    label: f.label,
    href: `/shop/${slug}?fabric=${encodeURIComponent(f.slug)}`,
  }));

  if (baseItem.megaMenu && baseItem.megaMenu.columns.length > 0) {
    const columns = baseItem.megaMenu.columns.map((col, idx) => {
      const titleLower = col.title.toLowerCase();
      if (idx === 0 || titleLower.includes('weave') || titleLower.includes('style') || titleLower.includes('length') || titleLower.includes('craft')) {
        return { ...col, links: appendUniqueLinks(col.links, typeLinks) };
      }
      if (titleLower.includes('occasion')) {
        return { ...col, links: appendUniqueLinks(col.links, occasionLinks) };
      }
      if (titleLower.includes('fabric')) {
        return { ...col, links: appendUniqueLinks(col.links, fabricLinks) };
      }
      return col;
    });

    const children = appendUniqueLinks(
      baseItem.children || [{ label: `All ${baseItem.label}`, href: baseItem.href }],
      typeLinks.slice(0, 6)
    );

    return {
      ...baseItem,
      children,
      megaMenu: {
        ...baseItem.megaMenu,
        columns,
      },
    };
  }

  // Custom category without hardcoded megaMenu: build dynamic columns automatically
  const dynamicColumns: Array<{ title: string; links: Array<{ label: string; href: string }> }> = [];
  if (typeLinks.length > 0) dynamicColumns.push({ title: 'By Style & Type', links: typeLinks });
  if (occasionLinks.length > 0) dynamicColumns.push({ title: 'By Occasion', links: occasionLinks });
  if (fabricLinks.length > 0) dynamicColumns.push({ title: 'By Fabric', links: fabricLinks });

  return {
    ...baseItem,
    children: [{ label: `All ${baseItem.label}`, href: baseItem.href }, ...typeLinks.slice(0, 6)],
    megaMenu: dynamicColumns.length > 0 ? { columns: dynamicColumns } : undefined,
  };
}

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const { settings, navbarItems, heroData, footerContent, storeCategories, dynamicCategoryFilters } =
    await getStoreShellData();

  // Derive top navigation directly from active storeCategories in database order
  // while preserving rich luxury mega menus & submenu children
  const defaultNavBySlug = new Map<string, (typeof defaultNavigation)[0]>();
  for (const item of defaultNavigation) {
    const match = item.href.match(/^\/(?:shop\/)?([^/?#]+)/);
    if (match?.[1]) {
      defaultNavBySlug.set(match[1].toLowerCase(), item);
    }
  }

  let navigation: typeof defaultNavigation = [];
  if (storeCategories && storeCategories.length > 0) {
    const activeCats = storeCategories.filter((c) => c.is_active !== false);
    navigation = activeCats.map((c) => {
      const slug = c.slug.toLowerCase();
      const existing = defaultNavBySlug.get(slug);
      const baseItem: NavItem = existing
        ? {
            ...existing,
            label: c.name || existing.label,
            href: existing.href,
          }
        : {
            label: c.name,
            href: `/shop/${c.slug}`,
          };
      return mergeDynamicFiltersIntoNavItem(baseItem, slug, dynamicCategoryFilters[slug]);
    });
  } else if (heroData?.navigation && heroData.navigation.length > 0) {
    navigation = heroData.navigation
      .filter((item) => item.is_active !== false)
      .map((item) => {
        const match = item.href.match(/^\/(?:shop\/)?([^/?#]+)/);
        const slug = match?.[1]?.toLowerCase() || '';
        const existing = slug ? defaultNavBySlug.get(slug) : undefined;
        const baseItem: NavItem = existing
          ? {
              ...existing,
              label: item.label || existing.label,
              href: item.href,
            }
          : {
              label: item.label,
              href: item.href,
            };
        return slug
          ? mergeDynamicFiltersIntoNavItem(baseItem, slug, dynamicCategoryFilters[slug])
          : baseItem;
      });
  } else {
    navigation = defaultNavigation.map((item) => {
      const match = item.href.match(/^\/(?:shop\/)?([^/?#]+)/);
      const slug = match?.[1]?.toLowerCase() || '';
      return slug
        ? mergeDynamicFiltersIntoNavItem(item, slug, dynamicCategoryFilters[slug])
        : { ...item };
    });
  }

  const brandName = heroData?.brandName || settings?.site_name || 'Angelika';
  const brandTagline = heroData?.brandTagline || settings?.site_tagline || 'Fashions';
  const logoUrl = heroData?.logoUrl?.trim() || settings?.logo_url || '/images/logo.png';
  const logoHref = heroData?.logoHref || '/';
  const rawWhatsapp =
    heroData?.conciergeWhatsApp?.replace(/[^0-9]/g, '') ||
    settings?.contact_whatsapp?.replace(/[^0-9]/g, '') ||
    '919704644780';
  const cleanedWhatsapp = rawWhatsapp && rawWhatsapp !== '919876543210' ? rawWhatsapp : '919704644780';
  const whatsappNumber = cleanedWhatsapp.length === 10 ? `91${cleanedWhatsapp}` : cleanedWhatsapp;

  return (
    <StoreChrome
      logoUrl={logoUrl}
      brandName={brandName}
      brandTagline={brandTagline}
      header={
        <>
          <AnnouncementBar
            enabled={settings?.announcement_bar_enabled}
            text={settings?.announcement_bar_text}
            link={settings?.announcement_bar_link}
            bgColor={settings?.announcement_bar_bg_color || '#C9A84C'}
            textColor={settings?.announcement_bar_text_color || '#F3EEE8'}
          />
          <Header
            navigation={navigation}
            brandName={brandName}
            brandTagline={brandTagline}
            logoUrl={logoUrl}
            logoHref={logoHref}
          />
        </>
      }
      footer={
        <Footer
          content={footerContent}
          contactEmail={settings?.contact_email}
          contactPhone={settings?.contact_phone}
          contactWhatsapp={settings?.contact_whatsapp}
          siteName={brandName}
          tagline={brandTagline}
          socialInstagram={settings?.social_instagram || undefined}
          socialFacebook={settings?.social_facebook || undefined}
          socialWhatsapp={settings?.social_whatsapp || undefined}
          socialYoutube={settings?.social_youtube || undefined}
        />
      }
      whatsapp={
        whatsappNumber ? (
          <WhatsAppFloatButton
            phoneNumber={whatsappNumber}
            businessName={brandName}
            conciergeTitle={
              (heroData?.conciergeTitle || "Vidhya's Concierge")
                .replace(/conciergesss/gi, 'Concierge')
                .replace(/sss$/gi, '')
                .trim() || "Vidhya's Concierge"
            }
            conciergeSubtitle={
              (heroData?.conciergeSubtitle || 'Bespoke Styling Chat')
                .replace(/chatsss/gi, 'Chat')
                .replace(/sss$/gi, '')
                .trim() || 'Bespoke Styling Chat'
            }
          />
        ) : undefined
      }
    >
      {children}
    </StoreChrome>
  );
}
