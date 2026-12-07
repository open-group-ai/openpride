import { DECISION_AGGREGATE_MIN, type DecisionChoice, type DecisionConstraintType } from '@openpride/shared';
import { config } from '../config.ts';
import { one, pool, q, type Q } from '../db.ts';
import { audit, notify } from './audit.ts';
import { freshnessOf } from './cityGraph.ts';

/**
 * Decision rounds (OP-EVO-2026-12-07-02 §3). Deterministic only: availability, constraint fit, unknown venue
 * facts and ranking are computed in code from published facts. No model sees answers or constraints.
 *
 * Small-group privacy: nobody (owner included) ever sees who answered what or anyone's constraints. Anything that
 * depends on answers or requirements (counts, fit, "affected by" labels, ranking, recommendation) is shown to a
 * viewer only when at least DECISION_AGGREGATE_MIN people other than that viewer responded, and never again in a
 * round after a respondent left it (aggregates_suppressed). Otherwise the view is "N of M responded" plus the
 * options in shortlist order with facts that do not depend on anyone's answers (availability, unknowns, source).
 */

export type Constraint = { earliest_start: string | null; latest_end: string | null; max_budget: number | null; needs_step_free: boolean };
export type OptionFacts = {
  id: string; item_id: string | null; kind: 'event' | 'place'; ref_id: string; position: number; event_revision: number | null;
  in_plan: boolean; replaced: boolean; title: string | null; slug: string | null; venue_name: string | null; city: string | null;
  starts_at: Date | string | null; ends_at: Date | string | null; timezone: string | null;
  event_status: string | null; revision: number | null; is_free: boolean | null; cost_min: number | null; currency: string | null;
  event_accessibility: string[] | null; venue_accessibility: Record<string, { value?: boolean } | undefined> | null;
  source_provider: string | null; source_url: string | null; checked_at: Date | string | null;
  fit_frozen: boolean | null; affected_frozen: string[] | null; yes_frozen: number | null; maybe_frozen: number | null; no_frozen: number | null;
};
export type Unavailable = 'removed' | 'replaced' | 'cancelled' | 'past';
export type UnknownFact = 'start_time' | 'end_time' | 'price' | 'step_free';

