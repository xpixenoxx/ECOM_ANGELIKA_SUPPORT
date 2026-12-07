export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSiteContent } from '@/lib/actions/site-content';
import type { HomepageCollectionProductItem, HomepageCustomCollectionSection } from '@/lib/actions/site-content-types';
import { CollectionDetailClient } from './CollectionDetailClient';

function slugifyTitle(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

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

function findMatchingSection(
  sections: HomepageCustomCollectionSection[],
  slug: string
): HomepageCustomCollectionSection | undefined {
  const target = slug.trim().toLowerCase();
  return sections.find((s) => {
    if (!s) return false;
    if (s.id.toLowerCase() === target) return true;
    if (s.title && slugifyTitle(s.title) === target) return true;
    const ctaSeg = (s.ctaLink || '').split('/').filter(Boolean).pop()?.toLowerCase();
    return Boolean(ctaSeg && ctaSeg === target);
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const siteContent = await getSiteContent();
  const sections = siteContent?.['homepage-collections']?.sections || [];
  const section = findMatchingSection(sections, slug);

  if (!section) {
    return { title: 'Collection | Angelika Fashions' };
  }

  return {
    title: `${section.title} | Angelika Fashions`,
    description:
      section.subtitle?.trim() ||
      `Explore our curated ${section.title} collection at Angelika Fashions.`,
  };
}

export default async function CustomCollectionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const siteContent = await getSiteContent();
  const sections = siteContent?.['homepage-collections']?.sections || [];
  const section = findMatchingSection(sections, slug);

  if (!section) {
    notFound();
  }

  const seen = new Set<string>();
  const deduped: HomepageCollectionProductItem[] = (section.items || []).filter((item) => {
    const key = getNormalizedKey(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Featured products first, then non-featured ("Page Only") products
  const orderedItems = [
    ...deduped.filter((item) => item.featured !== false),
    ...deduped.filter((item) => item.featured === false),
  ];

  return <CollectionDetailClient section={section} orderedItems={orderedItems} />;
}
