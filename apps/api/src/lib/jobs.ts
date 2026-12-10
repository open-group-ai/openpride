import { isProd } from '../config.ts';
import { pool, q } from '../db.ts';

/** Worker schedule (ms). Shared by the worker and the admin health view so both agree on what "overdue" means. */
export const JOB_SCHEDULE: Record<string, number> = {
  outbox: 15_000,
  integrations: 15 * 60_000,
  news: 30 * 60_000,
  news_summaries: 10 * 60_000,
  openparty: 60 * 60_000,
  workflows: 60_000,
  reminders: 10 * 60_000,
  digests: 15 * 60_000,
  stale_sweep: 60 * 60_000,
  source_refresh: 60 * 60_000,
  moderation_sla: 30 * 60_000,
  plan_changes: 10 * 60_000,
  metric_baselines: 6 * 60 * 60_000,
  cleanup: 6 * 60 * 60_000,
  saved_searches: 15 * 60_000,
  // Development only: keep rolling fixtures current (never scheduled, or reported as overdue, in production).
  ...(isProd ? {} : { dev_fixtures: 6 * 60 * 60_000 }),
};

/** Errors are stored as short operator-facing text; anything that looks like an address or token is masked. */
export function redactError(e: unknown) {
  return String((e as Error)?.message ?? e).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[redacted]').slice(0, 300);
}

export async function recordJobStart(name: string) {
  await pool.query(`INSERT INTO job_runs(name, last_started_at) VALUES ($1, now()) ON CONFLICT (name) DO UPDATE SET last_started_at = now()`, [name]);
}

export async function recordJobResult(name: string, ms: number, error?: unknown) {
  if (error === undefined) {
    await pool.query(`UPDATE job_runs SET last_ok_at = now(), last_ms = $2, runs = runs + 1, consecutive_failures = 0 WHERE name = $1`, [name, ms]);
  } else {
    await pool.query(`UPDATE job_runs SET last_failed_at = now(), last_ms = $2, last_error = $3, runs = runs + 1, failures = failures + 1,
      consecutive_failures = consecutive_failures + 1 WHERE name = $1`, [name, ms, redactError(error)]);
  }
}

/** Names whose operator "run now" request is newer than their last start. */
export async function requestedJobs(): Promise<string[]> {
  return (await q<{ name: string }>(`SELECT name FROM job_runs WHERE run_requested_at IS NOT NULL AND (last_started_at IS NULL OR run_requested_at > last_started_at)`)).map((r) => r.name);
}

export type JobHealth = { name: string; everyMs: number; status: 'ok' | 'failing' | 'overdue' | 'never'; lastStartedAt: string | null; lastOkAt: string | null;
  lastFailedAt: string | null; lastError: string | null; lastMs: number | null; consecutiveFailures: number; runs: number; failures: number; runRequestedAt: string | null };

export async function jobHealth(now = Date.now()): Promise<JobHealth[]> {
  const rows = new Map((await q<any>(`SELECT * FROM job_runs`)).map((r) => [r.name, r]));
  return Object.entries(JOB_SCHEDULE).map(([name, everyMs]) => {
    const r = rows.get(name);
    const started = r?.last_started_at ? new Date(r.last_started_at).getTime() : null;
    // Overdue: not started within 3 intervals (min 10 minutes, so a worker restart is not an alarm).
    const overdue = started === null || now - started > Math.max(3 * everyMs, 10 * 60_000);
    const status: JobHealth['status'] = !r || started === null ? 'never' : r.consecutive_failures > 0 ? 'failing' : overdue ? 'overdue' : 'ok';
    return { name, everyMs, status, lastStartedAt: r?.last_started_at ?? null, lastOkAt: r?.last_ok_at ?? null, lastFailedAt: r?.last_failed_at ?? null,
      lastError: r?.last_error ?? null, lastMs: r?.last_ms ?? null, consecutiveFailures: r?.consecutive_failures ?? 0, runs: r?.runs ?? 0, failures: r?.failures ?? 0,
      runRequestedAt: r?.run_requested_at ?? null };
  });
}

export async function requestJobRun(name: string, by: string) {
  if (!(name in JOB_SCHEDULE)) return false;
  await pool.query(`INSERT INTO job_runs(name, run_requested_at, run_requested_by) VALUES ($1, now(), $2)
    ON CONFLICT (name) DO UPDATE SET run_requested_at = now(), run_requested_by = $2`, [name, by]);
  return true;
}

/** Requeue dead-lettered outbox messages for one more delivery cycle. Returns the number requeued. */
export async function retryDeadOutbox(id?: number) {
  const r = await pool.query(`UPDATE outbox SET dead_at = NULL, attempts = 0, available_at = now(), last_error = NULL
    WHERE dead_at IS NOT NULL AND processed_at IS NULL AND ($1::bigint IS NULL OR id = $1)
      AND id IN (SELECT id FROM outbox WHERE dead_at IS NOT NULL AND processed_at IS NULL AND ($1::bigint IS NULL OR id = $1) ORDER BY id LIMIT 100)`, [id ?? null]);
  return r.rowCount ?? 0;
}
