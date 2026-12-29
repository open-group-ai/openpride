import { eventForecast } from '../lib/forecast.ts';
import { nearbyMetro } from '../lib/lisbonMetro.ts';
import { countableView, recordEventView } from '../lib/partner.ts';
import type { FastifyInstance } from 'fastify';
import { isProd } from '../config.ts';
import { one, q } from '../db.ts';
import { PUBLIC_EVENT_COLS, eventWhere, searchEvents, searchNews, searchResources, type EventFilters } from '../lib/discovery.ts';
import { listCapabilities, listIntegrations } from '../lib/integrations.ts';
import { isUuid } from '../lib/security.ts';
import { alsoListedBy } from '../lib/sourceImport.ts';
import { findPublicCity, provenanceOf } from '../lib/cityGraph.ts';
import { accessQuestionsFor } from '../lib/accessQuestions.ts';
import { practicalEnabled, practicalFor } from '../lib/practical.ts';

/** Provenance block for a public record (reads only provenance columns' source row; nothing private is returned). */
async function provenanceFor(kind: 'event' | 'organization' | 'resource', table: string, id: string) {
  const r = await one(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  return r ? provenanceOf(kind, r) : null;
}
import { icsForEvents } from '../lib/ics.ts';
import { decodeCursor, nearestEligible, seriesByPublicId, seriesDates, seriesSummary } from '../lib/series.ts';
import { deriveFormat, geoOptional, optionsFor, viewerWindow, withdrawnFor } from '../lib/attendance.ts';

const bool = (v: unknown) => v === 'true' || v === '1';
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const demoFilter = (alias: string) => (isProd ? `${alias}.is_demo = false` : 'true');

export function filtersFrom(qs: any): EventFilters {
  const bbox = typeof qs.bbox === 'string' ? qs.bbox.split(',').map(Number) : null;
  return {
    q: qs.q?.slice(0, 80) || undefined, city: qs.city?.slice(0, 80) || undefined, category: qs.category || undefined,
    from: qs.from || undefined, to: qs.to || undefined, free: bool(qs.free), maxCost: qs.maxCost ? Number(qs.maxCost) : undefined,
    accessible: bool(qs.accessible), alcoholFree: bool(qs.alcoholFree), family: bool(qs.family), age: qs.age || undefined,
    startAfter: HHMM.test(qs.startAfter ?? '') ? qs.startAfter : undefined, startBefore: HHMM.test(qs.startBefore ?? '') ? qs.startBefore : undefined,
    language: qs.language || undefined, bbox: bbox && bbox.length === 4 && bbox.every(Number.isFinite) ? (bbox as any) : undefined,
    limit: qs.limit ? Number(qs.limit) : undefined, offset: qs.offset ? Number(qs.offset) : undefined,
    attend: ['online', 'in_person', 'hybrid'].includes(qs.attend) ? qs.attend : undefined,
    alsoOnline: qs.alsoOnline === 'true' || undefined,
    ...viewerBasis(qs),
  };
}
/**
 * Opt-in viewer-zone time basis (`basis=viewer&tz=Asia/Bangkok&fromDate=2027-03-29[&toDate=...]`). Old clients keep the
 * event-local default. Invalid input falls back to the default basis instead of guessing; the zone is never logged.
 */
function viewerBasis(qs: any): Partial<EventFilters> {
  if (qs.basis !== 'viewer') return {};
  // Zone only (no dates): start-time windows are read in the viewer's zone; date bounds stay as given (instants).
  if (!qs.fromDate && viewerWindow(qs.tz, '2000-01-01', null)) return { viewerTz: qs.tz };
  const w = viewerWindow(qs.tz, qs.fromDate, qs.toDate);
  if (!w) return {};
  return { from: w.from, toExclusive: w.toExclusive, to: undefined, viewerTz: qs.tz };
}

/** Viewer-aware profile projection honouring each field's visibility setting. */
export function projectProfile(u: any, viewer: { id: string } | null, isSelf: boolean) {
  const vis = u.visibility ?? {};
  const can = (field: string) => isSelf || vis[field] === 'public' || (vis[field] === 'members' && !!viewer);
  return {
    id: u.id, display_name: u.display_name, avatar_url: u.avatar_url, account_type: u.account_type,
    chosen_name: can('chosen_name') ? u.chosen_name : null, pronouns: can('pronouns') ? u.pronouns : null,
    bio: can('bio') ? u.bio : null, interests: can('interests') ? u.interests : [], languages: can('languages') ? u.languages : [],
    city: can('city') ? u.city : null,
  };
}

export function publicRoutes(app: FastifyInstance) {
  app.get('/api/v1/events', async (req) => {
    const dates = (req.query as { dates?: string }).dates;
    const f: EventFilters = { ...filtersFrom(req.query), realOnly: (req.query as { real?: string }).real === 'true', includeCancelled: (req.query as { cancelled?: string }).cancelled === 'true', dateSelection: dates === 'first' || dates === 'all' ? dates : undefined, geoOptional: geoOptional(req.headers) };
    return { events: await searchEvents(f), time_basis: f.viewerTz ? 'viewer' : 'event_local' };
  });

  /**
   * §3.1 Empty-search recovery. For a search that found nothing, preview what each single, opt-in change would find.
   * Only one condition changes per option; city, price, safety and accessibility criteria are never relaxed, and online
   * sessions are offered as an addition kept distinct from local results. Read-only: nothing is stored or logged.
   */
  app.get('/api/v1/events/recovery', async (req) => {
    const qs = req.query as any;
    const base: EventFilters = { ...filtersFrom(qs), realOnly: qs.real === 'true', dateSelection: qs.dates === 'first' || qs.dates === 'all' ? qs.dates : undefined, geoOptional: geoOptional(req.headers), limit: undefined, offset: undefined, bbox: undefined };
    const count = async (f: EventFilters) => { const params: unknown[] = []; return (await one<{ n: number }>(`SELECT count(${f.dateSelection === 'first' ? 'DISTINCT (e.series_id, CASE WHEN e.series_id IS NULL THEN e.id END)' : '*'})::int AS n FROM events e WHERE ${eventWhere(f, params)} AND e.status = 'published'`, params))!.n; };
    // Cancelled occurrences never count as a way out of an empty search.
    const total = await count(base);
    const candidates: { kind: string; when: boolean; patch: Record<string, string | null>; f: EventFilters }[] = [
      { kind: 'dates', when: !!(base.from || base.to || base.toExclusive), patch: { from: null, to: null }, f: { ...base, from: undefined, to: undefined, toExclusive: undefined } },
      { kind: 'online', when: !!base.city && !base.alsoOnline && !base.attend, patch: { alsoOnline: 'true' }, f: { ...base, alsoOnline: true } },
      { kind: 'time', when: !!(base.startAfter || base.startBefore), patch: { startAfter: null, startBefore: null }, f: { ...base, startAfter: undefined, startBefore: undefined } },
      { kind: 'category', when: !!base.category, patch: { category: null }, f: { ...base, category: undefined } },
      { kind: 'keyword', when: !!base.q, patch: { q: null }, f: { ...base, q: undefined } },
      { kind: 'attend', when: base.attend === 'in_person' || base.attend === 'hybrid', patch: { attend: null }, f: { ...base, attend: undefined } },
    ];
    const options = [];
    for (const c of candidates.filter((x) => x.when)) {
      const n = await count(c.f);
      if (n > total) options.push({ kind: c.kind, count: n - total, patch: c.patch });
    }
    options.sort((a, b) => b.count - a.count);
    const kept = (['city', 'free', 'maxCost', 'accessible', 'alcoholFree', 'family', 'age', 'language'] as const).filter((k) => (base as any)[k] !== undefined && (base as any)[k] !== false);
    const city = base.city ? await findPublicCity(base.city) : null;
    const resources = city ? (await one<{ n: number }>(`SELECT count(*)::int AS n FROM resources r WHERE (r.city_id = $1 OR r.geography = lower($2)) AND ${demoFilter('r')}`, [city.id, city.country]))!.n : 0;
    return { total, options, kept, resources: city && resources > 0 ? { count: resources, city: city.slug } : null };
  });

  app.get('/api/v1/events/:ref', async (req, reply) => {
    const { ref } = req.params as { ref: string };
    const e = await one(`SELECT ${PUBLIC_EVENT_COLS}, e.description, e.org_id, e.created_by, e.address_private, e.outdoor, e.volunteer_shift_cap, (e.stale_hidden_at IS NOT NULL) AS stale_unlisted FROM events e LEFT JOIN organizations o ON o.id = e.org_id
                         WHERE ${isUuid(ref) ? 'e.id = $1' : 'e.slug = $1'} AND ${demoFilter('e')}`, [ref]);
    if (!e || (!e.city && !geoOptional(req.headers))) return reply.code(404).send({ error: 'not_found' });
    const viewer = req.user;
    const isOrganizer = !!viewer && (e.created_by === viewer.id || !!(e.org_id && await one(`SELECT 1 FROM org_members WHERE org_id = $1 AND user_id = $2`, [e.org_id, viewer.id])));
    const myRsvp = viewer ? await one<{ status: string }>(`SELECT status FROM rsvps WHERE event_id = $1 AND user_id = $2`, [e.id, viewer.id]) : null;
    // Private events: visible only to organisers and current attendees.
    if (e.visibility === 'private' && !isOrganizer && myRsvp?.status !== 'going') return reply.code(404).send({ error: 'not_found' });
    if (e.status === 'draft' && !isOrganizer) return reply.code(404).send({ error: 'not_found' });
    const canSeeAddress = isOrganizer || myRsvp?.status === 'going';
    // Measured partner analytics: aggregate daily count of real (non-bot, non-organizer) detail views.
    if (e.status === 'published' && !isOrganizer && countableView(req.headers['user-agent'], (req.headers['sec-purpose'] ?? req.headers.purpose) as string | undefined)) recordEventView(e.id).catch(() => {});
    const { address_private, created_by, ...pub } = e;
    const volunteer = await q(`SELECT r.id, r.title, r.description, r.shift_start, r.shift_end, r.slots,
        (SELECT count(*)::int FROM volunteer_signups s WHERE s.role_id = r.id) AS filled,
        EXISTS(SELECT 1 FROM volunteer_signups s WHERE s.role_id = r.id AND s.user_id = $2) AS mine
      FROM volunteer_roles r WHERE r.event_id = $1 ORDER BY r.shift_start NULLS LAST`, [e.id, viewer?.id ?? null]);
    const waitlist = await one<{ n: number }>(`SELECT count(*)::int AS n FROM rsvps WHERE event_id = $1 AND status = 'waitlist'`, [e.id]);
    const saved = viewer ? !!(await one(`SELECT 1 FROM saved_items WHERE user_id = $1 AND kind = 'event' AND ref_id = $2`, [viewer.id, e.id])) : false;
    // Series (§3): only for a public listing; a private or draft date never reveals its siblings.
    const seriesId = e.series_public_id && e.visibility === 'public' ? (await one<{ series_id: string }>('SELECT series_id FROM events WHERE id = $1', [e.id]))!.series_id : null;
    const series = seriesId ? await seriesSummary(seriesId, e.id) : null;
    const followingSeries = !!(viewer && series && await one(`SELECT 1 FROM series_follows f JOIN event_series s ON s.id = f.series_id WHERE f.user_id = $1 AND s.public_id = $2`, [viewer.id, series.public_id]));
    const options = (await optionsFor([e.id])).get(e.id) ?? [];
    const physical = !options.length || options.some(o => o.mode === 'in_person' && o.status !== 'cancelled');
    return {
      event: { ...pub,
        metro: nearbyMetro(e, physical),
        forecast: await eventForecast(e, physical),
        address_private: canSeeAddress ? address_private : null, has_private_address: !!address_private, provenance: await provenanceFor('event', 'events', e.id), also_listed_by: await alsoListedBy(e.id),
        format: deriveFormat(options, e.venue_name), attendance_options: options, withdrawn_options: (await withdrawnFor([e.id])).get(e.id) ?? [],
        practical: (await practicalEnabled()) ? (await practicalFor([e])).get(e.id) ?? null : null },
      series: series ? { ...series, ...(e.status === 'cancelled' ? { nearest_eligible: await nearestEligible(seriesId!, e.id, e.starts_at) } : {}) } : null,
      viewer: { rsvp: myRsvp?.status ?? null, isOrganizer, saved, followingSeries, access: isOrganizer ? null : await accessQuestionsFor(e.id, viewer?.id ?? null) },
      waitlist: waitlist?.n ?? 0, volunteerRoles: volunteer,
    };
  });

  /** Eligible dates of a public series, cursor-paginated. Each date links to its existing event URL. */
  app.get('/api/v1/series/:publicId/dates', async (req, reply) => {
    const { publicId } = req.params as { publicId: string };
    const s = await seriesByPublicId(publicId);
    if (!s) return reply.code(404).send({ error: 'unavailable' });
    const qs = req.query as { cursor?: string; limit?: string };
    if (qs.limit !== undefined && !/^[1-9]\d?$/.test(qs.limit)) return reply.code(400).send({ error: 'invalid_limit' });
    const cursor = qs.cursor ? decodeCursor(qs.cursor) : null;
    if (qs.cursor && !cursor) return reply.code(400).send({ error: 'invalid_cursor' });
    reply.header('cache-control', 'public, max-age=60');
    return { series: { public_id: s.public_id, title: s.title, timezone: s.timezone }, ...(await seriesDates(s.id, { cursor, limit: qs.limit ? Number(qs.limit) : undefined })) };
  });

  app.get('/api/v1/events/:id/calendar.ics', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return reply.code(404).send();
    const rows = await searchEvents({ ids: [id], limit: 1, geoOptional: true });
    if (!rows.length) return reply.code(404).send();
    // Individual exports create commitments. Existing subscribed feeds retain cancellation updates.
    if (rows[0].status === 'cancelled') return reply.code(410).send({ error: 'event_cancelled' });
    reply.header('content-type', 'text/calendar; charset=utf-8').header('content-disposition', `attachment; filename="${rows[0].slug}.ics"`);
    return icsForEvents(rows);
  });

  // GET /api/v1/cities lives in routes/cities.ts (legacy `cities` shape preserved there).

  app.get('/api/v1/organizations', async (req) => {
    const qs = req.query as any; const params: unknown[] = []; const w = [demoFilter('o'), 'o.hidden_at IS NULL'];
    if (qs.kind) { params.push(qs.kind); w.push(`o.kind = $${params.length}`); }
    if (qs.city) { params.push(qs.city); w.push(`lower(o.city) = lower($${params.length})`); }
    if (qs.q) { params.push(`%${qs.q}%`); w.push(`op_fold(o.name) LIKE op_fold($${params.length})`); }
    if (bool(qs.queerOwned)) w.push('o.queer_owned = true');
    return { organizations: await q(`SELECT o.id, o.slug, o.name, o.kind, o.description, o.website, o.city, o.country, o.logo_url, o.queer_owned, o.verification, o.is_demo,
      (SELECT count(*)::int FROM follows f WHERE f.target_kind='organization' AND f.target_id=o.id) AS followers
      FROM organizations o WHERE ${w.join(' AND ')} ORDER BY o.verification = 'verified' DESC, o.name LIMIT 100`, params) };
  });

  app.get('/api/v1/organizations/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const o = await one(`SELECT id, slug, name, kind, description, website, city, country, contact_public, logo_url, queer_owned, verification, is_demo, created_at
                         FROM organizations o WHERE slug = $1 AND ${demoFilter('o')} AND o.hidden_at IS NULL`, [slug]);
    if (!o) return reply.code(404).send({ error: 'not_found' });
    // Nested listings follow the same rules as the top-level ones: public only, never moderation-hidden, never demo in
    // production, and online-only events only for clients that declare optional geography.
    const events = await searchEvents({ orgId: o.id, geoOptional: geoOptional(req.headers), limit: 20 });
    const groups = await q(`SELECT g.id, g.slug, g.name, g.description, g.visibility FROM groups g
      WHERE g.org_id = $1 AND g.visibility = 'public' AND g.hidden_at IS NULL AND ${demoFilter('g')} ORDER BY g.name`, [o.id]);
    const viewer = req.user;
    const role = viewer ? (await one<{ role: string }>('SELECT role FROM org_members WHERE org_id = $1 AND user_id = $2', [o.id, viewer.id]))?.role ?? null : null;
    const following = viewer ? !!(await one(`SELECT 1 FROM follows WHERE user_id = $1 AND target_kind = 'organization' AND target_id = $2`, [viewer.id, o.id])) : false;
    return { organization: { ...o, provenance: await provenanceFor('organization', 'organizations', o.id) }, events, groups, viewer: { role, following } };
  });

  // Groups: private and invite-only groups never appear in public listings, search or sitemaps.
  app.get('/api/v1/groups', async (req) => {
    const qs = req.query as any; const params: unknown[] = []; const w = [`g.visibility = 'public'`, demoFilter('g'), 'g.hidden_at IS NULL'];
    if (qs.city) { params.push(qs.city); w.push(`lower(g.city) = lower($${params.length})`); }
    if (qs.q) { params.push(`%${qs.q}%`); w.push(`op_fold(g.name) LIKE op_fold($${params.length})`); }
    const mine = req.user ? await q(`SELECT g.id, g.slug, g.name, g.description, g.visibility, g.city, g.topic, m.role,
        (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'active') AS members
        FROM groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = $1 AND m.status = 'active' WHERE g.hidden_at IS NULL AND ${demoFilter('g')} ORDER BY g.name`, [req.user.id]) : [];
    return {
      groups: await q(`SELECT g.id, g.slug, g.name, g.description, g.visibility, g.city, g.topic, g.is_demo,
        (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'active') AS members
        FROM groups g WHERE ${w.join(' AND ')} ORDER BY members DESC, g.name LIMIT 100`, params),
      mine,
    };
  });

  app.get('/api/v1/resources', async (req) => {
    const qs = req.query as any;
    const rows = await searchResources({ q: qs.q, category: qs.category, geography: qs.geography });
    const full = rows.length ? await q(`SELECT * FROM resources WHERE id = ANY($1::uuid[])`, [rows.map((r) => r.id)]) : [];
    return { resources: rows.map((r) => ({ ...r, provenance: provenanceOf('resource', full.find((f) => f.id === r.id) ?? r) })) };
  });

  app.get('/api/v1/news', async (req) => {
    const qs = req.query as any;
    return { news: await searchNews({ q: qs.q, topic: qs.topic, region: qs.region, kind: qs.kind, limit: Number(qs.limit ?? 30), offset: Number(qs.offset ?? 0) }) };
  });
  app.get('/api/v1/news/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const n = await one(`SELECT n.id, n.url, n.title, n.published_at, n.language, n.region, n.topics, n.kind, n.excerpt, n.summary, n.summary_translations, n.status, n.updated_at, n.cluster_key, n.duplicate_of,
      s.name AS source_name, s.homepage AS source_homepage, s.owner AS source_owner, s.access_method FROM news_items n JOIN news_sources s ON s.id = n.source_id
      WHERE n.id = $1 AND n.status IN ('published','retracted') AND s.review_status = 'approved'`, [id]);
    if (!n) return reply.code(404).send({ error: 'not_found' });
    const corrections = await q('SELECT note, kind, created_at FROM news_corrections WHERE item_id = $1 ORDER BY created_at', [id]);
    // Alternative sources: the same syndicated story elsewhere (lead and its copies). Only published items from approved sources.
    const lead = n.duplicate_of ?? n.id;
    const alternatives = await q(`SELECT n2.id, n2.title, n2.url, s.name AS source_name, n2.published_at FROM news_items n2 JOIN news_sources s ON s.id = n2.source_id
      WHERE (n2.id = $1 OR n2.duplicate_of = $1) AND n2.id <> $2 AND n2.status = 'published' AND s.review_status = 'approved' ORDER BY n2.published_at, n2.id LIMIT 10`, [lead, id]);
    const related = n.cluster_key ? await q(`SELECT n2.id, n2.title, s.name AS source_name, n2.published_at FROM news_items n2 JOIN news_sources s ON s.id = n2.source_id
      WHERE n2.cluster_key = $1 AND n2.id <> $2 AND n2.id <> $3 AND n2.status = 'published' AND n2.duplicate_of IS NULL AND s.review_status = 'approved' LIMIT 5`, [n.cluster_key, id, lead]) : [];
    const { duplicate_of, ...pub } = n;
    // Older web/iOS/Android clients render `related` as "the same story from other sources": include the alternatives there too.
    const seen = new Set<string>();
    const merged = [...alternatives.map(({ url, ...r }: any) => r), ...related].filter((r: any) => !seen.has(r.id) && seen.add(r.id)).slice(0, 10);
    return { news: { ...pub, lead_id: duplicate_of ?? null }, corrections, related: merged, alternatives };
  });
  app.get('/api/v1/news-sources', async () => ({
    sources: await q(`SELECT id, name, owner, homepage, type, geography, language, topics, default_kind, reliability_notes, access_method, last_fetched_at,
      (last_error IS NULL) AS healthy FROM news_sources WHERE review_status = 'approved' ORDER BY name`),
  }));

  app.get('/api/v1/profiles/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const u = await one('SELECT id, display_name, chosen_name, pronouns, bio, interests, languages, city, avatar_url, visibility, account_type FROM users WHERE id = $1 AND suspended_at IS NULL', [id]);
    if (!u) return reply.code(404).send({ error: 'not_found' });
    if (req.user && (await one('SELECT 1 FROM blocks WHERE user_id = $1 AND blocked_id = $2 AND kind = $3', [id, req.user.id, 'block']))) return reply.code(404).send({ error: 'not_found' });
    return { profile: projectProfile(u, req.user, req.user?.id === id) };
  });

  app.get('/api/v1/search', async (req) => {
    const s = String((req.query as any).q ?? '').slice(0, 80);
    if (s.length < 2) return { events: [], organizations: [], groups: [], news: [], resources: [] };
    const like = `%${s}%`;
    const [events, organizations, groups, news, resources] = await Promise.all([
      searchEvents({ q: s, limit: 8, geoOptional: geoOptional(req.headers) }),
      q(`SELECT id, slug, name, kind, city, verification FROM organizations o WHERE op_fold(name) LIKE op_fold($1) AND ${demoFilter('o')} AND o.hidden_at IS NULL LIMIT 8`, [like]),
      q(`SELECT id, slug, name, city FROM groups g WHERE visibility = 'public' AND g.hidden_at IS NULL AND op_fold(name) LIKE op_fold($1) AND ${demoFilter('g')} LIMIT 8`, [like]),
      searchNews({ q: s, limit: 8 }),
      searchResources({ q: s, limit: 8 }),
    ]);
    return { events, organizations, groups, news, resources };
  });

  app.get('/api/v1/integrations', async () => ({ integrations: await listIntegrations(), capabilities: await listCapabilities() }));
}