const pad = (n: number) => String(n).padStart(2, '0');
const validTz = (tz: string | null | undefined): tz is string => { if (!tz) return false; try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

/** Local calendar date and wall-clock time of an instant in an IANA zone. */
export function localParts(v: Date | string, tz: string): { date: string; time: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(v)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
}
const nextDay = (date: string) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
/** Times before 06:00 in a "latest end" answer mean after midnight (a night out ending at 02:00). */
const NIGHT_CUTOFF = '06:00';

/** Step-free access as a known fact: an evidence-backed venue attribute, else the event listing's own tag. Absence stays unknown. */
export function stepFreeFact(o: Pick<OptionFacts, 'venue_accessibility' | 'event_accessibility'>): boolean | null {
  const v = o.venue_accessibility?.step_free;
  if (v && typeof v.value === 'boolean') return v.value;
  if (o.event_accessibility?.includes('step_free')) return true;
  return null;
}
const priceOf = (o: OptionFacts): number | null => (o.kind !== 'event' ? null : o.is_free ? 0 : o.cost_min ?? null);

export function availability(o: OptionFacts, now = new Date()): Unavailable | null {
  if (!o.in_plan) return 'removed';
  if (o.replaced) return 'replaced';
  if (!o.title) return 'removed'; // no longer public
  if (o.event_status === 'cancelled') return 'cancelled';
  if (o.starts_at && new Date(o.starts_at) < now) return 'past';
  return null;
}
export function unknownFacts(o: OptionFacts): UnknownFact[] {
  const out: UnknownFact[] = [];
  if (!o.starts_at || !validTz(o.timezone)) out.push('start_time');
  if (!o.ends_at || !validTz(o.timezone)) out.push('end_time');
  if (priceOf(o) === null) out.push('price');
  if (stepFreeFact(o) === null) out.push('step_free');
  return out;
}

/** One participant's requirement against one option: definite conflicts and requirements that could not be checked. */
export function checkConstraint(o: OptionFacts, c: Constraint, currency: string): { conflicts: DecisionConstraintType[]; unchecked: DecisionConstraintType[] } {
  const conflicts = new Set<DecisionConstraintType>(); const unchecked = new Set<DecisionConstraintType>();
  const tz = validTz(o.timezone) ? o.timezone : null;
  const start = o.starts_at && tz ? localParts(o.starts_at, tz) : null;
  if (c.earliest_start) {
    if (!start) unchecked.add('time');
    else if (start.time < c.earliest_start.slice(0, 5)) conflicts.add('time');
  }
  if (c.latest_end) {
    const latest = c.latest_end.slice(0, 5);
    if (!start || !o.ends_at || !tz) unchecked.add('time');
    else {
      const end = localParts(o.ends_at, tz);
      const limitDate = latest < NIGHT_CUTOFF ? nextDay(start.date) : start.date;
      if (`${end.date} ${end.time}` > `${limitDate} ${latest}`) conflicts.add('time');
    }
  }
  if (c.max_budget != null) {
    const price = priceOf(o);
    if (price === null || (price > 0 && o.currency !== currency)) unchecked.add('budget');
    else if (price > Number(c.max_budget)) conflicts.add('budget');
  }
  if (c.needs_step_free) {
    const f = stepFreeFact(o);
    if (f === null) unchecked.add('access');
    else if (!f) conflicts.add('access');
  }
  return { conflicts: [...conflicts], unchecked: [...unchecked].filter((t) => !conflicts.has(t)) };
}

const TYPE_ORDER: DecisionConstraintType[] = ['time', 'budget', 'access'];
export function evaluateOption(o: OptionFacts, constraints: Constraint[], currency: string, now = new Date()) {
  const unavailable = availability(o, now);
  const affected = new Set<DecisionConstraintType>(); const unchecked = new Set<DecisionConstraintType>();
  for (const c of constraints) { const r = checkConstraint(o, c, currency); r.conflicts.forEach((t) => affected.add(t)); r.unchecked.forEach((t) => unchecked.add(t)); }
  return {
    unavailable, changed: o.kind === 'event' && !!o.revision && !!o.event_revision && o.revision > o.event_revision,
    unknown: unknownFacts(o), fitsAll: affected.size === 0,
    affected: TYPE_ORDER.filter((t) => affected.has(t)), unchecked: TYPE_ORDER.filter((t) => unchecked.has(t) && !affected.has(t)),
  };
}

export type Counts = { yes: number; maybe: number; no: number };
/** Fits and available first (unavailable last), then yes, then maybe, then shortlist order. Without counts only fit and order apply. */
export function rankOptions<T extends { position: number; available: boolean; fitsAll: boolean; counts: Counts | null }>(opts: T[]): T[] {
  return [...opts].sort((a, b) => Number(b.available && b.fitsAll) - Number(a.available && a.fitsAll) || Number(b.available) - Number(a.available)
    || (b.counts?.yes ?? 0) - (a.counts?.yes ?? 0) || (b.counts?.maybe ?? 0) - (a.counts?.maybe ?? 0) || a.position - b.position);
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

export const ROUND_COLS = `id, plan_id, opened_by, state, deadline, min_responses, currency, chosen_option_id, confirm_key, receipt, responded_frozen, eligible_frozen, aggregates_suppressed, closed_at, confirmed_at, created_at`;

export async function optionFacts(roundId: string, c: Q = pool): Promise<OptionFacts[]> {
  return q<OptionFacts>(`SELECT o.id, o.item_id, o.kind, o.ref_id, o.position, o.event_revision, o.fit_frozen, o.affected_frozen, o.yes_frozen, o.maybe_frozen, o.no_frozen,
      (i.id IS NOT NULL) AS in_plan, (i.id IS NOT NULL AND i.ref_id IS DISTINCT FROM o.ref_id) AS replaced,
      coalesce(e.title, pl.name) AS title, coalesce(e.slug, pl.slug) AS slug, coalesce(e.venue_name, ep.name) AS venue_name, coalesce(e.city, pc.name) AS city,
      coalesce(i.starts_at, e.starts_at) AS starts_at, coalesce(i.ends_at, e.ends_at) AS ends_at, coalesce(e.timezone, pc.timezone) AS timezone,
      e.status AS event_status, e.revision, e.is_free, e.cost_min, coalesce(e.currency, pc.currency) AS currency, e.accessibility AS event_accessibility,
      coalesce(ep.accessibility, pl.accessibility) AS venue_accessibility,
      coalesce(e.source_kind, pl.source_provider) AS source_provider, coalesce(e.source_url, pl.canonical_url) AS source_url, coalesce(e.last_verified_at, pl.last_checked_at) AS checked_at
    FROM plan_decision_options o
    LEFT JOIN plan_items i ON i.id = o.item_id
    LEFT JOIN events e ON o.kind = 'event' AND e.id = o.ref_id AND e.visibility <> 'private' AND e.status IN ('published','cancelled')
    LEFT JOIN places ep ON ep.id = e.place_id AND ep.status = 'active'
    LEFT JOIN places pl ON o.kind = 'place' AND pl.id = o.ref_id AND pl.status = 'active'
    LEFT JOIN cities pc ON pc.id = pl.city_id
    WHERE o.round_id = $1 ORDER BY o.position`, [roundId], c);
}

/** Owner plus accepted members. Blocked, removed, declined or link-revoked participants are no longer members. */
const ELIGIBLE = `(SELECT owner_id AS user_id FROM plans WHERE id = $1 UNION SELECT user_id FROM plan_members WHERE plan_id = $1 AND status = 'accepted')`;

async function liveCounts(planId: string, roundId: string, c: Q) {
  const respondedRow = await one<{ responded: number; eligible: number }>(`SELECT (SELECT count(*)::int FROM plan_decision_responses r WHERE r.round_id = $2 AND r.user_id IN ${ELIGIBLE}) AS responded,
      (SELECT count(*)::int FROM ${ELIGIBLE} e) AS eligible`, [planId, roundId], c);
  const rows = await q<{ option_id: string; yes: number; maybe: number; no: number }>(`SELECT option_id, count(*) FILTER (WHERE choice = 'yes')::int AS yes,
      count(*) FILTER (WHERE choice = 'maybe')::int AS maybe, count(*) FILTER (WHERE choice = 'no')::int AS no
    FROM plan_decision_answers WHERE round_id = $2 AND user_id IN ${ELIGIBLE} GROUP BY option_id`, [planId, roundId], c);
  const constraints = await q<Constraint>(`SELECT earliest_start::text, latest_end::text, max_budget, needs_step_free FROM plan_decision_constraints
    WHERE round_id = $2 AND user_id IN ${ELIGIBLE}`, [planId, roundId], c);
  return { responded: respondedRow!.responded, eligible: respondedRow!.eligible, counts: new Map(rows.map((r) => [r.option_id, { yes: r.yes, maybe: r.maybe, no: r.no }])), constraints };
}

export const bumpRevision = async (planId: string, c: Q) => (await one<{ revision: number }>('UPDATE plans SET revision = revision + 1, updated_at = now() WHERE id = $1 RETURNING revision', [planId], c))!.revision;

/**
 * End a round. Closing or confirming freezes the option aggregates and constraint fit first; every path then deletes
 * all individual answers and constraints, so nothing attributable to a participant outlives the round.
 */
export async function endRound(c: Q, round: { id: string; plan_id: string; currency: string; aggregates_suppressed?: boolean }, state: 'closed' | 'cancelled' | 'confirmed') {
  if (state !== 'cancelled') {
    const live = await liveCounts(round.plan_id, round.id, c);
    const now = new Date();
    // After a departure the aggregates are never shown again, so they are not kept either.
    if (!round.aggregates_suppressed) for (const o of await optionFacts(round.id, c)) {
      const ev = evaluateOption(o, live.constraints, round.currency, now);
      const n = live.counts.get(o.id) ?? { yes: 0, maybe: 0, no: 0 };
      await c.query(`UPDATE plan_decision_options SET fit_frozen = $2, affected_frozen = $3, yes_frozen = $4, maybe_frozen = $5, no_frozen = $6 WHERE id = $1`,
        [o.id, ev.fitsAll, ev.affected, n.yes, n.maybe, n.no]);
    }
    await c.query(`UPDATE plan_decision_rounds SET responded_frozen = $2, eligible_frozen = $3 WHERE id = $1`, [round.id, live.responded, live.eligible]);
  }
  await c.query(`UPDATE plan_decision_rounds SET state = $2, closed_at = coalesce(closed_at, now()), updated_at = now() WHERE id = $1`, [round.id, state]);
  await c.query('DELETE FROM plan_decision_constraints WHERE round_id = $1', [round.id]);
  await c.query('DELETE FROM plan_decision_answers WHERE round_id = $1', [round.id]);
  await c.query('DELETE FROM plan_decision_responses WHERE round_id = $1', [round.id]);
}

/** Close open rounds whose deadline passed (lazily on access and from the worker sweep). */
export async function closeExpiredRounds(planId?: string) {
  const due = await q<{ id: string; plan_id: string }>(`SELECT id, plan_id FROM plan_decision_rounds WHERE state = 'open' AND deadline <= now() ${planId ? 'AND plan_id = $1' : ''} ORDER BY deadline LIMIT 200`, planId ? [planId] : []);
  let closed = 0; const failed: unknown[] = [];
  for (const d of due) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      // Lock order on every decision path: plans, then the round.
      await c.query('SELECT id FROM plans WHERE id = $1 FOR UPDATE', [d.plan_id]);
      const r = (await c.query(`SELECT id, plan_id, currency, state, aggregates_suppressed FROM plan_decision_rounds WHERE id = $1 FOR UPDATE`, [d.id])).rows[0];
      if (r?.state === 'open') {
        await endRound(c, r, 'closed'); await bumpRevision(r.plan_id, c);
        await audit(null, 'plan.decision_closed', { kind: 'plan', id: r.plan_id }, { round: r.id, reason: 'deadline' }, 'system', c);
        closed++;
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); failed.push(e); } finally { c.release(); }
  }
  // One bad round must not keep the others open: close what we can, then report the first failure.
  if (failed.length) throw failed[0];
  return { closed };
}

