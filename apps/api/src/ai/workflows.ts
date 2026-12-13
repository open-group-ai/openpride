import { createHash } from 'node:crypto';
import { z } from 'zod';
import { WORKFLOW_NAMES, workflowInputSchemas, type WorkflowName, type WorkflowState } from '@openpride/shared';
import { one, pool, q, tx } from '../db.ts';
import { audit } from '../lib/audit.ts';
import { getTool, ToolError, type ToolCtx, type ToolDef } from './tools.ts';
import { WORKFLOWS } from './workflowDefs.ts';

/* ------------------------------------------------------------------ */
/* State machine                                                       */
/* ------------------------------------------------------------------ */
/** Plan → approval → execution → verification are separate states. failed → executing is a resume. */
export const TRANSITIONS: Record<WorkflowState, readonly WorkflowState[]> = {
  planning: ['awaiting_confirmation', 'completed', 'failed', 'cancelled'],
  awaiting_confirmation: ['executing', 'cancelled', 'failed'],
  executing: ['executing', 'verifying', 'failed', 'cancelled'],
  verifying: ['verifying', 'completed', 'failed'],
  completed: [],
  failed: ['executing', 'cancelled'],
  cancelled: [],
};
export const canTransition = (from: WorkflowState, to: WorkflowState) => TRANSITIONS[from].includes(to);
export const TERMINAL: WorkflowState[] = ['completed', 'cancelled'];
const fromStates = (to: WorkflowState) => (Object.keys(TRANSITIONS) as WorkflowState[]).filter((s) => canTransition(s, to));

/** Atomic, guarded transition: only succeeds if the run is currently in a state allowed to move to `to`. */
async function transition(runId: string, to: WorkflowState, extra = '', params: unknown[] = []) {
  const r = await one<{ id: string }>(`UPDATE agent_runs SET state = $2, status = $3, updated_at = now() ${extra}
    WHERE id = $1 AND state = ANY($4::text[]) RETURNING id`, [runId, to, legacyStatus(to), fromStates(to), ...params]);
  return !!r;
}
/** agent_runs.status keeps its original vocabulary for existing clients. */
export const legacyStatus = (s: WorkflowState) =>
  s === 'awaiting_confirmation' ? 'awaiting_confirmation' : s === 'completed' ? 'completed' : s === 'failed' ? 'failed' : s === 'cancelled' ? 'cancelled' : 'running';

/* ------------------------------------------------------------------ */
/* Tool execution with timeouts, bounded retries and budgets          */
/* ------------------------------------------------------------------ */
export class BudgetExceeded extends Error {}
const LEASE_SECONDS = 120;
/** A proposal can be confirmed for this long; after that the member replans (fresh data, fresh digest). */
export const CONFIRM_TTL_MIN = 30;

/** Canonical JSON (sorted keys) so the digest is stable across key order. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as any)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
/** Binds a confirmation to the run, the account and the exact proposed write payload. */
export const confirmDigest = (runId: string, userId: string, steps: { seq: number; tool: string; input: unknown }[]) =>
  createHash('sha256').update(canonical({ runId, userId, steps: [...steps].sort((a, b) => a.seq - b.seq).map((s) => ({ seq: s.seq, tool: s.tool, input: s.input })) })).digest('hex');
const pendingWrites = (runId: string) => q<{ seq: number; tool: string; input: unknown }>(`SELECT seq, tool, input FROM agent_steps WHERE run_id = $1 AND phase = 'execute' AND state = 'pending' ORDER BY seq`, [runId]);

export async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: NodeJS.Timeout;
  return Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new ToolError('timeout', true)), ms); })]).finally(() => clearTimeout(t));
}
/** Exponential backoff schedule (ms) for retryable failures; bounded by the tool's maxAttempts. */
export const backoffMs = (attempt: number) => Math.min(2000, 150 * 2 ** (attempt - 1));

type Usage = { aiCalls: number; toolCalls: number };
type Budget = { maxAiCalls: number; maxToolCalls: number };

