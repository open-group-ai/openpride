import { isProd } from '../config.ts';
import { one, q } from '../db.ts';
import { PUBLIC_EVENT_COLS } from './discovery.ts';

/**
 * Pride City Graph helpers. Public entities only (cities, neighbourhoods, places, public events,
 * organizations, resources). Nothing here reads member data.
 */

export const TRUST_STATUSES = ['source_verified', 'org_claimed', 'community_reported', 'unverified'] as const;
export type TrustStatus = (typeof TRUST_STATUSES)[number];
export type EntityKind = 'event' | 'place' | 'organization' | 'resource';

/** Freshness windows (days) per entity kind: within → fresh, within 2× → aging, beyond → stale. */
export const FRESHNESS_POLICY_DAYS: Record<EntityKind, number> = { event: 14, place: 180, organization: 180, resource: 365 };
const TRUST_WEIGHT: Record<TrustStatus, number> = { source_verified: 1, org_claimed: 0.7, community_reported: 0.4, unverified: 0.1 };

export type Freshness = 'fresh' | 'aging' | 'stale' | 'unknown';
export function freshnessOf(kind: EntityKind, checkedAt: Date | string | null | undefined, now = new Date()): Freshness {
  if (!checkedAt) return 'unknown';
  const ageDays = (now.getTime() - new Date(checkedAt).getTime()) / 86400_000;
  const w = FRESHNESS_POLICY_DAYS[kind];
  return ageDays <= w ? 'fresh' : ageDays <= 2 * w ? 'aging' : 'stale';
}

export type QualityItem = { kind: EntityKind; completeness: number; checkedAt: Date | string | null; trust: string };
export type QualityScore = {
  score: number; completeness: number; freshness: number; sourceConfidence: number;
  listings: number; minimumListings: number; meetsMinimumDensity: boolean;
  basis: 'data_completeness_freshness_source_confidence';
};
export const MIN_LISTINGS_FOR_LAUNCH = 25;

/**
 * City quality score (0–100) from data completeness, freshness and source confidence only.
 * Never uses member identities, behaviour or popularity.
 */
export function computeQualityScore(items: QualityItem[], now = new Date()): QualityScore {
  const n = items.length;
  const avg = (f: (i: QualityItem) => number) => (n ? items.reduce((s, i) => s + f(i), 0) / n : 0);
  const completeness = avg((i) => Math.max(0, Math.min(1, i.completeness)));
  const freshness = avg((i) => ({ fresh: 1, aging: 0.5, stale: 0, unknown: 0 })[freshnessOf(i.kind, i.checkedAt, now)]);
  const sourceConfidence = avg((i) => TRUST_WEIGHT[i.trust as TrustStatus] ?? 0);
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    score: Math.round(100 * (0.35 * completeness + 0.35 * freshness + 0.3 * sourceConfidence)),
    completeness: r2(completeness), freshness: r2(freshness), sourceConfidence: r2(sourceConfidence),
    listings: n, minimumListings: MIN_LISTINGS_FOR_LAUNCH, meetsMinimumDensity: n >= MIN_LISTINGS_FOR_LAUNCH,
    basis: 'data_completeness_freshness_source_confidence',
  };
}

/** Share of expected public fields that are present. */
export function completenessOf(row: Record<string, unknown>, fields: string[]): number {
  if (!fields.length) return 0;
  const has = (v: unknown) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length);
  return fields.filter((f) => has(row[f])).length / fields.length;
}
export const COMPLETENESS_FIELDS: Record<EntityKind, string[]> = {
  event: ['venue_name', 'ends_at', 'summary', 'lat', 'source_or_ticket', 'languages'],
  place: ['address', 'lat', 'website', 'description', 'neighborhood_id', 'accessibility'],
  organization: ['description', 'website', 'city'],
  resource: ['description', 'url', 'languages', 'eligibility'],
};

/** Compact provenance block exposed with every public record. */
export function provenanceOf(kind: EntityKind, r: any, now = new Date()) {
  const checked = kind === 'event' || kind === 'resource' ? r.last_verified_at : r.last_checked_at;
  return {
    sourceProvider: kind === 'event' ? r.source_kind : (r.source_provider ?? 'openpride'),
    sourceId: r.source_id ?? null,
    canonicalUrl: (kind === 'event' || kind === 'resource' ? r.source_url : kind === 'organization' ? r.website : r.canonical_url) ?? null,
    attribution: r.source_attribution ?? null,
    license: r.data_license ?? null,
    trustStatus: (r.trust_status ?? 'unverified') as TrustStatus,
    verifiedAt: r.verified_at ?? null,
    lastCheckedAt: checked ?? null,
    nextReviewAt: r.next_review_at ?? null,
    freshness: freshnessOf(kind, checked, now),
  };
}

const demo = (alias: string) => (isProd ? `${alias}.is_demo = false` : 'true');
export const demoFilter = demo;

