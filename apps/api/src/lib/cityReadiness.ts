import { EVENT_CATEGORIES } from '@openpride/shared';
import { one, q } from '../db.ts';
import { EVENT_IN_CITY, cityNames } from './cityGraph.ts';

/**
 * City launch readiness gate (OP-EVO-2026-12-06-01 §2.1). Counts only genuine, non-demo records.
 * A city hub may move to pilot/live only when every criterion passes. Thresholds change only with
 * documented evidence (update the task spec and this constant together).
 */
export const LAUNCH_GATE = {
  upcomingEvents30d: 8,
  eventCategories: 3,
  verifiedEntities: 5,
  independentSources: 2,
  provenanceCoveragePct: 90,
  accountableStewards: 1,
  criticalIssues: 0,
} as const;

export type ReadinessMetrics = {
  upcomingEvents30d: number;
  eventCategories: number;
  verifiedEntities: number;
  independentSources: number;
  publicRecords: number;
  recordsWithProvenance: number;
  accountableStewards: number;
  criticalIssues: number;
};

export type Criterion = { key: keyof typeof LAUNCH_GATE; value: number; required: number; pass: boolean };

export function evaluateGate(m: ReadinessMetrics) {
  const coverage = m.publicRecords ? Math.floor((m.recordsWithProvenance / m.publicRecords) * 100) : 0;
  const c = (key: keyof typeof LAUNCH_GATE, value: number): Criterion => {
    const required = LAUNCH_GATE[key];
    return { key, value, required, pass: key === 'criticalIssues' ? value <= required : value >= required };
  };
  const criteria = [
    c('upcomingEvents30d', m.upcomingEvents30d),
    c('eventCategories', m.eventCategories),
    c('verifiedEntities', m.verifiedEntities),
    c('independentSources', m.independentSources),
    c('provenanceCoveragePct', coverage),
    c('accountableStewards', m.accountableStewards),
    c('criticalIssues', m.criticalIssues),
  ];
  return { ready: criteria.every((x) => x.pass), criteria };
}

const REAL = `is_demo = false`;
const FRESH_SOURCE_DAYS = 45;

