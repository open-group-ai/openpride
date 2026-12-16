import { listingFacts } from '@openpride/shared/src/listingFacts.ts';
import { isProd } from '../config.ts';
import { q } from '../db.ts';
import { attendWhere, deriveFormat, OPTION_COLS, optionsFor } from './attendance.ts';

export type EventFilters = {
  realOnly?: boolean;
  q?: string; city?: string; category?: string; from?: string; to?: string; free?: boolean; maxCost?: number;
  accessible?: boolean; alcoholFree?: boolean; family?: boolean; age?: string; language?: string;
  /** Wall-clock start window in each event's own time zone (HH:MM). A window past midnight (22:00–02:00) wraps. */
  startAfter?: string; startBefore?: string;
  calendar?: { first: string; last: string };
  excludeIds?: string[];
  bbox?: [number, number, number, number]; limit?: number; offset?: number; ids?: string[];
  /** Ways to attend (section 3): every option-level filter (price, language, accessibility) applies to the SAME option. */
  attend?: 'online' | 'in_person' | 'hybrid';
  /** Nested listing on an organization page: same visibility, demo and geography rules as discovery. */
  orgId?: string;
  /** Opt-in viewer-zone basis: `from`..`toExclusive` is a half-open UTC range; start-time windows use `viewerTz`. */
  toExclusive?: string; viewerTz?: string;
  /** Include online-only occurrences (no city). Off for clients that assume a venue; see geoOptional(). */
  geoOptional?: boolean;
  publishedOnly?: boolean;
  includeCancelled?: boolean;
  dateSelection?: 'first' | 'all';
  /** Explicit "Also look online" widening: a city search also returns events elsewhere that offer an online option,
   * labelled `remote` (never given a place, pin or travel reason from host geography). */
  alsoOnline?: boolean;
};

/** Public columns only: never exposes address_private or attendee data. */
export const PUBLIC_EVENT_COLS = `e.id, e.revision, e.slug, e.title, e.summary, e.category, e.starts_at, e.ends_at, e.timezone, e.venue_name, e.city, e.country,
  round(e.lat::numeric, 2)::float AS lat, round(e.lng::numeric, 2)::float AS lng, e.status, e.visibility, e.accessibility, e.age_suitability, e.is_free, e.cost_min, e.cost_max,
  e.currency, e.alcohol_free, e.family_friendly, e.languages, e.capacity, e.ticket_url, e.source_url, e.source_kind, e.image_url, e.image_alt,
  e.last_verified_at, e.is_demo, e.cancel_reason, e.rescheduled_from, e.price_status, e.original_start, e.all_day,
  (SELECT s.public_id FROM event_series s WHERE s.id = e.series_id) AS series_public_id, o.name AS org_name, o.slug AS org_slug, o.verification AS org_verification,
  (SELECT count(*)::int FROM rsvps r WHERE r.event_id = e.id AND r.status = 'going') AS going_count`;

