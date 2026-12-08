import { createHash } from 'node:crypto';
import { config, isProd } from '../config.ts';
import { one, pool, q, type Q } from '../db.ts';
import { audit } from './audit.ts';
import { alternatives, conflicts, continuityState, mergeChanges, type FieldChange } from './planContinuity.ts';
import { bumpRevision } from './planDecisions.ts';
import { inferJson, UNTRUSTED_NOTE, wrapUntrusted } from '../ai/gateway.ts';
import { z } from 'zod';

/**
 * Change recovery (OP-EVO-2026-12-08-01 §2.3). Deterministic only: the organizer chooses the inputs (travel buffer,
 * replacements, removals); this module computes the revised itinerary from published facts, shows exactly what would
 * change, and applies it only with the digest of that preview, against the plan revision and source revisions it was
 * computed from. No model is involved, so recovery works the same when the Concierge model is unavailable. Nothing here
 * sends notifications, shares location or contacts participants.
 */
export const RECOVERY_TTL_MIN = 15;

export type SourceChange = {
  item_id: string; event_id: string; title: string | null; status: string | null; from_revision: number; to_revision: number;
  changed_at: Date | null; changes: FieldChange[]; source_url: string | null; source_kind: string | null;
};

type ItemFacts = {
  id: string; kind: string; ref_id: string | null; note: string; title: string | null; starts_at: Date | null; ends_at: Date | null;
  event_status: string | null; revision: number | null; ack_revision: number | null; last_verified_at: Date | null; event_updated_at: Date | null;
  event_starts_at: Date | null; event_ends_at: Date | null;
};

async function itemFacts(planId: string, c: Q = pool) {
  return q<ItemFacts>(`SELECT i.id, i.kind, i.ref_id, i.note, coalesce(e.title, pl.name) AS title,
      coalesce(i.starts_at, e.starts_at) AS starts_at, coalesce(i.ends_at, e.ends_at) AS ends_at, e.starts_at AS event_starts_at, e.ends_at AS event_ends_at,
      e.status AS event_status, e.revision, i.ack_revision, e.last_verified_at, e.updated_at AS event_updated_at
    FROM plan_items i
    LEFT JOIN events e ON i.kind = 'event' AND e.id = i.ref_id AND e.visibility <> 'private'
    LEFT JOIN places pl ON i.kind = 'place' AND pl.id = i.ref_id AND pl.status = 'active'
    WHERE i.plan_id = $1 ORDER BY coalesce(i.starts_at, e.starts_at) NULLS LAST, i.position, i.created_at`, [planId], c);
}

/**
 * What changed at the source since this participant last viewed each event item. The baseline is the revision they
 * last marked as viewed, else the organizer's acknowledged revision; every field change comes from the event revision log.
 */
export async function changesSince(planId: string, userId: string, c: Q = pool): Promise<SourceChange[]> {
  const rows = await q<{ item_id: string; event_id: string; title: string | null; status: string | null; revision: number; seen: number; source_url: string | null; source_kind: string | null }>(
    `SELECT i.id AS item_id, e.id AS event_id, e.title, e.status, e.revision, coalesce(v.event_revision, i.ack_revision, e.revision) AS seen, e.source_url, e.source_kind
     FROM plan_items i JOIN events e ON e.id = i.ref_id AND e.visibility <> 'private'
     LEFT JOIN plan_item_views v ON v.item_id = i.id AND v.user_id = $2
     WHERE i.plan_id = $1 AND i.kind = 'event' ORDER BY coalesce(i.starts_at, e.starts_at) NULLS LAST, i.position`, [planId, userId], c);
  const out: SourceChange[] = [];
  for (const r of rows) {
    if (r.revision <= r.seen) continue;
    const revs = await q<{ changes: Record<string, [unknown, unknown]>; changed_at: Date }>(
      'SELECT changes, changed_at FROM event_revisions WHERE event_id = $1 AND revision > $2 ORDER BY revision', [r.event_id, r.seen], c);
    out.push({ item_id: r.item_id, event_id: r.event_id, title: r.title, status: r.status, from_revision: r.seen, to_revision: r.revision,
      changed_at: revs.at(-1)?.changed_at ?? null, changes: mergeChanges(revs), source_url: r.source_url, source_kind: r.source_kind });
  }
  return out;
}

