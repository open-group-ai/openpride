import { pool, q, type Q } from '../db.ts';
import { eventWhere, type EventFilters } from './discovery.ts';
import { notify } from './audit.ts';

/**
 * §3.2 Private saved searches. A search stores only coarse structured filters (city, window, category, attendance mode,
 * optional budget). Matching reuses the discovery filter, so a saved search can never see more than a public search.
 */
export type SavedSearchRow = {
  id: string; user_id: string; city: string | null; window_days: number; category: string | null; attend: string | null;
  free: boolean; max_cost: string | null; locale: string; timezone: string; alerts: string; paused_at: string | null;
  expires_at: string; revision: number; created_at: string; updated_at: string;
};

export const SAVED_SEARCH_LIMIT = 10;

/** Discovery filters for a saved search at a given moment. Online-only searches are not tied to a city. */
export function filtersFor(s: SavedSearchRow, now = new Date()): EventFilters {
  const to = new Date(now.getTime() + s.window_days * 86400_000);
  return {
    city: s.attend === 'online' ? undefined : s.city ?? undefined, category: s.category ?? undefined,
    attend: (s.attend ?? undefined) as EventFilters['attend'], free: s.free, maxCost: s.max_cost == null ? undefined : Number(s.max_cost),
    from: now.toISOString(), to: to.toISOString(), geoOptional: true,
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
  const status = s.paused_at ? 'paused' : new Date(s.expires_at) <= new Date() ? 'expired' : s.alerts === 'none' ? 'silent' : 'active';
  return {
    id: s.id, status, revision: s.revision, alerts: s.alerts, expires_at: s.expires_at, created_at: s.created_at,
    scope: { city: s.city, windowDays: s.window_days, category: s.category, attend: s.attend, free: s.free, maxCost: s.max_cost == null ? null : Number(s.max_cost) },
  };
}

/**
 * Delivery job. For each active search, an occurrence published after the search was created (or a later revision of
 * one already delivered) produces one delivery row keyed by search, occurrence and revision. Rows are inserted with
 * ON CONFLICT DO NOTHING, so retries and concurrent workers deliver at most once, and one in-app notification per search
 * per run coalesces all new rows. Occurrences of a series the member already follows are recorded as skipped (the series
 * follow covers them). Eligibility is rechecked here, immediately before delivery.
 */
export async function deliverSavedSearches(now = new Date()) {
  await pool.query(`DELETE FROM saved_searches WHERE expires_at < now() - interval '30 days'`);
  const searches = await q<SavedSearchRow>(`SELECT * FROM saved_searches WHERE paused_at IS NULL AND alerts = 'in_app' AND expires_at > now() ORDER BY id LIMIT 2000`);
  let delivered = 0;
  for (const s of searches) {
    const params: unknown[] = [];
    const where = eligibleSql(s, params, now);
    params.push(s.created_at, s.id);
    const rows = await q<{ id: string; revision: number; title: string; series_followed: boolean }>(`SELECT e.id, e.revision, e.title,
        EXISTS (SELECT 1 FROM series_follows f WHERE f.user_id = $${params.length - 2} AND f.series_id = e.series_id) AS series_followed
      FROM events e LEFT JOIN organizations o ON o.id = e.org_id
      WHERE ${where} AND COALESCE(e.published_at, e.created_at) >= $${params.length - 1}::timestamptz
        AND NOT EXISTS (SELECT 1 FROM saved_search_deliveries d WHERE d.search_id = $${params.length} AND d.event_id = e.id AND d.event_revision >= e.revision)
      ORDER BY e.starts_at LIMIT 50`, params);
    if (!rows.length) continue;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      // The search may have been paused, deleted or expired since it was read: recheck under a row lock.
      const live = (await c.query(`SELECT 1 FROM saved_searches WHERE id = $1 AND paused_at IS NULL AND alerts = 'in_app' AND expires_at > now() FOR UPDATE`, [s.id])).rowCount;
      if (!live) { await c.query('ROLLBACK'); continue; }
      const fresh: { id: string; title: string; changed: boolean }[] = [];
      for (const e of rows) {
        const prior = (await c.query(`SELECT 1 FROM saved_search_deliveries WHERE search_id = $1 AND event_id = $2 AND outcome = 'delivered' LIMIT 1`, [s.id, e.id])).rowCount;
        const ins = await c.query(`INSERT INTO saved_search_deliveries(delivery_key, search_id, event_id, event_revision, outcome, reason)
          VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (delivery_key) DO NOTHING RETURNING 1`,
          [`${s.id}:${e.id}:${e.revision}`, s.id, e.id, e.revision, e.series_followed ? 'skipped' : 'delivered', e.series_followed ? 'series_follow' : prior ? 'changed' : 'new']);
        if (ins.rowCount && !e.series_followed) fresh.push({ id: e.id, title: e.title, changed: !!prior });
      }
      if (fresh.length) {
        await notify(s.user_id, 'saved_search.match', {
          searchId: s.id, count: fresh.length, ...(fresh.length === 1 ? { eventId: fresh[0].id, title: fresh[0].title } : {}),
        }, c);
        delivered += fresh.length;
      }
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally { c.release(); }
  }
  return { searches: searches.length, delivered };
}
