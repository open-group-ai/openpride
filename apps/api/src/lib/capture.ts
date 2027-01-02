import { seasonRange } from './season.ts';
import { isIP } from 'node:net';
import { one, pool, type Q } from '../db.ts';
import { isPublicAddress, safeGetText } from './safeFetch.ts';
import { settleTimezone } from '../ai/agents.ts';
import { classifyLink, findPrivateAccess, isPublicLink } from '@openpride/shared';

/**
 * Capture and continuation contract v1 (OP-EVO-2026-12-07-01 §2).
 * A member shares one public HTTPS event link. We normalise it, strip tracking, refuse private or credential-bearing
 * links, prefer a deterministic canonical match, and otherwise read only permitted structured data (schema.org Event
 * JSON-LD, then Open Graph title) into a private, editable draft. No browser session data, page body or unrelated
 * browsing is stored: the draft keeps the normalised URL, the extracted fields and short evidence references.
 */
export const CAPTURE_CONTRACT_VERSION = 1;
export const CAPTURE_TTL_DAYS = 14;
export const RESUME_TTL_MIN = 30;

export class CaptureError extends Error {}

const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|twclid|ttclid|li_fat_id|mc_cid|mc_eid|igshid|igsh|si|ref_src|ref_url|_hsenc|_hsmi|__hstc|__hssc|__hsfp|hsctatracking|mkt_tok|s_cid|spm|scid|vero_id|oly_anon_id|oly_enc_id|_ga|_gl|campaign_id|ad_id|from_share)$/i;
/** Parameters that carry credentials or one-time secrets: such a link is private and is refused, never "cleaned". */
const SECRET = /^(token|access_token|id_token|refresh_token|auth|authorization|key|api_key|apikey|password|passwd|pwd|secret|client_secret|sig|signature|x-amz-signature|x-amz-credential|x-goog-signature|session|sessionid|session_id|sid|jwt|code|otp|magic|invite_token|login_token|reset_token)$/i;

export type NormalizedUrl = { url: string; host: string; removed: string[] };

const MEETING_REASONS = new Set(['meeting_link', 'meeting_passcode', 'nested_meeting_link', 'conference_host', 'shortener']);
/** True when the input is (or contains) a private meeting room link, an invitation or an unprovable conference URL. */
export function isMeetingMaterial(raw: string): boolean {
  if (/\s/.test(raw)) return findPrivateAccess(raw) !== null;
  const v = classifyLink(raw);
  if (v.class === 'ambiguous') return true;
  if (v.class === 'private_access') return MEETING_REASONS.has(v.reason ?? '');
  return false;
}

/** Normalise a shared link or throw CaptureError with a stable reason code. */
export function normalizeCaptureUrl(input: unknown): NormalizedUrl {
  if (typeof input !== 'string') throw new CaptureError('invalid_url');
  const raw = input.trim();
  if (!raw || raw.length > 2048) throw new CaptureError('invalid_url');
  // Meeting-link policy v1 runs first, before any lookup, fetch, AI, log line or row: a room link or a pasted invitation
  // is refused with a stable reason and the value is never echoed back.
  if (isMeetingMaterial(raw)) throw new CaptureError('meeting_link');
  if (classifyLink(raw).class === 'private_access') throw new CaptureError('private_url'); // userinfo, credentials in query or fragment
  let u: URL;
  try { u = new URL(raw); } catch { throw new CaptureError('invalid_url'); }
  if (u.protocol !== 'https:') throw new CaptureError('not_https');
  if (u.username || u.password) throw new CaptureError('private_url');
  if (u.port && u.port !== '443') throw new CaptureError('private_url');
  const host = u.hostname.replace(/\.$/, '').toLowerCase();
  const bare = host.replace(/^\[|\]$/g, '');
  if (isIP(bare)) { if (!isPublicAddress(bare)) throw new CaptureError('private_url'); throw new CaptureError('unsupported_url'); }
  if (!isPublicLink(raw)) throw new CaptureError('private_url');
  const removed: string[] = [];
  for (const k of [...u.searchParams.keys()]) {
    if (SECRET.test(k)) throw new CaptureError('private_url');
    if (TRACKING.test(k)) { u.searchParams.delete(k); if (!removed.includes(k)) removed.push(k); }
  }
  u.hash = '';
  u.hostname = host;
  let url = u.toString();
  if (url.endsWith('?')) url = url.slice(0, -1);
  return { url, host, removed };
}

