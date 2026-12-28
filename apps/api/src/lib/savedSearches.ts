import { claimOccurrence, hasPlanAlert } from './occurrenceInbox.ts';
import { inQuietHours, prefsOf } from './activation.ts';
import { listingFacts } from '@openpride/shared/src/listingFacts.ts';
import { pool, q, tx, one, type Q } from '../db.ts';
import { eventWhere, PUBLIC_EVENT_COLS, type EventFilters } from './discovery.ts';
import { optionsFor, deriveFormat } from './attendance.ts';

/**
 * §3.2 Private saved searches. A search stores only coarse structured filters (city, window, category, attendance mode,
 * optional budget). Matching reuses the discovery filter, so a saved search can never see more than a public search.
 */
export type SavedSearchRow = {
  id: string; user_id: string; city: string | null; window_days: number; category: string | null; attend: string | null;
  free: boolean; max_cost: string | null; real_only: boolean; locale: string; timezone: string; alerts: string; paused_at: string | null;
  expires_at: string; revision: number; created_at: string; updated_at: string;
};

export const SAVED_SEARCH_LIMIT = 10;

/** Discovery filters for a saved search at a given moment. Online-only searches are not tied to a city. */
export function filtersFor(s: SavedSearchRow, now = new Date()): EventFilters {
  const to = new Date(now.getTime() + s.window_days * 86400_000);
  return {
    city: s.attend === 'online' ? undefined : s.city ?? undefined, category: s.category ?? undefined,
    attend: (s.attend ?? undefined) as EventFilters['attend'], free: s.free, maxCost: s.max_cost == null ? undefined : Number(s.max_cost),
    from: now.toISOString(), to: to.toISOString(), geoOptional: true, realOnly: s.real_only,
  };
}

/** Eligible occurrences for a member: published, public, not stale, not from someone the member blocked or muted. */
function eligibleSql(s: SavedSearchRow, params: unknown[], now: Date) {
  const where = eventWhere(filtersFor(s, now), params);
  params.push(s.user_id);
  const u = `$${params.length}`;
  return `${where} AND e.status = 'published' AND e.stale_hidden_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = ${u} AND b.blocked_id = e.created_by)
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = e.created_by AND b.blocked_id = ${u} AND b.kind = 'block')`;
}

export async function previewCount(s: SavedSearchRow, c: Q = pool) {
  const params: unknown[] = [];
  const r = await c.query(`SELECT count(*)::int AS n FROM events e LEFT JOIN organizations o ON o.id = e.org_id WHERE ${eligibleSql(s, params, new Date())}`, params);
  return r.rows[0].n as number;
}

export function publicSearch(s: SavedSearchRow) {
  const status = new Date(s.expires_at) <= new Date() ? 'expired' : s.paused_at ? 'paused' : s.alerts === 'none' ? 'silent' : 'active';
  return {
    id: s.id, status, revision: s.revision, alerts: s.alerts, expires_at: s.expires_at, created_at: s.created_at,
    scope: { city: s.city, windowDays: s.window_days, category: s.category, attend: s.attend, free: s.free, maxCost: s.max_cost == null ? null : Number(s.max_cost), real: s.real_only },
  };
}

// Never reconstruct this from URL parameters. The stored scope, time window and the
// member's current permissions are authoritative on every page, including manual opens.
export async function currentMatches(userId: string, id: string, offset: number, revision?: number) {
  return tx(async c => {
    const s = await one<SavedSearchRow>('SELECT * FROM saved_searches WHERE user_id = $1 AND id = $2 FOR SHARE', [userId, id], c);
    if (!s) return { error: 'not_found' } as const;
    if (revision !== undefined && s.revision !== revision) return { error: 'search_changed' } as const;
    if (new Date(s.expires_at) <= new Date()) return { error: 'expired' } as const;
    const params: unknown[] = [];
    const where = eligibleSql(s, params, new Date());
    params.push(offset);
    const rows = await q(`SELECT ${PUBLIC_EVENT_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id
      WHERE ${where} ORDER BY e.starts_at, e.id LIMIT 21 OFFSET $${params.length} FOR SHARE OF e`, params, c);
    const page = rows.slice(0, 20);
    const options = await optionsFor(page.map(e => e.id), c);
    const filters = filtersFor(s);
    const events = page.flatMap((e: any) => {
      const attendance_options = options.get(e.id) ?? [];
      const result = listingFacts({ ...e, format: deriveFormat(attendance_options, e.venue_name), attendance_options }, filters);
      return result ? [result] : [];
    });
    return { search: publicSearch(s), events, nextOffset: rows.length > 20 ? offset + 20 : null };
  });
}

/** Lock the current search before evaluating any event. One in-app notification per batch.
 * A generic push subscription never enlarges consent for these private searches. */