/** Live metrics for one city, from the database. Never includes demo/synthetic records. */
export async function cityReadiness(cityId: string) {
  const city = await one<any>('SELECT id, slug, name, aliases, country, launch_status, is_demo FROM cities WHERE id = $1', [cityId]);
  if (!city) return null;
  const names = cityNames(city);
  const ev = `${EVENT_IN_CITY('$1')} AND e.status = 'published' AND e.visibility = 'public' AND e.is_demo = false`;
  const org = `(o.city_id = $1 OR lower(o.city) = ANY($2::text[])) AND o.is_demo = false`;
  const [events, orgs, places, resources, sources, stewards, issues, missing] = await Promise.all([
    one<any>(`SELECT count(*) FILTER (WHERE e.starts_at BETWEEN now() AND now() + interval '30 days')::int AS upcoming,
                     count(DISTINCT e.category) FILTER (WHERE e.starts_at BETWEEN now() AND now() + interval '30 days')::int AS categories,
                     count(DISTINCT e.series_id) FILTER (WHERE e.starts_at BETWEEN now() AND now() + interval '30 days')::int AS series,
                     count(DISTINCT e.org_id) FILTER (WHERE e.starts_at BETWEEN now() AND now() + interval '30 days')::int AS organizers,
                     count(*) FILTER (WHERE e.starts_at > now())::int AS public_records,
                     count(*) FILTER (WHERE e.starts_at > now() AND (e.source_url IS NOT NULL OR e.org_id IS NOT NULL) AND e.last_verified_at IS NOT NULL)::int AS with_prov
              FROM events e WHERE ${ev}`, [cityId]),
    one<any>(`SELECT count(*)::int AS total,
                     count(*) FILTER (WHERE o.verification = 'verified' OR o.trust_status = 'source_verified')::int AS verified,
                     count(*) FILTER (WHERE o.website IS NOT NULL AND o.last_checked_at IS NOT NULL)::int AS with_prov
              FROM organizations o WHERE ${org}`, [cityId, names]),
    one<any>(`SELECT count(*)::int AS total,
                     count(*) FILTER (WHERE p.trust_status = 'source_verified' AND p.verified_by IS NOT NULL)::int AS verified,
                     count(*) FILTER (WHERE coalesce(p.canonical_url, p.website, p.source_attribution) IS NOT NULL AND p.last_checked_at IS NOT NULL)::int AS with_prov
              FROM places p WHERE p.city_id = $1 AND p.status = 'active' AND p.${REAL}`, [cityId]),
    one<any>(`SELECT count(*)::int AS total,
                     count(*) FILTER (WHERE r.trust_status = 'source_verified')::int AS verified,
                     count(*) FILTER (WHERE r.source_url IS NOT NULL AND r.last_verified_at IS NOT NULL)::int AS with_prov
              FROM resources r WHERE r.city_id = $1 AND r.${REAL}`, [cityId]), // national resources do not make a city ready
    // An independent source is enabled, real, has human-reviewed terms and a license, and is fresh
    // (a recent successful import, or a manual partner source). Distinct owners only.
    one<any>(`SELECT count(DISTINCT lower(s.owner))::int AS n FROM graph_sources s
              WHERE (s.city_id = $1 OR s.city_id IS NULL) AND s.enabled AND s.${REAL} AND s.terms_reviewed_at IS NOT NULL AND s.license <> ''
                AND (s.kind = 'manual' OR s.last_success_at > now() - interval '${FRESH_SOURCE_DAYS} days')`, [cityId]),
    // Accountable steward: an active appointment of a real person (never AI, demo or test accounts).
    one<any>(`SELECT count(*)::int AS n FROM city_stewards cs JOIN users u ON u.id = cs.user_id
              WHERE cs.city_id = $1 AND cs.revoked_at IS NULL AND u.account_type = 'real' AND u.suspended_at IS NULL`, [cityId]),
    // Critical issues: open high-priority reports on this city's public records, or corrections open > 14 days.
    one<any>(`SELECT (
                (SELECT count(*) FROM reports r WHERE r.status = 'open' AND r.priority <= 1 AND (
                   (r.target_kind = 'event' AND r.target_id IN (SELECT e.id::text FROM events e WHERE ${ev}))
                OR (r.target_kind = 'organization' AND r.target_id IN (SELECT o.id::text FROM organizations o WHERE ${org}))
                OR (r.target_kind = 'place' AND r.target_id IN (SELECT p.id::text FROM places p WHERE p.city_id = $1))))
              + (SELECT count(*) FROM corrections c WHERE c.status = 'open' AND c.created_at < now() - interval '14 days' AND (
                   (c.entity_kind = 'city' AND c.entity_id = $1)
                OR (c.entity_kind = 'place' AND c.entity_id IN (SELECT p.id FROM places p WHERE p.city_id = $1))
                OR (c.entity_kind = 'event' AND c.entity_id IN (SELECT e.id FROM events e WHERE ${ev}))))
              )::int AS n`, [cityId, names]),
    q<any>(`SELECT k AS category FROM unnest($2::text[]) k
            WHERE NOT EXISTS (SELECT 1 FROM events e WHERE ${ev} AND e.starts_at BETWEEN now() AND now() + interval '30 days' AND e.category = k)`, [cityId, [...EVENT_CATEGORIES]]),
  ]);
  const metrics: ReadinessMetrics = {
    upcomingEvents30d: events.upcoming,
    eventCategories: events.categories,
    verifiedEntities: orgs.verified + places.verified + resources.verified,
    independentSources: sources.n,
    publicRecords: events.public_records + orgs.total + places.total + resources.total,
    recordsWithProvenance: events.with_prov + orgs.with_prov + places.with_prov + resources.with_prov,
    accountableStewards: stewards.n,
    criticalIssues: issues.n,
  };
  const gate = evaluateGate(metrics);
  return {
    city: { id: city.id, slug: city.slug, name: city.name, launchStatus: city.launch_status, isDemo: city.is_demo },
    metrics, ...gate,
    // Demo cities can never launch, whatever their counts.
    launchable: gate.ready && !city.is_demo,
    missingCategories: missing.map((r) => r.category),
    breakdown: {
      organizations: orgs, places, resources,
      events: { upcoming30d: events.upcoming, series30d: events.series, organizers30d: events.organizers, publicRecords: events.public_records, withProvenance: events.with_prov },
    },
    thresholds: LAUNCH_GATE,
    computedAt: new Date().toISOString(),
  };
}
