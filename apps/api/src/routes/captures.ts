import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.ts';
import { one, pool, q, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { trackServer } from '../lib/analytics.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { hashLinkToken, isLinkToken, newLinkToken } from '../lib/linkTokens.ts';
import {
  CAPTURE_CONTRACT_VERSION, CAPTURE_TTL_DAYS, CaptureError, RESUME_TTL_MIN, captureView, emptyDraft, matchCanonical, missingFields,
  isMeetingMaterial, normalizeCaptureUrl, readSource, suggestPublicLink, type Draft, type Fetcher,
} from '../lib/capture.ts';
import { MEETING_LINK_HINT, findPrivateAccess } from '@openpride/shared';

/** Stable refusal body; a meeting link carries the local correction and never echoes the submitted value. */
export const captureErrorBody = (e: CaptureError) => (e.message === 'meeting_link' ? { error: 'meeting_link', hint: MEETING_LINK_HINT } : { error: e.message });
/** Free text a member typed into a draft must not carry a room link or passcode either. */
const hasMeetingText = (...v: (string | null | undefined)[]) => v.some((x) => typeof x === 'string' && findPrivateAccess(x) !== null);
import { addPlanItem, planAccess, refIsPublic } from './plans.ts';
import { safeGetText } from '../lib/safeFetch.ts';
import { validTimeZone } from '../lib/sourceImport.ts';

const SURFACES = ['web', 'ios', 'android', 'chrome', 'share_target', 'concierge'] as const;
const createSchema = z.object({ url: z.string().max(2048), surface: z.enum(SURFACES).default('web') });
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/);
const patchSchema = z.object({
  revision: z.number().int().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  starts_at: iso.nullable().optional(),
  ends_at: iso.nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  venue: z.string().trim().max(200).nullable().optional(),
  notes: z.string().max(1000).optional(),
}).strict();
const confirmSchema = z.object({
  revision: z.number().int().min(1),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  planId: z.string().uuid().optional(),
  newPlanTitle: z.string().trim().min(1).max(120).optional(),
}).refine((v) => !!v.planId !== !!v.newPlanTitle, { message: 'plan_target' });

const validTz = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

/** Public event facts for a matched capture (what the member is offered instead of a draft). */
export async function eventFacts(id: string | null, client?: import('../db.ts').Q) {
  if (!id) return null;
  return one(`SELECT e.id, e.slug, e.title, e.starts_at, e.ends_at, e.timezone, e.venue_name, e.city, e.is_free, e.price_status, e.cost_max, e.cost_min, e.all_day,
      (SELECT public_id FROM event_series WHERE id = e.series_id) AS series_public_id, e.currency, e.status, e.cancel_reason,
      e.source_url, e.source_kind, e.ticket_url, e.last_verified_at, e.revision, e.updated_at FROM events e WHERE e.id = $1 AND e.visibility = 'public'
      AND e.stale_hidden_at IS NULL AND e.status IN ('published','cancelled') AND (NOT $2 OR NOT e.is_demo) ${client ? 'FOR SHARE' : ''}`, [id, config.env === 'production'], client);
}

/** A named zone such as Europe/Lisbon says where the clock is. "UTC" or a bare offset does not, so it is not kept as the stop's zone. */
export const placeZone = (tz: string | null) => (tz?.includes('/') && validTimeZone(tz) ? tz : null);
/** Convert a draft wall-clock time to an ISO instant for the plan note item, when a zone is known. */
export function toInstant(local: string | null, tz: string | null): string | null {
  try {
    return parseInstant(local, tz);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}
function parseInstant(local:string|null, tz:string|null) {
  if (!local) return null;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(local)) return new Date(local).toISOString();
  if (!tz || !/T\d{2}:\d{2}/.test(local)) return null;
  const guess = new Date(local + 'Z');
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second:'2-digit' }).formatToParts(guess);
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asTz = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  return new Date(guess.getTime() - (asTz - guess.getTime())).toISOString();
}

type Cx = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
/**
 * Put a locked, unconfirmed capture into a plan through the existing plan write path and mark it confirmed with a
 * receipt. Shared by the member confirm route and the Concierge save_link workflow so both save exactly the same way.
 */