/** Record that the viewer has seen the current source revision of these items (their own baseline only). */
export async function markSeen(planId: string, userId: string, itemIds: string[], c: Q = pool) {
  const r = await c.query(`INSERT INTO plan_item_views(plan_id, item_id, user_id, event_revision)
    SELECT i.plan_id, i.id, $2, e.revision FROM plan_items i JOIN events e ON e.id = i.ref_id
    WHERE i.plan_id = $1 AND i.kind = 'event' AND i.id = ANY($3::uuid[])
    ON CONFLICT (item_id, user_id) DO UPDATE SET event_revision = EXCLUDED.event_revision, viewed_at = now()`, [planId, userId, itemIds]);
  return r.rowCount ?? 0;
}

export type RecoveryInput = { bufferMin?: number; replacements: { itemId: string; eventId: string }[]; removeItemIds: string[] };
type Fail = { error: string; code: number; detail?: unknown };

const pairs = (m: Map<string, string[]>) => [...m.entries()].flatMap(([a, bs]) => bs.filter((b) => a < b).map((b) => [a, b] as [string, string]));

/** Canonical JSON (sorted keys), same rule as workflow confirmation digests. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as any)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

export const recoveryDigest = (userId: string, payload: unknown) => createHash('sha256').update(canonical({ userId, payload })).digest('hex');

/** Compute the revised plan from the organizer's choices. Pure reads; the caller stores the proposal. */
export async function buildProposal(plan: { id: string; revision: number; travel_buffer_min: number | null }, input: RecoveryInput, c: Q = pool): Promise<{ payload: any } | Fail> {
  const items = await itemFacts(plan.id, c);
  const byId = new Map(items.map((i) => [i.id, i]));
  const bufferFrom = plan.travel_buffer_min ?? 15;
  const bufferTo = input.bufferMin ?? bufferFrom;
  const removeIds = [...new Set(input.removeItemIds)];
  if (!input.replacements.length && !removeIds.length && bufferTo === bufferFrom) return { code: 400, error: 'no_changes' };
  for (const id of removeIds) if (!byId.has(id)) return { code: 404, error: 'item_not_found', detail: id };
  const seenItems = new Set<string>(); const seenTargets = new Set<string>();
  const inPlan = new Set(items.filter((i) => i.kind === 'event' && i.ref_id).map((i) => i.ref_id as string));
  const replacements = [];
  for (const r of input.replacements) {
    const it = byId.get(r.itemId);
    if (!it || it.kind !== 'event' || !it.ref_id) return { code: 404, error: 'item_not_found', detail: r.itemId };
    if (seenItems.has(r.itemId) || removeIds.includes(r.itemId)) return { code: 400, error: 'duplicate_item', detail: r.itemId };
    if (seenTargets.has(r.eventId) || r.eventId === it.ref_id || inPlan.has(r.eventId)) return { code: 409, error: 'already_in_plan', detail: r.eventId };
    seenItems.add(r.itemId); seenTargets.add(r.eventId);
    const ev = await one<any>(`SELECT id, title, starts_at, ends_at, venue_name, city, revision, source_url, source_kind FROM events e
      WHERE id = $1 AND status = 'published' AND visibility = 'public' AND starts_at > now() ${isProd ? 'AND is_demo = false' : ''}`, [r.eventId], c);
    if (!ev) return { code: 404, error: 'replacement_unavailable', detail: r.eventId };
    const suggested = ((await alternatives(plan.id, r.itemId, 10)) ?? []).some((a: any) => a.id === r.eventId);
    replacements.push({
      item_id: it.id, from_event_id: it.ref_id, from_title: it.title, from_revision: it.revision,
      to_event_id: ev.id, to_title: ev.title, to_starts_at: ev.starts_at, to_ends_at: ev.ends_at, to_venue_name: ev.venue_name, to_city: ev.city,
      to_revision: ev.revision, source_url: ev.source_url, source_kind: ev.source_kind, suggested,
    });
  }
  const removals = removeIds.map((id) => { const it = byId.get(id)!; return { item_id: id, kind: it.kind, title: it.title ?? (it.note || null), state: continuityState({ ...it, updated_at: it.event_updated_at }) }; });
  // Revised itinerary: replacements take the replacement event's published times; removed items drop out.
  const skip = (i: ItemFacts) => ['cancelled', 'unavailable', 'past'].includes(continuityState({ ...i, updated_at: i.event_updated_at }));
  const before = items.map((i) => ({ id: i.id, starts_at: i.starts_at, ends_at: i.ends_at, skip: skip(i) }));
  const repl = new Map(replacements.map((r) => [r.item_id, r]));
  const after = items.filter((i) => !removeIds.includes(i.id)).map((i) => {
    const r = repl.get(i.id);
    return r ? { id: i.id, title: r.to_title, starts_at: r.to_starts_at, ends_at: r.to_ends_at, skip: false } : { id: i.id, title: i.title ?? (i.note || null), starts_at: i.starts_at, ends_at: i.ends_at, skip: skip(i) };
  }).sort((a, b) => (a.starts_at ? new Date(a.starts_at).getTime() : Infinity) - (b.starts_at ? new Date(b.starts_at).getTime() : Infinity));
  const payload = {
    plan_id: plan.id, base_revision: plan.revision,
    buffer: bufferTo === bufferFrom ? null : { from: bufferFrom, to: bufferTo },
    replacements, removals,
    order: after.map((a) => ({ item_id: a.id, title: a.title, starts_at: a.starts_at, ends_at: a.ends_at })),
    conflicts_before: pairs(conflicts(before, bufferFrom)),
    conflicts_after: pairs(conflicts(after, bufferTo)),
    // Every event item's source revision at preview time: a source change before confirmation invalidates the preview.
    source_revisions: Object.fromEntries(items.filter((i) => i.kind === 'event' && i.ref_id).map((i) => [i.ref_id, i.revision ?? 1])),
  };
  return { payload: JSON.parse(JSON.stringify(payload)) };
}

