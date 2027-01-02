// Task 2026-12-10 §4: scoped, read-only Google Calendar feed for organizer calendars an admin explicitly selected.
// Only GET calendars/{id}/events is called (scope calendar.events.readonly). Attendees, organizer/creator emails,
// conference data, hangout links, attachments and extended properties are never read. Descriptions are kept only for
// events whose visibility is explicitly "public"; private and confidential events are excluded before staging.
// Credentials stay server-side (GOOGLE_CALENDAR_* per environment); without them the capability is not_configured.
import { classifyLink } from '@openpride/shared';
import { stripTags } from './capture.ts';
import { safeGetText } from './safeFetch.ts';
import { retryAfterSeconds } from './eventbrite.ts';
import { validTimeZone, zonedToUtc, type Row } from './sourceImport.ts';

export const GCAL_API = 'https://www.googleapis.com/calendar/v3';
export const GCAL_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GCAL_MAX_PAGES = 10;
export const GCAL_PAGE_SIZE = 250;
export const GCAL_HORIZON_DAYS = 120;
/** Only the fields we use are requested, so excluded data never leaves Google. */
export const GCAL_FIELDS = 'items(id,status,summary,description,location,start,end,visibility,recurringEventId,originalStartTime,sequence,updated,source,eventType),nextPageToken,nextSyncToken,timeZone';

export type GcalResponse = { status: number; body: string; retryAfter?: string | null } | null;
export type GcalFetcher = (url: string, bearer: string) => Promise<GcalResponse>;
const defaultFetcher: GcalFetcher = (url, bearer) => safeGetText(url, { bearer, httpsOnly: true, maxRedirects: 0, maxBytes: 4_000_000, timeoutMs: 15_000, accept: 'application/json',
  allowUrl: (u) => new URL(u).host === 'www.googleapis.com' });
let routeFetcher: GcalFetcher = defaultFetcher;
export type GcalTokenSource = () => Promise<string>;
let routeTokenSource: GcalTokenSource | null = null;
/** Test-only seams so route contract tests never reach Google. Refused outside the test environment. */
export function setGoogleCalendarForTests(f: GcalFetcher | null, token: GcalTokenSource | null = null) {
  if (process.env.OPENPRIDE_ENV !== 'test') throw new Error('test_only');
  routeFetcher = f ?? defaultFetcher; routeTokenSource = token;
}
export const gcalRouteFetcher = () => routeFetcher;
export const gcalTestTokenSource = () => routeTokenSource;

/** `auth`: access revoked or expired grant (pauses the source). `sync_token_invalid`: 410 Gone, a full resync is required. */
export type GcalFailure = 'auth' | 'sync_token_invalid' | 'rate_limited' | 'unavailable' | 'timeout_or_partial' | 'invalid_body' | 'not_found';
export class GoogleCalendarError extends Error {
  kind: GcalFailure; retryAfterSec: number | null; status: number;
  constructor(kind: GcalFailure, retryAfterSec: number | null = null, status = 0) {
    super(`google_calendar_${kind}`); this.kind = kind; this.retryAfterSec = retryAfterSec; this.status = status;
  }
}

/** Accepts a bare calendar ID or a Google Calendar embed/share URL with `src=` / `cid=`. Returns null for anything else. */
export function calendarIdFrom(ref: string | null | undefined): string | null {
  const s = String(ref ?? '').trim();
  if (!s) return null;
  let id = s;
  try {
    const u = new URL(s);
    if (u.host !== 'calendar.google.com') return null;
    id = u.searchParams.get('src') ?? u.searchParams.get('cid') ?? '';
    if (u.searchParams.has('cid') && !u.searchParams.has('src') && !id.includes('@')) { try { id = Buffer.from(id, 'base64').toString('utf8'); } catch { return null; } }
  } catch { /* bare id */ }
  return /^[A-Za-z0-9._%+-]{1,200}@(group\.calendar\.google\.com|gmail\.com|[A-Za-z0-9.-]+\.[A-Za-z]{2,})$/.test(id) ? id : null;
}

