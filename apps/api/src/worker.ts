import { config } from './config.ts';
import { staleSweep, scheduledRefresh } from './lib/sourceImport.ts';
import { escalateOverdueReports } from './lib/moderation.ts';
import { runPlanChangeAlerts } from './lib/planContinuity.ts';
import { pool, q } from './db.ts';
import { deliverMail, mailEnabled } from './lib/mail.ts';
import { ingestAll, summarizePending } from './lib/news.ts';
import { checkIntegrations, syncOpenPartyEvents } from './lib/integrations.ts';
import { weeklyBaseline } from './lib/pilotMetrics.ts';
import { applyPassportRetention } from './routes/passport.ts';
import { resumeStaleWorkflows } from './ai/workflows.ts';
import { cleanupRateLimits } from './lib/security.ts';
import { runDigests, runReminders } from './lib/activation.ts';

const log = (event: string, data: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));

/** Deliver queued outbox messages with exponential backoff; dead-letter after 6 attempts. */
export async function drainOutbox(limit = 20) {
  const c = await pool.connect();
  let sent = 0;
  try {
    await c.query('BEGIN');
    const rows = (await c.query(`SELECT id, topic, payload, attempts FROM outbox WHERE processed_at IS NULL AND dead_at IS NULL AND available_at <= now()
      ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit])).rows;
    for (const r of rows) {
      try {
        if (r.topic === 'mail.send') {
          if (!mailEnabled()) throw new Error('mail_not_configured');
          await deliverMail(r.payload);
        } else throw new Error(`unknown_topic:${r.topic}`);
        await c.query('UPDATE outbox SET processed_at = now(), last_error = NULL WHERE id = $1', [r.id]);
        sent++;
      } catch (e) {
        const attempts = r.attempts + 1;
        const msg = String((e as Error).message ?? e).slice(0, 200);
        await c.query(`UPDATE outbox SET attempts = $2, last_error = $3, available_at = now() + ($4 || ' seconds')::interval, dead_at = CASE WHEN $2 >= 6 THEN now() ELSE NULL END WHERE id = $1`,
          [r.id, attempts, msg, String(Math.min(3600, 30 * 2 ** attempts))]);
      }
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { c.release(); }
  return sent;
}

async function cleanup() {
  await cleanupRateLimits();
  await pool.query(`DELETE FROM sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days'`);
  await pool.query(`DELETE FROM login_tokens WHERE expires_at < now() - interval '1 day'`);
  await pool.query(`DELETE FROM idempotency_keys WHERE created_at < now() - interval '2 days'`);
  await pool.query(`DELETE FROM outbox WHERE processed_at < now() - interval '30 days'`);
  await pool.query(`UPDATE agent_runs SET status = 'cancelled', updated_at = now() WHERE status = 'awaiting_confirmation' AND updated_at < now() - interval '2 days'`);
  await applyPassportRetention();
  // §2.5 retention: clear Concierge conversation text and workflow step inputs after 180 days without activity.
  // Run status, receipts and audit records stay so confirmed actions remain verifiable.
  await pool.query(`UPDATE agent_runs SET messages = '[]'::jsonb, input = '{}'::jsonb WHERE updated_at < now() - interval '180 days' AND (messages <> '[]'::jsonb OR input <> '{}'::jsonb)`);
  await pool.query(`UPDATE agent_steps s SET input = '{}'::jsonb FROM agent_runs r WHERE r.id = s.run_id AND r.updated_at < now() - interval '180 days' AND s.input <> '{}'::jsonb`);
  await pool.query(`UPDATE plan_invites SET revoked_at = now() WHERE revoked_at IS NULL AND expires_at < now() - interval '30 days'`);
}

type Job = { name: string; everyMs: number; run: () => Promise<unknown>; last: number; busy: boolean };
const jobs: Job[] = [
  { name: 'outbox', everyMs: 15_000, run: drainOutbox, last: 0, busy: false },
  { name: 'integrations', everyMs: 15 * 60_000, run: checkIntegrations, last: 0, busy: false },
  { name: 'news', everyMs: 30 * 60_000, run: ingestAll, last: 0, busy: false },
  { name: 'news_summaries', everyMs: 10 * 60_000, run: () => summarizePending(10), last: Date.now(), busy: false },
  { name: 'openparty', everyMs: 60 * 60_000, run: syncOpenPartyEvents, last: 0, busy: false },
  { name: 'workflows', everyMs: 60_000, run: resumeStaleWorkflows, last: 0, busy: false },
  { name: 'reminders', everyMs: 10 * 60_000, run: runReminders, last: 0, busy: false },
  { name: 'digests', everyMs: 15 * 60_000, run: runDigests, last: 0, busy: false },
  { name: 'stale_sweep', everyMs: 60 * 60_000, run: staleSweep, last: 0, busy: false },
  { name: 'source_refresh', everyMs: 60 * 60_000, run: () => scheduledRefresh(), last: 0, busy: false },
  { name: 'moderation_sla', everyMs: 30 * 60_000, run: escalateOverdueReports, last: 0, busy: false },
  { name: 'plan_changes', everyMs: 10 * 60_000, run: runPlanChangeAlerts, last: 0, busy: false },
  { name: 'metric_baselines', everyMs: 6 * 60 * 60_000, run: () => weeklyBaseline(config.revision), last: 0, busy: false },
  { name: 'cleanup', everyMs: 6 * 60 * 60_000, run: cleanup, last: 0, busy: false },
];

let stopping = false;
async function tick() {
  for (const j of jobs) {
    if (stopping || j.busy || Date.now() - j.last < j.everyMs) continue;
    j.busy = true; j.last = Date.now();
    const t0 = Date.now();
    j.run().then((r) => { if (j.name !== 'outbox' || r) log('job_ok', { job: j.name, ms: Date.now() - t0, result: r ?? null }); })
      .catch((e) => log('job_failed', { job: j.name, error: String(e?.message ?? e).slice(0, 200) }))
      .finally(() => { j.busy = false; });
  }
}

if (process.argv[1] && /worker\.(ts|js)$/.test(process.argv[1])) {
  log('worker_started', { revision: config.revision, env: config.env, mail: mailEnabled() });
  const timer = setInterval(tick, 5000);
  void tick();
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.on(sig, () => { stopping = true; clearInterval(timer); setTimeout(() => pool.end().finally(() => process.exit(0)), 2000); });
  }
}
export { q };