export type PlanCtx = {
  userId: string; locale: string; runId: string;
  call: <T = any>(tool: string, input: unknown) => Promise<T>;
  t: (pt: string, es: string, en: string) => string;
};
export type Proposal = { tool: string; input: Record<string, unknown>; label: string };
export type PlanResult = {
  outcome: 'proposed' | 'answered' | 'needs_input' | 'no_data' | 'provider_unavailable';
  reply: string; findings: Record<string, unknown>; missing: string[]; proposals: Proposal[];
};
export type WorkflowDef = {
  name: WorkflowName; description: string; writes: string[];
  plan: (ctx: PlanCtx, input: any) => Promise<PlanResult>;
};

const strip = (out: any, tool: ToolDef) => {
  if (!out || typeof out !== 'object' || !tool.secretOutputKeys?.length) return out;
  const c = { ...out }; for (const k of tool.secretOutputKeys) if (k in c) c[k] = '[returned_once]';
  return c;
};

/** Run a read tool during planning; recorded as a plan-phase step. */
async function runReadStep(runId: string, seq: number, tool: ToolDef, rawInput: unknown, ctx: ToolCtx, usage: Usage, budget: Budget) {
  if (++usage.toolCalls > budget.maxToolCalls) throw new BudgetExceeded('tool_budget');
  const input = tool.input.parse(rawInput);
  const step = await one<{ id: number }>(`INSERT INTO agent_steps(run_id, seq, phase, tool, state, input, started_at) VALUES ($1,$2,'plan',$3,'running',$4,now()) RETURNING id`,
    [runId, seq, tool.name, JSON.stringify(input)]);
  let lastErr: unknown;
  for (let attempt = 1; attempt <= tool.maxAttempts; attempt++) {
    try {
      const out = tool.output.parse(await withTimeout(tool.run(ctx, input), tool.timeoutMs));
      await pool.query(`UPDATE agent_steps SET state = 'succeeded', output = $2, attempts = $3, finished_at = now() WHERE id = $1`, [step!.id, JSON.stringify(summarise(out)), attempt]);
      return out;
    } catch (e) {
      lastErr = e;
      if (e instanceof ToolError && !e.retryable) break;
      if (attempt < tool.maxAttempts) await new Promise((r) => setTimeout(r, backoffMs(attempt)));
    }
  }
  await pool.query(`UPDATE agent_steps SET state = 'failed', error = $2, attempts = attempts + 1, finished_at = now() WHERE id = $1`, [step!.id, errCode(lastErr)]);
  throw lastErr;
}
/** Persist only a compact summary of large read outputs (counts and ids), not full listings. */
function summarise(out: any) {
  if (!out || typeof out !== 'object') return out;
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(out)) r[k] = Array.isArray(v) ? { count: v.length, ids: v.slice(0, 20).map((x: any) => x?.id ?? null) } : v;
  return r;
}
const errCode = (e: unknown) => (e instanceof ToolError ? e.code : e instanceof BudgetExceeded ? 'budget_exceeded' : e instanceof z.ZodError ? 'schema_violation' : String((e as Error)?.message ?? e).slice(0, 200));

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */
export const RUN_COLS = `id, workflow, state, status, input, output, receipt, error, attempts, max_attempts, budget, usage, idempotency_key,
  confirmed_at, cancel_requested_at, created_at, updated_at, confirm_digest, confirm_expires_at, confirm_method, replanned_from`;

export async function getRun(runId: string, userId: string) {
  const run = await one(`SELECT ${RUN_COLS} FROM agent_runs WHERE id = $1 AND user_id = $2 AND agent = 'workflow'`, [runId, userId]);
  if (!run) return null;
  const steps = await q(`SELECT seq, phase, tool, state, requires_confirmation, input, output, attempts, error, started_at, finished_at FROM agent_steps WHERE run_id = $1 ORDER BY seq`, [runId]);
  return { ...run, steps };
}

