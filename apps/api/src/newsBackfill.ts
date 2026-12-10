/**
 * OP-EVO-2026-12-10-01 §2 — bounded, restartable re-review of already-published news through the editorial gate.
 * Usage: node dist/newsBackfill.js [--apply] [--batch=50] [--max=2000]
 * Default is a dry run that prints counts and per-item decisions (titles only; no secrets). --apply writes decisions in
 * batches; each processed item gets reviewed_at, so a rerun resumes where an interrupted run stopped. Holds are reversible
 * from the admin news queue and every change is kept in news_decisions with this run's id.
 */
import { randomUUID } from 'node:crypto';
import { pool } from './db.ts';
import { reviewNews } from './lib/news.ts';

const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);
const apply = process.argv.includes('--apply');
const batch = Math.min(arg('batch', 50), 200); const max = arg('max', 2000);
const runId = `backfill-${new Date().toISOString().slice(0, 19)}-${randomUUID().slice(0, 8)}`;
const totals = { examined: 0, published: 0, held: 0, duplicates: 0, deferred: 0 };
const fail = async () => { throw new Error('backfill_never_calls_classifier'); };
try {
  if (!apply) {
    const r = await reviewNews({ statuses: ['published'], unreviewedOnly: true, limit: Math.min(max, 500), dryRun: true, classify: fail, runId });
    for (const d of r.decisions) if (d.decision !== 'publish') console.log(`${d.decision}\t${d.reason}\t${d.title.slice(0, 100)}`);
    Object.assign(totals, { examined: r.examined, published: r.published, held: r.held, duplicates: r.duplicates, deferred: r.deferred });
  } else {
    while (totals.examined < max) {
      const r = await reviewNews({ statuses: ['published'], unreviewedOnly: true, limit: batch, classify: fail, runId });
      for (const k of Object.keys(totals) as (keyof typeof totals)[]) totals[k] += r[k];
      if (r.examined === 0 || r.examined === r.deferred) break;
    }
  }
  console.log(JSON.stringify({ runId, mode: apply ? 'apply' : 'dry_run', ...totals }));
} finally { await pool.end(); }
