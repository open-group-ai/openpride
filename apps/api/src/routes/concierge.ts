import { canAttend } from '../ai/outing.ts';
import { optionsFor } from '../lib/attendance.ts';
import { pickLocale } from './auth.ts';
import { memberAiUsage } from '../ai/gateway.ts';
import type { FastifyInstance } from 'fastify';
import { trackServer } from '../lib/analytics.ts';
import { z } from 'zod';
import { MEETING_LINK_HINT, conciergeInputSchema, containsUnsafeLink, findPrivateAccess, parseSaveLinkIntent, proposedActionSchema, type ProposedAction } from '@openpride/shared';
import { isProd } from '../config.ts';
import { addPlanItem } from './plans.ts';
import { referencedEvents } from '../ai/workflows.ts';
import { one, pool, q, tx, type Q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { rateLimit, isUuid } from '../lib/security.ts';
import { runConcierge, type ConciergeResult } from '../ai/agents.ts';
import { rsvp, saveItem } from './member.ts';

/**
 * Executes one confirmed action deterministically, then reads state back from the DB
 * so the receipt reflects what actually happened (never what the model claimed).
 */
async function execute(userId: string, a: ProposedAction, runId: string, c: Q): Promise<{ action: string; ok: boolean; detail: Record<string, unknown> }> {
  switch (a.type) {
    case 'save_event': {
      const ev = await one(`SELECT id, title, slug FROM events WHERE id = $1 AND status = 'published' AND visibility <> 'private'`, [a.eventId], c);
      if (!ev) return { action: a.type, ok: false, detail: { reason: 'not_found', eventId: a.eventId } };
      const saved = await saveItem(userId, 'event', a.eventId, c);
      return { action: a.type, ok: saved, detail: { eventId: ev.id, title: ev.title, slug: ev.slug } };
    }
    case 'rsvp_event': {
      const r = await rsvp(userId, a.eventId, 'going', c);
      const back = await one<{ status: string }>('SELECT status FROM rsvps WHERE event_id = $1 AND user_id = $2', [a.eventId, userId], c);
      return { action: a.type, ok: !('error' in r) && !!back, detail: { eventId: a.eventId, status: back?.status ?? null, error: 'error' in r ? r.error : undefined } };
    }
    case 'create_plan': {
      // The locked source set was validated as a whole. Populate the same items used by calendar and change alerts.
      const plan = await one<{ id: string }>(`INSERT INTO plans(owner_id, title, notes, starts_on, created_by_agent_run) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [userId, a.title, a.notes, a.startsOn && /^\d{4}-\d{2}-\d{2}$/.test(a.startsOn) ? a.startsOn : null, runId], c);
      for (const refId of new Set(a.eventIds)) await addPlanItem(plan!.id, userId, { kind: 'event', refId }, c);
      const back = await one('SELECT id, title, event_ids FROM plans WHERE id = $1 AND owner_id = $2', [plan!.id, userId], c);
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
    const locale = p.data.locale ?? req.user?.locale ?? pickLocale(req.headers['accept-language']) ?? 'pt-PT';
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
    // Skip remaining steps and history writes if the client leaves during planning.
    const controller = new AbortController();
    const stop = () => controller.abort();
    reply.raw.once('close', stop);
    if (reply.raw.destroyed) stop();
    let result: ConciergeResult;
    try {
      result = link
        ? { reply: [`Posso guardar este link num plano. Abre “Guardar link num plano” para veres o que encontrei e confirmares.`,
            `Puedo guardar este enlace en un plan. Abre “Guardar enlace en un plan” para ver lo que encontré y confirmar.`,
            `I can save this link to a plan. Open “Save a link to a plan” to see what I found and confirm.`][L],
          intent: { intent: 'other', city: city ?? null }, ai: false, events: [], resources: [], news: [], proposedActions: [], missing: uid ? [] : ['sign_in'],
          steps: [{ label: 'link_detected', ok: true }] }
        : await runConcierge(p.data.message, { locale, city, userId: uid, tz: p.data.tz, signal: controller.signal });
      controller.signal.throwIfAborted();
    } catch (error) {
      if (controller.signal.aborted) return;
      throw error;
    } finally {
      reply.raw.off('close', stop);
    }
    let runId: string | null = null;
    if (uid) {
      runId = await tx(async c => {
        // An old tab can never confirm a different turn's action by index.
        const prior = p.data.runId && isUuid(p.data.runId) ? await one<{ messages: any[]; status: string }>(
          `SELECT messages, status FROM agent_runs WHERE id = $1 AND user_id = $2 AND agent = 'concierge' AND workflow IS NULL FOR UPDATE`, [p.data.runId, uid], c) : null;
        if (prior?.status === 'awaiting_confirmation') {
          await c.query("UPDATE agent_runs SET status = 'cancelled', updated_at = now() WHERE id = $1", [p.data.runId]);
        }
        const messages = [...(prior?.messages ?? []).slice(-58), { role: 'user', text: p.data.message.slice(0, 2000), at: new Date().toISOString() },
          { role: 'assistant', text: result.reply, at: new Date().toISOString(), ai: result.ai }];
        const status = result.proposedActions.length ? 'awaiting_confirmation' : 'completed';
        const modes = Object.fromEntries(result.events.filter(e => e.matched_mode).map(e => [e.id, e.matched_mode]));
        const revisions = Object.fromEntries(result.events.map(e => [e.id, e.revision]));
        return (await one<{ id: string }>(`INSERT INTO agent_runs(user_id, agent, status, steps, messages, proposed_actions, output, confirm_expires_at)
          VALUES ($1,'concierge',$2,$3,$4,$5,$6,now() + interval '30 minutes') RETURNING id`,
          [uid, status, JSON.stringify(result.steps), JSON.stringify(messages), JSON.stringify(result.proposedActions), JSON.stringify({ revisions, modes })], c))!.id;
      });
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
    const selected = [...new Set(p.data.actions)].sort((a, b) => a - b);
    const outcome = await tx(async c => {
      const run = await one(`SELECT status, proposed_actions, receipt, output, confirm_expires_at > now() AS fresh FROM agent_runs
        WHERE id = $1 AND user_id = $2 AND agent = 'concierge' AND workflow IS NULL FOR UPDATE`, [runId, u.id], c);
      if (!run) return { error: 'not_found' };
      if (run.status === 'completed' && run.receipt && JSON.stringify(run.receipt.selected) === JSON.stringify(selected)) {
        return { receipt: run.receipt, replay: true };
      }
      if (run.status !== 'awaiting_confirmation') return { error: 'nothing_to_confirm' };
      const actions: ProposedAction[] = [];
      for (const i of selected) {
        const parsed = proposedActionSchema.safeParse(run.proposed_actions[i]);
        if (!parsed.success) return { error: 'invalid' };
        actions.push(parsed.data);
      }
      const ids = referencedEvents(actions);
      const planning = actions.some(a => a.type === 'create_plan');
      const sources = await q(`SELECT id, revision, starts_at FROM events WHERE id = ANY($1::uuid[]) AND status = 'published'
        AND visibility = 'public' AND stale_hidden_at IS NULL AND coalesce(ends_at,starts_at) >= now()
        AND (NOT $2 OR NOT is_demo) ORDER BY id FOR UPDATE`, [ids, isProd || planning], c);
      const options = planning ? await optionsFor(ids, c) : null;
      const now = Date.now();
      const unavailable = options && sources.some(e => +new Date(e.starts_at) <= now ||
        !canAttend(options.get(e.id), run.output?.modes?.[e.id], now));
      if (!run.fresh || unavailable || sources.length !== ids.length || sources.some(e => run.output?.revisions?.[e.id] !== e.revision)) {
        await c.query("UPDATE agent_runs SET status = 'cancelled', updated_at = now() WHERE id = $1", [runId]);
        return { error: 'proposal_changed' };
      }
      const results = [];
      for (const action of actions) results.push(await execute(u.id, action, runId, c));
      const receipt = { executedAt: new Date().toISOString(), selected, results };
      await c.query(`UPDATE agent_runs SET status = 'completed', receipt = $2, updated_at = now() WHERE id = $1`, [runId, JSON.stringify(receipt)]);
      await audit(u.id, 'agent.actions_confirmed', { kind: 'agent_run', id: runId },
        { count: results.length, ok: results.filter(r => r.ok).length }, 'agent', c);
      return { receipt, replay: false };
    });
    if (!outcome.receipt) return reply.code(outcome.error === 'not_found' ? 404 : outcome.error === 'invalid' ? 400 : 409).send({ error: outcome.error });
    if (!outcome.replay) trackServer('plan_created', u.id, req,
      outcome.receipt.results.filter((r: { action: string; ok: boolean }) => r.action === 'create_plan' && r.ok).length);
    return outcome.receipt;
  });

  app.post('/api/v1/concierge/:runId/cancel', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const r = await one(`UPDATE agent_runs SET status = 'cancelled', updated_at = now() WHERE id = $1 AND user_id = $2 AND agent = 'concierge' AND workflow IS NULL AND status = 'awaiting_confirmation' RETURNING id`, [(req.params as any).runId, u.id]);
    return { ok: !!r };
  });

  app.get('/api/v1/me/ai-usage', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    reply.header('Cache-Control', 'private, no-store');
    return memberAiUsage(u.id);
  });

  app.get('/api/v1/concierge/history', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return { runs: await q(`SELECT id, status, messages, proposed_actions, receipt, created_at, updated_at FROM agent_runs WHERE user_id = $1 AND agent = 'concierge' AND workflow IS NULL ORDER BY updated_at DESC LIMIT 30`, [u.id]) };
  });
  app.delete('/api/v1/concierge/history', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    await pool.query(`DELETE FROM agent_runs WHERE user_id = $1 AND agent = 'concierge' AND workflow IS NULL`, [u.id]);
    return { ok: true };
  });
}
