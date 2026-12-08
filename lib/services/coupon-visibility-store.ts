/**
 * Server-Only Coupon Visibility Fallback Store.
 *
 * Ensures Public vs. Private coupon visibility and user assignments work
 * seamlessly even before `20261208_coupon_visibility_and_assignment.sql`
 * has been applied on the live Supabase database, while automatically
 * preferring the native `coupons` columns whenever present.
 */

import { supabaseAdmin } from '@/lib/supabase/admin';
import { normalizeCouponVisibility, type CouponVisibility } from '@/lib/utils/coupon-access';
import type { Json } from '@/types/database';

export const COUPON_VISIBILITY_REGISTRY_KEY = 'coupon_visibility_registry';

export interface CouponVisibilityEntry {
  visibility: CouponVisibility;
  assigned_user_id: string | null;
  assigned_username: string | null;
}

export function isMissingCouponVisibilityColumnError(errorMessage?: string | null): boolean {
  const msg = String(errorMessage || '').toLowerCase();
  if (!msg) return false;
  const mentionsVisibilityColumn =
    msg.includes('assigned_user_id') ||
    msg.includes('assigned_username') ||
    msg.includes('visibility');
  if (!mentionsVisibilityColumn) return false;
  return (
    msg.includes('schema cache') ||
    msg.includes('could not find') ||
    msg.includes('does not exist') ||
    msg.includes('pgrst204') ||
    msg.includes('column')
  );
}

function normalizeRegistryMap(raw: unknown): Record<string, CouponVisibilityEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, CouponVisibilityEntry> = {};
  for (const [rawCode, rawEntry] of Object.entries(raw as Record<string, unknown>)) {
    const code = rawCode.trim().toUpperCase();
    if (!code || !rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      continue;
    }
    const entry = rawEntry as Record<string, unknown>;
    const visibility = normalizeCouponVisibility(
      typeof entry['visibility'] === 'string' ? entry['visibility'] : 'public'
    );
    if (visibility !== 'private') continue;
    result[code] = {
      visibility: 'private',
      assigned_user_id:
        typeof entry['assigned_user_id'] === 'string' && entry['assigned_user_id'].trim()
          ? entry['assigned_user_id'].trim()
          : null,
      assigned_username:
        typeof entry['assigned_username'] === 'string' && entry['assigned_username'].trim()
          ? entry['assigned_username'].trim()
          : null,
    };
  }
  return result;
}

export async function getCouponVisibilityRegistry(): Promise<Record<string, CouponVisibilityEntry>> {
  try {
    const cbTable: any = supabaseAdmin.from('content_blocks');
    if (!cbTable || typeof cbTable.select !== 'function') {
      return {};
    }

    const { data, error } = await cbTable
      .select('content')
      .eq('key', COUPON_VISIBILITY_REGISTRY_KEY)
      .maybeSingle();

    if (error || !data?.content) {
      return {};
    }

    return normalizeRegistryMap(data.content);
  } catch {
    return {};
  }
}

export async function saveCouponVisibilityEntry(
  code: string,
  entry: CouponVisibilityEntry | null
): Promise<void> {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return;

  try {
    const cbTable: any = supabaseAdmin.from('content_blocks');
    if (!cbTable || typeof cbTable.select !== 'function') {
      return;
    }

    const { data: existingBlock } = await cbTable
      .select('id, content')
      .eq('key', COUPON_VISIBILITY_REGISTRY_KEY)
      .maybeSingle();

    const current = normalizeRegistryMap(existingBlock?.content);

    if (!entry || normalizeCouponVisibility(entry.visibility) !== 'private') {
      if (!(cleanCode in current)) {
        return;
      }
      delete current[cleanCode];
    } else {
      current[cleanCode] = {
        visibility: 'private',
        assigned_user_id: entry.assigned_user_id ?? null,
        assigned_username: entry.assigned_username ?? null,
      };
    }

    const nowIso = new Date().toISOString();
    if (existingBlock?.id) {
      await cbTable
        .update({
          content: current as unknown as Json,
          is_active: true,
          updated_at: nowIso,
        })
        .eq('id', existingBlock.id);
    } else {
      await cbTable.insert({
        key: COUPON_VISIBILITY_REGISTRY_KEY,
        type: 'settings',
        title: 'Coupon Visibility & Private Assignments Registry',
        content: current as unknown as Json,
        is_active: true,
        updated_at: nowIso,
      });
    }
  } catch (err) {
    console.warn('[saveCouponVisibilityEntry] non-fatal warning:', err);
  }
}

export type HydratedCouponRow<T extends Record<string, any>> = T & {
  visibility?: CouponVisibility;
  assigned_user_id?: string | null;
  assigned_username?: string | null;
};

export function hydrateCouponVisibility<T extends Record<string, any>>(
  row: T,
  registry: Record<string, CouponVisibilityEntry>
): HydratedCouponRow<T> {
  if (!row || typeof row !== 'object') return row;

  const nativeVisibility = row['visibility']
    ? normalizeCouponVisibility(String(row['visibility']))
    : null;
  const hasNativeAssignment =
    Boolean(row['assigned_user_id']) || Boolean(row['assigned_username']);

  if (nativeVisibility === 'private' && hasNativeAssignment) {
    return row;
  }

  const code = typeof row['code'] === 'string' ? row['code'].trim().toUpperCase() : '';
  const fallback = code ? registry[code] : undefined;
  if (fallback && fallback.visibility === 'private') {
    return {
      ...row,
      visibility: 'private',
      assigned_user_id: row['assigned_user_id'] ?? fallback.assigned_user_id,
      assigned_username: row['assigned_username'] ?? fallback.assigned_username,
    };
  }

  return row;
}

export async function hydrateCouponListVisibility<T extends Record<string, any>>(
  rows: T[]
): Promise<Array<HydratedCouponRow<T>>> {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const registry = await getCouponVisibilityRegistry();
  if (Object.keys(registry).length === 0) {
    return rows;
  }
  return rows.map((row) => hydrateCouponVisibility(row, registry));
}
