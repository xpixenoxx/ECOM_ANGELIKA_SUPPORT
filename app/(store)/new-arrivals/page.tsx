import { getSiteContent } from '@/lib/actions/site-content';
import { DEFAULT_SITE_CONTENT } from '@/lib/services/content/defaults';
import type { NewArrivalsPageContent } from '@/lib/actions/site-content-types';
import NewArrivalsClient from './NewArrivalsClient';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

function getNormalizedKey(item: any): string {
  const cleanSlug = String(item?.slug || item?.href?.replace(/^\/product\//, '') || '')
    .replace(/^\/product\//, '')
    .trim()
    .toLowerCase();
  if (cleanSlug) return cleanSlug;
  const cleanId = String(item?.id || '').trim().toLowerCase();
  if (cleanId) return cleanId;
  return String(item?.name || '').trim().toLowerCase();
}

export default async function NewArrivalsPage() {
  const siteContent = await getSiteContent();
  const basePageContent =
    siteContent['new-arrivals-page'] || DEFAULT_SITE_CONTENT['new-arrivals-page'] || null;
  const naSection = siteContent['new-arrivals'];

  const isCurated = Boolean(
    naSection?.mode === 'custom' && Array.isArray(naSection.items)
  );

  if (isCurated && naSection) {
    const seen = new Set<string>();
    const deduped = (naSection.items || []).filter((item) => {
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

    const curatedProducts = ordered.map((item: any, idx: number) => {
      const price = Number(String(item.price ?? 0).replace(/[^0-9.]/g, '')) || 0;
      const origRaw = item.originalPrice ?? item.compare_at_price ?? price;
      const originalPrice = Number(String(origRaw).replace(/[^0-9.]/g, '')) || price;
      const discount =
        typeof item.discount === 'number'
          ? item.discount
          : originalPrice > price && price > 0
            ? Math.round(((originalPrice - price) / originalPrice) * 100)
            : 0;
      const cleanSlug = String(item.slug || item.href?.replace(/^\/product\//, '') || item.id || `na-${idx + 1}`)
        .replace(/^\/product\//, '');
      const cleanCat = typeof item.category === 'string'
        ? item.category
        : item.category?.name || 'Collection';

      return {
        id: item.id || cleanSlug || `na-${idx + 1}`,
        slug: cleanSlug,
        name: item.name || '',
        price,
        originalPrice,
        image: item.image || '/images/collection-kurtis.jpg',
        color: '',
        colorHex: '#C9A84C',
        category: cleanCat,
        discount,
        isNew: true,
        isTrending: item.featured !== false,
        inStock: true,
        tags: [] as string[],
      };
    });

    const dynamicCategories = [
      'All',
      ...Array.from(new Set(curatedProducts.map((p) => p.category).filter(Boolean))),
    ];

    const syncedContent: NewArrivalsPageContent = {
      header: {
        badge: basePageContent?.header?.badge || naSection.badge || 'JUST LANDED',
        title: naSection.heading?.trim() || basePageContent?.header?.title || 'New Arrivals',
        description:
          basePageContent?.header?.description ||
          'Fresh drops every week. Handcrafted pieces from our artisan partners across India.',
      },
      categories: dynamicCategories,
      itemsPerPage: basePageContent?.itemsPerPage || 24,
      seo: basePageContent?.seo || {
        metaTitle: 'New Arrivals | Angelika Fashions',
        metaDescription: 'Discover fresh handloom & luxury ethnic wear arrivals at Angelika Fashions.',
      },
      products: curatedProducts,
    };

    return <NewArrivalsClient initialContent={syncedContent} isCurated={true} />;
  }

  return <NewArrivalsClient initialContent={basePageContent} />;
}
