import { reviewPublicPreview } from '../ai/sourceReview.ts';
import { reviewedMarket, ticketmaster } from '../lib/ticketmaster.ts';
import { attribution, overpass } from "../lib/overpass.ts";
import { rateLimit, sha256 } from "../lib/security.ts";
import { liveRights, publicFeedUrl, fetchPublicCalendar } from '../lib/publicCalendar.ts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { cityLaunchSchema, correctionResolveSchema, graphEdgeInputSchema, graphSourceInputSchema, graphSourcePatchSchema, placeInputSchema, placeVerifySchema, stewardInputSchema } from '@openpride/shared';
import { z } from 'zod';
import { one, pool, q } from '../db.ts';
import { requireRole } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, uniqueSlug } from '../lib/security.ts';
import { listCapabilities } from '../lib/integrations.ts';
import { PLACE_COLS, publicPlace, resolvePublic } from '../lib/cityGraph.ts';
import { cityReadiness } from '../lib/cityReadiness.ts';
import { applyAllowedFields, holdRows, organizerSnapshot, planDigest, unplan, commitRows, fetchAgendaLx, parseAgendaLx, parseWebsite, parseCsv, parseIcs, planRows, recentBatches, rollbackResults, staleSweep, summarize, type PlannedRow } from '../lib/sourceImport.ts';
import { safeGetText } from '../lib/safeFetch.ts';
import { config } from '../config.ts';
import { EventbriteError, fetchEventbriteOrg, parseEventbrite } from '../lib/eventbrite.ts';
import { GoogleCalendarError, calendarIdFrom, fetchGoogleCalendar, gcalRouteFetcher, gcalTestTokenSource, googleAccessToken, parseGoogleCalendar } from '../lib/googleCalendar.ts';
import { tx } from '../db.ts';
import { ILGA_PROGRAMME_URL, fetchIlgaProgramme, parseIlgaProgramme } from '../lib/ilgaProgramme.ts';
import { EVENT_CATEGORIES } from '@openpride/shared';

/**
 * City Graph administration. Consequential decisions (verification, launch status, correction
 * outcomes) are made by a signed-in human admin/moderator and audited. AI-operated or demo
 * accounts can never verify.
 */
function requireHumanAdmin(req: FastifyRequest, reply: FastifyReply, role: 'admin' | 'moderator' = 'admin') {
  const a = requireRole(req, reply, role); if (!a) return null;
  if (a.account_type !== 'real' && a.account_type !== 'internal') { reply.code(403).send({ error: 'human_reviewer_required' }); return null; }
  return a;
}

const page = (qs: any) => ({ limit: Math.min(Number(qs.limit) || 50, 200), offset: Math.max(Number(qs.offset) || 0, 0) });

