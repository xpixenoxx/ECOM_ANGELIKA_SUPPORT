import { hmacSha256Hex, timingSafeEqualStrings } from '@/lib/utils/edge-crypto';
import { getOptionalEnv, isCloudServerlessEnv } from '@/lib/env';

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CHECKOUT_VERIFICATION_TTL_MS = 30 * 60 * 1000; // 30 minutes

function getSigningSecret(): string {
  const configured =
    getOptionalEnv('ORDER_TOKEN_SECRET') ||
    getOptionalEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (configured) return configured;
  if (process.env.NODE_ENV !== 'production' && !isCloudServerlessEnv()) {
    return 'angelika-dev-order-token-secret';
  }
  return '';
}

/**
 * Generates an HMAC-SHA256 signed token granting scoped receipt access to a specific order.
 * Format: `<expiresAtMs>.<hexSignature>`
 */
export function createOrderReceiptToken(
  orderId: string,
  email: string,
  ttlMs: number = DEFAULT_TTL_MS
): string {
  const secret = getSigningSecret();
  if (!secret) return '';
  const expiresAt = Date.now() + ttlMs;
  const payload = `${orderId}:${email.trim().toLowerCase()}:${expiresAt}`;
  const sig = hmacSha256Hex(secret, payload);
  return `${expiresAt}.${sig}`;
}

export function verifyOrderReceiptToken(
  orderId: string,
  email: string,
  token?: string | null
): boolean {
  const secret = getSigningSecret();
  if (!secret || !token || !orderId || !email) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expiresStr, providedSig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;
  if (!providedSig || providedSig.length !== 64) return false;

  const expectedSig = hmacSha256Hex(
    secret,
    `${orderId}:${email.trim().toLowerCase()}:${expiresAt}`
  );

  return timingSafeEqualStrings(providedSig.toLowerCase(), expectedSig);
}

/**
 * Generates a short-lived HMAC-SHA256 proof confirming that a guest caller verified
 * checkout OTP ownership for the `(email, phone)` pair before placing a COD order.
 */
export function createCheckoutVerificationToken(
  email: string,
  phone: string,
  ttlMs: number = CHECKOUT_VERIFICATION_TTL_MS
): string {
  const secret = getOptionalEnv('OTP_SECRET') || getSigningSecret();
  if (!secret || !email || !phone) return '';
  const expiresAt = Date.now() + ttlMs;
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const payload = `checkout_otp_ok:${cleanEmail}:${cleanPhone}:${expiresAt}`;
  const sig = hmacSha256Hex(secret, payload);
  return `${expiresAt}.${sig}`;
}

export function verifyCheckoutVerificationToken(
  email: string,
  phone: string,
  token?: string | null
): boolean {
  const secret = getOptionalEnv('OTP_SECRET') || getSigningSecret();
  if (!secret || !token || !email || !phone) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expiresStr, providedSig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;
  if (!providedSig || providedSig.length !== 64) return false;

  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const expectedSig = hmacSha256Hex(
    secret,
    `checkout_otp_ok:${cleanEmail}:${cleanPhone}:${expiresAt}`
  );

  return timingSafeEqualStrings(providedSig.toLowerCase(), expectedSig);
}