/**
 * Send one public link to staff for the city calendar. Nothing about the member is stored: only the link and the day.
 * A link with a query is refused, since it may open something private. Links from a blocked site are quietly left out.
 */
export async function suggestPublicLink(link: string | null, c: Q) {
  const { url } = normalizeCaptureUrl(link);
  if (new URL(url).search) throw new CaptureError('private_url');
  await c.query(`INSERT INTO source_suggestions(public_url) SELECT $1::text WHERE NOT EXISTS
    (SELECT 1 FROM source_suggestions WHERE status='blocked' AND host=$2) ON CONFLICT DO NOTHING`, [url, new URL(url).host]);
}

/* ------------------------------------------------------------------ */
/* Canonical match                                                     */
/* ------------------------------------------------------------------ */
const OWN_HOSTS = new Set(['openpride.run', 'www.openpride.run', 'dev.openpride.run']);
const urlVariants = (url: string) => { const noSlash = url.replace(/\/$/, ''); return [noSlash, noSlash + '/']; };

/** Deterministic: an OpenPride event link, or an exact source/ticket/provenance URL of a public event. */
export async function matchCanonical(n: NormalizedUrl, c: Q = pool): Promise<{ id: string; how: 'openpride_link' | 'source_url' | 'ticket_url' | 'source_link' } | null> {
  const pub = `e.status IN ('published','cancelled') AND e.visibility = 'public' AND e.stale_hidden_at IS NULL AND ($2::boolean OR e.is_demo = false)`;
  const allowDemo = process.env.OPENPRIDE_ENV !== 'production';
  if (OWN_HOSTS.has(n.host)) {
    const m = /^\/events\/([a-z0-9-]{1,160})\/?$/.exec(new URL(n.url).pathname);
    if (!m) return null;
    const r = await one<{ id: string }>(`SELECT e.id FROM events e WHERE e.slug = $1 AND ${pub}`, [m[1], allowDemo], c);
    return r ? { id: r.id, how: 'openpride_link' } : null;
  }
  const v = urlVariants(n.url);
  // A schedule may reuse the same URL for every slot. Anchor to the first usable date.
  const eligible = "e.status = 'published' AND coalesce(e.ends_at,e.starts_at) >= now()";
  const order = `ORDER BY CASE WHEN ${eligible} THEN e.starts_at END ASC NULLS LAST, e.starts_at DESC, e.id`;
  const r = await one<{ id: string; how: string }>(`SELECT e.id, CASE WHEN e.source_url = ANY($1) THEN 'source_url' ELSE 'ticket_url' END AS how
      FROM events e WHERE (e.source_url = ANY($1) OR e.ticket_url = ANY($1)) AND ${pub} ${order} LIMIT 1`, [v, allowDemo], c);
  if (r) return { id: r.id, how: r.how as 'source_url' | 'ticket_url' };
  const l = await one<{ id: string }>(`SELECT e.id FROM event_source_links l JOIN events e ON e.id = l.event_id WHERE l.source_url = ANY($1) AND ${pub} ${order} LIMIT 1`, [v, allowDemo], c);
  return l ? { id: l.id, how: 'source_link' } : null;
}

/* ------------------------------------------------------------------ */
/* Structured data (untrusted input)                                   */
/* ------------------------------------------------------------------ */
export type Draft = {
  title: string | null; starts_at: string | null; ends_at: string | null; timezone: string | null;
  venue: string | null; address: string | null; city: string | null;
  is_free: boolean | null; price: string | null; currency: string | null;
  availability: string | null; accessibility: string | null; cancelled: boolean;
  notes: string;
  /** How the source says people can take part. A virtual location's URL is always discarded (it may open a room). */
  attendance?: 'in_person' | 'online' | 'hybrid' | null;
};
export type Evidence = { field: string; source: 'jsonld' | 'og' | 'canonical' | 'member'; value: string };
export const DRAFT_FIELDS = ['title', 'starts_at', 'venue', 'price', 'availability', 'accessibility'] as const;

export const emptyDraft = (): Draft => ({ title: null, starts_at: null, ends_at: null, timezone: null, venue: null, address: null, city: null,
  is_free: null, price: null, currency: null, availability: null, accessibility: null, cancelled: false, notes: '', attendance: null });

