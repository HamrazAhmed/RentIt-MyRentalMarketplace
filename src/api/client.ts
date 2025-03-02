let memoryAccessToken: string | null = null;
let inflightRefresh: Promise<string | null> | null = null;

export function setAuthToken(token: string | null): void {
  memoryAccessToken = token;
}

export function getAuthToken(): string | null {
  return memoryAccessToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function normalizeApiPath(path: string): string {
  if (path.startsWith('/api/v1/')) return path;
  if (path.startsWith('/api/')) return `/api/v1/${path.slice(5)}`;
  return path;
}

/**
 * Uses the HttpOnly refresh cookie to obtain a fresh short-lived access JWT.
 * Deduplicates concurrent refresh calls.
 */
export async function refreshAccessToken(): Promise<{ token: string; user: unknown } | null> {
  try {
    const response = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'MyRentalWeb' },
    });
    if (!response.ok) {
      memoryAccessToken = null;
      return null;
    }
    const envelope = (await response.json()) as {
      success?: boolean;
      data?: { accessToken?: string; token?: string; user?: unknown };
    };
    const nextToken = envelope?.data?.accessToken || envelope?.data?.token || null;
    if (!nextToken) {
      memoryAccessToken = null;
      return null;
    }
    memoryAccessToken = nextToken;
    return { token: nextToken, user: envelope.data?.user ?? null };
  } catch {
    memoryAccessToken = null;
    return null;
  }
}

async function ensureRefreshedToken(): Promise<string | null> {
  if (!inflightRefresh) {
    inflightRefresh = refreshAccessToken()
      .then((res) => res?.token ?? null)
      .finally(() => {
        inflightRefresh = null;
      });
  }
  return inflightRefresh;
}

function unwrapEnvelope<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'success' in payload &&
    'data' in payload
  ) {
    const env = payload as { success: boolean; data: T; meta?: unknown };
    if (env.meta && env.data && typeof env.data === 'object' && !Array.isArray(env.data)) {
      return { ...(env.data as Record<string, unknown>), meta: env.meta } as T;
    }
    return env.data;
  }
  return payload as T;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  allowRefreshRetry = true
): Promise<T> {
  const url = normalizeApiPath(path);
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'MyRentalWeb');
  }
  if (memoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  // Automatically rotate access token once on 401 for non-auth endpoints
  const isAuthAttempt =
    url.startsWith('/api/v1/auth/login') ||
    url.startsWith('/api/v1/auth/register') ||
    url.startsWith('/api/v1/auth/refresh') ||
    url.startsWith('/api/v1/auth/logout');

  if (response.status === 401 && allowRefreshRetry && !isAuthAttempt) {
    const renewed = await ensureRefreshedToken();
    if (renewed) {
      return apiRequest<T>(path, options, false);
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errMsg =
      (body && typeof body.error === 'string' && body.error) ||
      (body && typeof body.message === 'string' && body.message) ||
      `Request failed (${response.status})`;
    throw new ApiError(errMsg, response.status);
  }

  return unwrapEnvelope<T>(body);
}
