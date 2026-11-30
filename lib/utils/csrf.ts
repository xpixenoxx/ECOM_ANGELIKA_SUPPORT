/**
 * Same-origin / CSRF protection for authenticated mutation endpoints.
 * Webhook routes authenticate via cryptographic HMAC signatures instead.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extractHost(urlValue: string | null): string | null {
  if (!urlValue) return null;
  try {
    return new URL(urlValue).host.toLowerCase();
  } catch {
    return null;
  }
}

export function verifySameOrigin(request: Request): { ok: boolean; reason?: string } {
  const method = (request.method || 'GET').toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return { ok: true };
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') {
    return { ok: false, reason: 'Cross-site request rejected' };
  }

  // Prefer the canonical HTTP Host header / request URL over client-spoofable x-forwarded-host.
  const requestHost =
    request.headers.get('host')?.toLowerCase() ||
    extractHost(request.url);

  const allowedHosts = new Set<string>();
  if (requestHost) allowedHosts.add(requestHost);
  const configuredSiteHost = extractHost(process.env['NEXT_PUBLIC_SITE_URL'] || null);
  if (configuredSiteHost) allowedHosts.add(configuredSiteHost);
  allowedHosts.add('angelikafashions.com');
  allowedHosts.add('www.angelikafashions.com');
  allowedHosts.add('localhost:3000');
  allowedHosts.add('127.0.0.1:3000');

  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');

  if (origin) {
    if (origin === 'null') {
      return { ok: false, reason: 'Null origin rejected' };
    }
    const originHost = extractHost(origin);
    if (!originHost || (allowedHosts.size > 0 && !allowedHosts.has(originHost))) {
      return { ok: false, reason: 'Origin mismatch' };
    }
    return { ok: true };
  }

  if (referer) {
    const refererHost = extractHost(referer);
    if (!refererHost || (allowedHosts.size > 0 && !allowedHosts.has(refererHost))) {
      return { ok: false, reason: 'Referer mismatch' };
    }
    return { ok: true };
  }

  // Fail closed on state-changing requests missing both Origin and Referer.
  return { ok: false, reason: 'Missing Origin or Referer header on state-changing request' };
}
