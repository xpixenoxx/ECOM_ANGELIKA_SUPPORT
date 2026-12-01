export interface AdminApiResult<T = any> {
  success: boolean;
  data?: T;
  count?: number;
  error?: string | null;
}

/**
 * Performs a JSON REST call against an `/api/admin/*` Edge endpoint.
 * Never throws on non-2xx JSON error bodies and never returns `undefined`.
 */
export async function adminApiFetch<T = any>(
  url: string,
  options: {
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  }
): Promise<AdminApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: options.method,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      return {
        success: false,
        error: json?.error || `Request failed (${res.status})`,
      };
    }

    return {
      success: true,
      data: json.data as T,
      count: typeof json.count === 'number' ? json.count : undefined,
      error: null,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while communicating with server',
    };
  }
}