/**
 * Confirm a proposal in the caller's transaction. Order of checks: plan lock, proposal lock, replay by key (returns the
 * original receipt), owner, state, expiry, digest (both the stored digest and a recomputation of the stored payload),
 * plan revision, source revisions, replacement availability. Only then are the changes written and the receipt stored.
 */
export async function confirmRecovery(c: Q, p: { planId: string; recoveryId: string; userId: string; digest: string; expectedRevision: number; key: string }): Promise<{ code: number; body: Record<string, unknown> }> {
  const plan = (await c.query('SELECT id, owner_id, revision FROM plans WHERE id = $1 FOR UPDATE', [p.planId])).rows[0];
  if (!plan) return { code: 404, body: { error: 'not_found' } };
  const rec = (await c.query(`SELECT id, user_id, base_revision, payload, digest, state, confirm_key, receipt, expires_at < now() AS expired FROM plan_recoveries WHERE id = $1 AND plan_id = $2 FOR UPDATE`, [p.recoveryId, p.planId])).rows[0];
  if (!rec) return { code: 404, body: { error: 'not_found' } };
  if (plan.owner_id !== p.userId) return { code: 403, body: { error: 'owner_only' } };
  if (rec.state === 'confirmed') {
    if (rec.confirm_key === p.key) return { code: 200, body: { receipt: rec.receipt, replayed: true } };
    return { code: 409, body: { error: 'already_confirmed' } };
  }
  if (rec.state === 'cancelled') return { code: 409, body: { error: 'cancelled' } };
  if (rec.expired) return { code: 409, body: { error: 'expired' } };
  if (rec.user_id !== p.userId || p.digest !== rec.digest || recoveryDigest(rec.user_id, rec.payload) !== rec.digest) return { code: 409, body: { error: 'confirmation_mismatch' } };
  if (plan.revision !== rec.base_revision || plan.revision !== p.expectedRevision) return { code: 409, body: { error: 'plan_changed', revision: plan.revision } };
  const payload = rec.payload;
  const srcIds = Object.keys(payload.source_revisions ?? {});
  const live = new Map((await c.query('SELECT id, revision FROM events WHERE id = ANY($1::uuid[])', [srcIds])).rows.map((r) => [r.id as string, r.revision as number]));
  const drifted = srcIds.filter((id) => live.get(id) !== payload.source_revisions[id]);
  if (drifted.length) return { code: 409, body: { error: 'source_changed', events: drifted } };
  for (const r of payload.replacements) {
    // Never switch to a venue or time the organizer did not see: the replacement must be unchanged since the preview.
    const ev = (await c.query(`SELECT revision FROM events WHERE id = $1 AND status = 'published' AND visibility = 'public' AND starts_at > now()`, [r.to_event_id])).rows[0];
    if (!ev) return { code: 409, body: { error: 'replacement_unavailable', event: r.to_event_id } };
    if (ev.revision !== r.to_revision) return { code: 409, body: { error: 'replacement_changed', event: r.to_event_id } };
    if ((await c.query(`SELECT 1 FROM plan_items WHERE plan_id = $1 AND kind = 'event' AND ref_id = $2`, [p.planId, r.to_event_id])).rowCount) return { code: 409, body: { error: 'already_in_plan', event: r.to_event_id } };
  }
  for (const r of payload.replacements) {
    const row = (await c.query(`UPDATE plan_items SET ref_id = $3, starts_at = NULL, ends_at = NULL, ack_revision = $5, ack_at = now()
      WHERE id = $2 AND plan_id = $1 AND kind = 'event' AND ref_id = $4 RETURNING id`, [p.planId, r.item_id, r.to_event_id, r.from_event_id, r.to_revision])).rows[0];
    if (!row) throw Object.assign(new Error('plan_changed'), { recovery: true });
  }
  const removed = payload.removals.length ? (await c.query('DELETE FROM plan_items WHERE plan_id = $1 AND id = ANY($2::uuid[]) RETURNING id', [p.planId, payload.removals.map((r: any) => r.item_id)])).rows.map((r) => r.id as string) : [];
  if (payload.buffer) await c.query('UPDATE plans SET travel_buffer_min = $2 WHERE id = $1', [p.planId, payload.buffer.to]);
  await c.query(`UPDATE plans SET event_ids = coalesce((SELECT array_agg(ref_id ORDER BY position) FROM plan_items WHERE plan_id = $1 AND kind = 'event'), '{}') WHERE id = $1`, [p.planId]);
  const revision = await bumpRevision(p.planId, c);
  const confirmedAt = new Date().toISOString();
  const receipt = {
    recovery_id: rec.id, plan_id: p.planId, plan_revision: revision, previous_revision: rec.base_revision, confirmed_at: confirmedAt,
    buffer: payload.buffer,
    replaced: payload.replacements.map((r: any) => ({ item_id: r.item_id, from_title: r.from_title, to_event_id: r.to_event_id, to_title: r.to_title, to_starts_at: r.to_starts_at, to_venue_name: r.to_venue_name, source_url: r.source_url })),
    removed_item_ids: removed, removed_titles: payload.removals.map((r: any) => r.title),
    conflicts_after: payload.conflicts_after.length, digest_prefix: String(rec.digest).slice(0, 16),
    calendar_url: `${config.publicUrl}/api/v1/plans/${p.planId}/calendar.ics`,
  };
  await c.query(`UPDATE plan_recoveries SET state = 'confirmed', confirm_key = $2, receipt = $3, confirmed_at = $4 WHERE id = $1`, [rec.id, p.key, receipt, confirmedAt]);
  await audit(p.userId, 'plan.recovery_confirmed', { kind: 'plan', id: p.planId }, { recovery: rec.id, revision, replaced: receipt.replaced.length, removed: removed.length, buffer: payload.buffer?.to ?? null }, 'user', c);
  return { code: 200, body: { receipt, replayed: false } };
}

