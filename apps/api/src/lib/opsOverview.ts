import { one, q } from '../db.ts';
import { jobHealth } from './jobs.ts';

/**
 * §3.4 Combined admin operations view. One read-only summary of what needs an operator, gathered from the existing
 * queues: source health, source rights (terms review missing or due), held news items, open corrections, duplicates,
 * job and outbox failures, and import batches that can still be rolled back. Each section names the admin tab
 * where the action happens; nothing here changes state. Demo rows are excluded. Reporter identities are never returned.
 */
export const TERMS_REVIEW_DAYS = 365;
export const TERMS_DUE_SOON_DAYS = 30;
export const ROLLBACK_LOOKBACK_DAYS = 30;
const TOP = 5;

export type OpsSection<T> = { count: number; tab: string; items: T[] };

export async function opsOverview(now = new Date()) {
  const sourceRows = await q<any>(`
    SELECT s.id, s.name, s.health, s.enabled, s.disabled_reason AS "disabledReason", s.last_success_at AS "lastSuccessAt",
           left(s.last_error, 200) AS "lastError", c.slug AS city
      FROM graph_sources s LEFT JOIN cities c ON c.id = s.city_id
     WHERE NOT s.is_demo AND (s.health IN ('degraded','failing') OR (NOT s.enabled AND s.disabled_reason IS NOT NULL))
     ORDER BY (s.health = 'failing') DESC, s.enabled DESC, s.last_success_at NULLS FIRST`);

  // Rights: an enabled source without a human terms review cannot import; a review older than a year is due again.
  const rightsRows = await q<any>(`
    SELECT s.id, s.name, s.license, s.terms_reviewed_at AS "termsReviewedAt",
           CASE WHEN s.terms_reviewed_at IS NULL OR s.license = '' THEN NULL
                ELSE s.terms_reviewed_at + make_interval(days => $2) END AS "reviewDueAt",
           CASE WHEN s.terms_reviewed_at IS NULL OR s.license = '' THEN 'unreviewed'
                WHEN s.terms_reviewed_at + make_interval(days => $2) < $1 THEN 'expired'
                ELSE 'due_soon' END AS state
      FROM graph_sources s
     WHERE NOT s.is_demo AND s.enabled
       AND (s.terms_reviewed_at IS NULL OR s.license = ''
            OR s.terms_reviewed_at + make_interval(days => $2) < $1::timestamptz + make_interval(days => $3))
     ORDER BY s.terms_reviewed_at NULLS FIRST`, [now, TERMS_REVIEW_DAYS, TERMS_DUE_SOON_DAYS]);

  const held = await one<any>(`
    SELECT count(*)::int AS count, min(fetched_at) AS oldest,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('reason', r, 'count', n) ORDER BY n DESC)
              FROM (SELECT split_part(COALESCE(hold_reason, 'unspecified'), ':', 1) AS r, count(*)::int AS n
                      FROM news_items WHERE status = 'review' GROUP BY 1) g), '[]') AS reasons
      FROM news_items WHERE status = 'review'`);

  const corr = await one<any>(`
    SELECT count(*) FILTER (WHERE kind <> 'duplicate')::int AS corrections,
           count(*) FILTER (WHERE kind = 'duplicate')::int AS duplicates,
           min(created_at) FILTER (WHERE kind <> 'duplicate') AS "oldestCorrection",
           min(created_at) FILTER (WHERE kind = 'duplicate') AS "oldestDuplicate"
      FROM corrections WHERE status = 'open'`);
  const corrItems = await q<any>(`
    SELECT id, entity_kind AS "entityKind", kind, left(body, 140) AS body, created_at AS "createdAt"
      FROM corrections WHERE status = 'open' ORDER BY created_at LIMIT ${TOP * 2}`);
  const newsDupes = (await one<any>(`SELECT count(*)::int AS n FROM news_items WHERE status = 'review' AND duplicate_of IS NOT NULL`))!.n;

  const jobs = (await jobHealth(now.getTime())).filter((j) => j.status === 'failing' || j.status === 'overdue');
  const outbox = await one<any>(`SELECT count(*) FILTER (WHERE dead_at IS NOT NULL AND processed_at IS NULL)::int AS dead FROM outbox`);

  const batches = await q<any>(`
    SELECT b.id, b.status, s.name AS source, b.summary, b.committed_at AS "committedAt", b.rolled_back_at AS "rolledBackAt",
           (SELECT count(*)::int FROM events e WHERE e.import_batch_id = b.id) AS events
      FROM import_batches b JOIN graph_sources s ON s.id = b.source_id
     WHERE NOT s.is_demo AND ((b.status = 'committed' AND b.committed_at > $1::timestamptz - make_interval(days => $2))
        OR (b.status = 'rolled_back' AND b.rolled_back_at > $1::timestamptz - make_interval(days => $2)))
     ORDER BY COALESCE(b.rolled_back_at, b.committed_at) DESC`, [now, ROLLBACK_LOOKBACK_DAYS]);
  const rollbackable = batches.filter((b) => b.status === 'committed');

  const sections = {
    sourceHealth: { count: sourceRows.length, tab: 'launch', items: sourceRows.slice(0, TOP) },
    rights: { count: rightsRows.length, tab: 'launch', items: rightsRows.slice(0, TOP) },
    held: { count: held.count, tab: 'news', oldest: held.oldest, items: held.reasons.slice(0, TOP) },
    corrections: { count: corr.corrections, tab: 'corrections', oldest: corr.oldestCorrection,
      items: corrItems.filter((c) => c.kind !== 'duplicate').slice(0, TOP) },
    duplicates: { count: corr.duplicates + newsDupes, tab: 'corrections', oldest: corr.oldestDuplicate, news: newsDupes,
      items: corrItems.filter((c) => c.kind === 'duplicate').slice(0, TOP) },
    jobs: { count: jobs.length + (outbox.dead > 0 ? 1 : 0), tab: 'jobs', outboxDead: outbox.dead,
      items: jobs.slice(0, TOP).map((j) => ({ name: j.name, status: j.status, consecutiveFailures: j.consecutiveFailures, lastError: j.lastError?.slice(0, 200) ?? null, lastOkAt: j.lastOkAt })) },
    rollback: { count: rollbackable.length, tab: 'launch', lookbackDays: ROLLBACK_LOOKBACK_DAYS,
      items: batches.slice(0, TOP) },
  };
  const attention = Object.values(sections).reduce((n, s) => n + (s.count > 0 ? 1 : 0), 0) - (sections.rollback.count > 0 ? 1 : 0);
  return { computedAt: now.toISOString(), attention, sections };
}
