import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DECISION_MAX_DAYS, decisionAnswerSchema, decisionConfirmSchema, decisionOpenSchema } from '@openpride/shared';
import { one, q, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { planAccess } from './plans.ts';
import { availability, bumpRevision, closeExpiredRounds, confirmDecision, decisionView, canManage, endRound, notifyConfirmed, optionFacts, ROUND_COLS } from '../lib/planDecisions.ts';

/**
 * "Decide together": one private decision round per plan. Owner and accepted members only; invited (not yet
 * accepted), removed, blocked or link-revoked people get 404 like any other non-member. Audit events carry ids only.
 */
async function participant(req: FastifyRequest, reply: FastifyReply) {
  const u = requireUser(req, reply); if (!u) return null;
  const { id } = req.params as { id: string };
  const acc = await planAccess(id, u.id);
  if (!acc || acc.role === 'invited') { reply.code(404).send({ error: 'not_found' }); return null; }
  // A failed lazy deadline sweep must not block reading or answering; the worker sweep retries it.
  try { await closeExpiredRounds(acc.plan.id); } catch (e) { req.log.error({ err: e, plan: acc.plan.id }, 'plan decision deadline sweep failed'); }
  return { u, plan: acc.plan as { id: string; owner_id: string }, role: acc.role };
}

const loadRound = (planId: string, roundId: string) => (isUuid(roundId)
  ? one(`SELECT ${ROUND_COLS} FROM plan_decision_rounds WHERE id = $1 AND plan_id = $2`, [roundId, planId]) : Promise.resolve(null));

export function planDecisionRoutes(app: FastifyInstance) {
  /** The latest round for this plan, as this viewer may see it. Any surface resumes the same round by plan id. */
  app.get('/api/v1/plans/:id/decision', async (req, reply) => {
    const ctx = await participant(req, reply); if (!ctx) return;
    return decisionView(ctx.plan, ctx.u.id);
  });

  app.post('/api/v1/plans/:id/decision', async (req, reply) => {
    const ctx = await participant(req, reply); if (!ctx) return;
    const p = decisionOpenSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-decision-open:${ctx.u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const deadline = new Date(p.data.deadline);
    if (deadline.getTime() <= Date.now() + 5 * 60_000 || deadline.getTime() > Date.now() + DECISION_MAX_DAYS * 86400_000) return reply.code(400).send({ error: 'invalid_deadline' });
    const ids = [...new Set(p.data.itemIds)];
    if (ids.length !== p.data.itemIds.length) return reply.code(400).send({ error: 'invalid_options' });
    const items = await q<{ id: string; kind: string; ref_id: string; revision: number | null; currency: string | null; priced: boolean; position: number }>(`SELECT i.id, i.kind, i.ref_id, e.revision,
        coalesce(e.currency, c.currency) AS currency, (e.is_free OR e.cost_min IS NOT NULL) AS priced, i.position
      FROM plan_items i LEFT JOIN events e ON i.kind = 'event' AND e.id = i.ref_id LEFT JOIN places pl ON i.kind = 'place' AND pl.id = i.ref_id
      LEFT JOIN cities c ON c.id = pl.city_id WHERE i.plan_id = $1 AND i.id = ANY($2::uuid[]) AND i.kind IN ('event','place')`, [ctx.plan.id, ids]);
    if (items.length !== ids.length) return reply.code(400).send({ error: 'invalid_options' });
    const ordered = ids.map((id) => items.find((i) => i.id === id)!);
    const planCurrency = (await one<{ currency: string }>('SELECT c.currency FROM plans p JOIN cities c ON c.id = p.city_id WHERE p.id = $1', [ctx.plan.id]))?.currency;
    const currency = ordered.find((i) => i.kind === 'event' && i.priced)?.currency ?? planCurrency ?? 'EUR';
    const r = await tx(async (c) => {
      // Lock order on every decision path: plans, then the round.
      await c.query('SELECT id FROM plans WHERE id = $1 FOR UPDATE', [ctx.plan.id]);
      const round = (await c.query(`INSERT INTO plan_decision_rounds(plan_id, opened_by, deadline, min_responses, currency) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (plan_id) WHERE state = 'open' DO NOTHING RETURNING id`, [ctx.plan.id, ctx.u.id, deadline, p.data.minResponses, currency])).rows[0];
      if (!round) return { error: 'round_open' as const };
      for (const [n, it] of ordered.entries()) {
        await c.query(`INSERT INTO plan_decision_options(round_id, item_id, kind, ref_id, event_revision, position) VALUES ($1,$2,$3,$4,$5,$6)`,
          [round.id, it.id, it.kind, it.ref_id, it.revision, n]);
      }
      // Only options that are available now can be shortlisted.
      const bad = (await optionFacts(round.id, c)).find((o) => availability(o));
      if (bad) throw Object.assign(new Error('option_unavailable'), { code: 'option_unavailable', item: bad.item_id });
      const revision = await bumpRevision(ctx.plan.id, c);
      await audit(ctx.u.id, 'plan.decision_opened', { kind: 'plan', id: ctx.plan.id }, { round: round.id, options: ordered.length, revision }, 'user', c);
      return { id: round.id as string, revision };
    }).catch((e) => { if (e?.code === 'option_unavailable') return { error: 'option_unavailable' as const, item: e.item as string }; throw e; });
    if ('error' in r) return reply.code(409).send(r);
    return reply.code(201).send({ id: r.id, plan_revision: r.revision });
  });

  /** Create or edit this participant's answers (and optional requirements) while the round is open. */
  app.put('/api/v1/plans/:id/decision/:roundId/answers', async (req, reply) => {
    const ctx = await participant(req, reply); if (!ctx) return;
    const p = decisionAnswerSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-decision-answer:${ctx.u.id}`, 240, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const roundId = (req.params as any).roundId as string;
    const r = await tx(async (c) => {
      // Recheck membership inside the transaction and hold it: a concurrent removal waits for this commit and its
      // trigger then deletes what was written here, so answers never outlive a removal. Member row before round.
      if (ctx.plan.owner_id !== ctx.u.id) {
        const m = (await c.query(`SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2 AND status = 'accepted' FOR SHARE`, [ctx.plan.id, ctx.u.id])).rows[0];
        if (!m) return { code: 404, error: 'not_found' };
      }
      const round = isUuid(roundId) ? (await c.query(`SELECT id, state, deadline FROM plan_decision_rounds WHERE id = $1 AND plan_id = $2 FOR SHARE`, [roundId, ctx.plan.id])).rows[0] : null;
      if (!round) return { code: 404, error: 'not_found' };
      if (round.state !== 'open' || new Date(round.deadline) <= new Date()) return { code: 409, error: 'round_closed' };
      const optionIds = new Set((await c.query('SELECT id FROM plan_decision_options WHERE round_id = $1', [round.id])).rows.map((o) => o.id as string));
      if (p.data.answers.some((a) => !optionIds.has(a.optionId))) return { code: 400, error: 'invalid_options' };
      await c.query(`INSERT INTO plan_decision_responses(round_id, user_id) VALUES ($1,$2) ON CONFLICT (round_id, user_id) DO UPDATE SET updated_at = now()`, [round.id, ctx.u.id]);
      for (const a of p.data.answers) {
        await c.query(`INSERT INTO plan_decision_answers(round_id, option_id, user_id, choice) VALUES ($1,$2,$3,$4) ON CONFLICT (option_id, user_id) DO UPDATE SET choice = $4`,
          [round.id, a.optionId, ctx.u.id, a.choice]);
      }
      const k = p.data.constraints;
      const empty = !k || (!k.earliestStart && !k.latestEnd && k.maxBudget == null && !k.needsStepFree);
      if (k === null || (k !== undefined && empty)) await c.query('DELETE FROM plan_decision_constraints WHERE round_id = $1 AND user_id = $2', [round.id, ctx.u.id]);
      else if (k) {
        await c.query(`INSERT INTO plan_decision_constraints(round_id, user_id, earliest_start, latest_end, max_budget, needs_step_free) VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT (round_id, user_id) DO UPDATE SET earliest_start = $3, latest_end = $4, max_budget = $5, needs_step_free = $6`,
          [round.id, ctx.u.id, k.earliestStart ?? null, k.latestEnd ?? null, k.maxBudget ?? null, !!k.needsStepFree]);
      }
      return { code: 200 };
    });
    if (r.code !== 200) return reply.code(r.code).send({ error: r.error });
    return decisionView(ctx.plan, ctx.u.id, roundId);
  });

  /** Withdraw this participant's answers and requirements from an open round. */
  app.delete('/api/v1/plans/:id/decision/:roundId/answers', async (req, reply) => {
    const ctx = await participant(req, reply); if (!ctx) return;
    const round = await loadRound(ctx.plan.id, (req.params as any).roundId);
    if (!round) return reply.code(404).send({ error: 'not_found' });
    if (round.state !== 'open') return reply.code(409).send({ error: 'round_closed' });
    await tx(async (c) => {
      const had = (await c.query('DELETE FROM plan_decision_responses WHERE round_id = $1 AND user_id = $2', [round.id, ctx.u.id])).rowCount;
      for (const t of ['plan_decision_constraints', 'plan_decision_answers']) await c.query(`DELETE FROM ${t} WHERE round_id = $1 AND user_id = $2`, [round.id, ctx.u.id]);
      // Same rule as leaving the plan: a respondent leaving the round hides its totals from then on.
      if (had) await c.query('UPDATE plan_decision_rounds SET aggregates_suppressed = true WHERE id = $1', [round.id]);
    });
    return decisionView(ctx.plan, ctx.u.id, round.id);
  });

  for (const action of ['close', 'cancel'] as const) {
    app.post(`/api/v1/plans/:id/decision/:roundId/${action}`, async (req, reply) => {
      const ctx = await participant(req, reply); if (!ctx) return;
      const roundId = (req.params as any).roundId as string;
      if (!isUuid(roundId)) return reply.code(404).send({ error: 'not_found' });
      const r = await tx(async (c) => {
        await c.query('SELECT id FROM plans WHERE id = $1 FOR UPDATE', [ctx.plan.id]);
        const round = (await c.query(`SELECT ${ROUND_COLS} FROM plan_decision_rounds WHERE id = $1 AND plan_id = $2 FOR UPDATE`, [roundId, ctx.plan.id])).rows[0];
        if (!round) return { code: 404, error: 'not_found' };
        if (!canManage(round, ctx.plan, ctx.u.id)) return { code: 403, error: 'organizer_only' };
        // Closed rounds can still be cancelled (nothing is confirmed then); confirmed and cancelled rounds are final.
        if (round.state !== 'open' && !(action === 'cancel' && round.state === 'closed')) return { code: 409, error: 'round_closed' };
        await endRound(c, round, action === 'close' ? 'closed' : 'cancelled');
        const revision = await bumpRevision(ctx.plan.id, c);
        await audit(ctx.u.id, action === 'close' ? 'plan.decision_closed' : 'plan.decision_cancelled', { kind: 'plan', id: ctx.plan.id }, { round: round.id, revision }, 'user', c);
        return { code: 200 };
      });
      if (r.code !== 200) return reply.code(r.code).send({ error: r.error });
      return decisionView(ctx.plan, ctx.u.id, roundId);
    });
  }

  /** Confirm one option (plan owner only). Retries with the same idempotency key return the same receipt; a stale plan revision is 409. */
  app.post('/api/v1/plans/:id/decision/:roundId/confirm', async (req, reply) => {
    const ctx = await participant(req, reply); if (!ctx) return;
    const roundId = (req.params as any).roundId as string;
    if (!isUuid(roundId)) return reply.code(404).send({ error: 'not_found' });
    const p = decisionConfirmSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await tx((c) => confirmDecision(c, { planId: ctx.plan.id, roundId, optionId: p.data.optionId, expectedRevision: p.data.expectedRevision, key: p.data.idempotencyKey, userId: ctx.u.id }));
    if (r.code === 200 && r.notifyUsers?.length) await notifyConfirmed(ctx.plan.id, r.notifyUsers);
    return reply.code(r.code).send(r.body);
  });
}