export async function saveCaptureToPlan(cx: Cx, userId: string, c: any, target: { planId?: string | null; newPlanTitle?: string | null; startsOn?: string | null }, key: string) {
  // Re-validate at confirmation: rows written before the meeting-link policy (or edited since) never reach a plan note.
  const d0 = (c.draft ?? {}) as Draft;
  if ((c.url && isMeetingMaterial(String(c.url))) || hasMeetingText(d0.title, d0.venue, d0.notes)) return { code: 422, body: { error: 'meeting_link', hint: MEETING_LINK_HINT } };
  if (c.url) {
    try { normalizeCaptureUrl(c.url); } catch { return { code: 422, body: { error: 'private_url' } }; }
  }
  if (c.state === 'matched') {
    if (!c.event_id || !(await refIsPublic('event', c.event_id, cx as any))) return { code: 409, body: { error: 'proposal_changed' } };
  } else {
    if (d0.cancelled) return { code: 409, body: { error: 'proposal_changed' } };
    if (!d0.title) return { code: 422, body: { error: 'title_required' } };
  }
  let planId = target.planId ?? null;
  if (planId) {
    await cx.query('SELECT id FROM plans WHERE id = $1 FOR UPDATE', [planId]);
    const acc = await planAccess(planId, userId, cx as any);
    if (!acc || acc.role === 'invited') return { code: 404, body: { error: 'plan_not_found' } };
    if ((await cx.query('SELECT count(*)::int AS n FROM plan_items WHERE plan_id = $1', [planId])).rows[0].n >= 100) return { code: 409, body: { error: 'plan_full' } };
  } else {
    planId = (await cx.query('INSERT INTO plans(owner_id, title, notes, starts_on, ends_on) VALUES ($1,$2,$3,$4,$4) RETURNING id', [userId, target.newPlanTitle, '', target.startsOn ?? null])).rows[0].id;
  }
  let itemId: string; let kind: 'event' | 'note';
  if (c.state === 'matched') {
    kind = 'event';
    itemId = await addPlanItem(planId!, userId, { kind: 'event', refId: c.event_id }, cx as any);
  } else {
    const d = c.draft as Draft;
    if (!d.title) return { code: 422, body: { error: 'title_required' } };
    kind = 'note';
    const note = [d.title, [d.venue, d.city].filter(Boolean).join(', '), d.notes, c.url].filter(Boolean).join('\n').slice(0, 1000);
    const startsAt = toInstant(d.starts_at, d.timezone); const endsAt = toInstant(d.ends_at, d.timezone);
    itemId = await addPlanItem(planId!, userId, { kind: 'note', note, startsAt, endsAt: startsAt && endsAt && endsAt > startsAt ? endsAt : null,
      venue: [d.venue, d.city].filter(Boolean).join(', '), timezone: placeZone(d.timezone) }, cx as any);
  }
  const receipt = { plan_id: planId, item_id: itemId, kind, ...(kind === 'event' ? { event_id: c.event_id } : {}), confirmed_at: new Date().toISOString(), contract_version: CAPTURE_CONTRACT_VERSION };
  await cx.query(`UPDATE captures SET state = 'confirmed', confirm_key = $2, receipt = $3, resume_hash = NULL, resume_expires_at = NULL, updated_at = now() WHERE id = $1`, [c.id, key, receipt]);
  await audit(userId, 'capture.confirm', { kind: 'plan', id: planId! }, { item_kind: kind, new_plan: !target.planId, surface: c.source_surface }, 'user', cx as any);
  return { code: 201, body: { receipt, replayed: false } };
}

let fetcher: Fetcher = safeGetText;
/** Test seam: replace the outbound page fetcher (production always uses the SSRF-guarded safeGetText). */
export const setCaptureFetcher = (f: Fetcher | null) => { fetcher = f ?? safeGetText; };
/** The fetcher in effect (staff retry uses the same one as member intake). */
export const captureFetcher = (): Fetcher => fetcher;

