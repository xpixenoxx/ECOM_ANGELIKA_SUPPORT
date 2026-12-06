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

  const sortedByTs = [...imageCandidates]
    .filter((c) => c.ts > 0 && typeof c.url === 'string')
    .sort((a, b) => b.ts - a.ts || b.priority - a.priority);

  const newestImageCleared =
    sortedByTs.length > 0 && sortedByTs[0]!.url!.trim() === '';

  const customImages = imageCandidates
    .filter((c) => isCustomUploadedImage(c.url))
    .sort((a, b) => b.ts - a.ts || b.priority - a.priority);

  const resolvedImage = newestImageCleared
    ? ''
    : customImages[0]?.url?.trim() || '/images/vidhya-story.jpg';

  // 2. Resolve Founder Name & Role: prefer explicit non-legacy names or explicit edits on newer sections
  const aboutAuthorParts = (about?.founderNote?.quoteAuthor || '')
    .replace(/^[—–-]\s*/, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const explicitAboutName =
    typeof about?.founderNote?.founderName === 'string'
      ? about.founderNote.founderName.trim()
      : cleanAuthorName(about?.founderNote?.quoteAuthor);

  const explicitAboutRole =
    typeof about?.founderNote?.founderRole === 'string'
      ? about.founderNote.founderRole.trim()
      : (aboutAuthorParts[1] || '').trim();

  const explicitBsName =
    typeof bs?.founderName === 'string' ? bs.founderName.trim() : '';
  const explicitBsRole =
    typeof bs?.founderRole === 'string' ? bs.founderRole.trim() : '';

  const nameCandidates: Array<{ name: string; ts: number }> = [
    { name: explicitBsName, ts: bsTs },
    { name: explicitAboutName, ts: aboutTs },
    { name: (vp?.header?.founder?.name || '').trim(), ts: vpTs },
    { name: (designer?.story?.designerName || '').trim(), ts: designerTs },
  ].filter((c) => Boolean(c.name));

  const customNames = nameCandidates
    .filter((c) => !isLegacyAuthorName(c.name))
    .sort((a, b) => b.ts - a.ts);

  const bsIsNewestOverAll =
    bsTs > 0 && bsTs >= Math.max(aboutTs, vpTs, designerTs);
  const aboutIsNewestOverAll =
    aboutTs > 0 && aboutTs >= Math.max(bsTs, vpTs, designerTs);

  const resolvedName =
    bsIsNewestOverAll && typeof bs?.founderName === 'string'
      ? bs.founderName.trim()
      : aboutIsNewestOverAll && typeof about?.founderNote?.founderName === 'string'
      ? about.founderNote.founderName.trim()
      : customNames[0]?.name || nameCandidates.sort((a, b) => b.ts - a.ts)[0]?.name || 'Vidhya';

  const roleCandidates: Array<{ role: string; ts: number }> = [
    { role: explicitBsRole, ts: bsTs },
    { role: explicitAboutRole, ts: aboutTs },
    { role: (vp?.header?.founder?.role || '').trim(), ts: vpTs },
    { role: (designer?.story?.designerRole || '').trim(), ts: designerTs },
  ].filter((c) => Boolean(c.role));

  const resolvedRole =
    bsIsNewestOverAll && typeof bs?.founderRole === 'string'
      ? bs.founderRole.trim()
      : aboutIsNewestOverAll && typeof about?.founderNote?.founderRole === 'string'
      ? about.founderNote.founderRole.trim()
      : roleCandidates.sort((a, b) => b.ts - a.ts)[0]?.role || 'Founder & Creative Director';

  // 3. Resolve Story Paragraphs & Quote: pick newest across brand-story, about-page, and designer-vidhya-page
  const bsParagraphs =
    Array.isArray(bs?.storyParagraphs)
      ? bs.storyParagraphs
      : bs?.story
      ? bs.story.split('\n\n').filter(Boolean)
      : [];
  const hasExplicitAboutParagraphs = Array.isArray(about?.founderNote?.storyParagraphs);
  const aboutParagraphs = hasExplicitAboutParagraphs ? about!.founderNote!.storyParagraphs : [];
  const hasExplicitDesignerParagraphs = Array.isArray(designer?.story?.paragraphs);
  const designerParagraphs = hasExplicitDesignerParagraphs ? designer!.story!.paragraphs : [];

  const bsIsNewerThanAbout = bsTs > aboutTs && bsTs > 0;
  const designerIsNewestParagraphs =
    hasExplicitDesignerParagraphs &&
    designerTs > 0 &&
    designerTs > bsTs &&
    designerTs > aboutTs;

  const resolvedParagraphs = designerIsNewestParagraphs
    ? designerParagraphs
    : bsIsNewerThanAbout
    ? bsParagraphs
    : hasExplicitAboutParagraphs && (aboutTs > 0 || aboutParagraphs.length > 0)
    ? aboutParagraphs
    : bsParagraphs.length > 0
    ? bsParagraphs
    : designerParagraphs.length > 0
    ? designerParagraphs
    : DEFAULT_SITE_CONTENT['about-page']!.founderNote.storyParagraphs;

  const hasExplicitAboutQuote = typeof about?.founderNote?.quote === 'string';
  const aboutCombinedQuote = hasExplicitAboutQuote
    ? about!.founderNote!.quote!.trim()
    : [
        about?.founderNote?.quotePart1,
        about?.founderNote?.quotePart2,
        about?.founderNote?.quotePart3,
      ]
        .filter(Boolean)
        .join(' ')
        .trim();

  const resolvedQuote = bsIsNewerThanAbout
    ? (bs?.quote?.trim() || '')
    : hasExplicitAboutQuote && aboutTs > 0
    ? about!.founderNote!.quote!.trim()
    : aboutCombinedQuote ||
      bs?.quote?.trim() ||
      'Fashion that honors where you come from while embracing where you are going.';

  const hasExplicitAboutCta = typeof about?.founderNote?.ctaText === 'string';
  const hasExplicitBsWaLink = typeof bs?.whatsappLink === 'string';
  const hasExplicitAboutWaLink = typeof about?.founderNote?.ctaLink === 'string';
  const waLinkCleared =
    (bsIsNewerThanAbout && hasExplicitBsWaLink && bs!.whatsappLink!.trim() === '') ||
    (!bsIsNewerThanAbout && aboutTs > 0 && hasExplicitAboutWaLink && about!.founderNote!.ctaLink!.trim() === '');

  const rawWa =
    (bsIsNewerThanAbout ? bs?.whatsappLink : about?.founderNote?.ctaLink) ||
    bs?.whatsappLink ||
    about?.founderNote?.ctaLink ||
    'https://wa.me/919704644780?text=Hi%20Vidhya';

  const resolvedWaLink = waLinkCleared
    ? ''
    : rawWa && !rawWa.includes('XXXXXXXXXX') && !rawWa.includes('919876543210')
      ? rawWa
      : 'https://wa.me/919704644780?text=Hi%20Vidhya';

  const resolvedWaText = bsIsNewerThanAbout
    ? bs?.whatsappCtaText ?? 'Chat with Vidhya'
    : hasExplicitAboutCta && aboutTs > 0
    ? about!.founderNote!.ctaText!
    : about?.founderNote?.ctaText || bs?.whatsappCtaText || 'Chat with Vidhya';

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
  const formattedQuote = quoteClean ? `"${quoteClean}"` : '';

  return {
    ...base,
    founderNote: {
      ...base.founderNote,
      image: synced.image,
      founderName: synced.name,
      founderRole: synced.role,
      quote: synced.quote,
      quoteAuthor: [synced.name, synced.role].filter(Boolean).length > 0
        ? `— ${[synced.name, synced.role].filter(Boolean).join(', ')}`
        : '',
      quotePart1: bsIsNewer
        ? formattedQuote
        : typeof base.founderNote?.quote === 'string'
        ? synced.quote
        : base.founderNote?.quotePart1 ?? formattedQuote,
      quotePart2: bsIsNewer || typeof base.founderNote?.quote === 'string' ? '' : base.founderNote?.quotePart2 || '',
      quotePart3: bsIsNewer || typeof base.founderNote?.quote === 'string' ? '' : base.founderNote?.quotePart3 || '',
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
  const defaultBs = DEFAULT_SITE_CONTENT['brand-story']!;
  const base = siteContent?.['brand-story'] || defaultBs;
  const synced = resolveSyncedFounderProfile(siteContent);

  return {
    ...defaultBs,
    ...base,
    image: synced.image,
    quote: synced.quote,
    storyParagraphs: synced.storyParagraphs,
    story: synced.storyParagraphs.join('\n\n'),
    whatsappLink: synced.whatsappLink,
    whatsappCtaText: synced.whatsappText,
    primaryCtaLink: base.primaryCtaLink ?? defaultBs.primaryCtaLink ?? '/about',
    primaryCtaText: base.primaryCtaText ?? defaultBs.primaryCtaText,
    founderName: synced.name,
    founderRole: synced.role,
    badgeSuffix: base.badgeSuffix ?? defaultBs.badgeSuffix,
    watermarkText: base.watermarkText ?? defaultBs.watermarkText,
    quoteFooterBrand: base.quoteFooterBrand ?? defaultBs.quoteFooterBrand,
    provenancePillars: Array.isArray(base.provenancePillars)
      ? base.provenancePillars
      : defaultBs.provenancePillars,
  };
}
