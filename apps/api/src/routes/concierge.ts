import type { FastifyInstance } from 'fastify';
import { trackServer } from '../lib/analytics.ts';
import { z } from 'zod';
import { MEETING_LINK_HINT, conciergeInputSchema, containsUnsafeLink, findPrivateAccess, parseSaveLinkIntent, proposedActionSchema, type ProposedAction } from '@openpride/shared';
import { one, pool, q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { rateLimit, isUuid } from '../lib/security.ts';
import { runConcierge, type ConciergeResult } from '../ai/agents.ts';
import { rsvp, saveItem } from './member.ts';

/**
 * Executes one confirmed action deterministically, then reads state back from the DB
 * so the receipt reflects what actually happened (never what the model claimed).
 */
async function execute(userId: string, a: ProposedAction, runId: string): Promise<{ action: string; ok: boolean; detail: Record<string, unknown> }> {
  switch (a.type) {
    case 'save_event': {
      const ev = await one(`SELECT id, title, slug FROM events WHERE id = $1 AND status = 'published' AND visibility <> 'private'`, [a.eventId]);
      if (!ev) return { action: a.type, ok: false, detail: { reason: 'not_found', eventId: a.eventId } };
      const saved = await saveItem(userId, 'event', a.eventId);
      return { action: a.type, ok: saved, detail: { eventId: ev.id, title: ev.title, slug: ev.slug } };
    }
    case 'rsvp_event': {
      const r = await rsvp(userId, a.eventId, 'going');
      const back = await one<{ status: string }>('SELECT status FROM rsvps WHERE event_id = $1 AND user_id = $2', [a.eventId, userId]);
      return { action: a.type, ok: !('error' in r) && !!back, detail: { eventId: a.eventId, status: back?.status ?? null, error: 'error' in r ? r.error : undefined } };
    }
    case 'create_plan': {
      // Only keep event ids that exist and are visible; never trust model-supplied ids blindly.
      const valid = (await q<{ id: string }>(`SELECT id FROM events WHERE id = ANY($1::uuid[]) AND status = 'published' AND visibility <> 'private'`, [a.eventIds])).map((r) => r.id);
      const plan = await one<{ id: string }>(`INSERT INTO plans(owner_id, title, notes, starts_on, event_ids, created_by_agent_run) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [userId, a.title, a.notes, a.startsOn && /^\d{4}-\d{2}-\d{2}$/.test(a.startsOn) ? a.startsOn : null, valid, runId]);
      const back = await one('SELECT id, title, event_ids FROM plans WHERE id = $1', [plan!.id]);
      return { action: a.type, ok: !!back, detail: { planId: back?.id, title: back?.title, items: back?.event_ids?.length ?? 0 } };
    }
    case 'create_event_draft':
      // Event drafts are handed to the organiser form for human review — never created silently.
      return { action: a.type, ok: false, detail: { reason: 'use_organizer_form' } };
  }
}

export function conciergeRoutes(app: FastifyInstance) {
  app.post('/api/v1/concierge', async (req, reply) => {
    const p = conciergeInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const uid = req.user?.id ?? null;
    const ip = req.ip;
    if (!(await rateLimit(uid ? `concierge:${uid}` : `concierge-ip:${ip}`, uid ? 40 : 10, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const locale = p.data.locale ?? req.user?.locale ?? 'pt-PT';
    let city = p.data.city;
    if (!city && uid) city = (await one<{ city: string | null }>('SELECT city FROM users WHERE id = $1', [uid]))?.city ?? undefined;
    // A shared link ("save this for Saturday https://…") goes to the save_link workflow deterministically: the link is
    // never sent to a model, costs no inference budget and is only saved after the member confirms the exact proposal.
    const L = locale.startsWith('pt') ? 0 : locale.startsWith('es') ? 1 : 2;
    // Meeting-link policy v1: a room link, invitation or passcode is refused before tool dispatch, inference and chat
    // storage. Nothing about the message is kept, and the reply never repeats it.
    if (findPrivateAccess(p.data.message)) {
      return { runId: null, reply: [`Isto parece um link privado de reunião. Não o guardo nem o abro. Usa a página pública do evento.`,
        `Esto parece un enlace privado de reunión. No lo guardo ni lo abro. Usa la página pública del evento.`,
        `This looks like a private meeting link. I don't store or open it. Use the public event page.`][L],
        intent: { intent: 'other', city: city ?? null }, ai: false, events: [], resources: [], news: [], proposedActions: [], missing: [],
        steps: [{ label: 'meeting_link_refused', ok: false }], error: 'meeting_link', hint: MEETING_LINK_HINT, suggestedWorkflow: null, suggestedInput: null, signedIn: !!uid };
    }
    if (containsUnsafeLink(p.data.message)) return reply.code(422).send({ error: 'private_url' });
    const link = parseSaveLinkIntent(p.data.message);
    const result: ConciergeResult = link
      ? { reply: [`Posso guardar este link num plano. Abre “Guardar link num plano” para veres o que encontrei e confirmares.`,
          `Puedo guardar este enlace en un plan. Abre “Guardar enlace en un plan” para ver lo que encontré y confirmar.`,
          `I can save this link to a plan. Open “Save a link to a plan” to see what I found and confirm.`][L],
        intent: { intent: 'other', city: city ?? null }, ai: false, events: [], resources: [], news: [], proposedActions: [], missing: uid ? [] : ['sign_in'],
        steps: [{ label: 'link_detected', ok: true }] }
      : await runConcierge(p.data.message, { locale, city, userId: uid, tz: p.data.tz });
    let runId: string | null = null;
    if (uid) {
      const prior = p.data.runId && isUuid(p.data.runId) ? await one<{ messages: any[] }>('SELECT messages FROM agent_runs WHERE id = $1 AND user_id = $2', [p.data.runId, uid]) : null;
      const messages = [...(prior?.messages ?? []), { role: 'user', text: p.data.message.slice(0, 2000), at: new Date().toISOString() },
        { role: 'assistant', text: result.reply, at: new Date().toISOString(), ai: result.ai }];
      const status = result.proposedActions.length ? 'awaiting_confirmation' : 'completed';
      if (prior) {
        await pool.query(`UPDATE agent_runs SET messages = $3, steps = $4, proposed_actions = $5, status = $6, updated_at = now() WHERE id = $1 AND user_id = $2`,
          [p.data.runId, uid, JSON.stringify(messages), JSON.stringify(result.steps), JSON.stringify(result.proposedActions), status]);
        runId = p.data.runId!;
      } else {
        runId = (await one<{ id: string }>(`INSERT INTO agent_runs(user_id, agent, status, steps, messages, proposed_actions) VALUES ($1,'concierge',$2,$3,$4,$5) RETURNING id`,
          [uid, status, JSON.stringify(result.steps), JSON.stringify(messages), JSON.stringify(result.proposedActions)]))!.id;
      }
    }
    // Point clients at the matching verified workflow (started explicitly by the member).
    const suggestedWorkflow = link ? 'save_link' : ({ plan: 'plan_weekend', discover_events: 'explore_city', find_resources: 'find_resource', create_event: 'organize_event' } as Record<string, string>)[result.intent.intent] ?? null;
    return { runId, ...result, suggestedWorkflow, suggestedInput: link ?? null, signedIn: !!uid };
  });

  app.post('/api/v1/concierge/:runId/confirm', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { runId } = req.params as any; if (!isUuid(runId)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ actions: z.array(z.number().int().min(0).max(20)).min(1).max(10) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const run = await one<{ status: string; proposed_actions: unknown[] }>('SELECT status, proposed_actions FROM agent_runs WHERE id = $1 AND user_id = $2', [runId, u.id]);
    if (!run) return reply.code(404).send({ error: 'not_found' });
    if (run.status !== 'awaiting_confirmation') return reply.code(409).send({ error: 'nothing_to_confirm', status: run.status });
    // Claim the run atomically so a double-submit cannot execute twice.
    const claimed = await one(`UPDATE agent_runs SET status = 'running', updated_at = now() WHERE id = $1 AND user_id = $2 AND status = 'awaiting_confirmation' RETURNING id`, [runId, u.id]);
    if (!claimed) return reply.code(409).send({ error: 'already_confirmed' });
    const results = [];
    try {
      for (const i of [...new Set(p.data.actions)]) {
        const parsed = proposedActionSchema.safeParse(run.proposed_actions[i]);
        if (!parsed.success) { results.push({ action: 'unknown', ok: false, detail: { reason: 'invalid_action', index: i } }); continue; }
        results.push(await execute(u.id, parsed.data, runId));
      }
      const receipt = { executedAt: new Date().toISOString(), results };
      await pool.query(`UPDATE agent_runs SET status = 'completed', receipt = $2, updated_at = now() WHERE id = $1`, [runId, JSON.stringify(receipt)]);
      await audit(u.id, 'agent.actions_confirmed', { kind: 'agent_run', id: runId }, { count: results.length, ok: results.filter((r) => r.ok).length }, 'agent');
      trackServer('plan_created', u.id, req, results.filter((r) => r.action === 'create_plan' && r.ok).length);
      return receipt;
    } catch (e) {
      await pool.query(`UPDATE agent_runs SET status = 'failed', error = $2, updated_at = now() WHERE id = $1`, [runId, String((e as Error).message).slice(0, 300)]);
      throw e;
    }
  });

  app.post('/api/v1/concierge/:runId/cancel', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const r = await one(`UPDATE agent_runs SET status = 'cancelled', updated_at = now() WHERE id = $1 AND user_id = $2 AND status = 'awaiting_confirmation' RETURNING id`, [(req.params as any).runId, u.id]);
    return { ok: !!r };
  });

  app.get('/api/v1/concierge/history', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return { runs: await q(`SELECT id, status, messages, proposed_actions, receipt, created_at, updated_at FROM agent_runs WHERE user_id = $1 AND agent = 'concierge' ORDER BY updated_at DESC LIMIT 30`, [u.id]) };
  });
  app.delete('/api/v1/concierge/history', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    await pool.query(`DELETE FROM agent_runs WHERE user_id = $1 AND agent = 'concierge'`, [u.id]);
    return { ok: true };
  });
}
