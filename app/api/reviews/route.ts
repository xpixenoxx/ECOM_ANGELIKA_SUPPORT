export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { verifySameOrigin } from '@/lib/utils/csrf';
import { createReview } from '@/lib/actions/reviews';

/**
 * POST /api/reviews
 *
 * Authenticated edge-compatible review submission for Product Detail Page.
 * Derives user ID strictly from the verified Supabase session.
 */
export async function POST(request: NextRequest) {
  const sameOrigin = verifySameOrigin(request);
  if (!sameOrigin.ok) {
    return NextResponse.json({ success: false, error: sameOrigin.reason || 'Forbidden' }, { status: 403 });
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Please sign in to submit a review' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request payload' }, { status: 400 });
    }

    const payload = body as Record<string, any>;
    const result = await createReview(user.id, {
      productId: String(payload['productId'] || '').trim(),
      rating: Number(payload['rating']),
      title: typeof payload['title'] === 'string' ? payload['title'] : undefined,
      body: typeof payload['body'] === 'string' ? payload['body'] : undefined,
      qualityRating: payload['qualityRating'] ? Number(payload['qualityRating']) : undefined,
      fitRating: payload['fitRating'] ? Number(payload['fitRating']) : undefined,
      photos: Array.isArray(payload['photos']) ? payload['photos'] : undefined,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: any) {
    console.error('[/api/reviews POST] Error:', err);
    return NextResponse.json({ success: false, error: 'Failed to submit review' }, { status: 500 });
  }
}