/** City visible to the public: in production only pilot/live, non-demo cities. */
export async function findPublicCity(slugOrName: string) {
  const launch = isProd ? `AND c.launch_status IN ('pilot','live')` : '';
  return one(`SELECT c.id, c.slug, c.name, c.aliases, c.country, c.timezone, c.locale, c.currency, c.lat, c.lng, c.launch_status, c.is_demo
    FROM cities c WHERE (c.id::text = lower($1) OR c.slug = lower($1) OR lower(c.name) = lower($1) OR lower($1) = ANY(SELECT lower(a) FROM unnest(c.aliases) a)) AND ${demo('c')} ${launch} LIMIT 1`, [slugOrName]);
}

/** SQL predicate matching an event row (alias e) to a city row by id or by name/alias. */
export const EVENT_IN_CITY = (p: string) => `(e.city_id = ${p}::uuid OR lower(e.city) IN (SELECT lower(x) FROM cities c2, unnest(array_append(c2.aliases, c2.name)) x WHERE c2.id = ${p}::uuid))`;

export const PLACE_COLS = `p.id, p.slug, p.name, p.kind, p.description, p.city_id, p.neighborhood_id, n.name AS neighborhood, n.slug AS neighborhood_slug,
  p.org_id, p.address, p.lat, p.lng, p.website, p.languages, p.accessibility, p.queer_owned, p.status, p.is_demo,
  p.source_provider, p.source_id, p.canonical_url, p.source_attribution, p.data_license, p.trust_status, p.verified_at, p.last_checked_at, p.next_review_at, p.updated_at`;

export async function listPlaces(f: { cityId?: string; kind?: string; neighborhood?: string; accessible?: boolean; queerOwned?: boolean; q?: string; limit?: number; ids?: string[] }) {
  const params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const w = [`p.status = 'active'`, demo('p')];
  if (f.ids?.length) w.push(`p.id = ANY(${p(f.ids)}::uuid[])`);
  if (f.cityId) w.push(`p.city_id = ${p(f.cityId)}`);
  if (f.kind) w.push(`p.kind = ${p(f.kind)}`);
  if (f.neighborhood) w.push(`n.slug = ${p(f.neighborhood)}`);
  if (f.accessible) w.push(`EXISTS (SELECT 1 FROM jsonb_each(p.accessibility) a WHERE jsonb_typeof(a.value) = 'object' AND a.value->>'value' = 'true')`);
  // Queer-owned is only shown when the owner consented to the public listing.
  if (f.queerOwned) w.push('p.queer_owned = true AND p.owner_consent_at IS NOT NULL');
  if (f.q) w.push(`(op_fold(p.name) LIKE op_fold(${p(`%${f.q}%`)}) OR op_fold(p.description) LIKE op_fold($${params.length}))`);
  const rows = await q(`SELECT ${PLACE_COLS} FROM places p LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    WHERE ${w.join(' AND ')} ORDER BY p.trust_status = 'source_verified' DESC, p.name LIMIT ${p(Math.min(f.limit ?? 50, 200))}`, params);
  return rows.map(publicPlace);
}

export function publicPlace(r: any) {
  const { source_provider, source_id, canonical_url, source_attribution, data_license, trust_status, verified_at, last_checked_at, next_review_at, ...rest } = r;
  // Older demo fixtures embedded a slug in the address. The joined name is shown separately.
  if (r.is_demo && r.neighborhood && r.neighborhood_slug && r.address === `Demo address, ${r.neighborhood_slug}`) rest.address = 'Demo address';
  return { ...rest, provenance: provenanceOf('place', r) };
}

/** Graph neighbours of a public entity, resolved to public display names. */
export async function neighbours(kind: string, id: string) {
  const edges = await q(`SELECT id, from_kind, from_id, rel, to_kind, to_id FROM graph_edges WHERE ((from_kind = $1 AND from_id = $2) OR (to_kind = $1 AND to_id = $2)) AND ${demo('graph_edges')} LIMIT 100`, [kind, id]);
  const out: { rel: string; direction: 'out' | 'in'; kind: string; id: string; slug: string | null; name: string }[] = [];
  for (const e of edges) {
    const outbound = e.from_kind === kind && e.from_id === id;
    const k = outbound ? e.to_kind : e.from_kind; const oid = outbound ? e.to_id : e.from_id;
    const target = await resolvePublic(k, oid);
    if (target) out.push({ rel: e.rel, direction: outbound ? 'out' : 'in', kind: k, id: oid, slug: target.slug, name: target.name });
  }
  return out;
}

