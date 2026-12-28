import { config } from '../config.ts';
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, rateLimit, uniqueSlug } from '../lib/security.ts';
import { checkWebsite, proofTag, websiteProof } from '../lib/websiteProof.ts';
import { orgAudit, orgOverview, REPEAT_INTERVALS } from '../lib/partner.ts';
import { canEditEvent, notifyAttendees, ORG_EDIT, orgRole } from './organize.ts';
import { applyCorrection, confirmListings, disputeCorrection, MAX_BATCH, reviewQueue, undoBatch } from '../lib/partnerReview.ts';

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

  /* Website proof (O01): owners and admins show they run the organisation's website. A person still decides verification. */
  const proofPath = '/api/v1/orgs/:id/website-proof';
  const lead = async (req: any, reply: any) => {
    const u = requireUser(req, reply); if (!u) return null;
    const { id } = req.params as { id: string };
    const org = isUuid(id) && ['owner', 'admin'].includes(await orgRole(id, u.id) ?? '') ? await websiteProof(id) : null;
    if (!org) { reply.code(404).send({ error: 'not_found' }); return null; }
    return { u, id, org };
  };
  app.get(proofPath, async (req, reply) => {
    const l = await lead(req, reply); if (!l) return;
    return { website: l.org.website, tag: proofTag(l.id), provedAt: l.org.proved_at };
  });
  app.post(proofPath, async (req, reply) => {
    const l = await lead(req, reply); if (!l) return;
    if (!l.org.website || l.org.is_demo) return reply.code(409).send({ error: 'website_missing' });
    if (!(await rateLimit(`website-proof:${l.u.id}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const result = await checkWebsite(l.org.website, l.id);
    if (result !== 'ok') return reply.code(422).send({ error: result });
    await audit(l.u.id, 'org.website_proved', { kind: 'organization', id: l.id }, { website: l.org.website });
    return { ok: true };
  });

  /* Review queue (OP-EVO-2026-12-06-02 B2): listings to confirm, member corrections, reversible batches. Editors only. */
  const editor = async (req: any, reply: any) => {
    const u = requireUser(req, reply); if (!u) return null;
    const { id } = req.params as { id: string }; if (!isUuid(id)) { reply.code(404).send({ error: 'not_found' }); return null; }
    const role = await orgRole(id, u.id);
    if (!ORG_EDIT.includes(role ?? '')) { reply.code(role ? 403 : 404).send({ error: role ? 'forbidden' : 'not_found' }); return null; }
    return { u, orgId: id };
  };
  const fail = (reply: any, r: { error: string; status: number }) => reply.code(r.status).send({ error: r.error });

  app.get('/api/v1/orgs/:id/review', async (req, reply) => {
    const e = await editor(req, reply); if (!e) return;
    return reviewQueue(e.orgId);
  });

  app.post('/api/v1/orgs/:id/review/confirm', async (req, reply) => {
    const e = await editor(req, reply); if (!e) return;
    const p = z.object({ eventIds: z.array(z.string().uuid()).min(1).max(MAX_BATCH) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`review-confirm:${e.u.id}`, 60, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await confirmListings(e.orgId, e.u.id, p.data.eventIds);
    return 'error' in r ? fail(reply, r) : r;
  });

  app.post('/api/v1/orgs/:id/review/corrections/:cid/apply', async (req, reply) => {
    const e = await editor(req, reply); if (!e) return;
    const { cid } = req.params as any; if (!isUuid(cid)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({
      startsAt: z.string().datetime({ offset: true }).optional(), endsAt: z.string().datetime({ offset: true }).nullable().optional(),
      venueName: z.string().trim().min(1).max(200).nullable().optional(), resolution: z.string().trim().min(3).max(500),
    }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const { resolution, ...patch } = p.data;
    const r = await applyCorrection(e.orgId, e.u.id, cid, patch, resolution, (eventId, title, startsAt) => notifyAttendees(eventId, 'event.rescheduled', { title, startsAt }));
    return 'error' in r ? fail(reply, r) : r;
  });

  app.post('/api/v1/orgs/:id/review/corrections/:cid/dispute', async (req, reply) => {
    const e = await editor(req, reply); if (!e) return;
    const { cid } = req.params as any; if (!isUuid(cid)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ note: z.string().trim().min(3).max(500) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    return (await disputeCorrection(e.orgId, e.u.id, cid, p.data.note)) ? { ok: true } : reply.code(404).send({ error: 'not_found' });
  });

  app.post('/api/v1/orgs/:id/review/batches/:bid/undo', async (req, reply) => {
    const e = await editor(req, reply); if (!e) return;
    const { bid } = req.params as any; if (!isUuid(bid)) return reply.code(404).send({ error: 'not_found' });
    const r = await undoBatch(e.orgId, e.u.id, bid);
    return 'error' in r ? fail(reply, r) : r;
  });

  /** Create the next occurrences of an event as drafts. Wall-clock time is kept across DST changes; nothing is published. */
  app.post('/api/v1/organize/events/:id/repeat', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string }; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ interval: z.enum(['weekly', 'biweekly', 'monthly']), count: z.number().int().min(1).max(12),
      preview: z.boolean().optional(), digest: z.string().length(64).optional(),
      exclude: z.array(z.number().int().min(1).max(12)).max(12).default([]) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (config.pauseExpansion) return reply.code(503).send({ error: 'expansion_paused' });
    if (!(await rateLimit(`repeat:${u.id}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const step = REPEAT_INTERVALS[p.data.interval];
    const result = await tx(async (c) => {
      const src = (await c.query(`SELECT title, status, series_id, org_id, created_by, source_kind, timezone,
        md5(to_jsonb(e)::text) AS version FROM events e WHERE id=$1 FOR UPDATE`, [id])).rows[0];
      if (!src || src.source_kind !== 'organizer') return { error: 'not_found' };
      if (!u.roles.includes('admin')) {
        const allowed = src.org_id ? (await c.query('SELECT 1 FROM org_members WHERE org_id=$1 AND user_id=$2 AND role=ANY($3) FOR SHARE',
          [src.org_id, u.id, ORG_EDIT])).rowCount : src.created_by === u.id;
        if (!allowed) return { error: 'not_found' };
      }
      if (src.status === 'cancelled') return { error: 'event_cancelled' };
      let series = src.series_id;
      if (series) await c.query('SELECT id FROM event_series WHERE id=$1 FOR UPDATE', [series]);
      // Check both the current and original slot. Moving or cancelling a draft reserves its exception.
      const slots = (await c.query<{ n: number; starts_at: Date; existing: boolean; invalid: boolean }>(`
        WITH dates AS (
          SELECT n, timezone AS zone, (starts_at AT TIME ZONE timezone) + $2::interval*n AS local_start,
            (ends_at AT TIME ZONE timezone) + $2::interval*n AS local_end
          FROM events CROSS JOIN generate_series(1,$3::int) n WHERE id=$1
        ), proposed AS (
          SELECT *, local_start AT TIME ZONE zone AS proposed_start, local_end AT TIME ZONE zone AS proposed_end FROM dates
        )
        SELECT n, proposed_start AS starts_at,
          (proposed_start AT TIME ZONE zone <> local_start OR coalesce(proposed_end <= proposed_start OR proposed_end AT TIME ZONE zone <> local_end,false)) AS invalid,
          EXISTS(SELECT 1 FROM events x WHERE x.series_id=$4 AND proposed_start IN (x.starts_at,x.original_start)) AS existing
        FROM proposed ORDER BY n`, [id, step, p.data.count, series])).rows;
      const digest = createHash('sha256').update(JSON.stringify([src.version, step, slots])).digest('hex');
      if (p.data.preview) return { slots, digest, timezone: src.timezone };
      if (p.data.digest && p.data.digest !== digest) return { error: 'stale_preview' };
      const selected = slots.filter(x => !x.existing && !x.invalid && !p.data.exclude.includes(x.n));
      if (!selected.length) return { created: [], skipped: slots.length };
      if (!series) {
        // Internal id keeps the existing draft contract (series id = first event id); the public id is separate and opaque.
        series = (await c.query<{ id: string }>(`INSERT INTO event_series(id, org_id, title, timezone) SELECT id, org_id, title, timezone FROM events WHERE id = $1
          ON CONFLICT (id) DO UPDATE SET updated_at = now() RETURNING id`, [id])).rows[0].id;
        await c.query('UPDATE events SET series_id = $2, original_start = coalesce(original_start, starts_at) WHERE id = $1', [id, series]);
      }
      const out: { id: string; slug: string; starts_at: string }[] = [];
      for (const { n: i } of selected) {
        const r = await c.query(`
          INSERT INTO events(slug, org_id, created_by, title, summary, description, category, starts_at, ends_at, timezone, venue_name, city, country, lat, lng,
            address_private, visibility, status, accessibility, age_suitability, is_free, cost_min, cost_max, currency, alcohol_free, family_friendly, languages,
            capacity, ticket_url, source_url, image_url, image_alt, city_id, place_id, series_id, price_status, all_day, original_start)
          SELECT $2, e.org_id, $3, e.title, e.summary, e.description, e.category,
            ((e.starts_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone,
            CASE WHEN e.ends_at IS NULL THEN NULL ELSE ((e.ends_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone END,
            e.timezone, e.venue_name, e.city, e.country, e.lat, e.lng, e.address_private, e.visibility, 'draft', e.accessibility, e.age_suitability, e.is_free,
            e.cost_min, e.cost_max, e.currency, e.alcohol_free, e.family_friendly, e.languages, e.capacity, e.ticket_url, e.source_url, e.image_url, e.image_alt,
            e.city_id, e.place_id, $6, e.price_status, e.all_day, ((e.starts_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone
          FROM events e WHERE e.id = $1
            AND NOT EXISTS (SELECT 1 FROM events x WHERE x.series_id = $6 AND x.starts_at = ((e.starts_at AT TIME ZONE e.timezone) + $4::interval * $5) AT TIME ZONE e.timezone)
          RETURNING id, slug, starts_at`, [id, uniqueSlug(src.title), u.id, step, i, series]);
        if (r.rows[0]) out.push(r.rows[0]);
      }
      await audit(u.id, 'event.repeated', { kind: 'event', id }, { interval: p.data.interval, created: out.length, digest }, 'user', c);
      return { created: out, skipped: slots.length - out.length };
    });
    return 'error' in result ? reply.code(result.error === 'not_found' ? 404 : 409).send(result) : result;
  });
}