/** Removes every tag. Only the text up to the last ">" is searched: from each "<" after it the pattern would read to the end of the text. */
export const stripTags = (text: string, by = ' ') => {
  const end = text.lastIndexOf('>') + 1;
  return text.slice(0, end).replace(/<[^>]*>/g, by) + text.slice(end);
};
const clean = (v: unknown, max = 200): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = stripTags(String(v)).replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
};
const typeOf = (o: any): string[] => (Array.isArray(o?.['@type']) ? o['@type'] : [o?.['@type']]).filter((t: unknown) => typeof t === 'string');
const isEventType = (o: any) => typeOf(o).some((t) => /(?:Event|EventSeries|Festival|Hackathon|CourseInstance|EducationEvent|SaleEvent|UserInteraction)$/.test(t));

function* walk(o: any, depth = 0): Generator<any> {
  if (!o || typeof o !== 'object' || depth > 6) return;
  if (Array.isArray(o)) { for (const x of o) yield* walk(x, depth + 1); return; }
  yield o;
  if (o['@graph']) yield* walk(o['@graph'], depth + 1);
}

/** Find the first schema.org Event in the page's JSON-LD blocks (bounded, never executed). */
export function findJsonLdEvent(html: string): any | null {
  return jsonLdEvents(html).next().value ?? null;
}
export function* jsonLdEvents(html: string) {
  // Forward only: a page made of unclosed tags must not keep the server busy.
  const tags = html.slice(0, html.lastIndexOf('>') + 1), open = /<script[^>]+>/gi, close = /<\/script>/gi;
  let n = 0;
  for (let m = open.exec(tags); m && n < 20; m = open.exec(tags)) {
    if (!/type\s*=\s*["']application\/ld\+json["']/i.test(m[0])) continue;
    close.lastIndex = open.lastIndex;
    const end = close.exec(tags);
    if (!end) return;
    const text = tags.slice(open.lastIndex, end.index);
    open.lastIndex = close.lastIndex; n++;
    let data: unknown;
    try { data = JSON.parse(text.trim()); } catch { continue; }
    for (const o of walk(data)) if (isEventType(o)) yield o;
  }
}
export function metaContent(html: string, prop: string): string | null {
  const re = new RegExp(`(?:property|name)\\s*=\\s*["']${prop.replace(/[:.]/g, '\\$&')}["']`, 'i');
  const tag = html.slice(0, html.lastIndexOf('>') + 1).match(/<meta[^>]+>/gi)?.find((t) => re.test(t)); if (!tag) return null;
  return clean(/content\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? null);
}

const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const isoOrNull = (v: unknown) => { const s = clean(v, 40); return s && ISO.test(s) ? s : null; };

/** Map a JSON-LD Event to draft fields with evidence. Unknown stays unknown: nothing is invented. */
export function draftFromJsonLd(ev: any): { draft: Draft; evidence: Evidence[] } {
  const d = emptyDraft(); const evidence: Evidence[] = [];
  const put = <K extends keyof Draft>(k: K, v: Draft[K], src: Evidence['source'] = 'jsonld') => { if (v === null || v === undefined || v === '') return; d[k] = v; evidence.push({ field: k, source: src, value: String(v).slice(0, 120) }); };
  put('title', clean(ev.name));
  put('starts_at', isoOrNull(ev.startDate));
  put('ends_at', isoOrNull(ev.endDate));
  // Mixed attendance parses identically whatever the order of `location`: the physical Place fills venue/address/city,
  // a VirtualLocation only marks the online option (its URL is discarded and "Online" is never a venue or geocoded).
  const locs = (Array.isArray(ev.location) ? ev.location : ev.location ? [ev.location] : []).slice(0, 10);
  const isVirtual = (l: any) => !!l && typeof l === 'object' && typeOf(l).includes('VirtualLocation');
  const isOnlineWord = (v: string | null) => !!v && /^(online|virtual|zoom|livestream|live ?stream|webinar|en l[ií]nea|em linha)$/i.test(v.trim());
  const place = locs.find((l: any) => (typeof l === 'string' && !isOnlineWord(clean(l)) && !findPrivateAccess(l)) || (l && typeof l === 'object' && !isVirtual(l)));
  const hasVirtual = locs.some((l: any) => isVirtual(l) || (typeof l === 'string' && isOnlineWord(clean(l))));
  if (typeof place === 'string') put('venue', clean(place));
  else if (place && typeof place === 'object') {
    const name = clean(place.name);
    if (name && !isOnlineWord(name) && !findPrivateAccess(name)) put('venue', name);
    const a = place.address;
    if (typeof a === 'string') { if (!findPrivateAccess(a)) put('address', clean(a)); }
    else if (a && typeof a === 'object') { put('address', clean([a.streetAddress, a.postalCode, a.addressLocality].filter(Boolean).join(', '))); put('city', clean(a.addressLocality, 80)); }
  }
  const mode = String(clean(ev.eventAttendanceMode, 120) ?? '').replace(/^https?:\/\/schema\.org\//, '');
  const hasPlace = !!place;
  const attendance = /MixedEventAttendanceMode$/.test(mode) || (hasPlace && hasVirtual) ? 'hybrid'
    : /OnlineEventAttendanceMode$/.test(mode) || (!hasPlace && hasVirtual) ? (hasPlace ? 'hybrid' : 'online')
    : /OfflineEventAttendanceMode$/.test(mode) || hasPlace ? 'in_person' : null;
  if (attendance) put('attendance', attendance as Draft['attendance']);
  if (ev.isAccessibleForFree === true || ev.isAccessibleForFree === 'true' || ev.isAccessibleForFree === 'True') put('is_free', true);
  const offers = Array.isArray(ev.offers) ? ev.offers : ev.offers ? [ev.offers] : [];
  const o = offers.find((x: any) => x && typeof x === 'object');
  if (o) {
    const price = clean(o.price ?? o.lowPrice, 20);
    if (price !== null) { put('price', price); if (Number(price) === 0 && d.is_free === null) put('is_free', true); }
    put('currency', clean(o.priceCurrency, 3));
    const av = clean(o.availability, 80); if (av) put('availability', av.replace(/^https?:\/\/schema\.org\//, ''));
  }
  const status = clean(ev.eventStatus, 80) ?? '';
  if (/EventCancelled$/.test(status)) { d.cancelled = true; evidence.push({ field: 'cancelled', source: 'jsonld', value: 'EventCancelled' }); }
  const feat = Array.isArray(ev.accessibilityFeature) ? ev.accessibilityFeature.map((x: unknown) => clean(x, 40)).filter(Boolean).join(', ') : clean(ev.accessibilityFeature, 160);
  if (feat) put('accessibility', feat);
  return { draft: d, evidence };
}

export function missingFields(d: Draft): string[] {
  const m: string[] = [];
  if (!d.title) m.push('title');
  if (!d.starts_at) m.push('starts_at');
  if (!d.venue && d.attendance !== 'online') m.push('venue');
  if (d.is_free === null && !d.price) m.push('price');
  if (!d.availability) m.push('availability');
  if (!d.accessibility) m.push('accessibility');
  if (d.starts_at && !d.timezone && !/(Z|[+-]\d{2}:?\d{2})$/.test(d.starts_at)) m.push('timezone');
  return m;
}

export type Fetcher = typeof safeGetText;

/** Read permitted structured data from the public page. Returns null when unsupported, slow or unreachable. */
export async function readSource(url: string, fetcher: Fetcher = safeGetText): Promise<{ draft: Draft; evidence: Evidence[] } | null> {
  if (!isPublicLink(url)) return null;
  const r = await fetcher(url, { timeoutMs: 6000, maxBytes: 600_000, maxRedirects: 3, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
    httpsOnly: true, allowUrl: isPublicLink,
    onBlocked: () => { throw new CaptureError('private_url'); } }).catch((e) => {
      if (e instanceof CaptureError) throw e;
      return null;
    });
  if (!r || r.status < 200 || r.status >= 300 || !/html/i.test(r.contentType)) return null;
  const range = seasonRange(url, r.body);
  if (range) return { draft: { ...emptyDraft(), ...range }, evidence: [] };
  const ev = findJsonLdEvent(r.body);
  if (ev) {
    const out = draftFromJsonLd(ev);
    const uncertain: string[] = [];
    await settleTimezone(out.draft, uncertain, { structured: true }).catch(() => {});
    return out;
  }
  const title = metaContent(r.body, 'og:title');
  if (!title) return null;
  const draft = emptyDraft(); draft.title = title;
  return { draft, evidence: [{ field: 'title', source: 'og', value: title.slice(0, 120) }] };
}

/** Public view of a capture (owner only). The resume hash and confirm key never leave the server. */
export function captureView(c: any, event?: any) {
  return {
    id: c.id, contract_version: c.contract_version, url: c.url, host: c.url_host, state: c.state,
    // Matched captures are immutable. Their optimistic lock follows the public occurrence being reviewed.
    revision: c.state === 'matched' && event ? event.revision : c.revision,
    draft: c.draft, missing: c.missing, evidence: c.evidence, event: event ?? null, receipt: c.receipt ?? null,
    expires_at: c.expires_at, created_at: c.created_at, updated_at: c.updated_at,
  };
}