export async function startWorkflow(name: string, userId: string, rawInput: unknown, opts: { locale: string; idempotencyKey?: string; replannedFrom?: string }) {
  if (!(WORKFLOW_NAMES as readonly string[]).includes(name)) return { error: 'unknown_workflow' as const };
  const parsed = (workflowInputSchemas as Record<string, z.ZodType>)[name].safeParse(rawInput);
  if (!parsed.success) return { error: 'invalid_input' as const, issues: parsed.error.issues.map((i) => i.path.join('.') || i.message) };
  if (name === 'series_date' && !opts.idempotencyKey) return { error: 'key_required' as const };
  const def = WORKFLOWS[name as WorkflowName];
  const created = await one<{ id: string; budget: Budget }>(`INSERT INTO agent_runs(user_id, agent, status, state, workflow, input, idempotency_key, replanned_from)
    VALUES ($1,'workflow','running','planning',$2,$3,$4,$5) ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING id, budget`,
    [userId, name, JSON.stringify(parsed.data), opts.idempotencyKey ?? null, opts.replannedFrom ?? null]);
  if (!created) { // concurrent duplicate start with the same key
    const existing = await one<{ id: string }>(`SELECT id FROM agent_runs WHERE user_id = $1 AND idempotency_key = $2
      AND workflow=$3 AND (workflow <> 'series_date' OR input=$4::jsonb)`, [userId,opts.idempotencyKey,name,JSON.stringify(parsed.data)]);
    if (!existing) return { error:'key_conflict' as const };
    return { run: await getRun(existing.id, userId), replayed: true };
  }
  const runId = created.id;
  const usage: Usage = { aiCalls: 0, toolCalls: 0 };
  const budget = created.budget;
  let seq = 0;
  const toolCtx: ToolCtx = { userId, locale: opts.locale, runId, client: pool, onAiCall: () => { if (++usage.aiCalls > budget.maxAiCalls) throw new BudgetExceeded('ai_budget'); } };
  const L = opts.locale.startsWith('pt') ? 0 : opts.locale.startsWith('es') ? 1 : 2;
  const ctx: PlanCtx = {
    userId, locale: opts.locale, runId, t: (pt, es, en) => [pt, es, en][L],
    call: async (toolName, input) => {
      const tool = getTool(toolName);
      if (!tool || tool.write) throw new ToolError('not_a_read_tool', false); // writes only after confirmation
      return runReadStep(runId, seq++, tool, input, toolCtx, usage, budget) as Promise<any>;
    },
  };
  try {
    const plan = await def.plan(ctx, parsed.data);
    const proposals = [];
    const seqOf: number[] = [];
    for (const p of plan.proposals) {
      const tool = getTool(p.tool)!;
      const s = seq++;
      seqOf.push(s);
      // "$proposal:<index>.<key>" → "$step:<seq>.<key>" so later writes can depend on earlier ones.
      p.input = Object.fromEntries(Object.entries(p.input).map(([k, v]) => [k, typeof v === 'string' ? v.replace(/^\$proposal:(\d+)\./, (_, i) => `$step:${seqOf[Number(i)]}.`) : v]));
      await pool.query(`INSERT INTO agent_steps(run_id, seq, phase, tool, state, requires_confirmation, input, idempotency_key) VALUES ($1,$2,'execute',$3,'pending',$4,$5,$6)`,
        [runId, s, p.tool, tool.requiresConfirmation, JSON.stringify(p.input), `${runId}:${s}`]);
      proposals.push({ seq: s, tool: p.tool, label: p.label, provider: tool.provider, scope: tool.scope, requiresConfirmation: tool.requiresConfirmation, input: p.input });
    }
    // §3.5 Bind the proposal to the exact revisions of the events it would write about; confirmation rechecks them.
    const sources = proposals.length ? await sourceRevisions(proposals.map((p) => p.input)) : [];
    const output = { outcome: plan.outcome, reply: plan.reply, findings: plan.findings, missing: plan.missing, proposals, sources };
    const next: WorkflowState = proposals.length ? 'awaiting_confirmation' : 'completed';
    const digest = proposals.length ? confirmDigest(runId, userId, await pendingWrites(runId)) : null;
    await transition(runId, next, `, output = $5, usage = $6, confirm_digest = $7, confirm_expires_at = CASE WHEN $7::text IS NULL THEN NULL ELSE now() + interval '${CONFIRM_TTL_MIN} minutes' END`,
      [JSON.stringify(output), JSON.stringify(usage), digest]);
    await audit(userId, 'workflow.planned', { kind: 'agent_run', id: runId }, { workflow: name, proposals: proposals.length, outcome: plan.outcome }, 'agent');
  } catch (e) {
    await transition(runId, 'failed', `, error = $5, usage = $6`, [errCode(e), JSON.stringify(usage)]);
  }
  return { run: await getRun(runId, userId), replayed: false };
}


