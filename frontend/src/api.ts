const rawBase =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE ||
  'http://localhost:8000/api/v1';

export const API_BASE = rawBase.replace(/\/+$/, '');

export function getStoredUserId(): string {
  try {
    return localStorage.getItem('x-stockswap-user-id') || '';
  } catch {
    return '';
  }
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem('x-stockswap-api-key') || '';
  } catch {
    return '';
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem('x-stockswap-user-id');
    localStorage.removeItem('x-stockswap-api-key');
  } catch {
    // Ignore storage restrictions
  }
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const headers = new Headers(init.headers || {});

  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const userId = getStoredUserId();
  const apiKey = getStoredApiKey();
  if (userId && !headers.has('X-User-Id')) {
    headers.set('X-User-Id', userId);
  }
  if (apiKey && !headers.has('X-API-Key')) {
    headers.set('X-API-Key', apiKey);
  }

  return fetch(`${API_BASE}${cleanPath}`, {
    ...init,
    headers,
  });
}

export function formatApiError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "Unexpected API error occurred";
}

export async function apiRequestWithRetry(
  path: string,
  init: RequestInit = {},
  retries = 1
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, init);
      if ([502, 503, 504].includes(res.status) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
    }
  }
  throw new Error(formatApiError(lastErr));
}
