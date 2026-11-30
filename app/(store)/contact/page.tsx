import type { Metadata } from 'next';
import { getSiteContent } from '@/lib/actions/site-content';
import { getStoreSettings } from '@/lib/actions/store-settings';
import { DEFAULT_SITE_CONTENT } from '@/lib/services/content/defaults';
import { ContactClient } from './ContactClient';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const siteContent = await getSiteContent();
  const contactContent =
    siteContent?.['contact-page'] || DEFAULT_SITE_CONTENT['contact-page']!;

  return {
    title:
      contactContent?.seo?.metaTitle ||
      'Client Concierge & Private Styling | Angelika Fashions',
    description:
      contactContent?.seo?.metaDescription ||
      'Connect with Angelika Fashions for private bridal trousseau styling, custom sizing guidance, order care, and boutique appointments.',
  };
}

export default async function ContactPage() {
  const [siteContent, storeSettings] = await Promise.all([
    getSiteContent(),
    getStoreSettings(),
  ]);
  const contactContent =
    siteContent?.['contact-page'] || DEFAULT_SITE_CONTENT['contact-page']!;

  return (
    <ContactClient
      content={contactContent}
      liveConcierge={{
        phone: storeSettings?.contact_phone || '+91 97046 44780',
        whatsapp: storeSettings?.contact_whatsapp || storeSettings?.social_whatsapp || '919704644780',
        email: storeSettings?.contact_email || 'hello@angelikafashions.com',
        instagramUrl:
          storeSettings?.social_instagram && storeSettings.social_instagram.includes('cnvx=')
            ? storeSettings.social_instagram
            : 'https://www.instagram.com/angelika_fashions?cnvx=NzBlcmx5c29hdzA5',
      }}
    />
  );
}
