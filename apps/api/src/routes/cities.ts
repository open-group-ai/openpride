import type { FastifyInstance } from 'fastify';
import { correctionInputSchema } from '@openpride/shared';
import { isProd } from '../config.ts';
import { one, q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { PUBLIC_EVENT_COLS, searchNews } from '../lib/discovery.ts';
import {
  EVENT_IN_CITY, cityEvents, cityNames, cityQuality, demoFilter, findPublicCity, listPlaces, neighbours, provenanceOf, publicPlace, PLACE_COLS, type EntityKind,
} from '../lib/cityGraph.ts';

const bool = (v: unknown) => v === 'true' || v === '1';

export function cityRoutes(app: FastifyInstance) {
  /**
   * City list. `cities` keeps the legacy event-derived shape used by existing clients;
   * `hubs` lists registered City Graph cities (production: pilot/live only, never demo).
   */
  app.get('/api/v1/cities', async (req) => {
    const realOnly = (req.query as { real?: string }).real === 'true';
    const listed = (alias: string) => (realOnly ? `${alias}.is_demo = false` : demoFilter(alias));
    const launch = isProd ? `AND c.launch_status IN ('pilot','live')` : '';
    const [cities, hubs] = await Promise.all([
      q(`SELECT city, country, count(*)::int AS events FROM events e WHERE e.status = 'published' AND e.visibility = 'public' AND e.starts_at > now() AND ${listed('e')}
         -- Online-only occurrences have no city; they are not a place to list (and older clients assume a name).
           AND e.city IS NOT NULL
         GROUP BY city, country ORDER BY events DESC LIMIT 50`),
      q(`SELECT c.id, c.slug, c.name, c.country, c.timezone, c.locale, c.currency, c.lat, c.lng, c.launch_status, c.is_demo,
           (SELECT count(*)::int FROM places p WHERE p.city_id = c.id AND p.status = 'active' AND ${listed('p')}) AS places,
           (SELECT count(*)::int FROM events e WHERE ${EVENT_IN_CITY('c.id')} AND e.status = 'published' AND e.visibility = 'public' AND e.starts_at > now() AND ${listed('e')}) AS upcoming_events
         FROM cities c WHERE ${listed('c')} ${launch} ORDER BY c.launch_status = 'live' DESC, c.name`),
    ]);
    return { cities, hubs };
  });

  /** City hub: practical answers for this week, with provenance, freshness and a data-quality score. */
  app.get('/api/v1/cities/:slug', async (req, reply) => {
    const city = await findPublicCity((req.params as any).slug);
    if (!city) return reply.code(404).send({ error: 'not_found' });
    const qs = req.query as any;
    const accessible = bool(qs.accessible);
    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 86400_000);
    const [neighborhoods, thisWeek, free, places, organizations, resources, news, stats] = await Promise.all([
      q(`SELECT id, slug, name, lat, lng FROM neighborhoods n WHERE city_id = $1 AND ${demoFilter('n')} ORDER BY name`, [city.id]),
      cityEvents(city.id, { from: now, to: weekEnd, accessible, limit: 20 }),
      cityEvents(city.id, { from: now, free: true, accessible, limit: 12 }),
      listPlaces({ cityId: city.id, accessible, limit: 24 }),
      q(`SELECT o.id, o.slug, o.name, o.kind, o.description, o.website, o.city, o.country, o.logo_url, o.queer_owned, o.verification, o.is_demo,
           o.source_provider, o.source_id, o.source_attribution, o.data_license, o.trust_status, o.verified_at, o.last_checked_at, o.next_review_at
         FROM organizations o WHERE (o.city_id = $1 OR lower(o.city) = ANY($2::text[])) AND ${demoFilter('o')} AND o.hidden_at IS NULL ORDER BY o.trust_status = 'source_verified' DESC, o.name LIMIT 24`, [city.id, cityNames(city)]),
      q(`SELECT r.id, r.slug, r.name, r.provider, r.category, r.description, r.url, r.geography, r.languages, r.eligibility, r.contact, r.source_url, r.last_verified_at, r.is_demo,
           r.source_provider, r.source_id, r.source_attribution, r.data_license, r.trust_status, r.verified_at, r.next_review_at
         FROM resources r WHERE (r.city_id = $1 OR r.geography = lower($2)) AND ${demoFilter('r')} ORDER BY r.name LIMIT 24`, [city.id, city.country]),
      searchNews({ region: city.country.toLowerCase(), limit: 6 }),
      cityQuality(city),
    ]);
    const strip = (kind: EntityKind) => (r: any) => {
      const { source_provider, source_id, source_attribution, data_license, trust_status, verified_at, last_checked_at, next_review_at, ...rest } = r;
      return { ...rest, provenance: provenanceOf(kind, r) };
    };
    return {
      city, neighborhoods, filters: { accessible },
      thisWeek, free, places, organizations: organizations.map(strip('organization')), resources: resources.map(strip('resource')), news,
      counts: stats.counts, freshness: stats.freshness, quality: stats.quality,
      notes: { accessibility: 'evidence_backed_only', openingHours: 'not_verified', safety: 'no_safety_claims' },
    };
  });

  /** Map: public event and public venue coordinates only. Never member locations. Event coordinates are coarse (≈1 km). */
  app.get('/api/v1/cities/:slug/map', async (req, reply) => {
    const city = await findPublicCity((req.params as any).slug);
    if (!city) return reply.code(404).send({ error: 'not_found' });
    const [events, places] = await Promise.all([
      q(`SELECT e.id, e.slug, e.title AS name, e.category, e.starts_at, round(e.lat::numeric, 2)::float AS lat, round(e.lng::numeric, 2)::float AS lng, e.is_demo
         FROM events e WHERE ${EVENT_IN_CITY('$1')} AND e.status = 'published' AND e.visibility = 'public' AND e.lat IS NOT NULL AND e.lng IS NOT NULL
         AND coalesce(e.ends_at, e.starts_at) >= now() - interval '6 hours' AND ${demoFilter('e')} ORDER BY e.starts_at LIMIT 300`, [city.id]),
      q(`SELECT p.id, p.slug, p.name, p.kind AS category, p.lat, p.lng, p.is_demo FROM places p
         WHERE p.city_id = $1 AND p.status = 'active' AND p.lat IS NOT NULL AND p.lng IS NOT NULL AND ${demoFilter('p')} LIMIT 500`, [city.id]),
    ]);
    return {
      city: { slug: city.slug, name: city.name, lat: city.lat, lng: city.lng },
      points: [...events.map((e) => ({ kind: 'event' as const, ...e })), ...places.map((p) => ({ kind: 'place' as const, ...p }))],
    };
  });

  app.get('/api/v1/places', async (req, reply) => {
    const qs = req.query as any;
    let cityId: string | undefined;
    if (qs.city) {
      const city = await findPublicCity(String(qs.city).slice(0, 80));
      if (!city) return { places: [] };
      cityId = city.id;
    }
    if (qs.kind && typeof qs.kind !== 'string') return reply.code(400).send({ error: 'invalid' });
    return {
      places: await listPlaces({ cityId, kind: qs.kind, neighborhood: qs.neighborhood, accessible: bool(qs.accessible), queerOwned: bool(qs.queerOwned),
        q: qs.q ? String(qs.q).slice(0, 80) : undefined, limit: qs.limit ? Number(qs.limit) || 50 : 50 }),
    };
  });

  app.get('/api/v1/places/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const row = await one(`SELECT ${PLACE_COLS}, c.slug AS city_slug, c.name AS city_name, c.timezone, c.currency FROM places p
      LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id JOIN cities c ON c.id = p.city_id
      WHERE ${isUuid(slug) ? 'p.id = $1' : 'p.slug = $1'} AND p.status = 'active' AND ${demoFilter('p')}`, [slug]);
    if (!row) return reply.code(404).send({ error: 'not_found' });
    const [graph, events] = await Promise.all([
      neighbours('place', row.id),
      q(`SELECT ${PUBLIC_EVENT_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id
         WHERE (e.place_id = $1 OR e.id IN (SELECT from_id FROM graph_edges WHERE from_kind = 'event' AND rel = 'hosted_by' AND to_kind = 'place' AND to_id = $1))
         AND e.status IN ('published','cancelled') AND e.visibility = 'public' AND e.starts_at > now() - interval '6 hours' AND ${demoFilter('e')} ORDER BY e.starts_at LIMIT 20`, [row.id]),
    ]);
    return { place: publicPlace(row), neighbours: graph, events, notes: { openingHours: 'not_verified', safety: 'no_safety_claims' } };
  });

  /** Correction, duplicate or stale-data report. Reviewed by a human moderator; never auto-applied. */
  app.post('/api/v1/corrections', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = correctionInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`correction:${u.id}`, 20, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const table = { city: 'cities', place: 'places', event: 'events', organization: 'organizations', resource: 'resources' }[p.data.entityKind];
    if (!(await one(`SELECT 1 FROM ${table} WHERE id = $1`, [p.data.entityId]))) return reply.code(404).send({ error: 'not_found' });
    const row = await one<{ id: string; status: string; created_at: string }>(`INSERT INTO corrections(entity_kind, entity_id, kind, body, duplicate_of, reporter_id)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, status, created_at`, [p.data.entityKind, p.data.entityId, p.data.kind, p.data.body, p.data.duplicateOf ?? null, u.id]);
    await audit(u.id, 'correction.filed', { kind: p.data.entityKind, id: p.data.entityId }, { correction: row!.id, type: p.data.kind });
    return reply.code(201).send(row);
  });
}
