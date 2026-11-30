export const runtime = 'edge';
export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';

export async function GET() {
  // Only in production — read CF ctx env keys (no values)
  const ctx = (globalThis as any)?.[Symbol.for('__cloudflare-request-context__')];
  const cfEnvKeys = ctx?.env ? Object.keys(ctx.env) : [];

  const procEnvKeys = Object.keys(process.env).filter(k =>
    ['RAZORPAY_ENV','RAZORPAY_KEY_ID','NEXT_PUBLIC_RAZORPAY_ENV','NEXT_PUBLIC_RAZORPAY_KEY_ID','SHIPROCKET_EMAIL','SHIPROCKET_WEBHOOK_TOKEN'].includes(k)
  );

  const cfEnvHas = ['RAZORPAY_ENV','RAZORPAY_KEY_ID','NEXT_PUBLIC_RAZORPAY_ENV','NEXT_PUBLIC_RAZORPAY_KEY_ID','SHIPROCKET_EMAIL','SHIPROCKET_WEBHOOK_TOKEN'].reduce((acc, k) => {
    acc[k] = {
      inProcessEnv: k in process.env ? String(process.env[k]).slice(0,8)+'...' : null,
      inCfEnv: ctx?.env?.[k] ? String(ctx.env[k]).slice(0,8)+'...' : null,
    };
    return acc;
  }, {} as Record<string, any>);

  return NextResponse.json({
    cfEnvKeyCount: cfEnvKeys.length,
    cfEnvAllKeys: cfEnvKeys,
    procEnvMatchingKeys: procEnvKeys,
    perVarCheck: cfEnvHas,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