/** Event ids a proposal input refers to: plan items of kind "event" and any eventId / eventIds field (bounded walk). */
export function referencedEvents(inputs: unknown[]): string[] {
  const out = new Set<string>();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const walk = (v: unknown, depth: number) => {
    if (!v || typeof v !== 'object' || depth > 5 || out.size > 200) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    const o = v as Record<string, unknown>;
    if (o.kind === 'event' && typeof o.refId === 'string' && uuid.test(o.refId)) out.add(o.refId);
    if (typeof o.eventId === 'string' && uuid.test(o.eventId)) out.add(o.eventId);
    if (Array.isArray(o.eventIds)) for (const x of o.eventIds) if (typeof x === 'string' && uuid.test(x)) out.add(x);
    for (const x of Object.values(o)) walk(x, depth + 1);
  };
  walk(inputs, 0);
  return [...out];
}

async function sourceRevisions(inputs: unknown[]) {
  const ids = referencedEvents(inputs);
  if (!ids.length) return [];
  return q<{ eventId: string; revision: number; status: string }>(`SELECT id AS "eventId", revision, status FROM events WHERE id = ANY($1::uuid[]) ORDER BY id`, [ids]);
}

/** Sources recorded at planning time that no longer hold: changed revision, cancelled/unpublished, hidden as stale, or deleted. */
async function staleSources(runId: string): Promise<{ eventId: string; reason: 'changed' | 'cancelled' | 'unavailable' }[]> {
  const run = await one<{ sources: { eventId: string; revision: number; status: string }[] | null }>(`SELECT output->'sources' AS sources FROM agent_runs WHERE id = $1`, [runId]);
  const src = Array.isArray(run?.sources) ? run!.sources : [];
  if (!src.length) return [];
  const now = new Map((await q<{ id: string; revision: number; status: string; hidden: boolean }>(
    `SELECT id, revision, status, stale_hidden_at IS NOT NULL AS hidden FROM events WHERE id = ANY($1::uuid[])`, [src.map((x) => x.eventId)])).map((r) => [r.id, r]));
  const out: { eventId: string; reason: 'changed' | 'cancelled' | 'unavailable' }[] = [];
  for (const x of src) {
    const e = now.get(x.eventId);
    if (!e || e.hidden || (e.status !== x.status && e.status !== 'cancelled')) out.push({ eventId: x.eventId, reason: 'unavailable' });
    else if (e.status === 'cancelled' && x.status !== 'cancelled') out.push({ eventId: x.eventId, reason: 'cancelled' });
    else if (e.revision !== x.revision) out.push({ eventId: x.eventId, reason: 'changed' });
  }
  return out;
}

/**
 * Member confirms some or all proposed write steps; execution then runs to verification.
 * The confirmation is exact: it must name this account's run, match the digest of the payload that was shown
 * (recomputed from storage, so a changed payload cannot run) and arrive before expiry. Clients that predate the
 * digest (iOS 1.0.0) still get the account, payload-integrity and expiry checks; the receipt records the method.
 */