export async function gcalGet(url: string, bearer: string, fetcher: GcalFetcher, opts: { attempts?: number; sleep?: (ms: number) => Promise<void> } = {}): Promise<any> {
  const { attempts = 3, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = opts;
  let last = new GoogleCalendarError('unavailable');
  for (let i = 0; i < attempts; i++) {
    const res = await fetcher(url, bearer).catch(() => null);
    if (!res) last = new GoogleCalendarError('timeout_or_partial');
    else if (res.status === 401) throw new GoogleCalendarError('auth', null, 401);
    else if (res.status === 403) {
      // Google reports quota as 403 rateLimitExceeded / userRateLimitExceeded; anything else is an access problem.
      if (/rateLimitExceeded|userRateLimitExceeded|quotaExceeded/.test(res.body)) throw new GoogleCalendarError('rate_limited', retryAfterSeconds(res.retryAfter) ?? 60, 403);
      throw new GoogleCalendarError('auth', null, 403);
    }
    else if (res.status === 404) throw new GoogleCalendarError('not_found', null, 404);
    else if (res.status === 410) throw new GoogleCalendarError('sync_token_invalid', null, 410);
    else if (res.status === 429) throw new GoogleCalendarError('rate_limited', retryAfterSeconds(res.retryAfter) ?? 60, 429);
    else if (res.status >= 500) last = new GoogleCalendarError('unavailable', retryAfterSeconds(res.retryAfter), res.status);
    else if (res.status !== 200) throw new GoogleCalendarError('unavailable', null, res.status);
    else { try { return JSON.parse(res.body); } catch { throw new GoogleCalendarError('invalid_body', null, 200); } }
    if (i < attempts - 1) await sleep(Math.min(8000, 500 * 2 ** i) * (0.5 + Math.random() / 2));
  }
  throw last;
}

/**
 * Page a calendar's events. With a sync token only changes since the last committed sync are returned (including
 * cancellations); without one a bounded full listing from now to the horizon is read. A 410 on an incremental sync
 * falls back to ONE full resync. A listing cut off by the page cap is reported incomplete and yields no sync token,
 * so the next run never skips changes it did not see.
 */
export async function fetchGoogleCalendar(calendarId: string, bearer: string, fetcher: GcalFetcher = routeFetcher,
  opts: { syncToken?: string | null; maxPages?: number; now?: Date; sleep?: (ms: number) => Promise<void> } = {}) {
  const now = opts.now ?? new Date();
  const maxPages = Math.min(opts.maxPages ?? GCAL_MAX_PAGES, GCAL_MAX_PAGES);
  const walk = async (syncToken: string | null) => {
    const items: unknown[] = []; let pageToken: string | null = null; let pages = 0; let timeZone: string | null = null;
    while (pages < maxPages) {
      const u = new URL(`${GCAL_API}/calendars/${encodeURIComponent(calendarId)}/events`);
      u.searchParams.set('singleEvents', 'true'); u.searchParams.set('maxResults', String(GCAL_PAGE_SIZE)); u.searchParams.set('fields', GCAL_FIELDS);
      if (syncToken) u.searchParams.set('syncToken', syncToken);
      else {
        u.searchParams.set('timeMin', now.toISOString());
        u.searchParams.set('timeMax', new Date(now.getTime() + GCAL_HORIZON_DAYS * 86_400_000).toISOString());
        u.searchParams.set('showDeleted', 'true');
      }
      if (pageToken) u.searchParams.set('pageToken', pageToken);
      const body = await gcalGet(u.toString(), bearer, fetcher, { sleep: opts.sleep });
      if (!body || !Array.isArray(body.items)) throw new GoogleCalendarError('invalid_body');
      if (typeof body.timeZone === 'string') timeZone = body.timeZone;
      items.push(...body.items); pages++;
      if (typeof body.nextPageToken === 'string' && body.nextPageToken) {
        if (body.nextPageToken === pageToken) throw new GoogleCalendarError('invalid_body');
        pageToken = body.nextPageToken; continue;
      }
      return { items, pages, complete: true, nextSyncToken: typeof body.nextSyncToken === 'string' ? body.nextSyncToken : null, timeZone };
    }
    return { items, pages, complete: false, nextSyncToken: null as string | null, timeZone };
  };
  if (opts.syncToken) {
    try { return { ...(await walk(opts.syncToken)), mode: 'incremental' as const, resynced: false }; }
    catch (e) { if (!(e instanceof GoogleCalendarError) || e.kind !== 'sync_token_invalid') throw e; }
    return { ...(await walk(null)), mode: 'full' as const, resynced: true };
  }
  return { ...(await walk(null)), mode: 'full' as const, resynced: false };
}

export type GcalExclusion = 'private' | 'not_default_event' | 'no_start' | 'malformed' | 'tentative' | 'deleted_unknown';
export type GcalCancellation = { sourceRecordId: string };

/**
 * Map calendar events to import rows. Delivery can repeat (pages overlap, the same change arrives twice): the copy with
 * the highest `sequence` / latest `updated` wins. Recurring instances keep their series key and ORIGINAL slot so a
 * moved or cancelled exception updates exactly that date. Times with an offset are exact; all-day dates are placed in
 * the calendar's own time zone, so DST changes never shift them.
 */
export function parseGoogleCalendar(items: unknown[], fallbackTz: string, defaultCategory: string): { rows: Row[]; cancellations: GcalCancellation[]; excluded: Record<GcalExclusion, number> } {
  const excluded: Record<GcalExclusion, number> = { private: 0, not_default_event: 0, no_start: 0, malformed: 0, tentative: 0, deleted_unknown: 0 };
  const best = new Map<string, any>();
  const rank = (e: any) => [Number.isFinite(e.sequence) ? e.sequence : 0, Date.parse(e.updated ?? '') || 0];
  for (const raw of items) {
    const e = raw as any;
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^[A-Za-z0-9_-]{1,1024}$/.test(e.id)) { excluded.malformed++; continue; }
    const prev = best.get(e.id);
    if (prev) { const [a1, b1] = rank(prev), [a2, b2] = rank(e); if (a2 < a1 || (a2 === a1 && b2 <= b1)) continue; }
    best.set(e.id, e);
  }
  const rows: Row[] = []; const cancellations: GcalCancellation[] = [];
  const tz0 = validTimeZone(fallbackTz) ? fallbackTz : 'UTC';
  const at = (t: any, tz: string): { iso: string; allDay: boolean } | null => {
    if (typeof t?.dateTime === 'string' && !Number.isNaN(Date.parse(t.dateTime))) return { iso: new Date(t.dateTime).toISOString(), allDay: false };
    const m = typeof t?.date === 'string' ? t.date.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
    return m ? { iso: zonedToUtc(+m[1], +m[2], +m[3], 0, 0, 0, tz).toISOString(), allDay: true } : null;
  };
  for (const e of best.values()) {
    const id = `gcal:${e.id}`;
    if (e.status === 'cancelled') {
      // Incremental deletions often carry only the id: they cancel what we already imported, nothing else.
      cancellations.push({ sourceRecordId: id });
      continue;
    }
    if (e.visibility === 'private' || e.visibility === 'confidential') { excluded.private++; continue; }
    if (e.eventType && e.eventType !== 'default') { excluded.not_default_event++; continue; }
    if (e.status === 'tentative') { excluded.tentative++; continue; }
    const tz = typeof e.start?.timeZone === 'string' && validTimeZone(e.start.timeZone) ? e.start.timeZone : tz0;
    const s = at(e.start, tz); const en = at(e.end, tz);
    if (!s) { excluded.no_start++; continue; }
    const orig = e.originalStartTime ? at(e.originalStartTime, tz) : null;
    const link = typeof e.source?.url === 'string' ? classifyLink(e.source.url).class : null;
    rows.push({
      sourceRecordId: id, title: String(e.summary ?? '').trim().slice(0, 140) || 'Untitled event',
      startsAt: s.iso, endsAt: en && !(s.allDay && en.iso === s.iso) ? en.iso : null, timezone: tz,
      venue: typeof e.location === 'string' && e.location.trim() ? e.location.trim().slice(0, 140) : null,
      url: link === 'public_listing' || link === 'public_registration' ? e.source.url : null,
      description: e.visibility === 'public' ? stripTags(String(e.description ?? '')).replace(/\s+/g, ' ').trim().slice(0, 2000) : '',
      category: defaultCategory, isFree: null, costMin: null, cancelled: false, priceStatus: 'unknown',
      ...(typeof e.recurringEventId === 'string' ? { seriesKey: `gcal:${e.recurringEventId}`, originalStart: orig?.iso ?? s.iso, moved: !!orig && orig.iso !== s.iso } : {}),
      ...(s.allDay ? { allDay: true } : {}),
      ...(Number.isFinite(e.sequence) ? { sequence: e.sequence } : {}),
      warnings: e.visibility === 'public' ? [] : ['description_withheld_not_public'],
    });
  }
  return { rows, cancellations, excluded };
}

