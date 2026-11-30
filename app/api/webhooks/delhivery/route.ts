export const runtime = 'edge';

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    { error: 'Legacy Delhivery webhook retired. Active logistics webhook is /api/webhooks/logistics (Shiprocket).' },
    { status: 410 }
  );
}
