import type { FastifyRequest } from 'fastify';
import { ANALYTICS_EVENTS, type AnalyticsEvent, type AnalyticsSurface } from '@openpride/shared';
import { one, pool, q } from '../db.ts';

/**
 * Privacy-safe product analytics: aggregate daily counters keyed by (day, event, surface) only.
 * Never stores a user id, IP, user agent, URL or free text. Synthetic accounts, members who have not opted in, and DNT/GPC are excluded.
 */

/** Browser opt-out signals: Do Not Track or Global Privacy Control. */
export function optedOut(headers: FastifyRequest['headers'] | undefined): boolean {
  if (!headers) return false;
  return String(headers['dnt'] ?? '').trim() === '1' || String(headers['sec-gpc'] ?? '').trim() === '1';
}

/** Demo, AI-operated, QA/test and internal accounts are synthetic for analytics, as are reserved test domains. */
export function isSyntheticAccount(u: { account_type?: string | null; email?: string | null }): boolean {
  if (u.account_type && u.account_type !== 'real') return true;
  const email = String(u.email ?? '').toLowerCase();
  return /@openpride\.invalid$|\.invalid$|@(example\.(com|org)|test\.openpride\.run)$/.test(email);
}

/**
 * Signed-in members are counted only when they are real (not synthetic) AND their latest "analytics" consent is granted:
 * the privacy centre presents usage statistics as an opt-in consent, so the default is not counted.
 */
export async function excludedFromAnalytics(userId: string): Promise<boolean> {
  const u = await one<{ account_type: string; email: string; analytics: boolean | null }>(`SELECT account_type, email,
      (SELECT granted FROM consents c WHERE c.user_id = users.id AND c.kind = 'analytics' ORDER BY c.created_at DESC LIMIT 1) AS analytics
    FROM users WHERE id = $1`, [userId]);
  return !u || isSyntheticAccount(u) || u.analytics !== true;
}

/** Add counts for today (UTC). Items are assumed already allowlisted. */
export async function recordAnalytics(items: { event: AnalyticsEvent; surface: AnalyticsSurface }[]) {
  if (!items.length) return;
  const counts = new Map<string, number>();
  for (const i of items) { const k = `${i.event}|${i.surface}`; counts.set(k, (counts.get(k) ?? 0) + 1); }
  const events: string[] = []; const surfaces: string[] = []; const ns: number[] = [];
  for (const [k, n] of counts) { const [e, s] = k.split('|'); events.push(e); surfaces.push(s); ns.push(n); }
  await pool.query(`INSERT INTO analytics_daily(day, event, surface, count)
      SELECT (now() AT TIME ZONE 'UTC')::date, e, s, n FROM unnest($1::text[], $2::text[], $3::int[]) AS t(e, s, n)
    ON CONFLICT (day, event, surface) DO UPDATE SET count = analytics_daily.count + EXCLUDED.count`, [events, surfaces, ns]);
}

/**
 * Server-side counter for an action the API itself performed. Fire-and-forget: analytics never fails a request.
 * Skipped for synthetic accounts and members without analytics consent, and for DNT/GPC when the originating request is available.
 */
export function trackServer(event: AnalyticsEvent, userId: string | null, req?: { headers: FastifyRequest['headers'] }, n = 1): void {
  if (n < 1 || (req && optedOut(req.headers))) return;
  (async () => {
    if (userId && (await excludedFromAnalytics(userId))) return;
    await recordAnalytics(Array.from({ length: Math.min(n, 50) }, () => ({ event, surface: 'api' as const })));
  })().catch(() => {});
}

/** Admin summary: per-event totals for the last 7 and N days, plus a daily series. */
export async function analyticsSummary(days: number) {
  const d = Math.max(1, Math.min(365, Math.floor(days)));
  const rows = await q<{ event: string; surface: string; last7: number; total: number }>(`SELECT event, surface,
      sum(count) FILTER (WHERE day > (now() AT TIME ZONE 'UTC')::date - 7)::int AS last7, sum(count)::int AS total
    FROM analytics_daily WHERE day > (now() AT TIME ZONE 'UTC')::date - $1::int GROUP BY event, surface ORDER BY event, surface`, [d]);
  const daily = await q<{ day: string; count: number }>(`SELECT day, sum(count)::int AS count FROM analytics_daily
    WHERE day > (now() AT TIME ZONE 'UTC')::date - $1::int GROUP BY day ORDER BY day`, [d]);
  const byEvent = new Map<string, { event: string; last7: number; total: number; surfaces: Record<string, number> }>();
  for (const r of rows) {
    const e = byEvent.get(r.event) ?? { event: r.event, last7: 0, total: 0, surfaces: {} };
    e.last7 += r.last7 ?? 0; e.total += r.total ?? 0; e.surfaces[r.surface] = (e.surfaces[r.surface] ?? 0) + (r.total ?? 0);
    byEvent.set(r.event, e);
  }
  const order = new Map<string, number>(ANALYTICS_EVENTS.map((e, i) => [e, i]));
  const events = [...byEvent.values()].sort((a, b) => (order.get(a.event) ?? 999) - (order.get(b.event) ?? 999));
  return {
    days: d, events, daily,
    exclusions: ['synthetic_accounts', 'members_without_analytics_consent', 'do_not_track', 'global_privacy_control'],
    stored: ['day', 'event', 'surface', 'count'],
  };
}