export function captureRoutes(app: FastifyInstance) {
  const off = (reply: any) => reply.code(503).send({ error: 'capture_disabled' });

  /** Guest-safe preview: normalise and match deterministically. No outbound fetch and nothing is stored. */
  app.post('/api/v1/captures/check', async (req, reply) => {
    if (!config.features.capture) return off(reply);
    if (!(await rateLimit(`capture-check:${req.ip}`, 60, 600))) return reply.code(429).send({ error: 'rate_limited' });
    const url = (req.body as any)?.url;
    try {
      const n = normalizeCaptureUrl(url);
      const m = await matchCanonical(n);
      return { contract_version: CAPTURE_CONTRACT_VERSION, url: n.url, host: n.host, removed: n.removed, event: m ? await eventFacts(m.id) : null, match: m?.how ?? null };
    } catch (e) {
      if (e instanceof CaptureError) return reply.code(422).send(captureErrorBody(e));
      throw e;
    }
  });

  app.post('/api/v1/captures', async (req, reply) => {
    if (!config.features.capture) return off(reply);
    const u = requireUser(req, reply); if (!u) return;
    const p = createSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    let n;
    try { n = normalizeCaptureUrl(p.data.url); } catch (e) { if (e instanceof CaptureError) return reply.code(422).send(captureErrorBody(e)); throw e; }
    if (!(await rateLimit(`capture:${u.id}`, 40, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    // Same link again within its lifetime: resume the existing capture instead of duplicating it.
    const existing = await one(`SELECT * FROM captures WHERE owner_id = $1 AND url = $2 AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [u.id, n.url]);
    if (existing) return { capture: captureView(existing, await eventFacts(existing.event_id)), resumed: true };
    const m = await matchCanonical(n);
    let state: 'matched' | 'draft' | 'manual'; let draft: Draft = emptyDraft(); let evidence: any[] = [];
    if (m) {
      state = 'matched';
      evidence = [{ field: 'event', source: 'canonical', value: m.how }];
    } else {
      let src;
      try { src = config.features.captureFetch ? await readSource(n.url, fetcher) : null; }
      catch (e) { if (e instanceof CaptureError) return reply.code(422).send(captureErrorBody(e)); throw e; }
      if (src) { state = 'draft'; draft = src.draft; evidence = src.evidence; } else state = 'manual';
    }
    const row = await one(`INSERT INTO captures(owner_id, contract_version, url, url_host, state, event_id, draft, missing, evidence, source_surface, expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now() + make_interval(days => $11)) RETURNING *`,
      [u.id, CAPTURE_CONTRACT_VERSION, n.url, n.host, state, m?.id ?? null, draft, state === 'matched' ? [] : missingFields(draft), JSON.stringify(evidence), p.data.surface, CAPTURE_TTL_DAYS]);
    trackServer('capture_created', u.id, req);
    return reply.code(201).send({ capture: captureView(row, await eventFacts(row.event_id)), removed: n.removed, resumed: false });
  });

  app.get('/api/v1/captures', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const rows = await q(`SELECT * FROM captures WHERE owner_id = $1 AND expires_at > now() ORDER BY updated_at DESC LIMIT 30`, [u.id]);
    return { captures: rows.map((r) => captureView(r)) };
  });

  const owned = async (id: string, userId: string) => (isUuid(id) ? one(`SELECT * FROM captures WHERE id = $1 AND owner_id = $2`, [id, userId]) : null);

  app.get('/api/v1/captures/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const c = await owned((req.params as any).id, u.id);
    if (!c) return reply.code(404).send({ error: 'not_found' });
    if (new Date(c.expires_at) <= new Date()) return reply.code(410).send({ error: 'expired' });
    return { capture: captureView(c, await eventFacts(c.event_id)) };
  });

  app.patch('/api/v1/captures/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = patchSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (p.data.timezone && !validTz(p.data.timezone)) return reply.code(400).send({ error: 'invalid_timezone' });
    if (hasMeetingText(p.data.title, p.data.venue, p.data.notes)) return reply.code(422).send({ error: 'meeting_link', hint: MEETING_LINK_HINT });
    return tx(async (cx) => {
      const c = (await cx.query(`SELECT * FROM captures WHERE id = $1 AND owner_id = $2 FOR UPDATE`, [isUuid((req.params as any).id) ? (req.params as any).id : null, u.id])).rows[0];
      if (!c) return reply.code(404).send({ error: 'not_found' });
      if (new Date(c.expires_at) <= new Date()) return reply.code(410).send({ error: 'expired' });
      if (c.state === 'confirmed' || c.state === 'matched') return reply.code(409).send({ error: 'not_editable' });
      if (c.revision !== p.data.revision) return reply.code(409).send({ error: 'stale', capture: captureView(c) });
      const { revision, ...fields } = p.data;
      const draft = { ...c.draft, ...fields } as Draft;
      const evidence = [...c.evidence.filter((e: any) => !(e.source === 'member' && e.field in fields)), ...Object.keys(fields).map((f) => ({ field: f, source: 'member', value: 'edited' }))];
      const row = (await cx.query(`UPDATE captures SET draft = $2, missing = $3, evidence = $4, state = CASE WHEN state = 'manual' THEN 'draft' ELSE state END,
          revision = revision + 1, updated_at = now() WHERE id = $1 RETURNING *`, [c.id, draft, missingFields(draft), JSON.stringify(evidence)])).rows[0];
      return { capture: captureView(row) };
    });
  });

  /**
   * Opt-in: send only the public link of an unlisted event to staff for the city calendar. The capture is not marked and
   * no audit or analytics row is written, so nothing ties the suggestion to this account.
   */
  app.post('/api/v1/captures/:id/suggest', async (req, reply) => {
    if (!config.features.capture) return off(reply);
    const u = requireUser(req, reply); if (!u) return;
    if ((req.body as any)?.consent !== true) return reply.code(400).send({ error: 'invalid' });
    const c = await owned((req.params as any).id, u.id);
    if (!c) return reply.code(404).send({ error: 'not_found' });
    if (new Date(c.expires_at) <= new Date()) return reply.code(410).send({ error: 'expired' });
    if (c.event_id) return reply.code(409).send({ error: 'already_listed' });
    if (!(await rateLimit(`capture-suggest:${u.id}`, 20, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    try { await suggestPublicLink(c.url, pool); } catch (e) { if (e instanceof CaptureError) return reply.code(422).send(captureErrorBody(e)); throw e; }
    return { suggested: true };
  });

  /** Discard = delete. The row, its draft and any resume reference are removed immediately. */
  app.delete('/api/v1/captures/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const id = (req.params as any).id;
    const r = isUuid(id) ? await one(`DELETE FROM captures WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, u.id]) : null;
    if (!r) return reply.code(404).send({ error: 'not_found' });
    return reply.code(204).send();
  });

  /** Short-lived, account-bound resume reference for continuing on another client. Issuing a new one revokes the old. */
  app.post('/api/v1/captures/:id/handoff', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const c = await owned((req.params as any).id, u.id);
    if (!c) return reply.code(404).send({ error: 'not_found' });
    if (new Date(c.expires_at) <= new Date()) return reply.code(410).send({ error: 'expired' });
    const t = newLinkToken();
    const row = await one(`UPDATE captures SET resume_hash = $2, resume_expires_at = now() + make_interval(mins => $3) WHERE id = $1 RETURNING resume_expires_at`, [c.id, t.hash, RESUME_TTL_MIN]);
    return { token: t.raw, url: `${config.publicUrl}/capture/r/${t.raw}`, expires_at: row.resume_expires_at };
  });

  app.delete('/api/v1/captures/:id/handoff', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const id = (req.params as any).id;
    const r = isUuid(id) ? await one(`UPDATE captures SET resume_hash = NULL, resume_expires_at = NULL WHERE id = $1 AND owner_id = $2 RETURNING id`, [id, u.id]) : null;
    if (!r) return reply.code(404).send({ error: 'not_found' });
    return reply.code(204).send();
  });

  /** Resolve a resume reference. Bound to the account that issued it: another account sees not_found. */
  app.get('/api/v1/captures/resume/:token', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const raw = (req.params as any).token;
    if (!isLinkToken(raw)) return reply.code(404).send({ error: 'not_found' });
    const c = await one(`SELECT * FROM captures WHERE resume_hash = $1`, [hashLinkToken(raw)]);
    if (!c || c.owner_id !== u.id) return reply.code(404).send({ error: 'not_found' });
    if (new Date(c.resume_expires_at) <= new Date() || new Date(c.expires_at) <= new Date()) return reply.code(410).send({ error: 'expired' });
    return { capture: captureView(c, await eventFacts(c.event_id)) };
  });

  /**
   * Confirm into a plan through the existing plan write path. The client sends the revision it reviewed (exact
   * parameters) and an idempotency key. A repeat with the same key returns the stored receipt; a concurrent or later
   * confirm with a different key gets 409 with the receipt, so a capture is saved exactly once.
   */
  app.post('/api/v1/captures/:id/confirm', async (req, reply) => {
    if (!config.features.capture) return off(reply);
    const u = requireUser(req, reply); if (!u) return;
    const p = confirmSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const id = (req.params as any).id; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const out = await tx(async (cx) => {
      const c = (await cx.query(`SELECT * FROM captures WHERE id = $1 AND owner_id = $2 FOR UPDATE`, [id, u.id])).rows[0];
      if (!c) return { code: 404, body: { error: 'not_found' } };
      if (c.state === 'confirmed') {
        return c.confirm_key === p.data.idempotencyKey ? { code: 200, body: { receipt: c.receipt, replayed: true } } : { code: 409, body: { error: 'already_confirmed', receipt: c.receipt } };
      }
      if (new Date(c.expires_at) <= new Date()) return { code: 410, body: { error: 'expired' } };
      const preview = captureView(c, c.state === 'matched' ? await eventFacts(c.event_id, cx) : null);
      if (preview.revision !== p.data.revision) return { code: 409, body: { error: 'stale', capture: preview } };
      return saveCaptureToPlan(cx, u.id, c, { planId: p.data.planId, newPlanTitle: p.data.newPlanTitle }, p.data.idempotencyKey);
    });
    if (out.code === 201) trackServer('capture_confirmed', u.id, req);
    return reply.code(out.code).send(out.body);
  });
}
