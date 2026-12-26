import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { one, q, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { rateLimit, isUuid, sha256 } from '../lib/security.ts';
import { SAVED_SEARCH_LIMIT, currentMatches, previewCount, publicSearch, type SavedSearchRow } from '../lib/savedSearches.ts';

const validTz = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
// .strict(): any other key (free text, identity, location, needs, notes) is rejected rather than silently dropped.
const scope = {
  city: z.string().trim().min(1).max(80).nullable().optional(),
  windowDays: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60)]).optional(),
  category: z.enum(EVENT_CATEGORIES as unknown as [string, ...string[]]).nullable().optional(),
  attend: z.enum(['online', 'in_person', 'hybrid']).nullable().optional(),
  free: z.boolean().optional(),
  maxCost: z.number().min(0).max(10000).nullable().optional(),
  /** Real listings only. The choice on Discover is saved, so matches never add demo listings to it. */
  real: z.boolean().optional(),
};
const createSchema = z.object({
  ...scope,
  expiresInDays: z.number().int().min(1).max(180).optional(),
  alerts: z.enum(['in_app', 'none']).optional(),
  locale: z.enum(['en', 'pt-PT', 'es']).optional(),
  timezone: z.string().max(64).refine(validTz).optional(),
}).strict();
const patchSchema = z.object({ ...scope, revision: z.number().int().positive().optional(), expiresInDays: z.number().int().min(1).max(180).optional(), alerts: z.enum(['in_app', 'none']).optional(), paused: z.boolean().optional() }).strict();

const shapeError = (city: string | null | undefined, attend: string | null | undefined, free: boolean | undefined, maxCost: number | null | undefined) =>
  !city && attend !== 'online' ? 'city_required' : free && maxCost != null ? 'free_or_budget' : null;

