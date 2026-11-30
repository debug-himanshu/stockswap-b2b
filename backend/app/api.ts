const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;

export const API_BASE =
  env?.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000/api/v1';

export const API_KEY = env?.VITE_API_KEY?.trim() || '';

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (API_KEY && method !== 'GET' && method !== 'HEAD') {
    headers.set('X-API-Key', API_KEY);
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return fetch(`${API_BASE}${normalizedPath}`, {
    ...init,
    headers,
  });
}