export async function deliverSavedSearches(now = new Date()) {
  await pool.query(`DELETE FROM saved_searches WHERE expires_at < now() - interval '30 days'`);
  let cursor: string | null = null;
  let searches = 0, delivered = 0;
  while (true) {
    const batch: { id: string }[] = await q(`SELECT id FROM saved_searches WHERE paused_at IS NULL AND alerts = 'in_app'
      AND expires_at > now() AND ($1::uuid IS NULL OR id > $1) ORDER BY id LIMIT 200`, [cursor]);
    for (const { id } of batch) {
      delivered += await tx(async c => {
        const s = await one<SavedSearchRow & { notification_prefs: unknown }>(`SELECT s.*,u.notification_prefs FROM saved_searches s JOIN users u ON u.id = s.user_id
          WHERE s.id = $1 AND u.suspended_at IS NULL AND s.paused_at IS NULL AND s.alerts = 'in_app'
            AND s.expires_at > clock_timestamp() FOR SHARE OF u FOR UPDATE OF s SKIP LOCKED`, [id], c);
        if (!s || inQuietHours(prefsOf(s.notification_prefs), now, s.timezone)) return 0;
        const params: unknown[] = [];
        const where = eligibleSql(s, params, now);
        params.push(s.created_at, s.id);
        const rows = await q<{ id: string; revision: number; series_followed: boolean; plan_alert: boolean; prior: boolean }>(`SELECT e.id, e.revision,
            EXISTS (SELECT 1 FROM series_follows f WHERE f.user_id = $${params.length - 2} AND f.series_id = e.series_id) AS series_followed,
            ${hasPlanAlert(`$${params.length - 2}`)} AS plan_alert,
            EXISTS (SELECT 1 FROM saved_search_deliveries d WHERE d.search_id = $${params.length} AND d.event_id = e.id AND d.outcome = 'delivered') AS prior
          FROM events e LEFT JOIN organizations o ON o.id = e.org_id
          WHERE ${where} AND COALESCE(e.published_at, e.created_at) >= $${params.length - 1}::timestamptz
            AND NOT EXISTS (SELECT 1 FROM saved_search_deliveries d WHERE d.search_id = $${params.length} AND d.event_id = e.id AND d.event_revision >= e.revision)
          ORDER BY e.starts_at, e.id LIMIT 50 FOR SHARE OF e SKIP LOCKED`, params, c);
        let count = 0;
        for (const e of rows) {
          const skip = e.series_followed ? 'series_follow' : e.plan_alert ? 'plan_alert'
            : await claimOccurrence(c, s.user_id, e.id, e.revision) ? null : 'overlap';
          const ins = await c.query(`INSERT INTO saved_search_deliveries(delivery_key, search_id, event_id, event_revision, outcome, reason)
            VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (delivery_key) DO NOTHING RETURNING 1`,
            [`${s.id}:${e.id}:${e.revision}`, s.id, e.id, e.revision, skip ? 'skipped' : 'delivered', skip ?? (e.prior ? 'changed' : 'new')]);
          if (ins.rowCount && !skip) count++;
        }
        if (count) await c.query(`INSERT INTO notifications(user_id, kind, payload) VALUES ($1,'saved_search.match',$2)`, [s.user_id, { searchId: s.id, count }]);
        return count;
      });
      cursor = id;
      searches++;
    }
    if (batch.length < 200) break;
  }
  return { searches, delivered };
}

// One event row even if several private searches and follows match. Limit after all privacy filters.
export async function weekendMatches(userId: string, now: Date, tz: string) {
  const searches = await q<SavedSearchRow>(`SELECT * FROM saved_searches WHERE user_id=$1
    AND paused_at IS NULL AND alerts='in_app' AND expires_at>$2 ORDER BY id LIMIT 10`, [userId, now]);
  const params: unknown[] = [userId, now, tz];
  const matches = searches.map(s => '(' + eventWhere(filtersFor(s, now), params) + ')');
  return q<any>(`SELECT e.id, e.title, e.starts_at, e.timezone, e.all_day, e.city, e.slug, e.venue_name
    FROM events e JOIN users u ON u.id=$1 LEFT JOIN organizations o ON o.id=e.org_id
    LEFT JOIN cities c ON c.id=e.city_id
    WHERE e.status='published' AND e.visibility='public' AND NOT e.is_demo AND e.stale_hidden_at IS NULL
      AND e.starts_at > $2::timestamptz
      AND e.starts_at < ((date_trunc('week', $2::timestamptz AT TIME ZONE $3) + interval '7 days') AT TIME ZONE $3)
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id=$1 AND b.blocked_id=e.created_by)
        OR (b.blocked_id=$1 AND b.user_id=e.created_by AND b.kind='block'))
      AND NOT EXISTS (SELECT 1 FROM rsvps r WHERE r.user_id=$1 AND r.event_id=e.id AND r.status IN ('going','waitlist'))
      AND (lower(u.city) IN (lower(c.slug), lower(c.name))
        OR EXISTS (SELECT 1 FROM topic_follows t WHERE t.user_id=$1 AND
          ((t.kind='city' AND t.key=c.slug) OR (t.kind='category' AND t.key=e.category)))
        OR EXISTS (SELECT 1 FROM follows f WHERE f.user_id=$1 AND f.target_kind='organization' AND f.target_id=e.org_id)
        OR ${matches.join(' OR ') || 'FALSE'})
    ORDER BY e.starts_at,e.id LIMIT 8`, params);
}