/* ------------------------------------------------------------------ */
/* Concierge suggestion (pre-fills the preview; never confirms)        */
/* ------------------------------------------------------------------ */

export type RecoveryPriority = 'keep_time' | 'same_type' | 'fewest_changes';
export type RecoverySuggestion = {
  source: 'concierge' | 'deterministic'; fallback_reason: string | null; priority: RecoveryPriority;
  input: RecoveryInput & { bufferMin: number };
  candidates: { item_id: string; title: string | null; state: string; alternatives: { id: string; title: string; starts_at: string; why: string[] }[] }[];
};

const suggestionSchema = z.object({
  replacements: z.array(z.object({ itemId: z.string(), eventId: z.string() })).max(10).default([]),
  removeItemIds: z.array(z.string()).max(20).default([]),
  bufferMin: z.number().int().min(0).max(120).nullable().optional(),
});

/** Reproducible rule used when the model is unavailable, refused or returns nothing usable. */
export function deterministicSuggestion(cands: RecoverySuggestion['candidates'], priority: RecoveryPriority, bufferMin: number): RecoveryInput & { bufferMin: number } {
  const replacements: { itemId: string; eventId: string }[] = []; const removeItemIds: string[] = []; const used = new Set<string>();
  for (const c of cands) {
    const needs = c.state === 'cancelled' || c.state === 'unavailable' || (priority !== 'fewest_changes' && c.state === 'conflict');
    if (!needs) continue;
    const ranked = [...c.alternatives].filter((a) => !used.has(a.id))
      .sort((a, b) => (priority === 'same_type' ? Number(b.why.includes('same_category')) - Number(a.why.includes('same_category')) : 0)
        || Number(b.why.includes('same_day')) - Number(a.why.includes('same_day')));
    const pick = ranked[0];
    if (pick) { replacements.push({ itemId: c.item_id, eventId: pick.id }); used.add(pick.id); }
    else if (c.state !== 'conflict') removeItemIds.push(c.item_id);
  }
  return { bufferMin, replacements, removeItemIds };
}

