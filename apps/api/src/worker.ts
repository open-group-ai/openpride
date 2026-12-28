import { refreshPrivate } from './lib/privateInbox.ts';
import { deliverInboxHook, deliverPlanHook } from "./lib/planHooks.ts";
import { config, isProd } from './config.ts';
import { staleSweep, scheduledRefresh } from './lib/sourceImport.ts';
import { pruneAccessQuestions } from './lib/accessQuestions.ts';
import { escalateOverdueReports } from './lib/moderation.ts';
import { runPlanChangeAlerts } from './lib/planContinuity.ts';
import { pool, q } from './db.ts';
import { deliverMail, mailEnabled } from './lib/mail.ts';
import { ingestAll, reviewNews } from './lib/news.ts';
import { checkIntegrations, syncOpenPartyEvents } from './lib/integrations.ts';
import { weeklyBaseline } from './lib/pilotMetrics.ts';
import { JOB_SCHEDULE, recordJobResult, recordJobStart, redactError, requestedJobs } from './lib/jobs.ts';
import { applyPassportRetention } from './routes/passport.ts';
import { resumeStaleWorkflows } from './ai/workflows.ts';
import { closeExpiredRounds } from './lib/planDecisions.ts';
import { cleanupRateLimits } from './lib/security.ts';
import { runDigests, runReminders } from './lib/activation.ts';
import { refreshDevFixtures } from './lib/devFixtures.ts';
import { deliverSeriesUpdates } from './lib/occurrenceInbox.ts';
import { deliverSavedSearches } from './lib/savedSearches.ts';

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
          // Retain the outbox entry locally without contacting a mail provider.
          if (config.env !== 'development' || process.env.DEV_MAIL_SINK !== '1') {
            if (!mailEnabled()) throw new Error('mail_not_configured');
            await deliverMail(r.payload);
          }
        } else if (r.topic === "inbox.changed") {
          await deliverInboxHook(c, r.payload);
        } else if (r.topic === "plan.changed") {
          await deliverPlanHook(c, r.payload);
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
  await pool.query(`DELETE FROM captures WHERE expires_at < now()`); // capture drafts are short-lived by contract
  // Decision rounds past their deadline: freeze aggregates, delete answers and requirements. Isolated so a failure
  // here never skips the retention steps below; rounds are also closed lazily on access.
  try { await closeExpiredRounds(); } catch (e) { log('decision_close_failed', { error: redactError(e) }); }
  await pool.query(`UPDATE agent_runs SET status = 'cancelled', updated_at = now() WHERE status = 'awaiting_confirmation' AND updated_at < now() - interval '2 days'`);
  await pool.query(`DELETE FROM occurrence_inbox d USING events e
    WHERE d.event_id=e.id AND coalesce(e.ends_at,e.starts_at)<now()-interval '30 days'`);
  await pruneAccessQuestions();
  await applyPassportRetention();
  // §2.5 retention: clear Concierge conversation text and workflow step inputs after 180 days without activity.
  // Run status, receipts and audit records stay so confirmed actions remain verifiable.
  await pool.query(`UPDATE agent_runs SET messages = '[]'::jsonb, input = '{}'::jsonb WHERE updated_at < now() - interval '180 days' AND (messages <> '[]'::jsonb OR input <> '{}'::jsonb)`);
  await pool.query(`UPDATE agent_steps s SET input = '{}'::jsonb FROM agent_runs r WHERE r.id = s.run_id AND r.updated_at < now() - interval '180 days' AND s.input <> '{}'::jsonb`);
  await pool.query(`UPDATE plan_invites SET revoked_at = now() WHERE revoked_at IS NULL AND expires_at < now() - interval '30 days'`);
}

type Job = { name: string; everyMs: number; run: () => Promise<unknown>; last: number; busy: boolean };
const jobs: Job[] = [
  { name: 'outbox', everyMs: JOB_SCHEDULE.outbox, run: drainOutbox, last: 0, busy: false },
  { name: 'integrations', everyMs: JOB_SCHEDULE.integrations, run: checkIntegrations, last: 0, busy: false },
  { name: 'news', everyMs: JOB_SCHEDULE.news, run: ingestAll, last: 0, busy: false },
  { name: 'news_summaries', everyMs: JOB_SCHEDULE.news_summaries, run: () => reviewNews({ limit: 20 }), last: Date.now(), busy: false },
  { name: 'openparty', everyMs: JOB_SCHEDULE.openparty, run: syncOpenPartyEvents, last: 0, busy: false },
  { name: 'workflows', everyMs: JOB_SCHEDULE.workflows, run: resumeStaleWorkflows, last: 0, busy: false },
  { name: 'reminders', everyMs: JOB_SCHEDULE.reminders, run: runReminders, last: 0, busy: false },
  { name: 'digests', everyMs: JOB_SCHEDULE.digests, run: runDigests, last: 0, busy: false },
  { name: 'stale_sweep', everyMs: JOB_SCHEDULE.stale_sweep, run: staleSweep, last: 0, busy: false },
  { name: 'source_refresh', everyMs: JOB_SCHEDULE.source_refresh, run: async () => { await scheduledRefresh(); await refreshPrivate(); }, last: 0, busy: false },
  { name: 'moderation_sla', everyMs: JOB_SCHEDULE.moderation_sla, run: escalateOverdueReports, last: 0, busy: false },
  { name: 'plan_changes', everyMs: JOB_SCHEDULE.plan_changes, run: runPlanChangeAlerts, last: 0, busy: false },
  { name: 'metric_baselines', everyMs: JOB_SCHEDULE.metric_baselines, run: () => weeklyBaseline(config.revision), last: 0, busy: false },
  { name: 'cleanup', everyMs: JOB_SCHEDULE.cleanup, run: cleanup, last: 0, busy: false },
  { name: 'saved_searches', everyMs: JOB_SCHEDULE.saved_searches, run: async () => ({ ...await deliverSavedSearches(), series: await deliverSeriesUpdates() }), last: 0, busy: false },
  ...(isProd ? [] : [{ name: 'dev_fixtures', everyMs: JOB_SCHEDULE.dev_fixtures, run: refreshDevFixtures, last: 0, busy: false }]),
];

let stopping = false;
// Persisted health (job_runs) is best effort: a database hiccup must never stop the schedule.
const safe = (p: Promise<unknown>) => p.catch((e) => log('job_record_failed', { error: redactError(e) }));
async function tick() {
  // Operator "run now" requests from /admin are honoured here, so jobs only ever run inside the worker.
  const requested = new Set(await requestedJobs().catch(() => [] as string[]));
  for (const j of jobs) {
    if (stopping || j.busy || (Date.now() - j.last < j.everyMs && !requested.has(j.name))) continue;
    j.busy = true; j.last = Date.now();
    const t0 = Date.now();
    void (async () => {
      await safe(recordJobStart(j.name));
      try {
        const r = await j.run();
        if (j.name !== 'outbox' || r) log('job_ok', { job: j.name, ms: Date.now() - t0, result: r ?? null });
        await safe(recordJobResult(j.name, Date.now() - t0));
      } catch (e) {
        log('job_failed', { job: j.name, error: redactError(e) });
        await safe(recordJobResult(j.name, Date.now() - t0, e));
      } finally { j.busy = false; }
    })();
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
