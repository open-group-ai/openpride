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

type Session = { member: string | null; token: string | null; refresh?: Promise<void> };
let session: Session = { member: null, token: null };
export const setCsrf = (token: string | null, member: string | null) => { session = { token, member }; };
export const getCsrf = () => session.token;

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

function loseSession(current: Session) {
  if (session !== current) return;
  setCsrf(null, null);
  authLost.forEach((fn) => fn());
}

// Share a refresh only within the same login. An unavailable /me is not evidence of logout.
async function refreshCsrf(current: Session) {
  const r = await fetch('/api/v1/me', { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
  if (r.status === 401) return loseSession(current);
  if (!r.ok) return;
  const data = await r.json() as { user?: { id: string } | null; csrf?: string | null };
  if (session !== current) return;
  if (data.user === null || (data.user?.id && data.user.id !== current.member)) return loseSession(current);
  if (data.user?.id === current.member && typeof data.csrf === 'string' && data.csrf) current.token = data.csrf;
}

export type RequestOpts = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; headers?: Record<string, string>; signal?: AbortSignal };

export async function api<T = any>(path: string, opts: RequestOpts = {}): Promise<T> {
  const body = opts.method && opts.method !== 'GET' ? JSON.stringify(opts.body ?? {}) : undefined;
  return request<T>(path, { ...opts, headers: { ...opts.headers } }, 0, body);
}

async function request<T>(path: string, opts: RequestOpts, attempt: number, body?: string): Promise<T> {
  const method = opts.method ?? 'GET';
  // x-op-geo: this client renders online-only occurrences (no city), so the API may include them.
  const headers: Record<string, string> = { accept: 'application/json', 'x-op-geo': 'optional', ...opts.headers };
  const current = session;
  const sentToken = current.token;
  if (method !== 'GET') {
    headers['content-type'] = 'application/json';
    if (sentToken) headers['x-csrf-token'] = sentToken;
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
    if (res.status === 401 && code === 'auth_required' && current.token === sentToken) loseSession(current);
    // Only an explicit pre-write CSRF refusal can replay the original action.
    if (res.status === 403 && code === 'csrf' && method !== 'GET' && attempt === 0 &&
        current === session && current.member && !opts.signal?.aborted) {
      if (current.token === sentToken) {
        current.refresh ??= refreshCsrf(current)
          .catch(() => { /* keep the original refusal and the user's draft */ })
          .finally(() => { current.refresh = undefined; });
        await current.refresh;
      }
      if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (current === session && current.token && current.token !== sentToken) return request<T>(path, opts, 1, body);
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
