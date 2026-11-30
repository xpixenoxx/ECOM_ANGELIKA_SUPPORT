export const runtime = 'edge';

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    { error: 'Legacy Stripe webhook endpoint retired. Active payment gateway is Razorpay.' },
    { status: 410 }
  );
}