export async function confirmWorkflow(runId: string, userId: string, selected?: number[], digest?: string) {
  const run = await one<{ workflow: string; state: WorkflowState; confirm_digest: string | null; expired: boolean }>(
    `SELECT workflow, state, confirm_digest, (confirm_expires_at IS NOT NULL AND confirm_expires_at < now()) AS expired FROM agent_runs WHERE id = $1 AND user_id = $2 AND agent = 'workflow'`, [runId, userId]);
  if (!run) return { error: 'not_found' as const };
  if (run.state !== 'awaiting_confirmation') return { error: 'nothing_to_confirm' as const, state: run.state };
  if (run.workflow === "series_date" && !digest) return { error: "confirmation_mismatch" as const, state: run.state };
  if (run.expired) return { error: 'confirmation_expired' as const, state: run.state };
  const pending = await pendingWrites(runId);
  if (!run.confirm_digest || confirmDigest(runId, userId, pending) !== run.confirm_digest) return { error: 'confirmation_mismatch' as const, state: run.state };
  if (digest !== undefined && digest !== run.confirm_digest) return { error: 'confirmation_mismatch' as const, state: run.state };
  if (selected && (!selected.length || selected.some((s) => !pending.some((p) => p.seq === s)))) return { error: 'invalid_steps' as const, state: run.state };
  // §3.5 A proposal is stale once an event it names changed, was cancelled or stopped being available: it is revoked
  // (never executed) and the member replans from fresh data.
  const stale = await staleSources(runId);
  if (stale.length) {
    await transition(runId, 'cancelled', `, cancel_requested_at = now(), confirm_digest = NULL, error = 'proposal_stale'`);
    await pool.query(`UPDATE agent_steps SET state = 'skipped' WHERE run_id = $1 AND state = 'pending'`, [runId]);
    await audit(userId, 'workflow.stale', { kind: 'agent_run', id: runId }, { changed: stale.length }, 'agent');
    return { error: 'proposal_stale' as const, state: 'cancelled' as const, changed: stale };
  }
  const method = digest ? 'digest' : 'legacy_no_digest';
  // Only one confirmer may acquire this proposal. The general transition also
  // allows executing → executing for lease recovery, which would race two clients.
  const claimed = await one(`UPDATE agent_runs SET state='executing', status='running', updated_at=now(),
    confirmed_at=now(), confirm_method=$3, attempts=attempts+1, lease_until=now()+interval '${LEASE_SECONDS} seconds'
    WHERE id=$1 AND user_id=$2 AND state='awaiting_confirmation' AND confirm_digest=$4
    AND cancel_requested_at IS NULL AND confirm_expires_at>clock_timestamp() RETURNING id`, [runId,userId,method,run.confirm_digest]);
  if (!claimed) return { error: 'already_confirmed' as const };
  if (selected) await pool.query(`UPDATE agent_steps SET state = 'skipped' WHERE run_id = $1 AND phase = 'execute' AND state = 'pending' AND NOT (seq = ANY($2::int[]))`, [runId, selected]);
  await audit(userId, 'workflow.confirmed', { kind: 'agent_run', id: runId }, { steps: selected ?? 'all', method }, 'user');
  return executeRun(runId, userId);
}

/**
 * Replan with edited inputs (structured selection: exclude events, change window, budget, buffer). The new run is
 * planned from fresh data with a fresh digest; an unconfirmed original is cancelled, which revokes its confirmation.
 */
