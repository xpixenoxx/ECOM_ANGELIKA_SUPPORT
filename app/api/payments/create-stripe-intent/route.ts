export const runtime = 'edge';

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    { error: 'Legacy Stripe endpoint retired. Please use Razorpay checkout.' },
    { status: 410 }
  );
}
