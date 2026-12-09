// OP-EVO-2026-12-09-03 §4 (batch C): read-only, organization-authorized Eventbrite connector.
// Only public organization listings are read: GET /v3/organizations/{id}/events/ and GET /v3/events/{id}/.
// No attendee, order, check-in, ticket delivery or private content endpoint is ever called. The online "join"
// content is never requested; an online flag only adds an online option whose action is the public listing.
// Credentials stay server-side (EVENTBRITE_TOKEN, per environment); without them the capability is not_configured.
import { classifyLink } from '@openpride/shared';
import { safeGetText } from './safeFetch.ts';
import type { Row } from './sourceImport.ts';

export const EVENTBRITE_API = 'https://www.eventbriteapi.com/v3';
export const EB_MAX_PAGES = 10;
export const EB_PAGE_SIZE = 50;

export type EbFetcher = (url: string, bearer: string) => Promise<{ status: number; body: string; retryAfter?: string | null } | null>;
const defaultFetcher: EbFetcher = (url, bearer) => safeGetText(url, { bearer, httpsOnly: true, maxRedirects: 0, maxBytes: 2_000_000, timeoutMs: 15_000, accept: 'application/json',
  allowUrl: (u) => new URL(u).host === 'www.eventbriteapi.com' });
let routeFetcher: EbFetcher = defaultFetcher;
/** Test-only seam so route contract tests never reach the provider. Refused outside the test environment. */
export function setEventbriteFetcherForTests(f: EbFetcher | null) {
  if (process.env.OPENPRIDE_ENV !== 'test') throw new Error('test_only');
  routeFetcher = f ?? defaultFetcher;
}

/** Why a provider call stopped. `auth` pauses the connection (401/403) until an organizer re-authorizes. */
export type EbFailure = 'auth' | 'rate_limited' | 'unavailable' | 'timeout_or_partial' | 'invalid_body' | 'not_found';
export class EventbriteError extends Error {
  kind: EbFailure; retryAfterSec: number | null; status: number;
  constructor(kind: EbFailure, retryAfterSec: number | null = null, status = 0) {
    super(`eventbrite_${kind}`); this.kind = kind; this.retryAfterSec = retryAfterSec; this.status = status;
  }
}

/** Retry-After as seconds (delta or HTTP date), capped at one hour; null when absent or unreadable. */
export function retryAfterSeconds(v: string | null | undefined, now = Date.now()): number | null {
  if (!v) return null;
  if (/^\d+$/.test(v.trim())) return Math.min(3600, Number(v.trim()));
  const at = Date.parse(v);
  return Number.isNaN(at) ? null : Math.max(0, Math.min(3600, Math.ceil((at - now) / 1000)));
}

