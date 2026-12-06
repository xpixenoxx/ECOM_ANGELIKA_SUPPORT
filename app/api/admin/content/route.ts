export const runtime = 'edge';

import { NextRequest, NextResponse } from 'next/server';
import { getSiteContent, updateSectionContent } from '@/lib/actions/site-content';
import { getNewArrivals, getVidhyasPicks } from '@/lib/actions/homepage';
import {
  fetchInitialNewArrivalsPageProducts,
  fetchInitialShopPageProducts,
  fetchInitialSyncedCategoryProducts,
  getPageSectionToCategorySlugMap,
} from '@/lib/actions/product-cms-sync';
import { CONTENT_ADMIN_ROLES, logAdminAction, requireAdminApi } from '@/lib/supabase/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const content = await getSiteContent();

    const forceLiveVp = request.nextUrl.searchParams.get('livePicks') === '1';
    const vp = content['vidhyas-picks'] as any;
    const needsLiveVp = forceLiveVp || !vp?._updated_at || vp?.mode === 'database';
    const na = content['new-arrivals'] as any;
    const needsLiveNa = !na?._updated_at || na?.mode === 'auto';

    if (needsLiveVp || needsLiveNa) {
      const [liveVp, liveNa] = await Promise.all([
        needsLiveVp ? getVidhyasPicks(8).catch(() => []) : Promise.resolve([]),
        needsLiveNa ? getNewArrivals(8).catch(() => []) : Promise.resolve([]),
      ]);

      if (needsLiveVp && liveVp.length > 0) {
        content['vidhyas-picks'] = {
          ...(content['vidhyas-picks'] || {}),
          items: liveVp.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category?.name || 'Collection',
            price: p.price,
            originalPrice: p.compare_at_price ?? undefined,
            discount: p.discount || 0,
            image: p.images?.[0]?.url || '/images/placeholder.jpg',
            slug: p.slug,
            badge: "VIDHYA'S PICK",
            isVidhyasPick: true,
          })),
        } as any;
      }

      if (needsLiveNa && liveNa.length > 0) {
        content['new-arrivals'] = {
          ...(content['new-arrivals'] || {}),
          items: liveNa.map((p) => ({
            id: p.id,
            name: p.name,
            category: p.category?.name || 'Collection',
            price: p.price,
            originalPrice: p.compare_at_price ?? undefined,
            discount: p.discount || 0,
            image: p.images?.[0]?.url || '/images/placeholder.jpg',
            href: `/product/${p.slug}`,
            isVidhyasPick: Boolean(p.is_vidyas_pick),
          })),
        } as any;
      }
    }

    const syncLiveSection = request.nextUrl.searchParams.get('syncLive');
    if (syncLiveSection) {
      let liveProducts: any[] | null = null;
      if (syncLiveSection === 'shop-page') {
        liveProducts = await fetchInitialShopPageProducts();
      } else if (syncLiveSection === 'new-arrivals-page') {
        liveProducts = await fetchInitialNewArrivalsPageProducts();
      } else {
        const pageMap = await getPageSectionToCategorySlugMap();
        if (syncLiveSection in pageMap) {
          liveProducts = await fetchInitialSyncedCategoryProducts(syncLiveSection);
        }
      }

      if (Array.isArray(liveProducts) && content[syncLiveSection]) {
        const currentSection = content[syncLiveSection] as Record<string, any>;
        const nextSection: Record<string, any> = {
          ...currentSection,
          products: liveProducts,
        };
        if (syncLiveSection === 'new-arrivals-page') {
          nextSection['categories'] = Array.from(
            new Set(['All', ...liveProducts.map((p: any) => p.category).filter(Boolean)])
          );
        }
        (content as Record<string, any>)[syncLiveSection] = nextSection;
      }
    }

    return NextResponse.json({ success: true, content });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireAdminApi(request, CONTENT_ADMIN_ROLES);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const { sectionId, data } = body;

    if (!sectionId || typeof sectionId !== 'string' || data === undefined) {
      return NextResponse.json(
        { success: false, error: 'sectionId and data are required' },
        { status: 400 }
      );
    }

    const result = await updateSectionContent(sectionId, data);
    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    await logAdminAction({
      actorId: guard.auth.userId,
      action: 'update_site_content_section',
      entityType: 'content_block',
      entityId: sectionId,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