/** Close or cancel: the person who opened the round or the plan owner. */
export const canManage = (round: { opened_by: string | null }, plan: { owner_id: string }, userId: string) => round.opened_by === userId || plan.owner_id === userId;
/** Confirm removes other shortlisted items, which members may not have added, so only the plan owner confirms. */
export const canConfirm = (plan: { owner_id: string }, userId: string) => plan.owner_id === userId;

/** Whether answer-dependent data may be shown: enough respondents other than the viewer, and nobody left the round. */
export function aggregatesVisible(round: { aggregates_suppressed?: boolean | null }, responded: number, viewerResponded: boolean) {
  return !round.aggregates_suppressed && responded - (viewerResponded ? 1 : 0) >= DECISION_AGGREGATE_MIN;
}

/** The viewer's privacy-filtered view of a round. Never contains another participant's answers or constraints. */
export async function decisionView(plan: { id: string; owner_id: string }, viewerId: string, roundId?: string, c: Q = pool) {
  const round = await one(`SELECT ${ROUND_COLS} FROM plan_decision_rounds WHERE plan_id = $1 ${roundId ? 'AND id = $2' : ''} ORDER BY created_at DESC LIMIT 1`, roundId ? [plan.id, roundId] : [plan.id], c);
  const revision = (await one<{ revision: number }>('SELECT revision FROM plans WHERE id = $1', [plan.id], c))!.revision;
  if (!round) return { round: null, plan_revision: revision };
  const open = round.state === 'open';
  const live = open ? await liveCounts(plan.id, round.id, c) : null;
  const responded: number = open ? live!.responded : round.responded_frozen ?? 0;
  const eligible: number = open ? live!.eligible : round.eligible_frozen ?? 0;
  const me = open ? await viewerAnswers(round.id, viewerId, c) : null;
  // Ended rounds no longer know who responded, so assume the viewer did (the stricter case).
  const visible = round.state !== 'cancelled' && aggregatesVisible(round, responded, open ? me!.responded : true);
  const now = new Date();
  const opts = (await optionFacts(round.id, c)).map((o) => {
    const ev = evaluateOption(o, visible && open ? live!.constraints : [], round.currency, now);
    const fitsAll = !ev.unavailable && (open ? ev.fitsAll : o.fit_frozen ?? true);
    const counts: Counts | null = !visible ? null : open ? live!.counts.get(o.id) ?? { yes: 0, maybe: 0, no: 0 } : { yes: o.yes_frozen ?? 0, maybe: o.maybe_frozen ?? 0, no: o.no_frozen ?? 0 };
    return {
      id: o.id, item_id: o.item_id, kind: o.kind, ref_id: o.ref_id, position: o.position, title: o.title, slug: o.slug, venue_name: o.venue_name, city: o.city,
      starts_at: o.starts_at, ends_at: o.ends_at, timezone: o.timezone,
      price: { is_free: o.kind === 'event' ? !!o.is_free : null, cost_min: o.cost_min, currency: o.currency },
      step_free: stepFreeFact(o),
      available: !ev.unavailable, unavailable_reason: ev.unavailable, changed: ev.changed, unknown: ev.unknown,
      source: { provider: o.source_provider, url: o.source_url, checked_at: o.checked_at, freshness: o.checked_at ? freshnessOf(o.kind, o.checked_at, now) : 'unknown' },
      // Everything below depends on answers or requirements: null unless aggregates are visible to this viewer.
      fitsAll: visible ? fitsAll : null,
      counts,
      affected: visible ? (open ? ev.affected : ((o.affected_frozen ?? []) as DecisionConstraintType[])) : null,
      unchecked: visible && open ? ev.unchecked : null,
    };
  });
  // Hidden aggregates: shortlist order only, so the order cannot leak anything either.
  const ranked = visible ? rankOptions(opts.map((o) => ({ ...o, fitsAll: !!o.fitsAll }))).map((r) => opts.find((o) => o.id === r.id)!) : [...opts].sort((x, y) => x.position - y.position);
  const best = visible ? ranked.find((o) => o.available && o.fitsAll) ?? null : null;
  return {
    round: {
      id: round.id, state: round.state, deadline: round.deadline, min_responses: round.min_responses, currency: round.currency,
      created_at: round.created_at, closed_at: round.closed_at, confirmed_at: round.confirmed_at,
      can_manage: canManage(round, plan, viewerId), can_confirm: canConfirm(plan, viewerId), chosen_option_id: round.chosen_option_id,
      receipt: round.state === 'confirmed' ? round.receipt : null,
    },
    plan_revision: revision,
    participation: {
      responded, eligible, threshold: DECISION_AGGREGATE_MIN, aggregates_visible: visible, suppressed: !!round.aggregates_suppressed,
      enough_responses: responded >= round.min_responses,
    },
    options: ranked.map(({ fitsAll, ...o }) => ({ ...o, fits_all: fitsAll })),
    recommended_option_id: best ? best.id : null,
    me,
  };
}

