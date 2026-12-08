import type { FastifyInstance } from 'fastify';
import { planChangesSeenSchema, planRecoveryConfirmSchema, planRecoveryInputSchema, planRecoverySuggestSchema } from '@openpride/shared';
import { one, q, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { buildProposal, changesSince, confirmRecovery, markSeen, recoveryDigest, RECOVERY_TTL_MIN, suggestRecovery } from '../lib/planRecovery.ts';
import { planAccess } from './plans.ts';

/**
 * Change recovery routes (OP-EVO-2026-12-08-01 §2.3). Members read source changes and receipts; only the organizer can
 * preview, confirm or cancel a revised plan. Revoked, removed and non-members get 404 everywhere.
 */
export function planRecoveryRoutes(app: FastifyInstance) {
  const ctx = async (req: any, reply: any) => {
    const u = requireUser(req, reply); if (!u) return null;
    const acc = await planAccess(req.params.id, u.id);
    if (!acc || acc.role === 'invited') { reply.code(404).send({ error: 'not_found' }); return null; }
    return { u, ...acc };
  };

  /** Source-backed difference: last viewed revision → current revision, per event item, for this participant. */
  app.get('/api/v1/plans/:id/changes', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    return { plan_revision: x.plan.revision, changes: await changesSince(x.plan.id, x.u.id), checked_at: new Date().toISOString() };
  });

  app.post('/api/v1/plans/:id/changes/seen', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    const p = planChangesSeenSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    return { marked: await markSeen(x.plan.id, x.u.id, p.data.itemIds) };
  });

  /** Concierge suggestion from the organizer's priority: pre-fills choices only. Falls back to the deterministic rule. */
  app.post('/api/v1/plans/:id/recovery/suggest', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    if (x.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    const p = planRecoverySuggestSchema.safeParse(req.body ?? {}); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-recovery-suggest:${x.u.id}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    return suggestRecovery(x.plan, x.u.id, p.data.priority, p.data.bufferMin);
  });

  /** Preview: compute and store a revised plan from the organizer's choices; returns what would change and its digest. */
  app.post('/api/v1/plans/:id/recovery', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    if (x.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    const p = planRecoveryInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-recovery:${x.u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await buildProposal(x.plan, p.data);
    if ('error' in r) return reply.code(r.code).send({ error: r.error, detail: r.detail });
    const digest = recoveryDigest(x.u.id, r.payload);
    const row = await one<{ id: string; expires_at: Date }>(`INSERT INTO plan_recoveries(plan_id, user_id, base_revision, payload, digest, expires_at)
      VALUES ($1,$2,$3,$4,$5, now() + make_interval(mins => $6)) RETURNING id, expires_at`, [x.plan.id, x.u.id, x.plan.revision, r.payload, digest, RECOVERY_TTL_MIN]);
    return reply.code(201).send({ id: row!.id, digest, expires_at: row!.expires_at, proposal: r.payload });
  });

  app.post('/api/v1/plans/:id/recovery/:rid/confirm', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    const { rid } = req.params as any;
    if (!isUuid(rid)) return reply.code(404).send({ error: 'not_found' });
    const p = planRecoveryConfirmSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-recovery-confirm:${x.u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    try {
      const r = await tx((c) => confirmRecovery(c, { planId: x.plan.id, recoveryId: rid, userId: x.u.id, digest: p.data.digest, expectedRevision: p.data.expectedRevision, key: p.data.idempotencyKey }));
      return reply.code(r.code).send(r.body);
    } catch (e: any) {
      if (e?.recovery) return reply.code(409).send({ error: 'plan_changed' });
      throw e;
    }
  });

  app.post('/api/v1/plans/:id/recovery/:rid/cancel', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    const { rid } = req.params as any;
    if (!isUuid(rid)) return reply.code(404).send({ error: 'not_found' });
    if (x.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    const r = await one<{ state: string }>(`UPDATE plan_recoveries SET state = 'cancelled', cancelled_at = now() WHERE id = $1 AND plan_id = $2 AND state = 'proposed' RETURNING state`, [rid, x.plan.id]);
    if (!r) {
      const cur = await one<{ state: string }>('SELECT state FROM plan_recoveries WHERE id = $1 AND plan_id = $2', [rid, x.plan.id]);
      if (!cur) return reply.code(404).send({ error: 'not_found' });
      return cur.state === 'cancelled' ? { state: 'cancelled' } : reply.code(409).send({ error: 'already_confirmed' });
    }
    await audit(x.u.id, 'plan.recovery_cancelled', { kind: 'plan', id: x.plan.id }, { recovery: rid });
    return { state: 'cancelled' };
  });

  /** Receipts of confirmed recoveries, readable by every current participant on any surface. */
  app.get('/api/v1/plans/:id/recovery', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    const rows = await q<{ receipt: unknown }>(`SELECT receipt FROM plan_recoveries WHERE plan_id = $1 AND state = 'confirmed' ORDER BY confirmed_at DESC LIMIT 10`, [x.plan.id]);
    return { receipts: rows.map((r) => r.receipt) };
  });

  app.get('/api/v1/plans/:id/recovery/:rid', async (req, reply) => {
    const x = await ctx(req, reply); if (!x) return;
    const { rid } = req.params as any;
    if (!isUuid(rid)) return reply.code(404).send({ error: 'not_found' });
    const r = await one<any>('SELECT id, state, digest, payload, receipt, expires_at, expires_at < now() AS expired FROM plan_recoveries WHERE id = $1 AND plan_id = $2', [rid, x.plan.id]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    // Members see the receipt; unconfirmed proposals stay with the organizer.
    if (x.role !== 'owner') return r.state === 'confirmed' ? { id: r.id, state: r.state, receipt: r.receipt } : reply.code(404).send({ error: 'not_found' });
    return { id: r.id, state: r.state, expired: r.expired, expires_at: r.expires_at, digest: r.state === 'proposed' ? r.digest : undefined, proposal: r.payload, receipt: r.receipt };
  });
}
