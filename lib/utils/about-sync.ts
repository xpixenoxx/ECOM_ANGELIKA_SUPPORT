import type {
  AboutPageContent,
  BrandStoryContent,
  DesignerVidhyaPageContent,
  SiteContent,
} from '@/lib/actions/site-content-types';
import { DEFAULT_SITE_CONTENT } from '@/lib/services/content/defaults';

const LEGACY_DEFAULT_IMAGES = [
  '/images/vidhya-founder.jpg',
  '/images/vidhya-story.jpg',
  '/images/team-vidhya.jpg',
  '/images/avatar-vidhya.jpg',
  '/images/categories/sarees.jpg',
  '/images/about/vidhya-profile.jpg',
  '/images/about-hero.jpg',
];

export function isCustomUploadedImage(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.includes('avani')) return false;
  return !LEGACY_DEFAULT_IMAGES.some((legacy) => clean === legacy || clean.endsWith(legacy));
}

function parseTimestamp(section: unknown): number {
  if (!section || typeof section !== 'object') return 0;
  const raw = (section as Record<string, unknown>)['_updated_at'];
  if (typeof raw !== 'string') return 0;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

function cleanAuthorName(rawAuthor?: string | null): string {
  const cleaned = (rawAuthor || '')
    .replace(/^[—–-]\s*/, '')
    .split(',')[0]
    ?.trim();
  return cleaned || '';
}

function isLegacyAuthorName(name: string): boolean {
  const lower = name.toLowerCase();
  return !lower || lower === 'vidhya' || lower === 'vidhya r.' || lower === 'vidhya r';
}

export interface SyncedFounderProfile {
  image: string;
  name: string;
  role: string;
  quote: string;
  storyParagraphs: string[];
  whatsappLink: string;
  whatsappText: string;
}

/**
 * Resolves a single authoritative Founder & Brand Story profile across:
 * - `brand-story` (Homepage Our Story section)
 * - `about-page` (/about)
 * - `designer-vidhya-page` (/about/vidhya)
 * - `vidhyas-picks-page` (Founder Attribution Card)
 */
export function resolveSyncedFounderProfile(siteContent?: SiteContent | null): SyncedFounderProfile {
  const bs = siteContent?.['brand-story'];
  const about = siteContent?.['about-page'];
  const designer = siteContent?.['designer-vidhya-page'];
  const vp = siteContent?.['vidhyas-picks-page'];

  const bsTs = parseTimestamp(bs);
  const aboutTs = parseTimestamp(about);
  const designerTs = parseTimestamp(designer);
  const vpTs = parseTimestamp(vp);

  // 1. Resolve Portrait Image: prefer newest custom uploaded image across all 4 sections
  const imageCandidates: Array<{ url?: string; ts: number; priority: number }> = [
    { url: bs?.image, ts: bsTs, priority: 4 },
    { url: about?.founderNote?.image, ts: aboutTs, priority: 3 },
    { url: designer?.story?.image, ts: designerTs, priority: 2 },
    { url: vp?.header?.founder?.avatar, ts: vpTs, priority: 1 },
  ];

  const customImages = imageCandidates
    .filter((c) => isCustomUploadedImage(c.url))
    .sort((a, b) => b.ts - a.ts || b.priority - a.priority);

  const resolvedImage = customImages[0]?.url?.trim() || '/images/vidhya-story.jpg';

  // 2. Resolve Founder Name & Role: prefer explicit non-legacy names (e.g. "A. Vidhya")
  const nameCandidates: Array<{ name: string; ts: number }> = [
    { name: (vp?.header?.founder?.name || '').trim(), ts: vpTs },
    { name: cleanAuthorName(about?.founderNote?.quoteAuthor), ts: aboutTs },
    { name: (designer?.story?.designerName || '').trim(), ts: designerTs },
  ].filter((c) => Boolean(c.name));

  const customNames = nameCandidates
    .filter((c) => !isLegacyAuthorName(c.name))
    .sort((a, b) => b.ts - a.ts);

  const resolvedName = customNames[0]?.name || nameCandidates.sort((a, b) => b.ts - a.ts)[0]?.name || 'Vidhya';

  const resolvedRole =
    (vp?.header?.founder?.role || '').trim() ||
    (designer?.story?.designerRole || '').trim() ||
    'Founder & Creative Director';

  // 3. Resolve Story Paragraphs & Quote: pick newer between brand-story and about-page
  const bsParagraphs =
    Array.isArray(bs?.storyParagraphs) && bs.storyParagraphs.length > 0
      ? bs.storyParagraphs
      : bs?.story
      ? bs.story.split('\n\n').filter(Boolean)
      : [];
  const aboutParagraphs =
    Array.isArray(about?.founderNote?.storyParagraphs) && about.founderNote.storyParagraphs.length > 0
      ? about.founderNote.storyParagraphs
      : [];

  const bsIsNewerThanAbout = bsTs > aboutTs && bsTs > 0;
  const resolvedParagraphs =
    bsIsNewerThanAbout && bsParagraphs.length > 0
      ? bsParagraphs
      : aboutParagraphs.length > 0
      ? aboutParagraphs
      : bsParagraphs.length > 0
      ? bsParagraphs
      : DEFAULT_SITE_CONTENT['about-page']!.founderNote.storyParagraphs;

  const aboutCombinedQuote = [
    about?.founderNote?.quotePart1,
    about?.founderNote?.quotePart2,
    about?.founderNote?.quotePart3,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const resolvedQuote =
    (bsIsNewerThanAbout && bs?.quote?.trim()) ||
    aboutCombinedQuote ||
    bs?.quote?.trim() ||
    'Fashion that honors where you come from while embracing where you are going.';

  const rawWa =
    (bsIsNewerThanAbout ? bs?.whatsappLink : about?.founderNote?.ctaLink) ||
    bs?.whatsappLink ||
    about?.founderNote?.ctaLink ||
    'https://wa.me/919704644780?text=Hi%20Vidhya';

  const resolvedWaLink =
    rawWa && !rawWa.includes('XXXXXXXXXX') && !rawWa.includes('919876543210')
      ? rawWa
      : 'https://wa.me/919704644780?text=Hi%20Vidhya';

  const resolvedWaText =
    (bsIsNewerThanAbout ? bs?.whatsappCtaText : about?.founderNote?.ctaText) ||
    about?.founderNote?.ctaText ||
    bs?.whatsappCtaText ||
    'Chat with Vidhya';

  return {
    image: resolvedImage,
    name: resolvedName,
    role: resolvedRole,
    quote: resolvedQuote,
    storyParagraphs: resolvedParagraphs,
    whatsappLink: resolvedWaLink,
    whatsappText: resolvedWaText,
  };
}

export function mergeSyncedAboutPageContent(siteContent?: SiteContent | null): AboutPageContent & {
  _founderName: string;
  _founderRole: string;
} {
  const base = siteContent?.['about-page'] || DEFAULT_SITE_CONTENT['about-page']!;
  const bs = siteContent?.['brand-story'];
  const bsTs = parseTimestamp(bs);
  const aboutTs = parseTimestamp(base);
  const synced = resolveSyncedFounderProfile(siteContent);

  const bsIsNewer = bsTs > aboutTs && bsTs > 0;
  const quoteClean = synced.quote.replace(/^["“]|["”]$/g, '').trim();

  return {
    ...base,
    founderNote: {
      ...base.founderNote,
      image: synced.image,
      quoteAuthor: `— ${synced.name}, ${synced.role}`,
      quotePart1: bsIsNewer ? `"${quoteClean}"` : base.founderNote?.quotePart1 || `"${quoteClean}"`,
      quotePart2: bsIsNewer ? '' : base.founderNote?.quotePart2 || '',
      quotePart3: bsIsNewer ? '' : base.founderNote?.quotePart3 || '',
      storyParagraphs: synced.storyParagraphs,
      ctaText: synced.whatsappText,
      ctaLink: synced.whatsappLink,
    },
    _founderName: synced.name,
    _founderRole: synced.role,
  };
}

export function mergeSyncedDesignerVidhyaContent(
  siteContent?: SiteContent | null
): DesignerVidhyaPageContent {
  const base = siteContent?.['designer-vidhya-page'] || DEFAULT_SITE_CONTENT['designer-vidhya-page']!;
  const synced = resolveSyncedFounderProfile(siteContent);

  return {
    ...base,
    story: {
      ...base.story,
      image: synced.image,
      designerName: synced.name,
      designerRole: synced.role,
      paragraphs:
        synced.storyParagraphs.length > 0 ? synced.storyParagraphs : base.story.paragraphs,
    },
  };
}

export function mergeSyncedBrandStoryContent(siteContent?: SiteContent | null): BrandStoryContent & {
  founderName: string;
  founderRole: string;
} {
  const base = siteContent?.['brand-story'] || DEFAULT_SITE_CONTENT['brand-story']!;
  const synced = resolveSyncedFounderProfile(siteContent);

  return {
    ...base,
    image: synced.image,
    quote: synced.quote,
    storyParagraphs: synced.storyParagraphs,
    story: synced.storyParagraphs.join('\n\n'),
    whatsappLink: synced.whatsappLink,
    whatsappCtaText: synced.whatsappText,
    primaryCtaLink: base.primaryCtaLink || '/about',
    founderName: synced.name,
    founderRole: synced.role,
  };
}
