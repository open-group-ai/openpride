import { PRACTICAL_FIELDS, PRACTICAL_STATUSES, summarizePractical, type PracticalFactRow, type PracticalStatus, type PracticalSummary } from '@openpride/shared';
import { pool, q, type Q } from '../db.ts';

/* OP-EVO-2026-12-09-01 §3: practical "Before you go" evidence, loaded in one batch per request. */

const FLAG_TTL_MS = 5_000;
let flag: { at: number; on: boolean } | null = null;
export function resetPracticalFlagCache() { flag = null; }
/** Operator rollback switch (feature_flags 'practical_facts'); a missing row means on. */
export async function practicalEnabled(): Promise<boolean> {
  if (flag && Date.now() - flag.at < FLAG_TTL_MS) return flag.on;
  try {
    const r = await pool.query<{ enabled: boolean }>(`SELECT enabled FROM feature_flags WHERE key = 'practical_facts'`);
    flag = { at: Date.now(), on: r.rows[0]?.enabled ?? true };
  } catch { flag = { at: Date.now(), on: flag?.on ?? true }; }
  return flag.on;
}

type EventLike = { id: string; accessibility?: string[] | null; last_verified_at?: string | Date | null; source_url?: string | null; ticket_url?: string | null; org_slug?: string | null; org_name?: string | null };

/** Practical summaries keyed by event id. Venue evidence comes from the linked place only (never matched by name). */
export async function practicalFor(events: EventLike[], now = new Date(), client: Q = pool): Promise<Map<string, PracticalSummary>> {
  const out = new Map<string, PracticalSummary>();
  if (!events.length) return out;
  const ids = events.map((e) => e.id);
  const facts = await q<PracticalFactRow & { event_id: string }>(`SELECT id, event_id, field, value, note, provider, source_label, source_url, observed_at, expires_at, review_state
    FROM event_practical_facts WHERE event_id = ANY($1::uuid[])`, [ids], client);
  const venues = await q<{ id: string; accessibility: Record<string, any> }>(`SELECT e.id, p.accessibility FROM events e JOIN places p ON p.id = e.place_id
    WHERE e.id = ANY($1::uuid[]) AND p.status = 'active'`, [ids], client);
  // "Contact the organiser" only leads to a page that has a website or contact on it.
  const slugs = [...new Set(events.map((e) => e.org_slug).filter((s): s is string => !!s))];
  const reachable = new Set(slugs.length ? (await q<{ slug: string }>(`SELECT slug FROM organizations
    WHERE slug = ANY($1::text[]) AND coalesce(nullif(website, ''), nullif(contact_public, '')) IS NOT NULL`, [slugs], client)).map((o) => o.slug) : []);
  const byEvent = new Map<string, PracticalFactRow[]>();
  for (const f of facts) { const l = byEvent.get(f.event_id); if (l) l.push(f); else byEvent.set(f.event_id, [f]); }
  const venueOf = new Map(venues.map((v) => [v.id, v.accessibility]));
  for (const e of events) {
    out.set(e.id, summarizePractical({
      facts: byEvent.get(e.id) ?? [],
      legacyTags: e.accessibility ?? [], legacyObservedAt: e.last_verified_at ?? null, legacyLabel: e.org_name ?? 'Organizer',
      venue: venueOf.get(e.id) ?? null,
      sourceUrl: e.source_url, ticketUrl: e.ticket_url, orgSlug: e.org_slug && reachable.has(e.org_slug) ? e.org_slug : null, now,
    }));
  }
  return out;
}

/** Admin aggregate only: counts of field statuses across upcoming published public events. No event or member detail. */
export async function practicalHealth(now = new Date()) {
  const events = await q<EventLike>(`SELECT e.id, e.accessibility, e.last_verified_at, e.source_url, e.ticket_url, o.slug AS org_slug, o.name AS org_name
    FROM events e LEFT JOIN organizations o ON o.id = e.org_id
    WHERE e.status = 'published' AND e.visibility = 'public' AND e.starts_at > now() AND e.starts_at < now() + interval '90 days'`);
  const map = await practicalFor(events, now);
  const byField = Object.fromEntries(PRACTICAL_FIELDS.map((f) => [f, Object.fromEntries(PRACTICAL_STATUSES.map((s) => [s, 0])) as Record<PracticalStatus, number>]));
  for (const s of map.values()) for (const f of s.fields) byField[f.field][f.status]++;
  const pending = await q<{ review_state: string; n: number }>(`SELECT review_state, count(*)::int AS n FROM event_practical_facts WHERE review_state IN ('pending','disputed') GROUP BY review_state`);
  return { events: events.length, byField, review: Object.fromEntries(pending.map((p) => [p.review_state, p.n])), windowDays: 90 };
}
