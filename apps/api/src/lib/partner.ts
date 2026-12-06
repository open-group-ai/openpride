import { one, pool, q } from '../db.ts';

/**
 * Partner outcomes (OP-EVO-2026-12-06-01 §2.4). Every number here is measured from real records: RSVPs, saves,
 * volunteer signups and aggregate event detail views. Nothing is estimated or projected.
 */

const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|monitor|curl|wget|python-requests|node-fetch|axios/i;
export function countableView(ua: string | undefined, purpose: string | undefined) {
  if (!ua || BOT_UA.test(ua)) return false;
  return !/prefetch|prerender/i.test(purpose ?? '');
}
/** Aggregate per-day counter; no viewer id, IP or session is stored. */
export async function recordEventView(eventId: string) {
  await pool.query(`INSERT INTO event_views_daily(event_id, day, views) VALUES ($1, (now() AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT (event_id, day) DO UPDATE SET views = event_views_daily.views + 1`, [eventId]);
}

export const STALE_DAYS = 30;
export type NextAction = { key: 'review_corrections' | 'refresh_listings' | 'publish_drafts' | 'approve_social' | 'add_event' | 'request_verification' | 'add_volunteer_roles'; n?: number };

export async function orgOverview(orgId: string) {
  const org = await one<any>(`SELECT id, slug, name, verification, trust_status, last_checked_at, updated_at FROM organizations WHERE id = $1`, [orgId]);
  if (!org) return null;
  const events = await q<any>(`
    SELECT e.id, e.slug, e.title, e.status, e.visibility, e.starts_at, e.timezone, e.city, e.updated_at, e.last_verified_at, e.series_id,
      (SELECT count(*)::int FROM rsvps r WHERE r.event_id = e.id AND r.status = 'going') AS going,
      (SELECT count(*)::int FROM rsvps r WHERE r.event_id = e.id AND r.status = 'waitlist') AS waitlist,
      (SELECT count(*)::int FROM saved_items s WHERE s.kind = 'event' AND s.ref_id = e.id::text) AS saves,
      (SELECT coalesce(sum(views), 0)::int FROM event_views_daily v WHERE v.event_id = e.id AND v.day > current_date - 30) AS views30,
      (SELECT count(*)::int FROM volunteer_roles vr WHERE vr.event_id = e.id) AS volunteer_roles,
      (SELECT count(*)::int FROM corrections c WHERE c.entity_kind = 'event' AND c.entity_id = e.id AND c.status = 'open') AS open_corrections,
      greatest(e.updated_at, coalesce(e.last_verified_at, e.updated_at)) < now() - make_interval(days => ${STALE_DAYS}) AS stale
    FROM events e WHERE e.org_id = $1 AND e.status <> 'cancelled' AND (e.starts_at > now() - interval '1 day' OR e.status = 'draft')
    ORDER BY e.starts_at LIMIT 50`, [orgId]);
  const corrections = await q<any>(`
    SELECT c.id, c.entity_kind, c.kind, c.body, c.created_at, e.title AS event_title, e.slug AS event_slug
    FROM corrections c LEFT JOIN events e ON c.entity_kind = 'event' AND e.id = c.entity_id
    WHERE c.status = 'open' AND ((c.entity_kind = 'organization' AND c.entity_id = $1) OR (c.entity_kind = 'event' AND e.org_id = $1))
    ORDER BY c.created_at LIMIT 50`, [orgId]);
  const social = await q<any>(`SELECT d.id, d.platform, d.status, d.planned_for, d.created_at, left(d.body, 140) AS excerpt, e.title AS event_title, e.id AS event_id
    FROM social_drafts d LEFT JOIN events e ON e.id = d.event_id WHERE d.org_id = $1 AND d.status <> 'exported'
    ORDER BY d.planned_for NULLS LAST, d.created_at DESC LIMIT 50`, [orgId]);
  const views = await one<{ v30: number; vprev: number }>(`SELECT
      coalesce(sum(v.views) FILTER (WHERE v.day > current_date - 30), 0)::int AS v30,
      coalesce(sum(v.views) FILTER (WHERE v.day <= current_date - 30 AND v.day > current_date - 60), 0)::int AS vprev
    FROM event_views_daily v JOIN events e ON e.id = v.event_id WHERE e.org_id = $1`, [orgId]);
  const upcoming = events.filter((e) => e.status === 'published' && new Date(e.starts_at) > new Date());
  const drafts = events.filter((e) => e.status === 'draft');
  const stale = upcoming.filter((e) => e.stale);
  const totals = {
    upcoming: upcoming.length, drafts: drafts.length, going: upcoming.reduce((s, e) => s + e.going, 0), saves: upcoming.reduce((s, e) => s + e.saves, 0),
    views30: views?.v30 ?? 0, viewsPrev30: views?.vprev ?? 0, openCorrections: corrections.length, staleListings: stale.length,
  };
  // Ordered by urgency: public accuracy first, then supply, then reach.
  const next: NextAction[] = [];
  if (corrections.length) next.push({ key: 'review_corrections', n: corrections.length });
  if (stale.length) next.push({ key: 'refresh_listings', n: stale.length });
  if (drafts.length) next.push({ key: 'publish_drafts', n: drafts.length });
  const pending = social.filter((d) => d.status === 'pending_approval').length;
  if (pending) next.push({ key: 'approve_social', n: pending });
  if (!upcoming.length) next.push({ key: 'add_event' });
  if (org.verification === 'unverified' || org.verification === 'community_submitted') next.push({ key: 'request_verification' });
  const noVol = upcoming.filter((e) => e.volunteer_roles === 0 && e.going >= 10).length;
  if (noVol) next.push({ key: 'add_volunteer_roles', n: noVol });
  return { org, totals, events, corrections, social, next, staleDays: STALE_DAYS };
}

/** Team-visible audit history for an org and its events: who did what, when. Meta is not exposed. */
export async function orgAudit(orgId: string, limit = 50) {
  return q<any>(`
    SELECT a.id, a.action, a.actor_kind, a.target_kind, a.target_id, a.created_at, u.display_name AS actor, e.title AS event_title
    FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id
    LEFT JOIN events e ON a.target_kind = 'event' AND e.id::text = a.target_id
    WHERE (a.target_kind IN ('organization','org') AND a.target_id = $1::text) OR (a.target_kind = 'event' AND e.org_id = $2::uuid)
      OR (a.target_kind = 'correction' AND a.meta->>'org' = $1::text)
    ORDER BY a.created_at DESC LIMIT $3`, [orgId, orgId, limit]);
}

export const REPEAT_INTERVALS = { weekly: '7 days', biweekly: '14 days', monthly: '1 month' } as const;