/** Same WHERE clause powers list and map views so results stay consistent. */
export function eventWhere(f: EventFilters, params: unknown[]) {
  const w = [`e.stale_hidden_at IS NULL`, `e.status IN ('published','cancelled')`, `e.visibility = 'public'`, `coalesce(e.ends_at, e.starts_at) >= now() - interval '6 hours'`];
  if (isProd || f.realOnly) w.push('e.is_demo = false');
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  if (f.dateSelection) {
    w.push("coalesce(e.ends_at, e.starts_at) >= now()");
    if (!f.includeCancelled) w.push("e.status = 'published'");
  }
  if (f.publishedOnly) w.push("e.status = 'published'");
  if (!f.geoOptional) w.push('e.city IS NOT NULL');
  if (f.ids?.length) w.push(`e.id = ANY(${p(f.ids)}::uuid[])`);
  if (f.excludeIds?.length) w.push(`NOT (e.id = ANY(${p(f.excludeIds)}::uuid[]))`);
  if (f.orgId) w.push(`e.org_id = ${p(f.orgId)}::uuid`);
  if (f.q) w.push(`(op_fold(e.title) LIKE op_fold(${p(`%${f.q}%`)}) OR op_fold(e.summary) LIKE op_fold($${params.length}) OR op_fold(e.city) LIKE op_fold($${params.length}))`);
  // An explicit online expansion adds only the online way to attend outside the chosen city.
  // Apply the same price, language and access requirements to that option, even for a hybrid listing.
  const localCriteria = f.attend || f.free || f.maxCost != null || f.accessible || f.language
    ? attendWhere(f.attend ?? 'any', f, p) : 'true';
  if (f.city) {
    const city = 'lower(' + p(f.city) + ')';
    const here = `lower(e.city) = ${city}`;
    w.push(f.alsoOnline
      ? `((${here} AND ${localCriteria}) OR (lower(e.city) IS DISTINCT FROM ${city} AND ${attendWhere(f.attend === 'hybrid' ? 'hybrid' : 'online', f, p)}))`
      : `(${here} AND ${localCriteria})`);
  } else w.push(localCriteria);
  if (f.category) w.push(`e.category = ${p(f.category)}`);
  if (f.calendar) {
    const zone = f.viewerTz ? p(f.viewerTz) : 'e.timezone';
    w.push(`(e.starts_at AT TIME ZONE ${zone})::date BETWEEN ${p(f.calendar.first)}::date AND ${p(f.calendar.last)}::date`);
  }
  if (f.from) w.push(`e.starts_at >= ${p(f.from)}::timestamptz`);
  if (f.to) w.push(`e.starts_at <= ${p(f.to)}::timestamptz`);
  if (f.toExclusive) w.push(`e.starts_at < ${p(f.toExclusive)}::timestamptz`);
  const local = f.viewerTz && (f.startAfter || f.startBefore) ? `(e.starts_at AT TIME ZONE ${p(f.viewerTz)}::text)::time` : `(e.starts_at AT TIME ZONE e.timezone)::time`;
  if (f.startAfter && f.startBefore && f.startAfter > f.startBefore) w.push(`(${local} >= ${p(f.startAfter)}::time OR ${local} <= ${p(f.startBefore)}::time)`);
  else {
    if (f.startAfter) w.push(`${local} >= ${p(f.startAfter)}::time`);
    if (f.startBefore) w.push(`${local} <= ${p(f.startBefore)}::time`);
  }
  if (f.alcoholFree) w.push('e.alcohol_free = true');
  if (f.family) w.push('e.family_friendly = true');
  if (f.age) w.push(`e.age_suitability = ${p(f.age)}`);
  if (f.bbox) {
    const [minLng, minLat, maxLng, maxLat] = f.bbox;
    w.push(`e.lng BETWEEN ${p(minLng)} AND ${p(maxLng)} AND e.lat BETWEEN ${p(minLat)} AND ${p(maxLat)}`);
  }
  return w.join(' AND ');
}