/** Exchange the server-held refresh token for a short-lived access token. `invalid_grant` means the organizer revoked access. */
export async function googleAccessToken(cfg: { clientId: string; clientSecret: string; refreshToken: string }): Promise<string> {
  const res = await fetch(GCAL_TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000), redirect: 'error',
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: cfg.refreshToken, grant_type: 'refresh_token' }),
  }).catch(() => null);
  if (!res) throw new GoogleCalendarError('timeout_or_partial');
  const body: any = await res.json().catch(() => null);
  if (res.status === 400 || res.status === 401) throw new GoogleCalendarError('auth', null, res.status);
  if (!res.ok || typeof body?.access_token !== 'string') throw new GoogleCalendarError('unavailable', null, res.status);
  if (typeof body.scope === 'string' && !/calendar\.(events\.)?readonly/.test(body.scope)) throw new GoogleCalendarError('auth', null, 403);
  return body.access_token;
}

/** Honest capability: configured credentials alone never make the provider "available". */
export function googleCalendarCapability(configured: boolean, verified: { at: string } | null) {
  if (!configured) return { status: 'not_configured' as const, detail: 'No organizer-authorized Google Calendar grant on this environment. ICS feeds and manual review stay available.' };
  if (!verified) return { status: 'unavailable' as const, detail: 'Grant present but no authorized preview, incremental sync, cancellation and revocation has been verified yet.' };
  return { status: 'available' as const, detail: `Read-only events of selected organizer calendars, verified ${verified.at}.` };
}
