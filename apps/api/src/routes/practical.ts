import type { FastifyInstance } from 'fastify';
import { discoveryCity, PRACTICAL_COMPARE_MAX, PRACTICAL_SHORTLIST_MAX, accessQuestionSchema, practicalFactsInputSchema, practicalReviewSchema, rankByNeeds, shortlistInputSchema } from '@openpride/shared';
import { isProd } from '../config.ts';
import { one, q, tx, type Q } from '../db.ts';
import { requireRole, requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { searchEvents } from '../lib/discovery.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { practicalEnabled, practicalFor, practicalHealth } from '../lib/practical.ts';
import { accessQuestionsFor, askAccess, askedFields, closeAccessQuestions, notifyAccessAnswered } from '../lib/accessQuestions.ts';
import { canEditEvent, notifyDetailsChanged } from './organize.ts';
import { geoOptional } from '../lib/attendance.ts';

/* OP-EVO-2026-12-09-01 §3: compare up to three published options, rules-based shortlist, organizer attestations, admin health. */

const DAY = 86400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export function practicalRoutes(app: FastifyInstance) {
  /** Guests can compare up to three currently published public events. Ids only; no preferences are sent. */
  app.get('/api/v1/events/compare', async (req, reply) => {
    if (!(await practicalEnabled())) return reply.code(404).send({ error: 'feature_disabled' });
    const raw = String((req.query as any).ids ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const ids = [...new Set(raw)];
    if (!ids.length || ids.length > PRACTICAL_COMPARE_MAX || !ids.every(isUuid)) return reply.code(400).send({ error: 'invalid_ids', max: PRACTICAL_COMPARE_MAX });
    const rows = (await searchEvents({ ids, limit: PRACTICAL_COMPARE_MAX, geoOptional: geoOptional(req.headers) })).filter((e: any) => e.status === 'published');
    const practical = await practicalFor(rows as any);
    // Keep the requested order; ids that are no longer published are reported, not silently dropped.
    const events = ids.map((id) => rows.find((r: any) => r.id === id)).filter(Boolean).map((e: any) => ({ ...e, practical: practical.get(e.id) }));
    return { events, unavailable: ids.filter((id) => !rows.some((r: any) => r.id === id)) };
  });

  /**
   * Rules-based shortlist. Needs arrive only in this POST body and are used only for this response:
   * they are not stored, logged, counted or sent to a model. Guests are welcome.
   */
  app.post('/api/v1/discover/shortlist', async (req, reply) => {
    if (!(await practicalEnabled())) return reply.code(404).send({ error: 'feature_disabled' });
    const bucket = req.user ? `shortlist:u:${req.user.id}` : `shortlist:ip:${req.ip}`;
    if (!(await rateLimit(bucket, 60, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const p = shortlistInputSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const { needs, exclude } = p.data;
    const city = p.data.city ? discoveryCity(p.data.city) : undefined;
    const now = new Date();
    const from = p.data.from ?? ymd(now);
    const to = p.data.to ?? ymd(new Date(now.getTime() + 30 * DAY));
    if (to < from) return reply.code(400).send({ error: 'invalid', issues: ['to'] });
    // Apply eligibility before the candidate limit. The selected days are local to each event.
    const rows = await searchEvents({ city, calendar: { first: from, last: to }, from: now.toISOString(),
      publishedOnly: true, excludeIds: exclude, geoOptional: geoOptional(req.headers), limit: 100 });
    const practical = await practicalFor(rows as any, now);
    const ranked = rankByNeeds(rows.map((e: any) => ({ ...e, practical: practical.get(e.id)! })), needs);
    const considered = rows.length;
    const matches = await Promise.all(ranked.slice(0, PRACTICAL_SHORTLIST_MAX).map(async (m) => ({ ...m, access: await accessQuestionsFor(m.event.id, req.user?.id ?? null) })));
    return {
      source: 'rules' as const,
      criteria: { needs, city: city ?? null, from, to },
      considered,
      excluded: considered - ranked.length,
      matches,
    };
  });

  /** Ask the organiser to confirm one detail. The answer reaches everyone as a fact on the event; the organiser never learns who asked. */
  app.post('/api/v1/events/:id/access-questions', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    if (!(await practicalEnabled())) return reply.code(404).send({ error: 'feature_disabled' });
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = accessQuestionSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const { field } = p.data;
    const e = await one<{ id: string; title: string }>(`SELECT e.id, e.title, e.accessibility, e.last_verified_at, e.source_url, e.ticket_url, o.slug AS org_slug, o.name AS org_name
      FROM events e LEFT JOIN organizations o ON o.id = e.org_id WHERE e.id = $1${isProd ? ' AND e.is_demo = false' : ''}`, [id]);
    if (!e || !(await accessQuestionsFor(id, null)).canAsk || (await canEditEvent(id, u))?.ok) return reply.code(404).send({ error: 'not_found' });
    const status = (await practicalFor([e])).get(id)!.fields.find((f) => f.field === field)!.status;
    if (['confirmed', 'partial', 'not_available'].includes(status)) return reply.code(409).send({ error: 'already_answered' });
    if (!(await rateLimit(`access-ask:${u.id}`, 20, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    await askAccess(id, e.title, field, u.id);
    return { ok: true, ...(await accessQuestionsFor(id, u.id)) };
  });

  /** Organizer view of every stored fact for an event they can edit (includes withdrawn/disputed history). */
  app.get('/api/v1/organize/events/:id/practical', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    if (!(await practicalEnabled())) return reply.code(404).send({ error: 'feature_disabled' });
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const facts = await q(`SELECT id, field, value, note, provider, source_label, source_url, observed_at, expires_at, review_state, revision, updated_at
      FROM event_practical_facts WHERE event_id = $1 ORDER BY field, provider`, [id]);
    return { facts, asked: await askedFields(id) };
  });

  /** Organizer attestation for this specific event. value null withdraws the organizer's fact for that field. */
  app.put('/api/v1/organize/events/:id/practical', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    if (!(await practicalEnabled())) return reply.code(404).send({ error: 'feature_disabled' });
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`practical-edit:${u.id}`, 60, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const p = practicalFactsInputSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const ev = await one<{ title: string; status: string; ends_at: Date | null; starts_at: Date; org_name: string | null }>(`SELECT e.title, e.status, e.starts_at, e.ends_at, o.name AS org_name
      FROM events e LEFT JOIN organizations o ON o.id = e.org_id WHERE e.id = $1`, [id]);
    if (!ev) return reply.code(404).send({ error: 'not_found' });
    // Event-specific facts lapse a day after the event; a later edition needs a fresh statement.
    const expires = new Date(new Date(ev.ends_at ?? ev.starts_at).getTime() + DAY);
    const label = ev.org_name ?? 'Organizer';
    const changed: string[] = []; const pendingReview: string[] = [];
    // What attendees could see before and after; confirming the same answer again is not a change.
    const visible = async (c: Q) => (await c.query<{ field: string; value: string }>(`SELECT field, value FROM event_practical_facts
      WHERE event_id = $1 AND provider = 'organizer' AND review_state = 'approved' ORDER BY field`, [id])).rows;
    let attendeesSee = false; let waiting: string[] = [];
    await tx(async (c) => {
      const before = await visible(c);
      for (const f of p.data.facts) {
        if (f.value === null) {
          const r = await c.query(`UPDATE event_practical_facts SET review_state = 'withdrawn', revision = revision + 1, updated_by = $3, updated_at = now()
            WHERE event_id = $1 AND field = $2 AND provider = 'organizer' AND review_state <> 'withdrawn'`, [id, f.field, u.id]);
          if (r.rowCount) changed.push(f.field);
          // Withdrawing also clears the matching legacy tag so it cannot resurface as a stale claim.
          await c.query(`UPDATE events SET accessibility = array_remove(accessibility, $2), updated_at = now() WHERE id = $1`, [id, f.field]);
          continue;
        }
        const saved = (await c.query<{ review_state: string }>(`INSERT INTO event_practical_facts(event_id, field, value, note, provider, source_label, source_url, observed_at, expires_at, review_state, updated_by)
          VALUES ($1,$2,$3,$4,'organizer',$5,$6, now(), $7, 'approved', $8)
          ON CONFLICT (event_id, field, provider) DO UPDATE SET value = $3, note = $4, source_label = $5, source_url = $6, observed_at = now(), expires_at = $7,
            review_state = CASE WHEN event_practical_facts.moderated_at IS NOT NULL AND event_practical_facts.review_state IN ('disputed','withdrawn','pending') THEN 'pending' ELSE 'approved' END,
            revision = event_practical_facts.revision + 1, updated_by = $8, updated_at = now()
          RETURNING review_state`,
          [id, f.field, f.value, f.note, label, f.sourceUrl ?? null, expires, u.id])).rows[0];
        if (saved.review_state === 'pending') pendingReview.push(f.field);
        // Keep the existing tag list (used by filters and older clients) in step with the approved field-level fact.
        await c.query(f.value === 'yes' && saved.review_state === 'approved'
          ? `UPDATE events SET accessibility = CASE WHEN $2 = ANY(accessibility) THEN accessibility ELSE array_append(accessibility, $2) END, updated_at = now() WHERE id = $1`
          : `UPDATE events SET accessibility = array_remove(accessibility, $2), updated_at = now() WHERE id = $1`, [id, f.field]);
        changed.push(f.field);
      }
      waiting = await closeAccessQuestions(id, p.data.facts.filter((f) => f.value !== null && !pendingReview.includes(f.field)).map((f) => f.field), c);
      attendeesSee = JSON.stringify(before) !== JSON.stringify(await visible(c));
      await audit(u.id, 'event.practical_updated', { kind: 'event', id }, { fields: changed }, 'user', c);
    });
    if (ev.status === 'published' && new Date(ev.starts_at) > new Date()) {
      const told = attendeesSee ? await notifyDetailsChanged(id, ev.title, ['accessibility']) : [];
      await notifyAccessAnswered(id, ev.title, waiting.filter((w) => !told.includes(w)));
    }
    const summary = (await practicalFor([{ ...(await one(`SELECT e.id, e.accessibility, e.last_verified_at, e.source_url, e.ticket_url, o.slug AS org_slug, o.name AS org_name
      FROM events e LEFT JOIN organizations o ON o.id = e.org_id WHERE e.id = $1`, [id]))! }])).get(id);
    return { ok: true, changed, pendingReview, practical: summary };
  });

  /** Aggregate counts only (missing, stale, disputed …) for the admin dashboard. */
  app.get('/api/v1/admin/practical-health', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    return { ...(await practicalHealth()), enabled: await practicalEnabled() };
  });

  app.get('/api/v1/admin/practical-facts', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const state = String((req.query as any).state ?? 'disputed');
    if (!['pending', 'disputed', 'approved', 'withdrawn'].includes(state)) return reply.code(400).send({ error: 'invalid' });
    return { facts: await q(`SELECT f.id, f.event_id, e.title AS event_title, e.slug AS event_slug, f.field, f.value, f.provider, f.source_label, f.source_url, f.observed_at, f.expires_at, f.review_state, f.revision
      FROM event_practical_facts f JOIN events e ON e.id = f.event_id WHERE f.review_state = $1 ORDER BY f.updated_at DESC LIMIT 100`, [state]) };
  });

  /** Moderators can dispute, re-approve or withdraw a fact; every transition is audited. */
  app.patch('/api/v1/admin/practical-facts/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'moderator'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = practicalReviewSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    let waiting: string[] = [];
    const r = await tx(async (c) => {
      const x = (await c.query<{ event_id: string; review_state: string; field: string; provider: string; value: string }>(`UPDATE event_practical_facts SET review_state = $2, revision = revision + 1, updated_by = $3, moderated_at = now(), updated_at = now()
        WHERE id = $1 RETURNING event_id, review_state, field, provider, value`, [id, p.data.reviewState, a.id])).rows[0];
      // Keep the legacy tag list (filters, older clients) consistent with the decision on an organizer fact.
      if (x && x.provider === 'organizer') {
        const keep = x.review_state === 'approved' && x.value === 'yes';
        await c.query(keep
          ? `UPDATE events SET accessibility = CASE WHEN $2 = ANY(accessibility) THEN accessibility ELSE array_append(accessibility, $2) END WHERE id = $1`
          : `UPDATE events SET accessibility = array_remove(accessibility, $2) WHERE id = $1`, [x.event_id, x.field]);
      }
      if (x?.review_state === 'approved') waiting = await closeAccessQuestions(x.event_id, [x.field], c);
      return x;
    });
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'event.practical_reviewed', { kind: 'event', id: r.event_id }, { factId: id, reviewState: p.data.reviewState, reason: p.data.reason }, 'admin');
    if (waiting.length) {
      const ev = await one<{ title: string }>(`SELECT title FROM events WHERE id = $1 AND status = 'published' AND starts_at > now()`, [r.event_id]);
      if (ev) await notifyAccessAnswered(r.event_id, ev.title, waiting);
    }
    return { ok: true, reviewState: r.review_state };
  });
}