async function viewerAnswers(roundId: string, userId: string, c: Q) {
  const r = await one('SELECT responded_at, updated_at FROM plan_decision_responses WHERE round_id = $1 AND user_id = $2', [roundId, userId], c);
  const answers = await q<{ option_id: string; choice: DecisionChoice }>('SELECT option_id, choice FROM plan_decision_answers WHERE round_id = $1 AND user_id = $2', [roundId, userId], c);
  const k = await one<Constraint>(`SELECT to_char(earliest_start, 'HH24:MI') AS earliest_start, to_char(latest_end, 'HH24:MI') AS latest_end, max_budget, needs_step_free
    FROM plan_decision_constraints WHERE round_id = $1 AND user_id = $2`, [roundId, userId], c);
  return { responded: !!r, answers: Object.fromEntries(answers.map((a) => [a.option_id, a.choice])), constraints: k };
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

export type Reply = { code: number; body: Record<string, unknown> };
export type ConfirmResult = Reply & { notifyUsers?: string[] };

/**
 * Confirm one option, in the caller's transaction: plan revision check (409 on mismatch), idempotency by key (a retry
 * returns the stored receipt), keep the chosen item, drop the other shortlisted items, freeze and delete round data,
 * store the receipt. The plan row lock serialises concurrent confirms, so exactly one wins.
 */
export async function confirmDecision(c: Q, p: { planId: string; roundId: string; optionId: string; expectedRevision: number; key: string; userId: string }): Promise<ConfirmResult> {
  const plan = (await c.query('SELECT id, owner_id, revision FROM plans WHERE id = $1 FOR UPDATE', [p.planId])).rows[0];
  if (!plan) return { code: 404, body: { error: 'not_found' } };
  const round = (await c.query(`SELECT ${ROUND_COLS} FROM plan_decision_rounds WHERE id = $1 AND plan_id = $2 FOR UPDATE`, [p.roundId, p.planId])).rows[0];
  if (!round) return { code: 404, body: { error: 'not_found' } };
  if (round.state === 'confirmed') {
    if (round.confirm_key === p.key && canConfirm(plan, p.userId)) return { code: 200, body: { receipt: round.receipt, replayed: true } };
    return { code: 409, body: { error: 'already_confirmed' } };
  }
  if (!canConfirm(plan, p.userId)) return { code: 403, body: { error: 'plan_owner_only' } };
  if (round.state === 'cancelled') return { code: 409, body: { error: 'round_cancelled' } };
  if (plan.revision !== p.expectedRevision) return { code: 409, body: { error: 'plan_changed', revision: plan.revision } };
  const facts = await optionFacts(round.id, c);
  const chosen = facts.find((o) => o.id === p.optionId);
  if (!chosen) return { code: 404, body: { error: 'option_not_found' } };
  if (availability(chosen)) return { code: 409, body: { error: 'option_unavailable', reason: availability(chosen) } };
  const responded = round.state === 'open' ? (await liveCounts(p.planId, round.id, c)).responded : round.responded_frozen ?? 0;
  if (responded < round.min_responses) return { code: 409, body: { error: 'not_enough_responses', responded, min: round.min_responses } };

  if (round.state === 'open') await endRound(c, round, 'confirmed');
  const others = facts.filter((o) => o.id !== chosen.id && o.item_id).map((o) => o.item_id as string);
  const removed = others.length ? (await c.query('DELETE FROM plan_items WHERE plan_id = $1 AND id = ANY($2::uuid[]) RETURNING id', [p.planId, others])).rows.map((r) => r.id as string) : [];
  await c.query(`UPDATE plans SET event_ids = coalesce((SELECT array_agg(ref_id ORDER BY position) FROM plan_items WHERE plan_id = $1 AND kind = 'event'), '{}') WHERE id = $1`, [p.planId]);
  const revision = await bumpRevision(p.planId, c);
  const confirmedAt = new Date().toISOString();
  const receipt = {
    round_id: round.id, plan_id: p.planId, option_id: chosen.id, kept_item_id: chosen.item_id, kind: chosen.kind, ref_id: chosen.ref_id, title: chosen.title,
    starts_at: chosen.starts_at, removed_item_ids: removed, plan_revision: revision, confirmed_at: confirmedAt,
    calendar_url: `${config.publicUrl}/api/v1/plans/${p.planId}/calendar.ics`,
  };
  await c.query(`UPDATE plan_decision_rounds SET state = 'confirmed', chosen_option_id = $2, confirm_key = $3, receipt = $4, confirmed_at = $5, updated_at = now() WHERE id = $1`,
    [round.id, chosen.id, p.key, receipt, confirmedAt]);
  await audit(p.userId, 'plan.decision_confirmed', { kind: 'plan', id: p.planId }, { round: round.id, option: chosen.id, item: chosen.item_id, revision }, 'user', c);
  // Opt-in only: participants who turned on this plan's alerts, still members, minus the organizer.
  const notifyUsers = (await c.query(`SELECT s.user_id FROM plan_alert_subs s WHERE s.plan_id = $1 AND s.user_id <> $2 AND s.user_id IN ${ELIGIBLE}`, [p.planId, p.userId])).rows.map((r) => r.user_id as string);
  return { code: 200, body: { receipt, replayed: false }, notifyUsers };
}

/** Generic copy only: no event, place or plan details, because notifications can appear on a lock screen. */
export async function notifyConfirmed(planId: string, users: string[], c: Q = pool) {
  for (const u of users) await notify(u, 'plan.decision_confirmed', { planId }, c);
}

