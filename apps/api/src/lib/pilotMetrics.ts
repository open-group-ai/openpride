import { one, pool, q } from '../db.ts';
import { STALE_DAYS } from './partner.ts';
import { audit } from './audit.ts';

/**
 * OP-EVO-2026-12-06-02 E2: aggregate pilot metrics. Everything is a count, ratio or duration over real accounts only
 * (synthetic, QA and test accounts excluded, as in analytics). Funnel ratios use the consented, DNT/GPC-respecting
 * analytics counters. Member counts below K are suppressed so small pilots never expose individuals.
 */
export const K_MIN = 5;
const REAL = `u.account_type = 'real' AND u.email !~* '(\\.invalid|@example\\.(com|org)|@test\\.openpride\\.run)$'`;
const ratio = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 1000 : null);
const suppress = (n: number) => (n < K_MIN ? null : n);

export async function pilotMetrics(days: number) {
  const d = Math.max(1, Math.min(365, Math.floor(days)));
  const since = `now() - make_interval(days => ${d})`;
  const a = await one<{ discover: number; detail: number; plans_page: number }>(`SELECT
      coalesce(sum(count) FILTER (WHERE event = 'page_view.discover'),0)::int AS discover,
      coalesce(sum(count) FILTER (WHERE event = 'page_view.event'),0)::int AS detail,
      coalesce(sum(count) FILTER (WHERE event = 'page_view.plans'),0)::int AS plans_page
    FROM analytics_daily WHERE day > (now() AT TIME ZONE 'UTC')::date - $1::int`, [d]);
  const planAdds = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM plan_items i JOIN users u ON u.id = i.added_by
    WHERE i.kind = 'event' AND i.created_at > ${since} AND ${REAL}`))!.n;
  const wf = (await one<{ completed: number; partial: number; failed: number; ai: number; tools: number }>(`SELECT
      count(*) FILTER (WHERE r.state = 'completed')::int AS completed,
      count(*) FILTER (WHERE r.state = 'partially_completed')::int AS partial,
      count(*) FILTER (WHERE r.state = 'failed')::int AS failed,
      coalesce(sum((r.usage->>'aiCalls')::int) FILTER (WHERE r.state = 'completed'),0)::int AS ai,
      coalesce(sum((r.usage->>'toolCalls')::int) FILTER (WHERE r.state = 'completed'),0)::int AS tools
    FROM agent_runs r JOIN users u ON u.id = r.user_id WHERE r.agent = 'workflow' AND r.created_at > ${since} AND ${REAL}`))!;
  const confirmedActions = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM agent_runs r JOIN users u ON u.id = r.user_id
    WHERE r.agent = 'workflow' AND r.state IN ('completed','partially_completed') AND r.receipt IS NOT NULL AND r.updated_at > ${since} AND ${REAL}`))!.n;
  const corr = (await one<{ reviewed: number; p50_h: number | null; p90_h: number | null; open: number; oldest_open_h: number | null }>(`SELECT
      count(*) FILTER (WHERE reviewed_at > ${since})::int AS reviewed,
      round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM reviewed_at - created_at)) FILTER (WHERE reviewed_at > ${since}) / 3600)::numeric, 1)::float AS p50_h,
      round((percentile_cont(0.9) WITHIN GROUP (ORDER BY extract(epoch FROM reviewed_at - created_at)) FILTER (WHERE reviewed_at > ${since}) / 3600)::numeric, 1)::float AS p90_h,
      count(*) FILTER (WHERE status = 'open')::int AS open,
      round((extract(epoch FROM now() - min(created_at) FILTER (WHERE status = 'open')) / 3600)::numeric, 1)::float AS oldest_open_h
    FROM corrections WHERE entity_kind = 'event'`))!;
  const inv = (await one<{ upcoming: number; stale: number; unverified: number }>(`SELECT count(*)::int AS upcoming,
      count(*) FILTER (WHERE greatest(e.updated_at, coalesce(e.last_verified_at, e.updated_at)) < now() - make_interval(days => ${STALE_DAYS}))::int AS stale,
      count(*) FILTER (WHERE e.last_verified_at IS NULL)::int AS unverified
    FROM events e WHERE e.status = 'published' AND e.visibility = 'public' AND NOT e.is_demo AND e.starts_at > now()`))!;
  const ai = (await one<{ calls: number; failed: number; refused: number; tokens: number }>(`SELECT
      count(*) FILTER (WHERE provider <> 'none')::int AS calls, count(*) FILTER (WHERE provider <> 'none' AND NOT ok)::int AS failed,
      count(*) FILTER (WHERE provider = 'none')::int AS refused, coalesce(sum(tokens_in + tokens_out),0)::int AS tokens
    FROM ai_usage WHERE created_at > ${since}`))!;
  const caps = (await one<{ total: number; failing: number }>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE last_error IS NOT NULL AND status <> 'available')::int AS failing FROM integration_capabilities`))!;
  const act = (await one<{ active: number; repeat: number }>(`WITH a AS (
      SELECT i.added_by AS uid, i.created_at::date AS day FROM plan_items i WHERE i.created_at > ${since}
      UNION SELECT r.user_id, r.created_at::date FROM rsvps r WHERE r.created_at > ${since}
      UNION SELECT w.user_id, w.created_at::date FROM agent_runs w WHERE w.created_at > ${since})
    SELECT count(DISTINCT a.uid)::int AS active, count(DISTINCT a.uid) FILTER (WHERE x.days >= 2)::int AS repeat
    FROM a JOIN users u ON u.id = a.uid JOIN (SELECT uid, count(DISTINCT day) AS days FROM a GROUP BY uid) x ON x.uid = a.uid WHERE ${REAL}`))!;
  return {
    windowDays: d, kMin: K_MIN, computedAt: new Date().toISOString(),
    funnel: {
      discoverViews: a!.discover, detailViews: a!.detail, planEventAdds: planAdds,
      discoveryToDetail: ratio(a!.detail, a!.discover), detailToPlan: ratio(planAdds, a!.detail),
      note: 'Views come from consented analytics only (DNT/GPC and non-consenting members excluded); plan adds are real-account rows, so ratios are indicative.',
    },
    plans: { confirmedWorkflowActions: confirmedActions, workflowsCompleted: wf.completed, workflowsPartial: wf.partial, workflowsFailed: wf.failed },
    corrections: { reviewed: corr.reviewed, turnaroundHoursP50: corr.p50_h, turnaroundHoursP90: corr.p90_h, open: corr.open, oldestOpenHours: corr.oldest_open_h },
    inventory: { upcomingPublic: inv.upcoming, stale: inv.stale, staleShare: ratio(inv.stale, inv.upcoming), neverVerified: inv.unverified, staleDays: STALE_DAYS },
    providers: { aiCalls: ai.calls, aiFailed: ai.failed, aiErrorRate: ratio(ai.failed, ai.calls), aiRefused: ai.refused, capabilities: caps.total, capabilitiesFailing: caps.failing },
    cost: { aiTokens: ai.tokens, aiCallsPerCompletedWorkflow: ratio(wf.ai, wf.completed), toolCallsPerCompletedWorkflow: ratio(wf.tools, wf.completed),
      note: 'Cost is reported in gateway calls and tokens; the gateway owns pricing.' },
    repeatUse: { activeMembers: suppress(act.active), repeatMembers: act.active < K_MIN ? null : suppress(act.repeat), repeatShare: act.active < K_MIN ? null : ratio(act.repeat, act.active), suppressed: act.active < K_MIN },
  };
}

type Metrics = Awaited<ReturnType<typeof pilotMetrics>>;
/** Numeric leaves that differ from the baseline (null when either side is unknown or suppressed). */
export function compareMetrics(cur: Metrics, base: Metrics | null) {
  if (!base) return null;
  const out: Record<string, { baseline: number | null; current: number | null; delta: number | null }> = {};
  for (const [sec, v] of Object.entries(cur)) {
    if (!v || typeof v !== 'object') continue;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (typeof x !== 'number' && x !== null) continue;
      const b = (base as any)[sec]?.[k];
      const bn = typeof b === 'number' ? b : null; const cn = typeof x === 'number' ? x : null;
      out[`${sec}.${k}`] = { baseline: bn, current: cn, delta: bn === null || cn === null ? null : Math.round((cn - bn) * 1000) / 1000 };
    }
  }
  return out;
}

export async function captureBaseline(days: number, label: string, revision: string | null) {
  const m = await pilotMetrics(days);
  return one<{ id: number; captured_at: string }>(`INSERT INTO metric_baselines(window_days, label, revision, metrics) VALUES ($1,$2,$3,$4) RETURNING id, captured_at`, [m.windowDays, label, revision, m]);
}
export async function latestBaseline(days: number) {
  return one<{ id: number; captured_at: string; label: string; revision: string | null; metrics: Metrics }>(
    `SELECT id, captured_at, label, revision, metrics FROM metric_baselines WHERE window_days = $1 ORDER BY captured_at DESC LIMIT 1`, [days]);
}
export async function listBaselines() {
  return q(`SELECT id, captured_at, window_days, label, revision FROM metric_baselines ORDER BY captured_at DESC LIMIT 50`);
}
/** Worker job: keep a dated weekly series (30-day window) so every release has a recent pre-release baseline. */
export async function weeklyBaseline(revision: string | null) {
  const recent = await one<{ n: number }>(`SELECT count(*)::int AS n FROM metric_baselines WHERE window_days = 30 AND captured_at > now() - interval '7 days'`);
  if (recent!.n > 0) return { captured: false };
  const r = await captureBaseline(30, 'Automatic weekly snapshot', revision);
  await audit(null, 'metrics.baseline_captured', { kind: 'metric_baseline', id: String(r!.id) }, { days: 30, automatic: true }, 'system');
  return { captured: true, id: r!.id };
}
void pool;
