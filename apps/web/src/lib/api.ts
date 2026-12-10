/** Typed fetch wrapper for the OpenPride API (cookie session + per-session CSRF token). */

export class ApiError extends Error {
  status: number;
  code: string;
  body: Record<string, unknown>;
  constructor(status: number, code: string, body: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

let csrfToken: string | null = null;
export const setCsrf = (t: string | null) => { csrfToken = t; };
export const getCsrf = () => csrfToken;

type Listener = () => void;
const authLost = new Set<Listener>();
/** Subscribe to "session lost" (401 on an authenticated call). */
export const onAuthLost = (fn: Listener) => { authLost.add(fn); return () => { authLost.delete(fn); }; };

/** Seconds from a Retry-After header (delta or HTTP date), or null. Exported for tests. */
export function retryAfterSeconds(h: string | null, now = Date.now()): number | null {
  if (!h) return null;
  if (/^\d+$/.test(h.trim())) return Math.min(3600, Number(h.trim()));
  const at = Date.parse(h); return Number.isNaN(at) ? null : Math.max(0, Math.min(3600, Math.ceil((at - now) / 1000)));
}
const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});
/** Max wait for one automatic GET retry after a 429; longer waits are surfaced to the person instead. */
export const RATE_LIMIT_AUTO_RETRY_MAX_S = 5;

let csrfRefresh: Promise<string | null> | null = null;
/** One shared refresh of the session's CSRF token (several tabs/requests can hit a stale token at once). */
async function refreshCsrf(): Promise<string | null> {
  csrfRefresh ??= fetch('/api/v1/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(async (r) => (r.ok ? ((await r.json()) as { csrf?: string | null }).csrf ?? null : null))
    .catch(() => null)
    .finally(() => { setTimeout(() => { csrfRefresh = null; }, 0); });
  const t = await csrfRefresh; if (t) csrfToken = t; return t;
}

export type RequestOpts = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; headers?: Record<string, string>; signal?: AbortSignal };

export async function api<T = any>(path: string, opts: RequestOpts = {}): Promise<T> {
  return request<T>(path, opts, 0);
}

async function request<T>(path: string, opts: RequestOpts, attempt: number): Promise<T> {
  const method = opts.method ?? 'GET';
  // x-op-geo: this client renders online-only occurrences (no city), so the API may include them.
  const headers: Record<string, string> = { accept: 'application/json', 'x-op-geo': 'optional', ...opts.headers };
  let body: string | undefined;
  if (method !== 'GET') {
    headers['content-type'] = 'application/json';
    if (csrfToken) headers['x-csrf-token'] = csrfToken;
    body = JSON.stringify(opts.body ?? {});
  }
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, { method, headers, body, credentials: 'same-origin', signal: opts.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'network');
  }
  let data: any = null;
  const text = await res.text();
  if (text) { try { data = JSON.parse(text); } catch { data = null; } }
  if (!res.ok) {
    const code = (data && typeof data.error === 'string' && data.error) || (res.status === 404 ? 'not_found' : res.status >= 500 ? 'server_error' : 'bad_request');
    if (res.status === 401 && code === 'auth_required') authLost.forEach((fn) => fn());
    // Stale CSRF token (sign-in/out in another tab, session rotation): the server rejected the write before doing anything, so
    // fetching the session's current token and retrying once is safe. The person's input stays in the form either way.
    if (res.status === 403 && code === 'csrf' && method !== 'GET' && attempt === 0) {
      const before = csrfToken; const fresh = await refreshCsrf();
      if (fresh && fresh !== before) return request<T>(path, opts, 1);
      if (!fresh) authLost.forEach((fn) => fn());
    }
    if (res.status === 429 || (res.status === 503 && code === 'service_busy')) {
      const after = retryAfterSeconds(res.headers.get('retry-after'));
      // Reads retry once after a short server-advised pause; writes never auto-retry (no duplicate submissions).
      if (method === 'GET' && attempt === 0 && after !== null && after <= RATE_LIMIT_AUTO_RETRY_MAX_S) {
        await wait(after * 1000 + 250, opts.signal); return request<T>(path, opts, 1);
      }
      if (res.status === 503) throw new ApiError(503, code, { ...(data ?? {}), retryAfter: after });
      throw new ApiError(429, code === 'bad_request' ? 'rate_limited' : code, { ...(data ?? {}), retryAfter: after });
    }
    throw new ApiError(res.status, code, data ?? {});
  }
  return data as T;
}

export const get = <T = any>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
export const post = <T = any>(path: string, body?: unknown, headers?: Record<string, string>) => api<T>(path, { method: 'POST', body, headers });
export const put = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'PUT', body });
export const patch = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body });
export const del = <T = any>(path: string, body?: unknown) => api<T>(path, { method: 'DELETE', body });

/** Build a query string, dropping empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : '';
}

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