/** One GET with capped, jittered retries on transient faults. 401/403 and 429 are never retried here. */
export async function ebGet(url: string, bearer: string, fetcher: EbFetcher = defaultFetcher, opts: { attempts?: number; sleep?: (ms: number) => Promise<void> } = {}): Promise<any> {
  const { attempts = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = opts;
  let last: EventbriteError = new EventbriteError('unavailable');
  for (let i = 0; i < attempts; i++) {
    const res = await fetcher(url, bearer).catch(() => null);
    if (!res) last = new EventbriteError('timeout_or_partial');
    else if (res.status === 401 || res.status === 403) throw new EventbriteError('auth', null, res.status);
    else if (res.status === 404) throw new EventbriteError('not_found', null, 404);
    else if (res.status === 429) throw new EventbriteError('rate_limited', retryAfterSeconds(res.retryAfter) ?? 60, 429);
    else if (res.status >= 500) last = new EventbriteError('unavailable', retryAfterSeconds(res.retryAfter), res.status);
    else if (res.status !== 200) throw new EventbriteError('unavailable', null, res.status);
    else {
      try { return JSON.parse(res.body); } catch { throw new EventbriteError('invalid_body', null, 200); }
    }
    if (i < attempts - 1) await sleep(Math.min(8000, 500 * 2 ** i) * (0.5 + Math.random() / 2));
  }
  throw last;
}

/**
 * Page an organization's events. The continuation cursor advances only after a page is fully received and parsed, so a
 * failure resumes from the last committed page. Pages are bounded; a cut-off listing is reported as incomplete so the
 * caller never withdraws listings it did not see (pagination gaps are reconciled before withdrawal).
 */
export async function fetchEventbriteOrg(orgId: string, bearer: string, fetcher: EbFetcher = routeFetcher, opts: { maxPages?: number; continuation?: string | null; sleep?: (ms: number) => Promise<void> } = {}) {
  if (!/^\d{1,20}$/.test(orgId)) throw new EventbriteError('not_found');
  const items: unknown[] = []; let continuation = opts.continuation ?? null; let pages = 0;
  const maxPages = Math.min(opts.maxPages ?? EB_MAX_PAGES, EB_MAX_PAGES);
  while (pages < maxPages) {
    const u = new URL(`${EVENTBRITE_API}/organizations/${orgId}/events/`);
    u.searchParams.set('status', 'live,started,canceled'); u.searchParams.set('time_filter', 'current_future'); u.searchParams.set('page_size', String(EB_PAGE_SIZE));
    if (continuation) u.searchParams.set('continuation', continuation);
    const body = await ebGet(u.toString(), bearer, fetcher, { sleep: opts.sleep });
    if (!body || !Array.isArray(body.events) || typeof body.pagination !== 'object') throw new EventbriteError('invalid_body');
    items.push(...body.events); pages++;
    const p = body.pagination;
    if (!p.has_more_items) return { items, pages, complete: true, continuation: null as string | null };
    if (typeof p.continuation !== 'string' || !p.continuation || p.continuation === continuation) throw new EventbriteError('invalid_body');
    continuation = p.continuation;
  }
  return { items, pages, complete: false, continuation };
}

/** Recheck one selected event before publication or refresh. */
export const fetchEventbriteEvent = (eventId: string, bearer: string, fetcher: EbFetcher = defaultFetcher) => {
  if (!/^\d{1,20}$/.test(eventId)) return Promise.reject(new EventbriteError('not_found'));
  return ebGet(`${EVENTBRITE_API}/events/${eventId}/`, bearer, fetcher);
};

export type EbExclusion = 'unlisted' | 'invite_only' | 'password_protected' | 'draft_or_unknown_status' | 'no_start' | 'not_public_url' | 'malformed';
const LIVE = new Set(['live', 'started', 'ended', 'completed', 'canceled']);

/**
 * Map public organization events to import rows. Hidden, invite-only, password-protected or unverified records are
 * excluded BEFORE durable staging and only counted. A missing venue is never evidence of online access; only the
 * explicit `online_event` flag adds an online option. Price stays unknown unless Eventbrite states `is_free: true`.
 */
export function parseEventbrite(items: unknown[], defaultCategory: string): { rows: (Row & { attendance?: 'online' | 'in_person' })[]; excluded: Record<EbExclusion, number> } {
  const excluded: Record<EbExclusion, number> = { unlisted: 0, invite_only: 0, password_protected: 0, draft_or_unknown_status: 0, no_start: 0, not_public_url: 0, malformed: 0 };
  const rows: (Row & { attendance?: 'online' | 'in_person' })[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const e = raw as any;
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^\d{1,20}$/.test(e.id)) { excluded.malformed++; continue; }
    // Pages can overlap when the listing changes mid-walk; the first copy wins.
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    if (e.listed !== true) { excluded.unlisted++; continue; }
    if (e.invite_only === true || e.shareable === false) { excluded.invite_only++; continue; }
    if (e.is_locked === true || e.password || e.has_password === true) { excluded.password_protected++; continue; }
    if (!LIVE.has(String(e.status))) { excluded.draft_or_unknown_status++; continue; }
    const start = e.start?.utc; const tz = e.start?.timezone;
    if (typeof start !== 'string' || Number.isNaN(Date.parse(start)) || typeof tz !== 'string') { excluded.no_start++; continue; }
    // The canonical public listing is the only URL kept; anything that is not a public listing/registration page is dropped.
    const kind = classifyLink(e.url).class;
    if (kind !== 'public_listing' && kind !== 'public_registration') { excluded.not_public_url++; continue; }
    const online = e.online_event === true;
    const venueName = typeof e.venue?.name === 'string' && e.venue.name.trim() ? e.venue.name.trim().slice(0, 140) : null;
    rows.push({
      sourceRecordId: `eventbrite:${e.id}`, title: String(e.name?.text ?? '').trim().slice(0, 140) || `Eventbrite ${e.id}`,
      startsAt: new Date(start).toISOString(), endsAt: typeof e.end?.utc === 'string' && !Number.isNaN(Date.parse(e.end.utc)) ? new Date(e.end.utc).toISOString() : null,
      timezone: tz, venue: online ? null : venueName, url: e.url, description: String(e.summary ?? '').slice(0, 2000), category: defaultCategory,
      isFree: e.is_free === true ? true : null, costMin: null, cancelled: e.status === 'canceled',
      priceStatus: e.is_free === true ? 'free' : 'unknown', currency: typeof e.currency === 'string' ? e.currency.toUpperCase().slice(0, 3) : null,
      attendance: online ? 'online' : venueName ? 'in_person' : undefined,
      // Eventbrite states the flag on every event: an explicit false withdraws an online option we imported earlier.
      ...(e.online_event === false ? { deniedModes: ['online' as const] } : {}),
      warnings: online && venueName ? ['hybrid_needs_organizer_confirmation'] : !online && !venueName ? ['no_venue_not_online_evidence'] : [],
    });
  }
  return { rows, excluded };
}

/** Honest capability: a mock or a configured token alone never makes the provider "available" (§7 batch C). */
export function eventbriteCapability(tokenConfigured: boolean, verified: { at: string } | null) {
  if (!tokenConfigured) return { status: 'not_configured' as const, detail: 'No organization-authorized Eventbrite token on this environment. Manual public-page review stays available.' };
  if (!verified) return { status: 'unavailable' as const, detail: 'Token present but no authorized preview, refresh, cancellation and disconnect has been verified yet.' };
  return { status: 'available' as const, detail: `Read-only organization events, verified ${verified.at}.` };
}
