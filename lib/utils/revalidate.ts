import { revalidatePath, revalidateTag } from 'next/cache';

/**
 * Safely calls Next.js revalidatePath without throwing in Cloudflare Workers /
 * edge runtimes where the ISR incremental cache store may be unavailable.
 */
export function safeRevalidatePath(
  originalPath: string,
  type?: 'layout' | 'page'
): void {
  try {
    if (type) {
      revalidatePath(originalPath, type);
    } else {
      revalidatePath(originalPath);
    }
  } catch {
    // Non-fatal on edge / serverless runtimes
  }
}

/**
 * Safely calls Next.js revalidateTag without throwing in edge runtimes.
 */
export function safeRevalidateTag(tag: string): void {
  try {
    revalidateTag(tag);
  } catch {
    // Non-fatal on edge / serverless runtimes
  }
}