/**
 * Concierge proposal: the model may only pick among deterministic candidates (item ids and public alternatives computed
 * here); anything outside that set is dropped. Only public event facts reach the model, never notes, members or votes.
 * On any model failure the deterministic rule answers instead, and the caller always previews with buildProposal.
 */
export async function suggestRecovery(plan: { id: string; travel_buffer_min: number | null }, userId: string, priority: RecoveryPriority, bufferIn?: number): Promise<RecoverySuggestion> {
  const items = await itemFacts(plan.id);
  const bufferMin = bufferIn ?? plan.travel_buffer_min ?? 15;
  const states = new Map(items.map((i) => [i.id, continuityState({ ...i, updated_at: i.event_updated_at })]));
  const clash = conflicts(items.map((i) => ({ id: i.id, starts_at: i.starts_at, ends_at: i.ends_at, skip: ['cancelled', 'unavailable', 'past'].includes(states.get(i.id)!) })), bufferMin);
  const cands: RecoverySuggestion['candidates'] = [];
  for (const i of items) {
    if (i.kind !== 'event') continue;
    const st = states.get(i.id)!;
    const state = ['cancelled', 'unavailable', 'changed'].includes(st) ? st : clash.has(i.id) ? 'conflict' : null;
    if (!state) continue;
    const alts = ((await alternatives(plan.id, i.id, 5)) ?? []).map((a: any) => ({ id: a.id as string, title: a.title as string, starts_at: new Date(a.starts_at).toISOString(), why: a.why as string[] }));
    cands.push({ item_id: i.id, title: i.title, state, alternatives: alts });
  }
  const fallback = (reason: string): RecoverySuggestion => ({ source: 'deterministic', fallback_reason: reason, priority, input: deterministicSuggestion(cands, priority, bufferMin), candidates: cands });
  if (!cands.length) return fallback('nothing_to_recover');
  const facts = cands.map((c, n) => ({ ref: `I${n}`, state: c.state, title: c.title, alternatives: c.alternatives.map((a, m) => ({ ref: `I${n}A${m}`, title: a.title, starts_at: a.starts_at, why: a.why })) }));
  let out: z.infer<typeof suggestionSchema>;
  try {
    out = await inferJson('concierge.explain', suggestionSchema,
      `You help an organizer repair a private event plan after published changes. ${UNTRUSTED_NOTE}
Choose, per item ref, either one alternative ref as a replacement, removal, or nothing. Only use refs that appear in the data. Priority: ${priority} (keep_time = stay close to the original time; same_type = prefer the same type of event; fewest_changes = change only cancelled or unavailable items). bufferMin is the travel time in minutes between items; the organizer chose ${bufferMin}, keep it unless overlaps clearly need more.
JSON fields: replacements [{itemId: item ref, eventId: alternative ref}], removeItemIds [item refs], bufferMin (integer or null).`,
      wrapUntrusted(JSON.stringify(facts)), { maxTokens: 220, userId });
  } catch (e: any) {
    return fallback(String(e?.message ?? 'unavailable').slice(0, 40));
  }
  // Map refs back and drop anything the model made up.
  const byRef = new Map(cands.map((c, n) => [`I${n}`, c]));
  const replacements: { itemId: string; eventId: string }[] = []; const removeItemIds: string[] = []; const seen = new Set<string>();
  for (const r of out.replacements) {
    const c = byRef.get(r.itemId); const m = /^I(\d+)A(\d+)$/.exec(r.eventId);
    if (!c || !m || `I${m[1]}` !== r.itemId || seen.has(c.item_id)) continue;
    const alt = c.alternatives[Number(m[2])]; if (!alt || replacements.some((x) => x.eventId === alt.id)) continue;
    replacements.push({ itemId: c.item_id, eventId: alt.id }); seen.add(c.item_id);
  }
  for (const ref of out.removeItemIds) { const c = byRef.get(ref); if (c && !seen.has(c.item_id)) { removeItemIds.push(c.item_id); seen.add(c.item_id); } }
  const buf = out.bufferMin ?? bufferMin;
  if (!replacements.length && !removeItemIds.length && buf === (plan.travel_buffer_min ?? 15)) return fallback('empty_suggestion');
  return { source: 'concierge', fallback_reason: null, priority, input: { bufferMin: buf, replacements, removeItemIds }, candidates: cands };
}