/** Resolve a public entity name; returns null for anything not publicly visible. */
export async function resolvePublic(kind: string, id: string): Promise<{ slug: string | null; name: string } | null> {
  switch (kind) {
    case 'city': return one(`SELECT slug, name FROM cities c WHERE id = $1 AND ${demo('c')}`, [id]);
    case 'neighborhood': return one(`SELECT slug, name FROM neighborhoods n WHERE id = $1 AND ${demo('n')}`, [id]);
    case 'place': return one(`SELECT slug, name FROM places p WHERE id = $1 AND status = 'active' AND ${demo('p')}`, [id]);
    case 'event': return one(`SELECT slug, title AS name FROM events e WHERE id = $1 AND status IN ('published','cancelled') AND visibility = 'public' AND ${demo('e')}`, [id]);
    case 'organization': return one(`SELECT slug, name FROM organizations o WHERE id = $1 AND ${demo('o')} AND o.hidden_at IS NULL`, [id]);
    case 'resource': return one(`SELECT slug, name FROM resources r WHERE id = $1 AND ${demo('r')}`, [id]);
    case 'news': return one(`SELECT NULL::text AS slug, title AS name FROM news_items WHERE id = $1 AND status = 'published'`, [id]);
    default: return null;
  }
}

const EVENT_PROV_COLS = `e.source_id, e.source_attribution, e.data_license, e.trust_status, e.verified_at, e.next_review_at`;

/** Public events in a city (same public predicate as discovery: published/cancelled, public, not past, demo filtered in prod). */
export async function cityEvents(cityId: string, opts: { from?: Date; to?: Date; free?: boolean; accessible?: boolean; limit?: number }) {
  const params: unknown[] = [cityId];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const w = [EVENT_IN_CITY('$1'), `e.status = 'published'`, `e.visibility = 'public'`, `coalesce(e.ends_at, e.starts_at) >= now() - interval '6 hours'`, demoFilter('e')];
  if (opts.from) w.push(`e.starts_at >= ${p(opts.from.toISOString())}::timestamptz`);
  if (opts.to) w.push(`e.starts_at <= ${p(opts.to.toISOString())}::timestamptz`);
  if (opts.free) w.push(`e.price_status = 'free'`);
  if (opts.accessible) w.push('array_length(e.accessibility, 1) > 0');
  const rows = await q(`SELECT ${PUBLIC_EVENT_COLS}, ${EVENT_PROV_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id
    WHERE ${w.join(' AND ')} ORDER BY e.starts_at LIMIT ${p(Math.min(opts.limit ?? 20, 100))}`, params);
  return rows.map(withEventProvenance);
}
export function withEventProvenance(r: any) {
  const { source_id, source_attribution, data_license, trust_status, verified_at, next_review_at, ...rest } = r;
  return { ...rest, provenance: provenanceOf('event', r) };
}

/** Quality inputs for a city: every public listing contributes completeness, check date and trust status. */
export async function cityQuality(city: any) {
  const [events, places, orgs, resources] = await Promise.all([
    q(`SELECT e.venue_name, e.ends_at, e.summary, e.lat, coalesce(e.source_url, e.ticket_url) AS source_or_ticket, e.languages, e.last_verified_at AS checked, e.trust_status
       FROM events e WHERE ${EVENT_IN_CITY('$1')} AND e.status = 'published' AND e.visibility = 'public' AND e.starts_at > now() AND ${demoFilter('e')}`, [city.id]),
    q(`SELECT p.address, p.lat, p.website, p.description, p.neighborhood_id, p.accessibility, p.last_checked_at AS checked, p.trust_status
       FROM places p WHERE p.city_id = $1 AND p.status = 'active' AND ${demoFilter('p')}`, [city.id]),
    q(`SELECT o.description, o.website, o.city, o.last_checked_at AS checked, o.trust_status FROM organizations o
       WHERE (o.city_id = $1 OR lower(o.city) = ANY($2::text[])) AND ${demoFilter('o')} AND o.hidden_at IS NULL`, [city.id, cityNames(city)]),
    q(`SELECT r.description, r.url, r.languages, r.eligibility, r.last_verified_at AS checked, r.trust_status FROM resources r
       WHERE (r.city_id = $1 OR r.geography = lower($2)) AND ${demoFilter('r')}`, [city.id, city.country]),
  ]);
  const items = ([['event', events], ['place', places], ['organization', orgs], ['resource', resources]] as [EntityKind, any[]][])
    .flatMap(([kind, rows]) => rows.map((r) => ({ kind, completeness: completenessOf(r, COMPLETENESS_FIELDS[kind]), checkedAt: r.checked, trust: r.trust_status })));
  const now = new Date();
  const counts = { fresh: 0, aging: 0, stale: 0, unknown: 0 };
  let oldest: Date | null = null; let newest: Date | null = null;
  for (const i of items) {
    counts[freshnessOf(i.kind, i.checkedAt, now)]++;
    if (i.checkedAt) { const d = new Date(i.checkedAt); if (!oldest || d < oldest) oldest = d; if (!newest || d > newest) newest = d; }
  }
  return {
    quality: computeQualityScore(items, now),
    freshness: { ...counts, lastCheckedAt: newest, oldestCheckedAt: oldest, policyDays: FRESHNESS_POLICY_DAYS },
    counts: { events: events.length, places: places.length, organizations: orgs.length, resources: resources.length },
  };
}
export const cityNames = (c: any) => [c.name, ...(c.aliases ?? [])].map((s: string) => s.toLowerCase());