export async function replanWorkflow(runId: string, userId: string, patch: Record<string, unknown>, locale: string) {
  const run = await one<{ state: WorkflowState; workflow: string; input: Record<string, unknown> }>(`SELECT state, workflow, input FROM agent_runs WHERE id = $1 AND user_id = $2 AND agent = 'workflow'`, [runId, userId]);
  if (!run) return { error: 'not_found' as const };
  if (!REPLANNABLE.includes(run.workflow)) return { error: 'not_replannable' as const, state: run.state };
  if (run.state === 'executing' || run.state === 'verifying' || run.state === 'planning') return { error: 'busy' as const, state: run.state };
  const input = Object.fromEntries(Object.entries({ ...run.input, ...patch }).filter(([, v]) => v !== null && v !== undefined));
  const parsed = (workflowInputSchemas as Record<string, z.ZodType>)[run.workflow].safeParse(input);
  if (!parsed.success) return { error: 'invalid_input' as const, issues: parsed.error.issues.map((i) => i.path.join('.') || i.message) };
  if (run.state === 'awaiting_confirmation') {
    await transition(runId, 'cancelled', `, cancel_requested_at = now(), confirm_digest = NULL`);
    await pool.query(`UPDATE agent_steps SET state = 'skipped' WHERE run_id = $1 AND state = 'pending'`, [runId]);
  }
  await audit(userId, 'workflow.replanned', { kind: 'agent_run', id: runId }, { keys: Object.keys(patch) }, 'user');
  return startWorkflow(run.workflow, userId, parsed.data, { locale, replannedFrom: runId });
}
export const REPLANNABLE = ['plan_weekend', 'plan_with_friends', 'explore_city'];

/** Resume after a failure or a process restart (expired lease). Succeeded steps are never re-run. */
export async function resumeWorkflow(runId: string, userId: string) {
  const run = await one<{ state: WorkflowState; attempts: number; max_attempts: number; confirmed_at: string | null; lease_expired: boolean }>(
    `SELECT state, attempts, max_attempts, confirmed_at, (lease_until IS NULL OR lease_until < now()) AS lease_expired FROM agent_runs WHERE id = $1 AND user_id = $2 AND agent = 'workflow'`, [runId, userId]);
  if (!run) return { error: 'not_found' as const };
  if (!run.confirmed_at) return { error: 'not_confirmed' as const, state: run.state };
  const resumable = run.state === 'failed' || ((run.state === 'executing' || run.state === 'verifying') && run.lease_expired);
  if (!resumable) return { error: 'not_resumable' as const, state: run.state };
  if (run.attempts >= run.max_attempts) return { error: 'attempts_exhausted' as const, state: run.state };
  const claimed = await one(`UPDATE agent_runs SET state = 'executing', status = 'running', attempts = attempts + 1, error = NULL, lease_until = now() + interval '${LEASE_SECONDS} seconds', updated_at = now()
    WHERE id = $1 AND state = $2 AND attempts = $3 RETURNING id`, [runId, run.state, run.attempts]);
  if (!claimed) return { error: 'already_running' as const };
  return executeRun(runId, userId);
}

export async function cancelWorkflow(runId: string, userId: string) {
  const run = await one<{ state: WorkflowState }>(`SELECT state FROM agent_runs WHERE id = $1 AND user_id = $2 AND agent = 'workflow'`, [runId, userId]);
  if (!run) return { error: 'not_found' as const };
  if (run.state === 'executing') {
    // Cooperative cancellation: the engine stops before the next step; completed steps stay in the receipt.
    await pool.query(`UPDATE agent_runs SET cancel_requested_at = now(), updated_at = now() WHERE id = $1`, [runId]);
    return { ok: true, state: 'executing' as const, cancelRequested: true };
  }
  if (!canTransition(run.state, 'cancelled')) return { error: 'not_cancellable' as const, state: run.state };
  const ok = await transition(runId, 'cancelled', `, cancel_requested_at = now(), confirm_digest = NULL`);
  if (ok) await pool.query(`UPDATE agent_steps SET state = 'skipped' WHERE run_id = $1 AND state IN ('pending','failed')`, [runId]);
  await audit(userId, 'workflow.cancelled', { kind: 'agent_run', id: runId }, {}, 'user');
  return { ok, state: 'cancelled' as const };
}