export function adminGraphRoutes(app: FastifyInstance) {
  // Preview by default. A commit re-fetches and pins the exact source version and candidate list.
  app.post('/api/v1/admin/sources/:id/places', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any;
    const input = z.object({ digest: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict().safeParse(req.body);
    if (!isUuid(id) || !input.success) return reply.code(400).send({ error: 'invalid' });
    const src = await one(`SELECT s.updated_at::text AS version, s.city_id, c.slug, s.allowed_fields
      FROM graph_sources s JOIN cities c ON s.city_id=c.id WHERE s.id=$1 AND s.kind='osm' AND s.enabled
      AND s.terms_reviewed_at IS NOT NULL AND s.rights_until IS NULL AND s.withdrawn_at IS NULL
      AND s.canonical_url='https://overpass-api.de/api/interpreter'`, [id]);
    if (!src || (src.allowed_fields.length && !['name','kind','lat','lng','canonical_url','source_id'].every(k => src.allowed_fields.includes(k))))
      return reply.code(409).send({ error: 'reviewed_feed_required' });
    if (!(await rateLimit('overpass:' + src.slug, 6, 600))) return reply.code(429).send({ error: 'rate_limited' });
    let rows;
    try { rows = await overpass(src.slug); }
    catch {
      await pool.query("UPDATE graph_sources SET health='failing', last_error='overpass_unavailable' WHERE id=$1 AND updated_at::text=$2", [id,src.version]);
      return reply.code(502).send({ error: 'fetch_failed' });
    }
    if (!rows) return reply.code(422).send({ error: 'unsupported_city' });
    const digest = sha256(JSON.stringify([id,src.version,rows]));
    if (!input.data.digest) return { rows, digest, attribution, license: 'ODbL 1.0' };
    if (input.data.digest !== digest) return reply.code(409).send({ error: 'preview_changed' });
    const created = await tx(async cx => {
      if (!await one(`SELECT id FROM graph_sources WHERE id=$1 AND updated_at::text=$2 AND enabled
        AND terms_reviewed_at IS NOT NULL AND withdrawn_at IS NULL FOR UPDATE`, [id,src.version], cx)) return null;
      let count = 0;
      for (const row of rows) {
        const result = await cx.query(`INSERT INTO places(slug,name,kind,city_id,lat,lng,source_provider,source_id,
          canonical_url,source_attribution,data_license,last_checked_at,created_by)
          SELECT $1,$2,$3,$4,$5,$6,'osm',$7,$8,$9,'ODbL 1.0',now(),$10
          WHERE NOT EXISTS (SELECT 1 FROM places WHERE canonical_url=$8 OR (source_provider='osm' AND source_id=$7))
          ON CONFLICT DO NOTHING`, ['osm-' + row.key.replace('/','-'),row.name,row.kind,src.city_id,row.lat,row.lng,row.key,row.url,attribution,a.id]);
        count += result.rowCount ?? 0;
      }
      await cx.query("UPDATE graph_sources SET health='ok', last_error=NULL, last_success_at=now() WHERE id=$1", [id]);
      return count;
    });
    if (created === null) return reply.code(409).send({ error: 'preview_changed' });
    await audit(a.id, 'places.imported', { kind: 'graph_source', id }, { created, digest }, 'admin');
    return { created, status: 'draft', attribution };
  });

  /* Corrections queue */
  app.get('/api/v1/admin/corrections', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const qs = req.query as any; const { limit, offset } = page(qs);
    const status = ['open', 'accepted', 'rejected', 'duplicate'].includes(qs.status) ? qs.status : 'open';
    const rows = await q(`SELECT c.id, c.entity_kind, c.entity_id, c.kind, c.body, c.duplicate_of, c.status, c.resolution, c.reviewed_at, c.created_at, c.organizer_note, c.organizer_noted_at,
        (c.reporter_id IS NOT NULL) AS has_reporter FROM corrections c WHERE c.status = $1 ORDER BY c.created_at LIMIT $2 OFFSET $3`, [status, limit, offset]);
    const corrections = [];
    for (const r of rows) corrections.push({ ...r, entity: await one(entitySummarySql(r.entity_kind), [r.entity_id]) });
    return { corrections };
  });

  app.post('/api/v1/admin/corrections/:id/resolve', async (req, reply) => {
    const a = requireHumanAdmin(req, reply, 'moderator'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = correctionResolveSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one(`UPDATE corrections SET status = $2, resolution = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1 AND status = 'open'
      RETURNING id, entity_kind, entity_id, status`, [id, p.data.status, p.data.resolution, a.id]);
    if (!r) return reply.code(409).send({ error: 'not_open' });
    // An accepted stale report marks the record for re-check; content edits stay a separate, explicit admin action.
    if (p.data.status === 'accepted' && r.entity_kind === 'place') await pool.query(`UPDATE places SET next_review_at = now(), updated_at = now() WHERE id = $1`, [r.entity_id]);
    if (p.data.status === 'accepted' && r.entity_kind === 'organization') await pool.query(`UPDATE organizations SET next_review_at = now() WHERE id = $1`, [r.entity_id]);
    await audit(a.id, 'correction.resolved', { kind: 'correction', id }, { status: p.data.status, entity: `${r.entity_kind}:${r.entity_id}` }, 'admin');
    return { correction: r };
  });

  /* Places */
  app.get('/api/v1/admin/places', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const qs = req.query as any; const { limit, offset } = page(qs);
    const params: unknown[] = [limit, offset]; const w = ['true'];
    if (['draft', 'active', 'closed', 'hidden'].includes(qs.status)) { params.push(qs.status); w.push(`p.status = $${params.length}`); }
    const rows = await q(`SELECT ${PLACE_COLS}, p.owner_consent_at, p.consent_status, c.slug AS city_slug, (p.verified_by IS NOT NULL) AS human_verified
      FROM places p LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id JOIN cities c ON c.id = p.city_id WHERE ${w.join(' AND ')}
      ORDER BY p.updated_at DESC LIMIT $1 OFFSET $2`, params);
    return { places: rows.map(publicPlace) };
  });

  app.post('/api/v1/admin/places', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const p = placeInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const d = p.data;
    if (d.queerOwned && !d.ownerConsentAt) return reply.code(400).send({ error: 'owner_consent_required' });
    const city = await one<{ id: string }>('SELECT id FROM cities WHERE slug = $1', [d.citySlug]);
    if (!city) return reply.code(400).send({ error: 'unknown_city' });
    const hood = d.neighborhoodSlug ? await one<{ id: string }>('SELECT id FROM neighborhoods WHERE city_id = $1 AND slug = $2', [city.id, d.neighborhoodSlug]) : null;
    // New places start as drafts with no trust claim; a separate human verification publishes them.
    const row = await one<{ id: string; slug: string; status: string }>(`INSERT INTO places(slug, name, kind, description, city_id, neighborhood_id, org_id, address, lat, lng, website, languages,
        accessibility, queer_owned, owner_consent_at, consent_status, source_provider, source_id, canonical_url, source_attribution, data_license, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING id, slug, status`,
      [uniqueSlug(d.name), d.name, d.kind, d.description, city.id, hood?.id ?? null, d.orgId ?? null, d.address ?? null, d.lat ?? null, d.lng ?? null, d.website ?? null,
       d.languages, JSON.stringify(d.accessibility), d.queerOwned, d.ownerConsentAt ?? null, d.queerOwned ? 'granted' : 'not_required',
       d.sourceProvider, d.sourceId ?? null, d.canonicalUrl ?? null, d.sourceAttribution ?? null, d.dataLicense ?? null, a.id]);
    await audit(a.id, 'place.created', { kind: 'place', id: row!.id }, {}, 'admin');
    return reply.code(201).send(row);
  });

  app.patch('/api/v1/admin/places/:id', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { status: _s, ...fields } = body;
    const p = placeInputSchema.partial().safeParse(fields);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    // Only fields actually sent are changed (schema defaults must never overwrite stored values).
    const d = Object.fromEntries(Object.entries(p.data).filter(([k]) => Object.hasOwn(fields, k))) as Partial<typeof p.data>;
    const status = ['draft', 'closed', 'hidden'].includes(String(body.status)) ? String(body.status) : null; // 'active' only via verify
    if (d.queerOwned && !d.ownerConsentAt && !(await one('SELECT 1 FROM places WHERE id = $1 AND owner_consent_at IS NOT NULL', [id]))) return reply.code(400).send({ error: 'owner_consent_required' });
    const r = await one(`UPDATE places SET name = coalesce($2, name), kind = coalesce($3, kind), description = coalesce($4, description), address = coalesce($5, address),
        lat = coalesce($6, lat), lng = coalesce($7, lng), website = coalesce($8, website), accessibility = coalesce($9::jsonb, accessibility),
        queer_owned = coalesce($10, queer_owned), owner_consent_at = coalesce($11, owner_consent_at), canonical_url = coalesce($12, canonical_url),
        source_attribution = coalesce($13, source_attribution), data_license = coalesce($14, data_license), status = coalesce($15, status), updated_at = now()
      WHERE id = $1 RETURNING id, slug, status`, [id, d.name ?? null, d.kind ?? null, d.description ?? null, d.address ?? null, d.lat ?? null, d.lng ?? null, d.website ?? null,
        d.accessibility ? JSON.stringify(d.accessibility) : null, d.queerOwned ?? null, d.ownerConsentAt ?? null, d.canonicalUrl ?? null, d.sourceAttribution ?? null, d.dataLicense ?? null, status]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'place.updated', { kind: 'place', id }, { fields: Object.keys(body).slice(0, 20) }, 'admin');
    return r;
  });

  /** Human verification: records who checked what and when, sets the review date and publishes the place. */
  app.post('/api/v1/admin/places/:id/verify', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = placeVerifySchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one(`UPDATE places SET trust_status = $2, verified_by = $3, verified_at = now(), last_checked_at = now(),
        next_review_at = now() + make_interval(days => $4), status = 'active', updated_at = now()
      WHERE id = $1 AND status IN ('draft','active') RETURNING id, slug, status, trust_status, verified_at, next_review_at`, [id, p.data.trustStatus, a.id, p.data.nextReviewDays]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'place.verified', { kind: 'place', id }, { trustStatus: p.data.trustStatus, evidence: p.data.evidence.slice(0, 500), nextReviewDays: p.data.nextReviewDays }, 'admin');
    return { place: r };
  });

  /* Graph edges (public entities only) */
  app.post('/api/v1/admin/graph/edges', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const p = graphEdgeInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const d = p.data;
    if (!(await resolvePublic(d.fromKind, d.fromId)) || !(await resolvePublic(d.toKind, d.toId))) return reply.code(400).send({ error: 'entities_must_be_public' });
    const r = await one(`INSERT INTO graph_edges(from_kind, from_id, rel, to_kind, to_id, source, created_by) VALUES ($1,$2,$3,$4,$5,'admin',$6)
      ON CONFLICT (from_kind, from_id, rel, to_kind, to_id) DO UPDATE SET source = graph_edges.source RETURNING id`, [d.fromKind, d.fromId, d.rel, d.toKind, d.toId, a.id]);
    await audit(a.id, 'graph.edge_added', { kind: 'graph_edge', id: String(r.id) }, { rel: d.rel }, 'admin');
    return reply.code(201).send({ id: r.id });
  });
  app.delete('/api/v1/admin/graph/edges/:id', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const id = Number((req.params as any).id); if (!Number.isInteger(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await pool.query('DELETE FROM graph_edges WHERE id = $1', [id]);
    if (!r.rowCount) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'graph.edge_removed', { kind: 'graph_edge', id: String(id) }, {}, 'admin');
    return { ok: true };
  });

  /* Cities: launch status is a human decision with recorded evidence */
  app.get('/api/v1/admin/cities', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    return { cities: await q(`SELECT id, slug, name, country, timezone, locale, currency, lat, lng, launch_status, is_demo, updated_at FROM cities ORDER BY name`) };
  });
  app.post('/api/v1/admin/cities/:slug/launch-status', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const p = cityLaunchSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    // Opening a public hub requires the readiness gate; closing (back to development) never does.
    if (p.data.launchStatus !== 'development') {
      const c = await one<{ id: string }>('SELECT id FROM cities WHERE slug = $1', [(req.params as any).slug]);
      if (!c) return reply.code(404).send({ error: 'not_found' });
      const readiness = await cityReadiness(c.id);
      if (!readiness?.launchable) return reply.code(409).send({ error: 'readiness_gate_not_met', readiness });
    }
    const r = await one(`UPDATE cities SET launch_status = $2, updated_at = now() WHERE slug = $1 AND (is_demo = false OR $2 = 'development') RETURNING id, slug, launch_status`, [(req.params as any).slug, p.data.launchStatus]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'city.launch_status', { kind: 'city', id: r.id }, { launchStatus: p.data.launchStatus, evidence: p.data.evidence.slice(0, 500) }, 'admin');
    return { city: r };
  });

  /* City Launch Studio: readiness gate, source registry, accountable stewards */
  app.get('/api/v1/admin/cities/:slug/readiness', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const c = await one<{ id: string }>('SELECT id FROM cities WHERE slug = $1', [(req.params as any).slug]);
    if (!c) return reply.code(404).send({ error: 'not_found' });
    return { readiness: await cityReadiness(c.id) };
  });

  const SOURCE_COLS = `s.id, s.withdrawal_url, s.rights_until, s.withdrawn_at, ${liveRights} AS live_rights, s.city_id, c.slug AS city_slug, s.name, s.kind, s.owner, s.owner_org_id, s.canonical_url, s.geography, s.language, s.allowed_fields,
    s.license, s.license_url, s.terms_reviewed_at, s.refresh_policy, s.retention_days, s.attribution, s.enabled, s.disabled_reason, s.health,
    s.last_success_at, s.last_error, s.last_refresh_at, s.last_refresh,
    (SELECT max(b.committed_at) FROM import_batches b WHERE b.source_id=s.id AND b.status='committed') AS last_commit,
    s.is_demo, s.created_at, s.updated_at`;
  const cityIdFor = async (slug: string | null | undefined) => slug ? (await one<{ id: string }>('SELECT id FROM cities WHERE slug = $1', [slug]))?.id ?? false : null;

  app.get('/api/v1/admin/sources', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const city = (req.query as any).city as string | undefined;
    return { sources: await q(`SELECT ${SOURCE_COLS} FROM graph_sources s LEFT JOIN cities c ON c.id = s.city_id
      WHERE ($1::text IS NULL OR c.slug = $1 OR s.city_id IS NULL) ORDER BY s.enabled DESC, s.name LIMIT 200`, [city ?? null]) };
  });
  app.post('/api/v1/admin/sources', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const p = graphSourceInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const cityId = await cityIdFor(p.data.citySlug); if (cityId === false) return reply.code(400).send({ error: 'unknown_city' });
    const d = p.data;
    if (d.kind === 'ics' && !publicFeedUrl(d.canonicalUrl)) return reply.code(400).send({ error: 'invalid_feed' });
    const r = await one(`INSERT INTO graph_sources(city_id, name, kind, owner, canonical_url, geography, language, allowed_fields, license, license_url,
        refresh_policy, retention_days, attribution, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [cityId, d.name, d.kind, d.owner, d.canonicalUrl, d.geography, d.language, d.allowedFields, d.license, d.licenseUrl ?? null, d.refreshPolicy, d.retentionDays, d.attribution, a.id]);
    await audit(a.id, 'source.created', { kind: 'graph_source', id: r.id }, { name: d.name, kind: d.kind }, 'admin');
    return reply.code(201).send({ id: r.id });
  });
  app.patch('/api/v1/admin/sources/:id', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = graphSourcePatchSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const d = p.data;
    const current = await one<any>(`SELECT kind, canonical_url, rights_until, updated_at::text AS version FROM graph_sources WHERE id=$1`, [id]);
    if (!current) return reply.code(404).send({ error: 'not_found' });
    if (current.rights_until && Object.keys(d).some(k => !['enabled','disabledReason','refreshPolicy'].includes(k)))
      return reply.code(409).send({ error: 'immutable_proposal' });
    if ((d.canonicalUrl || d.kind || d.enabled) && (d.kind ?? current.kind) === 'ics' && !publicFeedUrl(d.canonicalUrl ?? current.canonical_url))
      return reply.code(400).send({ error: 'invalid_feed' });
    if (d.enabled === false && !d.disabledReason) return reply.code(400).send({ error: 'reason_required' });
    const cityId = d.citySlug === undefined ? undefined : await cityIdFor(d.citySlug); if (cityId === false) return reply.code(400).send({ error: 'unknown_city' });
    const map: Record<string, unknown> = {
      city_id: cityId, name: d.name, kind: d.kind, owner: d.owner, canonical_url: d.canonicalUrl, geography: d.geography, language: d.language,
      allowed_fields: d.allowedFields, license: d.license, license_url: d.licenseUrl, refresh_policy: d.refreshPolicy, retention_days: d.retentionDays,
      attribution: d.attribution, enabled: d.enabled, disabled_reason: d.enabled === true ? null : d.disabledReason,
    };
    // Changing what a source is or how it may be used invalidates the earlier terms review.
    const material = ['canonical_url', 'license', 'license_url', 'allowed_fields', 'owner', 'kind'].some((k) => map[k] !== undefined);
    const sets: string[] = []; const vals: unknown[] = [id];
    for (const [k, v] of Object.entries(map)) if (v !== undefined) { vals.push(v); sets.push(`${k} = $${vals.length}`); }
    if (material) sets.push('terms_reviewed_at = NULL, terms_reviewed_by = NULL, calendar_etag=NULL');
    if (!sets.length) return reply.code(400).send({ error: 'nothing_to_update' });
    vals.push(current.version);
    const enableGate = d.enabled ? `AND (s.rights_until IS NULL OR (s.terms_reviewed_at IS NOT NULL AND ${liveRights}))` : '';
    const r = await one(`UPDATE graph_sources s SET ${sets.join(', ')}, updated_at = now()
      WHERE id=$1 AND updated_at=$${vals.length} ${enableGate} RETURNING id, enabled, terms_reviewed_at`, vals);
    if (!r) return reply.code(409).send({ error: 'review_required' });
    // The kill switch takes effect at once: unlist (or relist) that source's upcoming events now, not at the next sweep.
    if (d.enabled !== undefined) await staleSweep();
    await audit(a.id, d.enabled === false ? 'source.disabled' : d.enabled === true ? 'source.enabled' : 'source.updated', { kind: 'graph_source', id }, { fields: Object.keys(map).filter((k) => map[k] !== undefined), reason: d.disabledReason ?? null }, 'admin');
    return { source: r };
  });
  app.post('/api/v1/admin/sources/:id/terms-review', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ evidence: z.string().trim().min(3).max(1000) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one(`UPDATE graph_sources s SET terms_reviewed_at = now(), terms_reviewed_by = $2, updated_at = now()
      WHERE id = $1 AND license <> '' AND ${liveRights} AND (s.rights_until IS NULL OR (s.created_by IS DISTINCT FROM $2
        AND NOT EXISTS (SELECT 1 FROM org_members m WHERE m.org_id=s.owner_org_id AND m.user_id=$2))) RETURNING id, terms_reviewed_at`, [id, a.id]);
    if (!r) return reply.code(409).send({ error: 'license_required' });
    await audit(a.id, 'source.terms_reviewed', { kind: 'graph_source', id }, { evidence: p.data.evidence.slice(0, 500) }, 'admin');
    return { source: r };
  });

  app.post('/api/v1/admin/sources/:id/replay', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await one(`UPDATE graph_sources s SET updated_at=now(),
      last_refresh=(last_refresh - 'dead' - 'paused' - 'attempt' - 'leaseUntil') || jsonb_build_object('retryAt',now())
      WHERE id=$1 AND enabled AND NOT is_demo AND terms_reviewed_at IS NOT NULL AND ${liveRights}
      AND refresh_policy <> 'manual' AND last_refresh ?| array['dead','paused']
      AND coalesce((last_refresh->>'leaseUntil')::timestamptz,'-infinity') <= now() RETURNING id`, [id]);
    if (!r) return reply.code(409).send({ error: 'replay_unavailable' });
    await audit(a.id, 'source.refresh_replayed', { kind: 'graph_source', id }, {}, 'admin');
    return { queued: true };
  });

  /* Source imports: preview → human commit → rollback */
  const importSchema = z.object({
    inputKind: z.enum(['ticketmaster', 'jsonld', 'ics', 'csv', 'agendalx', 'ilga', 'eventbrite', 'google_calendar']),
    /** google_calendar: ignore the stored cursor and read the whole window again. */
    fullResync: z.boolean().optional(),
    text: z.string().max(900_000).optional(),
    fetch: z.boolean().optional(),
    defaultCategory: z.enum(EVENT_CATEGORIES).default('community'),
    mapping: z.record(z.string(), z.number().int().min(0).max(100)).optional(),
  });
  app.post('/api/v1/admin/sources/:id/imports', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = importSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const src = await one<any>(`SELECT s.*, ${liveRights} AS live_rights, c.country AS city_country, c.name AS city_name, c.timezone AS city_tz FROM graph_sources s LEFT JOIN cities c ON c.id = s.city_id WHERE s.id = $1`, [id]);
    if (!src) return reply.code(404).send({ error: 'not_found' });
    if (!src.city_id) return reply.code(422).send({ error: 'city_required' });
    if (p.data.inputKind === 'jsonld' && (!src.terms_reviewed_at || !p.data.fetch || p.data.text))
      return reply.code(409).send({ error: 'reviewed_feed_required' });
    if (src.rights_until && (!src.live_rights || !src.terms_reviewed_at || !p.data.fetch || p.data.text || p.data.inputKind !== (src.kind === 'partner_feed' ? 'jsonld' : 'ics')))
      return reply.code(409).send({ error: 'reviewed_feed_required' });
    if (!src.enabled) return reply.code(409).send({ error: 'source_disabled' });
    if (src.allowed_fields.length && !(src.allowed_fields.includes('title') && src.allowed_fields.includes('start'))) return reply.code(422).send({ error: 'fields_not_allowed' });
    if (config.pauseImports) return reply.code(503).send({ error: 'imports_paused' });
    if (config.pauseExpansion && ['ics','google_calendar'].includes(p.data.inputKind))
      return reply.code(503).send({ error: 'expansion_paused' });
    let text = p.data.text ?? '';
    let agxItems: unknown = null;
    let providerRows: Pick<ReturnType<typeof parseEventbrite>, 'rows'> | null = null;
    let syncCursor: string | null = null; let gcalInfo: Record<string, unknown> | null = null;
    if (p.data.inputKind === 'google_calendar') {
      // Read-only feed of a calendar a steward explicitly selected (the source's canonical URL / calendar ID).
      const gc = config.googleCalendar; const testToken = gcalTestTokenSource();
      if (!testToken && !(gc.clientId && gc.clientSecret && gc.refreshToken)) return reply.code(422).send({ error: 'provider_not_configured' });
      const calId = calendarIdFrom(src.canonical_url);
      if (!calId) return reply.code(422).send({ error: 'calendar_unknown' });
      try {
        const bearer = testToken ? await testToken() : await googleAccessToken(gc);
        const r = await fetchGoogleCalendar(calId, bearer, gcalRouteFetcher(), { syncToken: p.data.fullResync ? null : src.sync_cursor });
        const g = parseGoogleCalendar(r.items, r.timeZone ?? src.city_tz, p.data.defaultCategory);
        // Deletions usually arrive as a bare id: they cancel exactly the event we imported under that id, nothing else.
        const known = g.cancellations.length ? (await pool.query(`SELECT source_id, title, starts_at, ends_at, timezone, venue_name, source_url FROM events WHERE graph_source_id = $1 AND source_id = ANY($2::text[])`,
          [id, g.cancellations.map((c) => c.sourceRecordId)])).rows : [];
        g.excluded.deleted_unknown = g.cancellations.length - known.length;
        for (const k of known) g.rows.push({ sourceRecordId: k.source_id, title: k.title, startsAt: new Date(k.starts_at).toISOString(), endsAt: k.ends_at ? new Date(k.ends_at).toISOString() : null,
          timezone: k.timezone, venue: k.venue_name, url: k.source_url, description: '', category: p.data.defaultCategory, isFree: null, costMin: null, cancelled: true, priceStatus: 'unknown' });
        if (!r.complete) g.rows.forEach((x) => x.warnings = [...(x.warnings ?? []), 'listing_incomplete_no_withdrawal']);
        syncCursor = r.complete ? r.nextSyncToken : null;
        gcalInfo = { mode: r.mode, resynced: r.resynced, pages: r.pages, complete: r.complete, excluded: g.excluded };
        if (!g.rows.length) return reply.code(200).send({ batch: null, noChanges: true, sync: gcalInfo });
        providerRows = { rows: g.rows };
      } catch (err) {
        const e = err instanceof GoogleCalendarError ? err : new GoogleCalendarError('unavailable');
        await pool.query(`UPDATE graph_sources SET health = 'failing', last_error = $2, updated_at = now() WHERE id = $1`, [id, e.kind === 'auth' ? 'google_calendar_auth_paused' : `google_calendar_${e.kind}`]);
        if (e.kind === 'auth') await pool.query(`UPDATE graph_sources SET sync_cursor = NULL WHERE id = $1`, [id]);
        if (e.kind === 'rate_limited') return reply.code(429).header('retry-after', String(e.retryAfterSec ?? 60)).send({ error: 'provider_rate_limited' });
        return reply.code(e.kind === 'auth' ? 409 : e.kind === 'not_found' ? 422 : 502).send({ error: e.kind === 'auth' ? 'provider_auth' : e.kind === 'not_found' ? 'calendar_unknown' : 'fetch_failed' });
      }
    } else if (p.data.inputKind === 'ticketmaster') {
      if (!src.terms_reviewed_at || !reviewedMarket(src) || !p.data.fetch || p.data.text)
        return reply.code(409).send({ error: 'reviewed_feed_required' });
      if (!config.ticketmasterKey) return reply.code(422).send({ error: 'provider_not_configured' });
      try {
        providerRows = { rows: await ticketmaster(src, p.data.defaultCategory, config.ticketmasterKey) };
      } catch (err) {
        if (err instanceof Error && err.message === 'rate')
          return reply.code(429).header('retry-after', '60').send({ error: 'provider_rate_limited' });
        await pool.query("UPDATE graph_sources SET health='failing',last_error='ticketmaster_unavailable',updated_at=now() WHERE id=$1", [id]);
        return reply.code(502).send({ error: 'fetch_failed' });
      }
      await pool.query("UPDATE graph_sources SET health='ok',last_error=NULL,updated_at=now() WHERE id=$1", [id]);
    } else if (p.data.inputKind === 'eventbrite') {
      // Read-only organization listing; never pasted (provider data comes only from the authorized API).
      if (!config.eventbrite.token) return reply.code(422).send({ error: 'provider_not_configured' });
      const orgId = String(src.canonical_url ?? '').match(/(?:\/o\/[^/?#]*-|\/organizations\/)(\d{6,20})(?:[/?#]|$)/)?.[1];
      if (!orgId) return reply.code(422).send({ error: 'organization_unknown' });
      try {
        const r = await fetchEventbriteOrg(orgId, config.eventbrite.token);
        providerRows = parseEventbrite(r.items, p.data.defaultCategory);
        if (!r.complete) providerRows.rows.forEach((x) => x.warnings = [...(x.warnings ?? []), 'listing_incomplete_no_withdrawal']);
      } catch (err) {
        const e = err instanceof EventbriteError ? err : new EventbriteError('unavailable');
        await pool.query(`UPDATE graph_sources SET health = 'failing', last_error = $2, updated_at = now() WHERE id = $1`, [id, e.kind === 'auth' ? 'eventbrite_auth_paused' : `eventbrite_${e.kind}`]);
        if (e.kind === 'rate_limited') return reply.code(429).header('retry-after', String(e.retryAfterSec ?? 60)).send({ error: 'provider_rate_limited' });
        return reply.code(e.kind === 'auth' ? 409 : 502).send({ error: e.kind === 'auth' ? 'provider_auth' : 'fetch_failed' });
      }
    } else if (p.data.inputKind === 'ilga') {
      // Always read from the site itself, so the dates under review are the ones it publishes now.
      const r = src.canonical_url === ILGA_PROGRAMME_URL && !p.data.text ? await fetchIlgaProgramme() : null;
      if (!r) return reply.code(422).send({ error: 'invalid_feed' });
      if (!r.ok) {
        await pool.query(`UPDATE graph_sources SET health = 'failing', last_error = $2, updated_at = now() WHERE id = $1`, [id, r.error]);
        return reply.code(502).send({ error: r.pages ? 'agenda_incomplete' : 'fetch_failed', status: null });
      }
      providerRows = { rows: parseIlgaProgramme(r.items, src.city_tz, p.data.defaultCategory) };
    } else if (p.data.inputKind === 'agendalx') {
      if (p.data.fetch) {
        const r = await fetchAgendaLx(src.canonical_url);
        if (!r.ok) {
          await pool.query(`UPDATE graph_sources SET health = 'failing', last_error = $2, updated_at = now() WHERE id = $1`, [id, r.error]);
          return reply.code(502).send({ error: r.pages ? 'agenda_incomplete' : 'fetch_failed', status: null });
        }
        agxItems = r.items;
      } else {
        try { agxItems = JSON.parse(text); } catch { return reply.code(422).send({ error: 'invalid_json' }); }
      }
    } else if (p.data.fetch) {
      const res = p.data.inputKind === 'ics' ? await fetchPublicCalendar(src.canonical_url) : await safeGetText(src.canonical_url, { maxBytes: 1_000_000, timeoutMs: 10_000, accept: p.data.inputKind === 'jsonld' ? 'text/html' : 'text/csv,text/plain,*/*;q=0.1' });
      if (!res || res.status !== 200) {
        await pool.query(`UPDATE graph_sources SET health = 'failing', last_error = $2, updated_at = now() WHERE id = $1`, [id, res ? `HTTP ${res.status}` : 'fetch_failed']);
        return reply.code(502).send({ error: 'fetch_failed', status: res?.status ?? null });
      }
      text = res.body;
    }
    if (agxItems == null && !providerRows && !text.trim()) return reply.code(400).send({ error: 'empty_input' });
    const parsed0 = p.data.inputKind === 'jsonld'
      ? { rows: parseWebsite(text, src.canonical_url, src.city_name, src.city_tz, p.data.defaultCategory), mapping: {} }
      : providerRows ? { rows: providerRows.rows, mapping: {} } : agxItems != null ? { rows: parseAgendaLx(agxItems, src.city_tz, p.data.defaultCategory), mapping: {} } : p.data.inputKind === 'ics' ? { rows: parseIcs(text, src.city_tz, p.data.defaultCategory), mapping: {} } : parseCsv(text, src.city_tz, p.data.defaultCategory, p.data.mapping);
    const parsed = { ...parsed0, rows: holdRows(parsed0.rows) };
    if (!parsed.rows.length) return reply.code(422).send({ error: 'no_records', mapping: parsed.mapping });
    const planned = await planRows(parsed.rows.map((r) => applyAllowedFields(r, src.allowed_fields)), id, src.city_id);
    if (p.data.inputKind === 'jsonld') await reviewPublicPreview(planned, a.id);
    const summary = { ...summarize(planned), total: parsed.rows.length, truncated: parsed.rows.length > planned.length };
    if (gcalInfo) Object.assign(summary, { sync: gcalInfo });
    const b = await one(`INSERT INTO import_batches(source_id, city_id, input_kind, rows, summary, created_by, sync_cursor) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, created_at`,
      [id, src.city_id, p.data.inputKind, JSON.stringify(planned), JSON.stringify(summary), a.id, syncCursor]);
    await audit(a.id, 'import.previewed', { kind: 'graph_source', id }, { batchId: b.id, summary }, 'admin');
    return reply.code(201).send({ batch: { id: b.id, status: 'preview', summary, mapping: parsed.mapping, rows: planned }, termsReviewed: !!src.terms_reviewed_at });
  });
  app.get('/api/v1/admin/sources/:id/imports', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    return { batches: await recentBatches(id) };
  });
  app.post('/api/v1/admin/imports/:id/reject', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const input = z.object({ reason: z.enum(['age', 'safety', 'priceTime', 'rights', 'duplicate']) }).strict().safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: 'invalid' });
    // Competes with commit on the same preview row. Never retain reviewer free text.
    const batch = await one<{ source_id: string }>(`UPDATE import_batches SET status='expired',
      summary=summary || jsonb_build_object('rejection', $2::text)
      WHERE id=$1 AND status='preview' RETURNING source_id`, [id, input.data.reason]);
    if (!batch) return reply.code(409).send({ error: 'not_preview' });
    await audit(a.id, 'import.rejected', { kind: 'graph_source', id: batch.source_id }, { batchId: id, reason: input.data.reason }, 'admin');
    return { rejected: true };
  });
  app.post('/api/v1/admin/imports/:id/commit', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const review = z.object({ reason: z.string().trim().min(8).max(500) }).strict().safeParse(req.body);
    if (!review.success) return reply.code(400).send({ error: 'approval_reason_required' });
    const approvalReason = review.data.reason;
    const out = await tx(async (cx) => {
      const b = (await cx.query(`SELECT b.*, (b.created_at < now() - interval '1 hour') AS stale FROM import_batches b WHERE b.id = $1 FOR UPDATE`, [id])).rows[0];
      if (!b) return { code: 404, error: 'not_found' };
      if (config.pauseImports) return { code: 503, error: 'imports_paused' };
      if (config.pauseExpansion && ['ics','google_calendar'].includes(b.input_kind)) return { code: 503, error: 'expansion_paused' };
      if (b.status !== 'preview') return { code: 409, error: 'not_preview' };
      if (b.stale) { await cx.query(`UPDATE import_batches SET status = 'expired' WHERE id = $1`, [id]); return { code: 409, error: 'preview_expired' }; }
      const src = (await cx.query(`SELECT * FROM graph_sources s WHERE id = $1 AND ${liveRights} FOR UPDATE`, [b.source_id])).rows[0];
      if (!src?.enabled) return { code: 409, error: 'source_disabled' };
      if (!src.terms_reviewed_at || !src.license) return { code: 409, error: 'terms_not_reviewed' };
      const city = (await cx.query('SELECT id, name, country, currency FROM cities WHERE id = $1', [b.city_id])).rows[0];
      // Revalidate at commit (§2 P0.4): the source row is locked, so re-planning sees every earlier commit. If the
      // outcome differs from what the reviewer saw (an intervening edit, refresh or retry), refuse with a fresh preview.
      const fresh = await planRows(unplan(b.rows as PlannedRow[]), src.id, b.city_id);
      if (planDigest(fresh) !== planDigest(b.rows as PlannedRow[])) {
        await cx.query(`UPDATE import_batches SET status = 'expired' WHERE id = $1`, [id]);
        const nb = (await cx.query(`INSERT INTO import_batches(source_id, city_id, input_kind, rows, summary, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
          [src.id, b.city_id, b.input_kind, JSON.stringify(fresh), JSON.stringify({ ...summarize(fresh), total: fresh.length, truncated: false, refreshedFrom: id }), a.id])).rows[0];
        return { code: 409, error: 'stale_preview', refreshed: { id: nb.id, summary: summarize(fresh) } };
      }
      if (src.rights_until) {
        const current = organizerSnapshot(fresh);
        if (current.drafts.length && (!src.last_refresh?.ok || src.last_refresh.decision !== 'approved' ||
          src.last_refresh.fingerprint !== current.fingerprint || organizerSnapshot(b.rows).fingerprint !== current.fingerprint))
          return { code: 409, error: 'organizer_review_required' };
      }
      const results = await commitRows(cx, { id, rows: b.rows as PlannedRow[] }, src, city);
      const counts = results.reduce((m: any, r: any) => ({ ...m, [r.action]: (m[r.action] ?? 0) + 1 }), {});
      await cx.query(`UPDATE import_batches SET status = 'committed', results = $2, summary = summary || $3::jsonb, committed_by = $4, committed_at = now() WHERE id = $1`,
        [id, JSON.stringify(results), JSON.stringify({ committed: counts, approvalReason }), a.id]);
      await cx.query(`UPDATE graph_sources SET calendar_etag=NULL, last_refresh=NULL, last_success_at = now(), health = 'ok', last_error = NULL, updated_at = now() WHERE id = $1`, [src.id]);
      // Incremental feeds: the cursor moves only with a committed, complete batch.
      if (b.input_kind === 'google_calendar' && b.sync_cursor) await cx.query(`UPDATE graph_sources SET sync_cursor = $2 WHERE id = $1`, [src.id, b.sync_cursor]);
      return { code: 200, counts, sourceId: src.id };
    });
    if (out.code !== 200) return reply.code(out.code).send({ error: out.error, ...('refreshed' in out ? { refreshed: out.refreshed } : {}) });
    await audit(a.id, 'import.committed', { kind: 'graph_source', id: out.sourceId! }, { batchId: id, counts: out.counts, approvalReason }, 'admin');
    // Read back the authoritative stored state before reporting success.
    const stored = await one<any>(`SELECT status, summary, (SELECT count(*)::int FROM events WHERE import_batch_id = $1) AS events FROM import_batches WHERE id = $1`, [id]);
    return { batch: { id, ...stored } };
  });
  app.post('/api/v1/admin/imports/:id/rollback', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const out = await tx(async (cx) => {
      const b = (await cx.query(`SELECT * FROM import_batches WHERE id = $1 FOR UPDATE`, [id])).rows[0];
      if (!b) return { code: 404, error: 'not_found' };
      if (b.status !== 'committed') return { code: 409, error: 'not_committed' };
      const counts = await rollbackResults(cx, b.results);
      await cx.query(`UPDATE import_batches SET status = 'rolled_back', summary = summary || $2::jsonb, rolled_back_by = $3, rolled_back_at = now() WHERE id = $1`,
        [id, JSON.stringify({ rolledBack: counts }), a.id]);
      return { code: 200, counts, sourceId: b.source_id };
    });
    if (out.code !== 200) return reply.code(out.code).send({ error: out.error });
    await audit(a.id, 'import.rolled_back', { kind: 'graph_source', id: out.sourceId }, { batchId: id, counts: out.counts, reason: p.data.reason }, 'admin');
    return { ok: true, counts: out.counts };
  });

  app.get('/api/v1/admin/cities/:slug/stewards', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    return { stewards: await q(`SELECT cs.id, cs.role, cs.note, cs.appointed_at, cs.revoked_at, u.display_name, u.account_type, o.name AS org_name, o.slug AS org_slug
      FROM city_stewards cs JOIN cities c ON c.id = cs.city_id JOIN users u ON u.id = cs.user_id LEFT JOIN organizations o ON o.id = cs.org_id
      WHERE c.slug = $1 ORDER BY cs.revoked_at IS NOT NULL, cs.appointed_at DESC`, [(req.params as any).slug]) };
  });
  app.post('/api/v1/admin/cities/:slug/stewards', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const p = stewardInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const c = await one<{ id: string }>('SELECT id FROM cities WHERE slug = $1', [(req.params as any).slug]); if (!c) return reply.code(404).send({ error: 'not_found' });
    const u = await one<{ id: string; account_type: string }>('SELECT id, account_type FROM users WHERE email = $1 AND suspended_at IS NULL', [p.data.email]);
    if (!u) return reply.code(404).send({ error: 'user_not_found' });
    // Accountability needs a real person: AI-operated, demo and test accounts cannot be stewards.
    if (u.account_type !== 'real') return reply.code(422).send({ error: 'real_person_required' });
    let orgId: string | null = null;
    if (p.data.orgSlug) {
      const o = await one<{ id: string }>(`SELECT o.id FROM organizations o JOIN org_members m ON m.org_id = o.id AND m.user_id = $2 WHERE o.slug = $1`, [p.data.orgSlug, u.id]);
      if (!o) return reply.code(422).send({ error: 'not_org_member' });
      orgId = o.id;
    }
    const r = await one(`INSERT INTO city_stewards(city_id, user_id, org_id, role, note, appointed_by) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (city_id, user_id, role) WHERE revoked_at IS NULL DO NOTHING RETURNING id`, [c.id, u.id, orgId, p.data.role, p.data.note, a.id]);
    if (!r) return reply.code(409).send({ error: 'already_appointed' });
    await audit(a.id, 'city.steward_appointed', { kind: 'city', id: c.id }, { stewardId: r.id, role: p.data.role }, 'admin');
    return reply.code(201).send({ id: r.id });
  });
  app.delete('/api/v1/admin/stewards/:id', async (req, reply) => {
    const a = requireHumanAdmin(req, reply); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await one(`UPDATE city_stewards SET revoked_at = now(), revoked_by = $2 WHERE id = $1 AND revoked_at IS NULL RETURNING city_id`, [id, a.id]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'city.steward_revoked', { kind: 'city', id: r.city_id }, { stewardId: id }, 'admin');
    return { ok: true };
  });

  /* Integration capability registry (with internal error details) */
  app.get('/api/v1/admin/capabilities', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    return { capabilities: await listCapabilities({ includeErrors: true }) };
  });
}

function entitySummarySql(kind: string) {
  switch (kind) {
    case 'place': return 'SELECT slug, name, status, trust_status FROM places WHERE id = $1';
    case 'event': return 'SELECT slug, title AS name, status, trust_status FROM events WHERE id = $1';
    case 'organization': return 'SELECT slug, name, verification AS status, trust_status FROM organizations WHERE id = $1';
    case 'resource': return 'SELECT slug, name, NULL AS status, trust_status FROM resources WHERE id = $1';
    default: return 'SELECT slug, name, launch_status AS status, NULL AS trust_status FROM cities WHERE id = $1';
  }
}
