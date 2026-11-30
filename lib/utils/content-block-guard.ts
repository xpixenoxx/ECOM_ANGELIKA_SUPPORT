/**
 * Shared reserved-key guard for `public.content_blocks`.
 * Sensitive internal records (OTPs, inquiries, subscribers, return policies, WhatsApp flows)
 * share the `content_blocks` table with `is_active = false` and must NEVER be read, mutated,
 * published, or duplicated through CMS admin endpoints or public published-block queries.
 */

export const RESERVED_CONTENT_BLOCK_PREFIXES = [
  'otp_',
  'inquiry_',
  'circle_sub_',
  'newsletter_sub_',
  'circle_update_',
  'product_return_policy_',
  'whatsapp_flows_config',
] as const;

export function isReservedSystemBlockKey(key: string | null | undefined): boolean {
  const normalized = String(key || '').trim().toLowerCase();
  if (!normalized) return false;
  return RESERVED_CONTENT_BLOCK_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}
