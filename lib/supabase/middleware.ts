import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { hasValidSupabaseConfig, isLocalDevBypassAllowed } from '@/lib/env';
import { canAccessAdminPath, isAdminRole } from './rbac';

const PROD_SUPABASE_URL = 'https://ulxlpwipdvejzdzhmhwb.supabase.co';
const PROD_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVseGxwd2lwZHZlanpkemhtaHdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5NDI1NTQsImV4cCI6MjEwODUxODU1NH0.rKWX5kFwxom9mxCR7NQlP2M6MJRtQveEb8UQMmZ86L0';

const EDGE_SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://lh3.googleusercontent.com https://*.googleusercontent.com https://graph.facebook.com https://*.cloudinary.com https://*.razorpay.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com https://fonts.googleapis.com https://fonts.gstatic.com",
    "frame-src https://api.razorpay.com https://checkout.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://api.razorpay.com",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'X-Permitted-Cross-Domain-Policies': 'none',
};

function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(EDGE_SECURITY_HEADERS)) {
    if (!response.headers.has(key)) {
      response.headers.set(key, value);
    }
  }
  return response;
}

export async function createMiddlewareClient(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const url =
    rawUrl && !rawUrl.includes('placeholder') && !rawUrl.includes('your-project-id')
      ? rawUrl
      : PROD_SUPABASE_URL;
  const anonKey =
    rawKey && !rawKey.startsWith('placeholder') && !rawKey.startsWith('your-')
      ? rawKey
      : PROD_SUPABASE_ANON_KEY;

  const supabase = createServerClient(url, anonKey, {
    global: {
      // Cloudflare Workers rejects `RequestInit.cache`; strip it safely.
      fetch: (input, init) => {
        const { cache: _cache, ...rest } = (init || {}) as RequestInit;
        const headers = new Headers(rest.headers);
        if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');
        return fetch(input, { ...rest, headers });
      },
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        const isHttps = request.nextUrl.protocol === 'https:';
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({
          request,
        });
        const isAdminContext =
          request.nextUrl.pathname.startsWith('/admin') ||
          request.nextUrl.pathname.startsWith('/api/admin');
        const sessionMaxAgeSeconds = isAdminContext ? 60 * 60 * 12 : 60 * 60 * 24 * 30;
        cookiesToSet.forEach(({ name, value, options }) => {
          const isDelete = options?.maxAge === 0 || value === '';
          response.cookies.set(name, value, {
            ...options,
            path: options?.path || '/',
            sameSite: (options?.sameSite as 'lax' | 'strict' | 'none' | undefined) || 'lax',
            secure: options?.secure ?? isHttps,
            maxAge: isDelete ? 0 : Math.min(options?.maxAge || sessionMaxAgeSeconds, sessionMaxAgeSeconds),
          });
        });
      },
    },
  });

  return { supabase, response };
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isAdminLoginRoute = pathname === '/admin/login' || pathname.startsWith('/admin/login/');

  if (!hasValidSupabaseConfig()) {
    if (pathname.startsWith('/admin') && !isAdminLoginRoute && !isLocalDevBypassAllowed()) {
      const redirectUrl = new URL('/admin/login', request.url);
      redirectUrl.searchParams.set('redirect', pathname);
      return applySecurityHeaders(NextResponse.redirect(redirectUrl));
    }
    if (pathname.startsWith('/account')) {
      const redirectUrl = new URL('/login', request.url);
      redirectUrl.searchParams.set('redirect', pathname);
      return applySecurityHeaders(NextResponse.redirect(redirectUrl));
    }
    return applySecurityHeaders(NextResponse.next());
  }

  try {
    const { supabase, response } = await createMiddlewareClient(request);

    // Refresh session if expired - required for Server Components
    let user = null;
    try {
      const userRes = await supabase.auth.getUser();
      user = userRes.data?.user || null;
    } catch {
      user = null;
    }

    // Geo-based redirect
    // Support both Vercel (x-vercel-ip-country) and Cloudflare (cf-ipcountry) geo headers
    const country = request.headers.get('cf-ipcountry') || request.headers.get('x-vercel-ip-country') || 'IN';
    const currency = country === 'IN' ? 'INR' : country === 'US' ? 'USD' : 'EUR';
    const locale = country === 'IN' ? 'en-IN' : 'en-US';

    // Set currency/locale cookies if not present
    const isProd = process.env.NODE_ENV === 'production';
    if (!request.cookies.has('currency')) {
      response.cookies.set('currency', currency, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
        secure: isProd,
      });
    }

    if (!request.cookies.has('locale')) {
      response.cookies.set('locale', locale, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
        secure: isProd,
      });
    }

    // Dedicated Admin Login Route: allow unauthenticated access, redirect already-authenticated admins to /admin
    if (isAdminLoginRoute) {
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        const role = profile?.role as string | null | undefined;
        if (isAdminRole(role)) {
          const requestedRedirect = request.nextUrl.searchParams.get('redirect');
          const safeTarget =
            requestedRedirect &&
            requestedRedirect.startsWith('/admin') &&
            !requestedRedirect.startsWith('/admin/login') &&
            !requestedRedirect.startsWith('//')
              ? requestedRedirect
              : '/admin';
          return applySecurityHeaders(NextResponse.redirect(new URL(safeTarget, request.url)));
        }
      }
      return applySecurityHeaders(response);
    }

    // Admin RBAC protection (fail-closed -> redirects to dedicated /admin/login)
    if (pathname.startsWith('/admin')) {
      if (!user) {
        if (!isLocalDevBypassAllowed()) {
          const redirectUrl = new URL('/admin/login', request.url);
          redirectUrl.searchParams.set('redirect', pathname);
          return applySecurityHeaders(NextResponse.redirect(redirectUrl));
        }
      } else {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        const role = profile?.role as string | null | undefined;
        if (profileError || !isAdminRole(role)) {
          const unauthorizedUrl = new URL('/admin/login', request.url);
          unauthorizedUrl.searchParams.set('error', 'unauthorized');
          return applySecurityHeaders(NextResponse.redirect(unauthorizedUrl));
        }
        if (!canAccessAdminPath(role, pathname)) {
          return applySecurityHeaders(NextResponse.redirect(new URL('/admin', request.url)));
        }
      }
    }

    // Account route protection (customer storefront login)
    if (pathname.startsWith('/account') && !user) {
      const redirectUrl = new URL('/login', request.url);
      redirectUrl.searchParams.set('redirect', pathname);
      return applySecurityHeaders(NextResponse.redirect(redirectUrl));
    }

    // Checkout protection - require email/phone
    if (pathname.startsWith('/checkout') && !user) {
      // Allow guest checkout but track
      response.headers.set('x-guest-checkout', 'true');
    }

    return applySecurityHeaders(response);
  } catch {
    if (pathname.startsWith('/admin') && !isAdminLoginRoute) {
      const redirectUrl = new URL('/admin/login', request.url);
      redirectUrl.searchParams.set('redirect', pathname);
      return applySecurityHeaders(NextResponse.redirect(redirectUrl));
    }
    if (pathname.startsWith('/account')) {
      const redirectUrl = new URL('/login', request.url);
      redirectUrl.searchParams.set('redirect', pathname);
      return applySecurityHeaders(NextResponse.redirect(redirectUrl));
    }
    return applySecurityHeaders(NextResponse.next());
  }
}

// Role-based access control
export type UserRole = 'customer' | 'admin' | 'manager' | 'designer';

export function hasRole(userRole: UserRole | null, allowedRoles: UserRole[]): boolean {
  if (!userRole) return false;
  return allowedRoles.includes(userRole);
}

export function isAdmin(userRole: UserRole | null): boolean {
  return hasRole(userRole, ['admin']);
}

export function isManager(userRole: UserRole | null): boolean {
  return hasRole(userRole, ['admin', 'manager']);
}

export function isDesigner(userRole: UserRole | null): boolean {
  return hasRole(userRole, ['admin', 'manager', 'designer']);
}
