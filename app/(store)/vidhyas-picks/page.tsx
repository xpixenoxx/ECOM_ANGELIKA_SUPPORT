import type { Metadata } from 'next';
import { getSiteContent } from '@/lib/actions/site-content';
import { DEFAULT_SITE_CONTENT } from '@/lib/services/content/defaults';
import type { VidhyasPicksPageContent, VidhyasPicksPageProduct } from '@/lib/actions/site-content-types';
import { VidhyasPicksClient } from './VidhyasPicksClient';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

function getNormalizedKey(item: any): string {
  const cleanSlug = String(item?.slug || '')
    .replace(/^\/product\//, '')
    .trim()
    .toLowerCase();
  if (cleanSlug) return cleanSlug;
  const cleanId = String(item?.id || '').trim().toLowerCase();
  if (cleanId) return cleanId;
  return String(item?.name || '').trim().toLowerCase();
}

export async function generateMetadata(): Promise<Metadata> {
  const siteContent = await getSiteContent();
  const pageContent =
    siteContent?.['vidhyas-picks-page'] || DEFAULT_SITE_CONTENT['vidhyas-picks-page']!;

  return {
    title:
      pageContent?.seo?.metaTitle ||
      "Vidhya's Picks | Founder's Curated Handloom Ethnic Wear | Angelika",
    description:
      pageContent?.seo?.metaDescription ||
      "Explore Vidhya's personal curation of handwoven sarees, artisanal kurtis, festive lehengas, and elegant salwars direct from master looms.",
  };
}

export default async function VidhyasPicksPage() {
  const siteContent = await getSiteContent();
  const baseContent =
    siteContent?.['vidhyas-picks-page'] || DEFAULT_SITE_CONTENT['vidhyas-picks-page']!;
  const vpSection = siteContent?.['vidhyas-picks'];

  const isCurated = Boolean(
    (vpSection?.mode === 'custom' || (vpSection as any)?.hasCustomItems) &&
    Array.isArray(vpSection?.items)
  );

  if (isCurated && vpSection) {
    const seen = new Set<string>();
    const deduped = (vpSection.items || []).filter((item) => {
      const key = getNormalizedKey(item);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Featured products first, then non-featured ("Page Only") products
    const ordered = [
      ...deduped.filter((item) => item.featured !== false),
      ...deduped.filter((item) => item.featured === false),
    ];

    const curatedItems: VidhyasPicksPageProduct[] = ordered.map((item: any, idx: number) => {
      const price = Number(String(item.price ?? 0).replace(/[^0-9.]/g, '')) || 0;
      const origRaw = item.originalPrice ?? item.compare_at_price ?? price;
      const originalPrice = Number(String(origRaw).replace(/[^0-9.]/g, '')) || price;
      const discount =
        typeof item.discount === 'number'
          ? item.discount
          : originalPrice > price && price > 0
            ? Math.round(((originalPrice - price) / originalPrice) * 100)
            : 0;
      const cleanSlug = String(item.slug || item.id || `vp-${idx + 1}`).replace(/^\/product\//, '');

      return {
        id: item.id || cleanSlug || `vp-${idx + 1}`,
        slug: cleanSlug,
        name: item.name || '',
        price,
        originalPrice,
        image: item.image || '/images/collection-kurtis.jpg',
        color: '',
        category: item.category || 'Collection',
        fabric: 'Handcrafted Boutique Weave',
        origin: 'Angelika Fashions',
        discount,
        vidhyaNote: '',
      };
    });

    const vpTitle = vpSection.title?.trim();
    const vpHighlight =
      vpSection.titleHighlight?.trim() || baseContent.header?.titleHighlight || '';

    const syncedContent: VidhyasPicksPageContent = {
      ...baseContent,
      header: {
        ...baseContent.header,
        title: vpTitle || baseContent.header.title,
        titleHighlight: vpHighlight,
      },
      monthlyEdits: [],
      additionalPicks: curatedItems,
    };

    return <VidhyasPicksClient initialContent={syncedContent} />;
  }

  return <VidhyasPicksClient initialContent={baseContent} />;
}
