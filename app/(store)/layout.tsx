import { Header } from '@/components/composite/Header';
import { Footer } from '@/components/composite/Footer';
import { AnnouncementBar } from '@/components/composite/AnnouncementBar';
import { WhatsAppFloatButton } from '@/components/composite/WhatsAppFloatButton';
import { StoreChrome } from '@/components/composite/StoreChrome';
import { getStoreShellData } from '@/lib/actions/store-settings';
import { defaultNavigation } from '@/components/composite/header/header-navigation';
import type { ReactNode } from 'react';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const { settings, navbarItems, heroData, footerContent, storeCategories } =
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
      if (existing) {
        return {
          ...existing,
          label: c.name || existing.label,
          href: existing.href,
        };
      }
      return {
        label: c.name,
        href: `/shop/${c.slug}`,
      };
    });
  } else if (heroData?.navigation && heroData.navigation.length > 0) {
    navigation = heroData.navigation
      .filter((item) => item.is_active !== false)
      .map((item) => {
        const match = item.href.match(/^\/(?:shop\/)?([^/?#]+)/);
        const existing = match?.[1] ? defaultNavBySlug.get(match[1].toLowerCase()) : undefined;
        if (existing) {
          return {
            ...existing,
            label: item.label || existing.label,
            href: item.href,
          };
        }
        return {
          label: item.label,
          href: item.href,
        };
      });
  } else {
    navigation = defaultNavigation.map((item) => ({ ...item }));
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