export async function searchEvents(f: EventFilters) {
  const params: unknown[] = [];
  const where = eventWhere(f, params);
  params.push(Math.min(f.limit ?? 24, 100), f.offset ?? 0);
  // Pick the first *matching* date before the page boundary. Project option and RSVP facts only for this page.
  const page = `ORDER BY starts_at, id LIMIT $${params.length - 1} OFFSET $${params.length}`;
  const rows = await q(f.dateSelection === 'first' ? `
    WITH page AS (
      SELECT id FROM (
        SELECT DISTINCT ON (e.series_id, CASE WHEN e.series_id IS NULL THEN e.id END) e.id, e.starts_at
        FROM events e WHERE ${where}
        ORDER BY e.series_id, CASE WHEN e.series_id IS NULL THEN e.id END, e.starts_at, e.id
      ) matches ${page}
    ), options AS (
      SELECT event_id, json_agg(to_jsonb(a) - 'event_id' ORDER BY mode) AS facts FROM (
        SELECT event_id, ${OPTION_COLS} FROM event_attendance_options WHERE event_id IN (SELECT id FROM page)
      ) a GROUP BY event_id
    )
    SELECT ${PUBLIC_EVENT_COLS}, options.facts FROM page JOIN events e USING (id)
    LEFT JOIN organizations o ON o.id = e.org_id LEFT JOIN options ON options.event_id = e.id ORDER BY e.starts_at, e.id`
    : `SELECT ${PUBLIC_EVENT_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id
            WHERE ${where} ORDER BY e.starts_at ASC, e.id ASC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  // Every listing carries its derived format and public option facts, so list, map, Compare and Concierge agree.
  const opts = f.dateSelection === 'first' ? null : await optionsFor(rows.map((r: any) => r.id));
  const here = f.alsoOnline && f.city ? f.city.toLowerCase() : null;
  return rows.flatMap(({ facts, ...r }: any) => {
    const options = opts?.get(r.id) ?? facts ?? [];
    const result = listingFacts({ ...r, format: deriveFormat(options, r.venue_name), attendance_options: options,
      ...(here ? { remote: (r.city ?? '').toLowerCase() !== here } : {}) }, f);
    return result ? [result] : [];
  });
}

export async function searchResources(opts: { q?: string; category?: string; geography?: string; limit?: number }) {
  const params: unknown[] = [];
  const w = [isProd ? 'is_demo = false' : 'true'];
  if (opts.q) { params.push(`%${opts.q}%`); w.push(`(op_fold(name) LIKE op_fold($${params.length}) OR op_fold(description) LIKE op_fold($${params.length}) OR op_fold(provider) LIKE op_fold($${params.length}))`); }
  if (opts.category) { params.push(opts.category); w.push(`category = $${params.length}`); }
  if (opts.geography) { params.push(opts.geography); w.push(`(geography = $${params.length} OR geography = 'global')`); }
  params.push(Math.min(opts.limit ?? 50, 100));
  return q(`SELECT id, slug, name, provider, category, description, url, geography, languages, eligibility, contact, source_url, last_verified_at, is_demo
            FROM resources WHERE ${w.join(' AND ')} ORDER BY geography = 'global', name LIMIT $${params.length}`, params);
}

export async function searchNews(opts: { q?: string; topic?: string; region?: string; kind?: string; limit?: number; offset?: number }) {
  const params: unknown[] = [];
  // One card per story: syndicated copies (duplicate_of) stay reachable from the lead's detail as alternative sources.
  const w = [`n.status IN ('published','retracted')`, `s.review_status = 'approved'`, `n.duplicate_of IS NULL`];
  if (opts.q) { params.push(`%${opts.q}%`); w.push(`op_fold(n.title) LIKE op_fold($${params.length})`); }
  if (opts.topic) { params.push(opts.topic); w.push(`$${params.length} = ANY(n.topics)`); }
  if (opts.region) { params.push(opts.region); w.push(`n.region = $${params.length}`); }
  if (opts.kind) { params.push(opts.kind); w.push(`n.kind = $${params.length}`); }
  params.push(Math.min(opts.limit ?? 30, 100), opts.offset ?? 0);
  return q(`SELECT n.id, n.url, n.title, n.published_at, n.language, n.region, n.topics, n.kind, n.excerpt, n.summary, n.summary_translations,
                   n.status, n.updated_at, s.name AS source_name, s.homepage AS source_homepage,
                   (SELECT count(*)::int FROM news_corrections c WHERE c.item_id = n.id) AS corrections,
                   (SELECT count(*)::int FROM news_items d JOIN news_sources ds ON ds.id = d.source_id WHERE d.duplicate_of = n.id AND d.status = 'published' AND ds.review_status = 'approved') AS alternative_sources
              FROM news_items n JOIN news_sources s ON s.id = n.source_id
             WHERE ${w.join(' AND ')} ORDER BY n.published_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
}
