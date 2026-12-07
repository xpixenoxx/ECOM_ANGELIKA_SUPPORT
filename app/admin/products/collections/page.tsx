import { supabaseAdmin } from '@/lib/supabase/admin';
import { getSiteContent } from '@/lib/actions/site-content';
import { getNewArrivals, getVidhyasPicks } from '@/lib/actions/homepage';
import { sortProductImages } from '@/lib/utils/product-images';
import CollectionsClient, { type CatalogPickerProduct } from './CollectionsClient';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export default async function AdminCollectionsPage() {
  const [siteContent, liveVidhyasPicks, liveNewArrivals, { data: rawProducts }] = await Promise.all([
    getSiteContent(),
    getVidhyasPicks(8),
    getNewArrivals(8),
    supabaseAdmin
      .from('products')
      .select(`
        id, slug, name, is_vidyas_pick,
        category:categories!products_category_id_fkey(name, slug),
        product_images!product_images_product_id_fkey(url, is_primary, sort_order),
        product_variants!product_variants_product_id_fkey(price, compare_at_price, is_active)
      `)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const catalogProducts: CatalogPickerProduct[] = (rawProducts || []).map((p: any) => {
    const rawImgs = Array.isArray(p.product_images)
      ? (p.product_images as Array<{ url?: string; is_primary?: boolean | null; sort_order?: number | null }>)
      : [];
    const sortedImgs = sortProductImages(rawImgs);
    const activeVariants = (p.product_variants || []).filter((v: any) => v.is_active !== false);
    const sortedVariants = [...activeVariants].sort((a: any, b: any) => Number(a.price) - Number(b.price));
    const lead = sortedVariants[0] || (p.product_variants || [])[0];
    const price = lead ? Number(lead.price) || 0 : 0;
    const compareAt = lead?.compare_at_price ? Number(lead.compare_at_price) : null;
    const discount =
      compareAt && price > 0 && compareAt > price
        ? Math.round(((compareAt - price) / compareAt) * 100)
        : 0;

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: p.category?.name || 'Collection',
      price,
      originalPrice: compareAt,
      discount,
      image: sortedImgs[0]?.url || '/images/collection-kurtis.jpg',
      isVidhyasPick: Boolean(p.is_vidyas_pick),
    };
  });

  const vp = siteContent?.['vidhyas-picks'];
  const na = siteContent?.['new-arrivals'];
  const customSections = siteContent?.['homepage-collections']?.sections || [];

  return (
    <CollectionsClient
      initialVidhyasPicks={vp}
      initialNewArrivals={na}
      initialCustomSections={customSections}
      catalogProducts={catalogProducts}
      liveVidhyasPicks={liveVidhyasPicks}
      liveNewArrivals={liveNewArrivals}
    />
  );
}