/** Resolve "$step:<seq>.<key>" placeholders from earlier step outputs (e.g. planId for an invite). */
export function resolveRefs(input: Record<string, unknown>, outputs: Map<number, any>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    const m = typeof v === 'string' ? v.match(/^\$step:(\d+)\.(\w+)$/) : null;
    if (m) {
      const val = outputs.get(Number(m[1]))?.[m[2]];
      if (val === undefined) throw new ToolError('dependency_not_completed', false);
      out[k] = val;
    } else out[k] = v;
  }
  return out;
}

async function executeRun(runId: string, userId: string) {
  const run = await one<{ locale: string | null; workflow: string; usage: Usage; budget: Budget }>(`SELECT u.locale, r.workflow, r.usage, r.budget FROM agent_runs r JOIN users u ON u.id = r.user_id WHERE r.id = $1`, [runId]);
  const steps = await q(`SELECT id, seq, tool, state, input, output FROM agent_steps WHERE run_id = $1 AND phase = 'execute' ORDER BY seq`, [runId]);
  const outputs = new Map<number, any>(steps.filter((s) => s.state === 'succeeded').map((s) => [s.seq, s.output]));
  const fresh = new Map<number, any>(); // unredacted outputs returned once in this response
  const usage = run!.usage;
  for (const s of steps) {
    if (s.state === 'succeeded' || s.state === 'skipped') continue;
    if ((await one(`SELECT cancel_requested_at IS NOT NULL AS c FROM agent_runs WHERE id = $1`, [runId]))?.c) {
      await pool.query(`UPDATE agent_steps SET state = 'skipped' WHERE run_id = $1 AND phase = 'execute' AND state IN ('pending','failed')`, [runId]);
      await transition(runId, 'cancelled', `, receipt = $5`, [JSON.stringify(await buildReceipt(runId, userId, 'cancelled'))]);
      return { run: await getRun(runId, userId), returnedOnce: Object.fromEntries(fresh) };
    }
    const tool = getTool(s.tool)!;
    if (++usage.toolCalls > run!.budget.maxToolCalls) return fail(runId, userId, 'budget_exceeded', fresh);
    let lastErr: unknown = null; let done = false;
    for (let attempt = 1; attempt <= tool.maxAttempts && !done; attempt++) {
      try {
        const input = tool.input.parse(resolveRefs(s.input, outputs));
        // Write + step record commit in one transaction: a retry or resume can never duplicate the write.
        const out = await tx(async (c) => {
          await c.query(`SET LOCAL statement_timeout = ${Math.max(1000, tool.timeoutMs)}`);
          const lock = (await c.query(`SELECT state FROM agent_steps WHERE id = $1 FOR UPDATE`, [s.id])).rows[0];
          if (lock.state === 'succeeded') return null;
          const o = tool.output.parse(await withTimeout(tool.run({ userId, locale: run!.locale ?? 'pt-PT', runId, client: c }, input), tool.timeoutMs));
          await c.query(`UPDATE agent_steps SET state = 'succeeded', input = $2, output = $3, attempts = attempts + 1, error = NULL, started_at = coalesce(started_at, now()), finished_at = now() WHERE id = $1`,
            [s.id, JSON.stringify(input), JSON.stringify(strip(o, tool))]);
          return o;
        });
        if (out) { outputs.set(s.seq, out); fresh.set(s.seq, out); }
        else outputs.set(s.seq, (await one('SELECT output FROM agent_steps WHERE id = $1', [s.id]))?.output);
        done = true;
      } catch (e) {
        lastErr = e;
        await pool.query(`UPDATE agent_steps SET state = 'failed', attempts = attempts + 1, error = $2 WHERE id = $1`, [s.id, errCode(e)]);
        if ((e instanceof ToolError && !e.retryable) || e instanceof z.ZodError) break;
        if (attempt < tool.maxAttempts) await new Promise((r) => setTimeout(r, backoffMs(attempt)));
      }
    }
    if (!done) return fail(runId, userId, errCode(lastErr), fresh);
    await pool.query(`UPDATE agent_runs SET lease_until = now() + interval '${LEASE_SECONDS} seconds', usage = $2, updated_at = now() WHERE id = $1`, [runId, JSON.stringify(usage)]);
  }

  // Verification: read back from the authoritative store before claiming success.
  await transition(runId, 'verifying');
  const evidence: Record<number, unknown> = {};
  let allOk = true;
  for (const s of await q(`SELECT seq, tool, input, output FROM agent_steps WHERE run_id = $1 AND phase = 'execute' AND state = 'succeeded' ORDER BY seq`, [runId])) {
    const tool = getTool(s.tool)!;
    if (!tool.verify) continue;
    const v = await tool.verify({ userId, locale: run!.locale ?? 'pt-PT', runId, client: pool }, s.input, outputs.get(s.seq) ?? s.output).catch(() => ({ ok: false, evidence: { error: 'verify_failed' } }));
    evidence[s.seq] = v; if (!v.ok) allOk = false;
  }
  if (!allOk) return fail(runId, userId, 'verification_failed', fresh, evidence);
  const receipt = await buildReceipt(runId, userId, 'completed', evidence);
  await transition(runId, 'completed', `, receipt = $5, lease_until = NULL`, [JSON.stringify(receipt)]);
  await audit(userId, 'workflow.completed', { kind: 'agent_run', id: runId }, { workflow: run!.workflow, steps: Object.keys(evidence).length }, 'agent');
  return { run: await getRun(runId, userId), returnedOnce: Object.fromEntries(fresh) };
}