export function savedSearchRoutes(app: FastifyInstance) {
  app.get('/api/v1/me/saved-searches', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const rows = await q<SavedSearchRow>('SELECT * FROM saved_searches WHERE user_id = $1 ORDER BY created_at DESC', [u.id]);
    reply.header('cache-control', 'no-store');
    return { searches: await Promise.all(rows.map(async (s) => ({ ...publicSearch(s), matches: await previewCount(s) }))) };
  });

  app.get('/api/v1/me/saved-searches/:id/matches', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const query = z.object({
      offset: z.coerce.number().int().min(0).max(100000).default(0),
      revision: z.coerce.number().int().positive().optional(),
    }).strict().safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: 'invalid' });
    const result = await currentMatches(u.id, id, query.data.offset, query.data.revision);
    if ('error' in result) return reply.code(result.error === 'expired' ? 410 : result.error === 'search_changed' ? 409 : 404).send(result);
    return result;
  });

  app.post('/api/v1/me/saved-searches', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = createSchema.safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const d = p.data;
    const bad = shapeError(d.city, d.attend, d.free, d.maxCost);
    if (bad) return reply.code(400).send({ error: bad });
    if (!(await rateLimit(`saved-search:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const key = req.headers['idempotency-key'];
    if (key !== undefined && (typeof key !== 'string' || !isUuid(key))) return reply.code(400).send({ error: 'invalid' });
    const result = await tx(async c => {
      // Serialize the per-account limit and the receipt. Keep only an opaque ID and payload digest in the retry cache.
      await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [u.id]);
      const digest = sha256(JSON.stringify(d));
      if (key) {
        const previous = await one('SELECT response FROM idempotency_keys WHERE user_id = $1 AND key = $2', [u.id, `watch:${key}`], c);
        if (previous) {
          if (previous.response.digest !== digest) return { error: 'invalid' };
          const search = await one<SavedSearchRow>('SELECT * FROM saved_searches WHERE user_id = $1 AND id = $2', [u.id, previous.response.id], c);
          // A delayed retry can never restore revoked consent.
          return search ? { search, replayed: true } : { error: 'not_found' };
        }
      }
      // Asking again for a search that is already active keeps that one, with the later end date, instead of alerting twice.
      const values = [u.id, d.attend === 'online' ? null : d.city ?? null, d.windowDays ?? 30, d.category ?? null, d.attend ?? null, !!d.free, d.maxCost ?? null, !!d.real, d.alerts ?? 'in_app', d.expiresInDays ?? 90];
      const same = await one<SavedSearchRow>(`UPDATE saved_searches SET expires_at = greatest(expires_at, now() + make_interval(days => $10)), updated_at = now()
        WHERE id = (SELECT id FROM saved_searches WHERE user_id = $1 AND lower(city) IS NOT DISTINCT FROM lower($2::text) AND window_days = $3 AND category IS NOT DISTINCT FROM $4::text
          AND attend IS NOT DISTINCT FROM $5::text AND free = $6 AND max_cost IS NOT DISTINCT FROM $7::numeric(10,2) AND real_only = $8 AND alerts = $9
          AND paused_at IS NULL AND expires_at > now() ORDER BY created_at LIMIT 1) RETURNING *`, values, c);
      if (same) {
        if (key) await c.query('INSERT INTO idempotency_keys(user_id, key, response) VALUES ($1,$2,$3)', [u.id, `watch:${key}`, { id: same.id, digest }]);
        return { search: same, replayed: true };
      }
      const n = (await one('SELECT count(*)::int AS n FROM saved_searches WHERE user_id = $1', [u.id], c))!.n;
      if (n >= SAVED_SEARCH_LIMIT) return { error: 'saved_search_limit' };
      const search = (await one<SavedSearchRow>(`INSERT INTO saved_searches(user_id, city, window_days, category, attend, free, max_cost, real_only, alerts, expires_at, locale, timezone)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now() + make_interval(days => $10), $11,$12) RETURNING *`,
        [...values, d.locale ?? 'en', d.timezone ?? 'Europe/Lisbon'], c))!;
      if (key) await c.query('INSERT INTO idempotency_keys(user_id, key, response) VALUES ($1,$2,$3)', [u.id, `watch:${key}`, { id: search.id, digest }]);
      return { search, replayed: false };
    });
    reply.header('cache-control', 'no-store');
    if (!result.search) return reply.code(result.error === 'not_found' ? 410 : 409).send({ error: result.error,
      ...(result.error === 'saved_search_limit' ? { limit: SAVED_SEARCH_LIMIT } : {}) });
    return reply.code(result.replayed ? 200 : 201).send({ search: { ...publicSearch(result.search), matches: await previewCount(result.search) } });
  });

  app.patch('/api/v1/me/saved-searches/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const id = (req.params as any).id;
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = patchSchema.safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const result = await tx(async c => {
      const cur = await one<SavedSearchRow>('SELECT * FROM saved_searches WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, u.id], c);
      if (!cur) return { error: 'not_found' };
      const d = p.data;
      if (d.revision !== undefined && d.revision !== cur.revision) return { error: 'search_changed' };
      const has = (k: keyof typeof d) => Object.prototype.hasOwnProperty.call(d, k);
      const next = {
        city: has('city') ? d.city ?? null : cur.city, window_days: d.windowDays ?? cur.window_days, category: has('category') ? d.category ?? null : cur.category,
        attend: has('attend') ? d.attend ?? null : cur.attend, free: d.free ?? cur.free,
        max_cost: has('maxCost') ? d.maxCost ?? null : cur.max_cost == null ? null : Number(cur.max_cost),
        real_only: d.real ?? cur.real_only,
      };
      if (next.attend === 'online') next.city = null;
      const bad = shapeError(next.city, next.attend, next.free, next.max_cost);
      if (bad) return { error: bad };
      const changed = Object.keys(d).some(k => k !== 'revision');
      const s = (await one<SavedSearchRow>(`UPDATE saved_searches SET city = $3, window_days = $4, category = $5, attend = $6, free = $7, max_cost = $8, real_only = $13,
          alerts = coalesce($9, alerts), expires_at = CASE WHEN $10::int IS NULL THEN expires_at ELSE now() + make_interval(days => $10::int) END,
          paused_at = CASE WHEN $11::boolean IS NULL THEN paused_at WHEN $11 THEN coalesce(paused_at, now()) ELSE NULL END,
          revision = revision + CASE WHEN $12 THEN 1 ELSE 0 END, updated_at = now()
        WHERE id = $1 AND user_id = $2 RETURNING *`,
        [id, u.id, next.city, next.window_days, next.category, next.attend, next.free, next.max_cost, d.alerts ?? null, d.expiresInDays ?? null, d.paused ?? null, changed, next.real_only], c))!;
      return { search: s };
    });
    if (!result.search) return reply.code(result.error === 'not_found' ? 404 : result.error === 'search_changed' ? 409 : 400).send({ error: result.error });
    const s = result.search;
    reply.header('cache-control', 'no-store');
    return { search: { ...publicSearch(s), matches: await previewCount(s) } };
  });

  app.delete('/api/v1/me/saved-searches/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const id = (req.params as any).id;
    // Deliveries cascade with the search.
    if (isUuid(id)) await tx(async c => {
      await c.query('DELETE FROM saved_searches WHERE id = $1 AND user_id = $2', [id, u.id]);
      await c.query(`DELETE FROM notifications WHERE user_id=$1 AND kind='saved_search.match' AND payload->>'searchId'=$2`, [u.id,id]);
    });
    reply.header('cache-control', 'no-store');
    return { deleted: true };
  });
}
