import { isProd } from '../config.ts';
import { one, q } from '../db.ts';
import { PUBLIC_EVENT_COLS } from './discovery.ts';

/**
 * Public series projection (OP-EVO-2026-12-09-02 §3). Eligibility is applied BEFORE anything is counted or paginated:
 * public, published, not stale-hidden, upcoming and (in production) not demo. Hidden siblings never reach any field.
 * No follower counts or member data are ever part of a series projection.
 */
export const SERIES_PUBLIC_ID = /^s[0-9a-f]{20}$/;
const ELIGIBLE = `e.visibility = 'public' AND e.status = 'published' AND e.stale_hidden_at IS NULL
  AND coalesce(e.ends_at, e.starts_at) >= now() ${isProd ? 'AND e.is_demo = false' : ''}`;

type Cursor = { t: string; id: string };
export const encodeCursor = (c: Cursor) => Buffer.from(`${c.t}|${c.id}`).toString('base64url');
export function decodeCursor(v: unknown): Cursor | null {
  if (typeof v !== 'string' || v.length > 200) return null;
  const [t, id] = Buffer.from(v, 'base64url').toString().split('|');
  return t && !isNaN(Date.parse(t)) && /^[0-9a-f-]{36}$/.test(id ?? '') ? { t, id } : null;
}

export async function seriesByPublicId(publicId: string) {
  if (!SERIES_PUBLIC_ID.test(publicId)) return null;
  return one<{ id: string; public_id: string; title: string; timezone: string | null }>(
    `SELECT s.id, s.public_id, s.title, s.timezone FROM event_series s WHERE s.public_id = $1
      AND EXISTS (SELECT 1 FROM events e WHERE e.series_id = s.id AND e.visibility = 'public' AND e.status IN ('published','cancelled') ${isProd ? 'AND e.is_demo = false' : ''})`, [publicId]);
}

/** Eligible dates of a series, ordered by start then id (stable), keyset-paginated. */
export async function seriesDates(seriesId: string, opts: { cursor?: Cursor | null; limit?: number } = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 10, 1), 50);
  const params: unknown[] = [seriesId];
  let after = '';
  if (opts.cursor) { params.push(opts.cursor.t, opts.cursor.id); after = `AND (e.starts_at, e.id) > ($2::timestamptz, $3::uuid)`; }
  params.push(limit + 1);
  const rows = await q<any>(`SELECT ${PUBLIC_EVENT_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id
    WHERE e.series_id = $1 AND ${ELIGIBLE} ${after} ORDER BY e.starts_at, e.id LIMIT $${params.length}`, params);
  const more = rows.length > limit; const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return { dates: page, next_cursor: more && last ? encodeCursor({ t: new Date(last.starts_at).toISOString(), id: last.id }) : null };
}

/** Compact summary for event detail: next eligible date, how many are listed, and up to five other dates. */
export async function seriesSummary(seriesId: string, currentEventId: string) {
  const s = await one<{ public_id: string; title: string; upcoming: number }>(`SELECT s.public_id, s.title,
      (SELECT count(*)::int FROM events e WHERE e.series_id = s.id AND ${ELIGIBLE}) AS upcoming
    FROM event_series s WHERE s.id = $1`, [seriesId]);
  if (!s || s.upcoming === 0) return null;
  const others = await q<any>(`SELECT e.id, e.slug, e.starts_at, e.ends_at, e.timezone, e.all_day, e.venue_name, e.price_status, e.is_free, e.cost_min, e.currency, e.rescheduled_from
    FROM events e WHERE e.series_id = $1 AND e.id <> $2 AND ${ELIGIBLE} ORDER BY e.starts_at, e.id LIMIT 5`, [seriesId, currentEventId]);
  return { public_id: s.public_id, title: s.title, upcoming_count: s.upcoming, next: others[0] ?? null, other_dates: others };
}

/** The eligible sibling closest in time to a (cancelled) date; on a tie the later date wins. */
export async function nearestEligible(seriesId: string, currentEventId: string, around: string | Date) {
  return (await one<any>(`SELECT e.id, e.slug, e.starts_at, e.ends_at, e.timezone, e.all_day, e.venue_name, e.price_status, e.is_free, e.cost_min, e.currency, e.rescheduled_from
    FROM events e WHERE e.series_id = $1 AND e.id <> $2 AND ${ELIGIBLE}
    ORDER BY abs(extract(epoch FROM e.starts_at - $3::timestamptz)), e.starts_at DESC, e.id LIMIT 1`, [seriesId, currentEventId, around])) ?? null;
}