async function fail(runId: string, userId: string, code: string, fresh: Map<number, any>, evidence: Record<number, unknown> = {}) {
  await transition(runId, 'failed', `, error = $5, receipt = $6, lease_until = NULL`, [code, JSON.stringify(await buildReceipt(runId, userId, 'failed', evidence))]);
  await audit(userId, 'workflow.failed', { kind: 'agent_run', id: runId }, { error: code }, 'agent');
  return { run: await getRun(runId, userId), returnedOnce: Object.fromEntries(fresh) };
}

/** Auditable receipt: what was requested, who authorised it, which provider acted, the result and read-back evidence. No secrets. */
async function buildReceipt(runId: string, userId: string, final: 'completed' | 'failed' | 'cancelled', evidence: Record<number, unknown> = {}) {
  const run = await one(`SELECT workflow, confirmed_at, confirm_method, confirm_digest FROM agent_runs WHERE id = $1`, [runId]);
  const steps = await q(`SELECT seq, tool, state, output, error, attempts, finished_at FROM agent_steps WHERE run_id = $1 AND phase = 'execute' ORDER BY seq`, [runId]);
  return {
    workflow: run.workflow, final, generatedAt: new Date().toISOString(),
    authorization: { userId, confirmedAt: run.confirmed_at, method: 'explicit_member_confirmation', binding: run.confirm_method ?? null, payloadDigest: run.confirm_digest ? String(run.confirm_digest).slice(0, 16) : null },
    actions: steps.map((s) => ({
      seq: s.seq, tool: s.tool, provider: getTool(s.tool)?.provider ?? 'unknown', state: s.state, attempts: s.attempts, at: s.finished_at,
      result: s.output, error: s.error, verification: evidence[s.seq] ?? null,
    })),
  };
}

/** Worker hook: runs whose execution lease expired (e.g. after a restart) are resumed once per sweep. */
export async function resumeStaleWorkflows(limit = 10) {
  const stale = await q<{ id: string; user_id: string }>(`SELECT id, user_id FROM agent_runs WHERE agent = 'workflow' AND state IN ('executing','verifying')
    AND lease_until < now() AND attempts < max_attempts ORDER BY updated_at LIMIT $1`, [limit]);
  let resumed = 0;
  for (const r of stale) { const x = await resumeWorkflow(r.id, r.user_id); if (!('error' in x)) resumed++; }
  await pool.query(`UPDATE agent_runs SET state = 'cancelled', status = 'cancelled', updated_at = now() WHERE agent = 'workflow' AND state = 'awaiting_confirmation' AND updated_at < now() - interval '2 days'`);
  return { resumed };
}
