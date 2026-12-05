import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, rateLimit, uniqueSlug } from '../lib/security.ts';
import { orgAudit, orgOverview, REPEAT_INTERVALS } from '../lib/partner.ts';
import { canEditEvent, orgRole } from './organize.ts';

/** Partner view (§2.4): overview for any team member, audit history for owners/admins, recurring drafts for editors. */
export function partnerRoutes(app: FastifyInstance) {
  app.get('/api/v1/orgs/:id/overview', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string }; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const role = await orgRole(id, u.id);
    if (!role && !u.roles.includes('admin')) return reply.code(404).send({ error: 'not_found' });
    const o = await orgOverview(id); if (!o) return reply.code(404).send({ error: 'not_found' });
    return { ...o, role: role ?? 'admin', canSeeAudit: ['owner', 'admin'].includes(role ?? '') || u.roles.includes('admin') };
  });

  app.get('/api/v1/orgs/:id/audit', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string }; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const role = await orgRole(id, u.id);
    if (!['owner', 'admin'].includes(role ?? '') && !u.roles.includes('admin')) return reply.code(403).send({ error: 'forbidden' });
    return { entries: await orgAudit(id) };
  });

  /** Create the next occurrences of an event as drafts. Wall-clock time is kept across DST changes; nothing is published. */
  app.post('/api/v1/organize/events/:id/repeat', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string }; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ interval: z.enum(['weekly', 'biweekly', 'monthly']), count: z.number().int().min(1).max(12) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`repeat:${u.id}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const src = await one<{ title: string; status: string; series_id: string | null }>('SELECT title, status, series_id FROM events WHERE id = $1', [id]);
    if (!src || src.status === 'cancelled') return reply.code(409).send({ error: 'event_cancelled' });
    const step = REPEAT_INTERVALS[p.data.interval];
    const created = await tx(async (c) => {
      const series = src.series_id ?? id;
      await c.query('UPDATE events SET series_id = $2 WHERE id = $1 AND series_id IS NULL', [id, series]);
      const out: { id: string; slug: string; starts_at: string }[] = [];
      for (let i = 1; i <= p.data.count; i++) {
        const r = await c.query(`
          INSERT INTO events(slug, org_id, created_by, title, summary, description, category, starts_at, ends_at, timezone, venue_name, city, country, lat, lng,
            address_private, visibility, status, accessibility, age_suitability, is_free, cost_min, cost_max, currency, alcohol_free, family_friendly, languages,
            capacity, ticket_url, source_url, image_url, image_alt, city_id, place_id, series_id)
          SELECT $2, e.org_id, $3, e.title, e.summary, e.description, e.category,
            ((e.starts_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone,
            CASE WHEN e.ends_at IS NULL THEN NULL ELSE ((e.ends_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone END,
            e.timezone, e.venue_name, e.city, e.country, e.lat, e.lng, e.address_private, e.visibility, 'draft', e.accessibility, e.age_suitability, e.is_free,
            e.cost_min, e.cost_max, e.currency, e.alcohol_free, e.family_friendly, e.languages, e.capacity, e.ticket_url, e.source_url, e.image_url, e.image_alt,
            e.city_id, e.place_id, $6
          FROM events e WHERE e.id = $1
            AND NOT EXISTS (SELECT 1 FROM events x WHERE x.series_id = $6 AND x.starts_at = ((e.starts_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone)
          RETURNING id, slug, starts_at`, [id, uniqueSlug(src.title), u.id, step, i, series]);
        if (r.rows[0]) out.push(r.rows[0]);
      }
      return out;
    });
    await audit(u.id, 'event.repeated', { kind: 'event', id }, { interval: p.data.interval, created: created.length });
    return { created, skipped: p.data.count - created.length };
  });
}
