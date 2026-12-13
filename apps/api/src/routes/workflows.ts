import { seriesChoices } from '../lib/seriesChoices.ts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { seriesSearchSchema, WORKFLOW_NAMES, workflowConfirmSchema, workflowInputSchemas, workflowReplanSchema, workflowStartSchema } from '@openpride/shared';
import { pool, q } from '../db.ts';
import { trackServer } from '../lib/analytics.ts';
import { requireUser } from '../auth.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { toolRegistryView } from '../ai/tools.ts';
import { WORKFLOWS } from '../ai/workflowDefs.ts';
import { cancelWorkflow, confirmWorkflow, getRun, replanWorkflow, resumeWorkflow, startWorkflow, RUN_COLS } from '../ai/workflows.ts';

/** Aggregate counters for a run that just reached `completed` (plans created by the run are counted too). */
function trackCompletion(run: any, userId: string, req: { headers: any }) {
  if (run?.state !== 'completed') return;
  trackServer('workflow_completed', userId, req);
  const plans = (run.receipt?.actions ?? []).filter((a: any) => a.tool === 'plans.create_private' && a.state === 'succeeded').length;
  trackServer('plan_created', userId, req, plans);
}

/** Concierge workflow API: plan → confirm → execute → verify → receipt, with resume and cancel. */
export function workflowRoutes(app: FastifyInstance) {
  app.get('/api/v1/concierge/tools', async () => ({ tools: await toolRegistryView() }));
  // Unlike workflow inputs, these transient Shortlist filters never enter run history.
  app.post('/api/v1/concierge/series-dates', async (req, reply) => {
    const user = requireUser(req, reply); if (!user) return;
    reply.header('Cache-Control', 'private, no-store');
    if (!(await rateLimit(`series-search:${user.id}`, 60, 3600))) return reply.code(429).send({ error:'rate_limited' });
    const v = seriesSearchSchema.safeParse(req.body);
    if (!v.success) return reply.code(400).send({ error:'invalid_window' });
    const result = await seriesChoices(pool, user.id, v.data);
    if (!result) return reply.code(404).send({ error:'unavailable' });
    return result;
  });

  app.get('/api/v1/concierge/workflows', async () => ({
    workflows: WORKFLOW_NAMES.map((name) => ({
      name, description: WORKFLOWS[name].description, writes: WORKFLOWS[name].writes,
      inputSchema: z.toJSONSchema(workflowInputSchemas[name], { unrepresentable: 'any', io: 'input' }),
    })),
  }));

  app.post('/api/v1/concierge/workflows/:name', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = workflowStartSchema.safeParse(req.body ?? {}); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`workflow:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await startWorkflow((req.params as any).name, u.id, p.data.input, { locale: p.data.locale ?? u.locale ?? 'pt-PT', idempotencyKey: p.data.idempotencyKey });
    if ('error' in r) return reply.code(r.error === 'unknown_workflow' ? 404 : r.error === 'key_conflict' ? 409 : 400).send(r);
    if (!r.replayed) trackCompletion(r.run, u.id, req);
    return reply.code(r.replayed ? 200 : 201).send(r);
  });

  app.get('/api/v1/concierge/runs', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const wf = (req.query as any).workflow;
    return { runs: await q(`SELECT ${RUN_COLS} FROM agent_runs WHERE user_id = $1 AND agent = 'workflow' ${typeof wf === 'string' && wf ? 'AND workflow = $2' : ''}
      ORDER BY updated_at DESC LIMIT 30`, typeof wf === 'string' && wf ? [u.id, wf] : [u.id]) };
  });

  app.get('/api/v1/concierge/runs/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const run = await getRun(id, u.id);
    return run ? { run } : reply.code(404).send({ error: 'not_found' });
  });

  app.post('/api/v1/concierge/runs/:id/confirm', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = workflowConfirmSchema.safeParse(req.body ?? {}); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`workflow-exec:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await confirmWorkflow(id, u.id, p.data.steps, p.data.digest);
    if ('error' in r) return reply.code(r.error === 'not_found' ? 404 : 409).send(r);
    trackCompletion(r.run, u.id, req);
    return r;
  });

  /** Replan from an existing run with edited filters or set-aside events; revokes an unconfirmed original. */
  app.post('/api/v1/concierge/runs/:id/replan', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = workflowReplanSchema.safeParse(req.body ?? {}); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`workflow:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await replanWorkflow(id, u.id, p.data.input, p.data.locale ?? u.locale ?? 'pt-PT');
    if ('error' in r) return reply.code(r.error === 'not_found' ? 404 : r.error === 'invalid_input' ? 400 : 409).send(r);
    return reply.code(201).send(r);
  });

  app.post('/api/v1/concierge/runs/:id/resume', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`workflow-exec:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await resumeWorkflow(id, u.id);
    if ('error' in r) return reply.code(r.error === 'not_found' ? 404 : 409).send(r);
    trackCompletion((r as any).run, u.id, req);
    return r;
  });

  app.post('/api/v1/concierge/runs/:id/cancel', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await cancelWorkflow(id, u.id);
    if ('error' in r) return reply.code(r.error === 'not_found' ? 404 : 409).send(r);
    return r;
  });
}
