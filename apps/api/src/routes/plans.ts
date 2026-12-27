import { dayItinerary, offlineExpiry, OFFLINE_GRACE_MS, DEFAULT_STOP_MS, type OfflineDay } from '@openpride/shared';
import { calendarEventAllowed } from '../lib/calendarVisibility.ts';
import type { FastifyInstance } from 'fastify';
import { planInviteInputSchema, planItemInputSchema, planItemPatchSchema, planMemberPrefsSchema, planVoteSchema, planAlertsSchema, planReplaceSchema } from '@openpride/shared';
import { config, isProd } from '../config.ts';
import { one, pool, q, tx, type Q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit, notify } from '../lib/audit.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { hashLinkToken, inviteExpiry, inviteState, isLinkToken, newLinkToken } from '../lib/linkTokens.ts';
import { icsForPlan } from '../lib/ics.ts';
import { alternatives, changesFor, conflicts, continuityState } from '../lib/planContinuity.ts';
import { bumpRevision } from '../lib/planDecisions.ts';
import { nearbyPlaces } from '../lib/planNearby.ts';

/**
 * Shared group plans. A plan is visible only to its owner and its members; plans never appear
 * in public discovery, search, sitemaps or maps. Participants control their own visibility.
 */
export type PlanRole = 'owner' | 'member' | 'invited';

export async function planAccess(planId: string, userId: string, c: Q = pool): Promise<{ plan: any; role: PlanRole } | null> {
  if (!isUuid(planId)) return null;
  const plan = await one(`SELECT p.id, p.owner_id, p.title, p.notes, p.starts_on, p.ends_on, p.city_id, p.event_ids, p.created_by_agent_run, p.created_at, p.updated_at, p.travel_buffer_min, p.revision,
      m.status AS member_status FROM plans p LEFT JOIN plan_members m ON m.plan_id = p.id AND m.user_id = $2 WHERE p.id = $1`, [planId, userId], c);
  if (!plan) return null;
  if (plan.owner_id === userId) return { plan, role: 'owner' };
  if (plan.member_status === 'accepted') return { plan, role: 'member' };
  if (plan.member_status === 'invited') return { plan, role: 'invited' };
  return null;
}

const demoOk = (alias: string) => (isProd ? `${alias}.is_demo = false` : 'true');

/** Validate that a referenced event/place is public before it enters a plan. */
export async function refIsPublic(kind: 'event' | 'place' | 'note', id: string | null | undefined, c: Q = pool) {
  if (kind === 'note') return true;
  if (!id) return false;
  if (kind === 'event') return !!(await one(`SELECT 1 FROM events e WHERE id = $1 AND status = 'published' AND visibility = 'public' AND stale_hidden_at IS NULL AND coalesce(ends_at,starts_at) >= now() AND ${demoOk('e')} FOR SHARE`, [id], c));
  return !!(await one(`SELECT 1 FROM places p WHERE id = $1 AND status = 'active' AND ${demoOk('p')}`, [id], c));
}

/** Items with resolved public details, vote tallies and the viewer's own vote. */
export async function planItems(planId: string, viewerId: string) {
  return q(`SELECT i.id, i.kind, i.ref_id, i.note, i.starts_at, i.ends_at, i.position, i.created_at, (i.added_by = $2) AS added_by_me,
      coalesce(e.title, pl.name) AS title, coalesce(e.slug, pl.slug) AS slug,
      e.starts_at AS event_starts_at, e.ends_at AS event_ends_at, coalesce(e.timezone, i.timezone) AS timezone, coalesce(e.venue_name, i.venue) AS venue_name, e.city, e.is_free, e.cost_min, e.currency, e.accessibility AS event_accessibility,
      e.ticket_url, e.source_url, e.source_kind, e.status AS event_status, e.cancel_reason, e.revision, i.ack_revision, e.last_verified_at, e.updated_at AS event_updated_at, pl.address AS place_address, pl.kind AS place_kind, pl.accessibility AS place_accessibility,
      coalesce((SELECT sum(value)::int FROM plan_votes v WHERE v.plan_item_id = i.id), 0) AS score,
      (SELECT count(*)::int FROM plan_votes v WHERE v.plan_item_id = i.id AND v.value = 1) AS up,
      (SELECT count(*)::int FROM plan_votes v WHERE v.plan_item_id = i.id AND v.value = -1) AS down,
      (SELECT value FROM plan_votes v WHERE v.plan_item_id = i.id AND v.user_id = $2) AS my_vote
    FROM plan_items i
    LEFT JOIN events e ON i.kind = 'event' AND e.id = i.ref_id AND ${calendarEventAllowed('$2')}
    LEFT JOIN places pl ON i.kind = 'place' AND pl.id = i.ref_id AND pl.status = 'active' AND ${demoOk('pl')}
    WHERE i.plan_id = $1 ORDER BY coalesce(i.starts_at, e.starts_at) NULLS LAST, i.position, i.created_at`, [planId, viewerId]);
}

/** Members as the viewer may see them: each participant controls profile and attendance visibility. */
export async function planMembersView(planId: string, ownerId: string, viewerId: string) {
  const rows = await q(`SELECT m.user_id, m.status, m.show_profile, m.show_attendance, u.display_name, u.account_type FROM plan_members m JOIN users u ON u.id = m.user_id
    WHERE m.plan_id = $1 AND m.status <> 'declined' ORDER BY m.created_at`, [planId]);
  const members = rows.map((m, i) => {
    const self = m.user_id === viewerId;
    return {
      self, participant: i + 1,
      display_name: self || m.show_profile ? m.display_name : null,
      account_type: self || m.show_profile ? m.account_type : null,
      status: self || m.show_attendance ? m.status : null,
      show_profile: self ? m.show_profile : undefined, show_attendance: self ? m.show_attendance : undefined,
      is_owner: false,
    };
  });
  // The owner shared the plan, so members see the owner's display name.
  const owner = await one<{ display_name: string; account_type: string }>('SELECT display_name, account_type FROM users WHERE id = $1', [ownerId]);
  return [{ self: ownerId === viewerId, participant: 0, display_name: owner?.display_name ?? null, account_type: owner?.account_type ?? null, status: 'owner', show_profile: undefined, show_attendance: undefined, is_owner: true }, ...members];
}

async function syncEventIds(planId: string, c: Q = pool) {
  // Keep the legacy plans.event_ids array in step with event items for existing clients.
  await c.query(`UPDATE plans SET event_ids = coalesce((SELECT array_agg(ref_id ORDER BY position) FROM plan_items WHERE plan_id = $1 AND kind = 'event'), '{}'), updated_at = now() WHERE id = $1`, [planId]);
}

export async function addPlanItem(planId: string, userId: string, d: { kind: 'event' | 'place' | 'note'; refId?: string | null; note?: string; startsAt?: string | null; endsAt?: string | null; position?: number; venue?: string | null; timezone?: string | null }, c: Q = pool) {
  // Lock order: plans first, then items (same as decision confirm/close). A no-op outside a transaction.
  await c.query('SELECT 1 FROM plans WHERE id = $1 FOR UPDATE', [planId]);
  if (d.kind === 'event') {
    const existing = await one<{ id: string }>("SELECT id FROM plan_items WHERE plan_id = $1 AND kind = 'event' AND ref_id = $2", [planId, d.refId], c);
    if (existing) return existing.id;
  }
  const pos = d.position ?? ((await one<{ n: number }>('SELECT coalesce(max(position), -1)::int + 1 AS n FROM plan_items WHERE plan_id = $1', [planId], c))?.n ?? 0);
  const row = await one<{ id: string }>(`INSERT INTO plan_items(plan_id, kind, ref_id, note, starts_at, ends_at, position, added_by, ack_revision, ack_at, venue, timezone)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT revision FROM events WHERE id = $3 AND $2 = 'event'),CASE WHEN $2 = 'event' THEN now() END,$9,$10) RETURNING id`,
    [planId, d.kind, d.kind === 'note' ? null : d.refId, d.note ?? '', d.startsAt ?? null, d.endsAt ?? null, pos, userId,
      d.venue?.slice(0, 300) || null, d.timezone ?? null], c);
  if (d.kind === 'event') await syncEventIds(planId, c);
  await bumpRevision(planId, c);
  return row!.id;
}

/** Items plus continuity: state, unacknowledged changes and time conflicts (with the plan's travel buffer). */
export async function planItemsWithContinuity(planId: string, viewerId: string, bufferMin = 15) {
  const items = await planItems(planId, viewerId);
  const now = new Date();
  const states = new Map(items.map((i) => [i.id, continuityState({ ...i, updated_at: i.event_updated_at }, now)]));
  const changes = await changesFor(items);
  const clash = conflicts(items.map((i) => ({ id: i.id, starts_at: i.starts_at ?? i.event_starts_at, ends_at: i.ends_at ?? i.event_ends_at,
    skip: ['cancelled', 'unavailable', 'past'].includes(states.get(i.id)!) })), bufferMin);
  return items.map(({ revision, ack_revision, event_updated_at, ...i }) => ({
    ...i,
    continuity: { state: states.get(i.id)!, changes: changes.get(i.id)?.changes ?? [], changed_at: changes.get(i.id)?.changed_at ?? null, conflicts_with: clash.get(i.id) ?? [] },
  }));
}

/** `joined` counts the people still in the plan who came in through the link. */
const INVITE_COLUMNS = `i.id, i.expires_at, i.revoked_at, i.max_uses, i.uses, i.created_at,
  (SELECT count(*)::int FROM plan_members m WHERE m.plan_id = i.plan_id AND m.invite_id = i.id) AS joined`;

export function planRoutes(app: FastifyInstance) {
  app.get('/api/v1/plans/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc) return reply.code(404).send({ error: 'not_found' });
    const { plan, role } = acc;
    if (role === 'invited') return { plan: { id: plan.id, title: plan.title, starts_on: plan.starts_on }, role, items: [], members: [], invites: [] };
    const me = role === 'owner' ? null : await one('SELECT show_profile, show_attendance, status FROM plan_members WHERE plan_id = $1 AND user_id = $2', [plan.id, u.id]);
    const invites = role === 'owner' ? await q(`SELECT ${INVITE_COLUMNS} FROM plan_invites i WHERE plan_id = $1 ORDER BY created_at DESC LIMIT 20`, [plan.id]) : [];
    const { owner_id, member_status, ...pub } = plan;
    const alerts = !!(await one('SELECT 1 FROM plan_alert_subs WHERE plan_id = $1 AND user_id = $2', [plan.id, u.id]));
    const tz = await one<{ timezone: string }>(`SELECT coalesce((SELECT timezone FROM cities WHERE id = $1), (SELECT e.timezone FROM plan_items i JOIN events e ON e.id = i.ref_id WHERE i.plan_id = $2 AND i.kind = 'event' ORDER BY e.starts_at LIMIT 1),
      (SELECT timezone FROM plan_items WHERE plan_id = $2 AND timezone IS NOT NULL ORDER BY starts_at NULLS LAST LIMIT 1), 'Europe/Lisbon') AS timezone`, [plan.city_id, plan.id]);
    return {
      plan: { ...pub, by_assistant: !!plan.created_by_agent_run, timezone: tz?.timezone ?? 'Europe/Lisbon' }, role, me, alerts, checked_at: new Date().toISOString(),
      items: await planItemsWithContinuity(plan.id, u.id, plan.travel_buffer_min ?? 15),
      members: await planMembersView(plan.id, owner_id, u.id),
      invites: invites.map((i) => ({ ...i, state: inviteState(i) })),
    };
  });

  /** Source-checked places near the plan's stops. Asked for by a participant and never added automatically. */
  app.get('/api/v1/plans/:id/nearby', async (req, reply) => {
    reply.header('cache-control', 'private, no-store');
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role === 'invited') return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`plan-nearby:${u.id}`, 120, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    return nearbyPlaces(acc.plan, u.id);
  });

  app.post('/api/v1/plans/:id/items', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role === 'invited') return reply.code(404).send({ error: 'not_found' });
    const p = planItemInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-item:${u.id}`, 200, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const result = await tx(async c => {
      await c.query('SELECT id FROM plans WHERE id = $1 FOR UPDATE', [acc.plan.id]);
      const access = await planAccess(acc.plan.id, u.id, c);
      if (!access || access.role === 'invited') return { error: 'not_found' };
      if (!(await refIsPublic(p.data.kind, p.data.refId, c))) return { error: 'ref_not_found' };
      if (p.data.kind === 'event') {
        const existing = await one<{ id: string }>("SELECT id FROM plan_items WHERE plan_id = $1 AND kind = 'event' AND ref_id = $2", [acc.plan.id, p.data.refId], c);
        if (existing) return { id: existing.id, replayed: true };
      }
      if ((await one('SELECT count(*)::int AS n FROM plan_items WHERE plan_id = $1', [acc.plan.id], c))!.n >= 100) return { error: 'plan_full' };
      return { id: await addPlanItem(acc.plan.id, u.id, p.data, c), replayed: false };
    });
    if (result.error) return reply.code(result.error === 'plan_full' ? 409 : 404).send({ error: result.error });
    return reply.code(result.replayed ? 200 : 201).send({ id: result.id });
  });

  app.patch('/api/v1/plans/:id/items/:itemId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, itemId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role === 'invited' || !isUuid(itemId)) return reply.code(404).send({ error: 'not_found' });
    const p = planItemPatchSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const body = (req.body ?? {}) as object;
    const has = (k: string) => Object.hasOwn(body, k);
    const r = await pool.query(`UPDATE plan_items SET note = coalesce($3, note),
        starts_at = CASE WHEN $6 THEN $4::timestamptz ELSE starts_at END, ends_at = CASE WHEN $7 THEN $5::timestamptz ELSE ends_at END,
        position = coalesce($8, position)
      WHERE id = $2 AND plan_id = $1`, [acc.plan.id, itemId, p.data.note ?? null, p.data.startsAt ?? null, p.data.endsAt ?? null, has('startsAt'), has('endsAt'), p.data.position ?? null])
      .catch((e) => { if (e.code === '23514') return { rowCount: -1 }; throw e; });
    if (r.rowCount === -1) return reply.code(400).send({ error: 'ends_before_start' });
    if (!r.rowCount) return reply.code(404).send({ error: 'not_found' });
    await bumpRevision(acc.plan.id, pool);
    return { ok: true };
  });

  app.delete('/api/v1/plans/:id/items/:itemId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, itemId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role === 'invited' || !isUuid(itemId)) return reply.code(404).send({ error: 'not_found' });
    // Owners can remove anything; members only what they added.
    const r = await pool.query(`DELETE FROM plan_items WHERE id = $2 AND plan_id = $1 AND ($3 OR added_by = $4) RETURNING kind`, [acc.plan.id, itemId, acc.role === 'owner', u.id]);
    if (!r.rowCount) return reply.code(404).send({ error: 'not_found' });
    await syncEventIds(acc.plan.id);
    await bumpRevision(acc.plan.id, pool);
    return { ok: true };
  });

  app.put('/api/v1/plans/:id/items/:itemId/vote', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, itemId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role === 'invited' || !isUuid(itemId)) return reply.code(404).send({ error: 'not_found' });
    const p = planVoteSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await one('SELECT 1 FROM plan_items WHERE id = $1 AND plan_id = $2', [itemId, acc.plan.id]))) return reply.code(404).send({ error: 'not_found' });
    if (p.data.value === 0) await pool.query('DELETE FROM plan_votes WHERE plan_item_id = $1 AND user_id = $2', [itemId, u.id]);
    else await pool.query(`INSERT INTO plan_votes(plan_item_id, user_id, value) VALUES ($1,$2,$3) ON CONFLICT (plan_item_id, user_id) DO UPDATE SET value = $3, created_at = now()`, [itemId, u.id, p.data.value]);
    const t = await one(`SELECT coalesce(sum(value),0)::int AS score, count(*) FILTER (WHERE value = 1)::int AS up, count(*) FILTER (WHERE value = -1)::int AS down FROM plan_votes WHERE plan_item_id = $1`, [itemId]);
    return { ...t, my_vote: p.data.value || null };
  });

  /* Invite links: expiring, revocable, use-limited. Only the sha256 of the token is stored. */
  app.post('/api/v1/plans/:id/invites', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role !== 'owner') return reply.code(404).send({ error: 'not_found' });
    const p = planInviteInputSchema.safeParse(req.body ?? {}); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`plan-invite-link:${u.id}`, 30, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await createInviteLink(acc.plan.id, u.id, p.data.expiresInHours, p.data.maxUses);
    return reply.code(201).send(r);
  });
  app.get('/api/v1/plans/:id/invites', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role !== 'owner') return reply.code(404).send({ error: 'not_found' });
    const invites = await q(`SELECT ${INVITE_COLUMNS} FROM plan_invites i WHERE plan_id = $1 ORDER BY created_at DESC`, [acc.plan.id]);
    return { invites: invites.map((i) => ({ ...i, state: inviteState(i) })) };
  });
  app.delete('/api/v1/plans/:id/invites/:inviteId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, inviteId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role !== 'owner' || !isUuid(inviteId)) return reply.code(404).send({ error: 'not_found' });
    // Revoking stops the link. Only when the owner asks (removeMembers) do the people who joined through it leave the
    // plan too; the membership trigger then deletes their decision answers, requirements and alert subscription.
    const removeMembers = (req.query as any)?.removeMembers === 'true';
    // Limitation: members who joined before migration 0021 have no invite_id (it cannot be backfilled), so this
    // does not remove them; the owner can remove them from the plan directly. `removed` counts only
    // the people this revoke took out.
    const removed = await tx(async (c) => {
      // Lock order shared with decision confirm: plans first, then members (whose trigger touches rounds).
      await c.query('SELECT id FROM plans WHERE id = $1 FOR UPDATE', [acc.plan.id]);
      const r = await c.query('UPDATE plan_invites SET revoked_at = coalesce(revoked_at, now()) WHERE id = $1 AND plan_id = $2', [inviteId, acc.plan.id]);
      if (!r.rowCount) return null;
      if (!removeMembers) return 0;
      const m = await c.query('DELETE FROM plan_members WHERE plan_id = $1 AND invite_id = $2', [acc.plan.id, inviteId]);
      await c.query(`DELETE FROM plan_votes WHERE plan_item_id IN (SELECT id FROM plan_items WHERE plan_id = $1) AND user_id <> $2
        AND user_id NOT IN (SELECT user_id FROM plan_members WHERE plan_id = $1)`, [acc.plan.id, acc.plan.owner_id]);
      if (m.rowCount) await bumpRevision(acc.plan.id, c);
      return m.rowCount ?? 0;
    });
    if (removed === null) return reply.code(404).send({ error: 'not_found' });
    await audit(u.id, 'plan.invite_revoked', { kind: 'plan', id: acc.plan.id }, { invite: inviteId, removed });
    return { ok: true, removed };
  });

  /** Minimal preview for a link holder (title and validity only). */
  app.get('/api/v1/plan-invites/:token', async (req, reply) => {
    const { token } = req.params as any;
    if (!isLinkToken(token)) return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`plan-invite-view:${req.ip}`, 60, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const i = await one(`SELECT i.expires_at, i.revoked_at, i.max_uses, i.uses, p.title, p.starts_on FROM plan_invites i JOIN plans p ON p.id = i.plan_id WHERE i.token_hash = $1`, [hashLinkToken(token)]);
    if (!i) return reply.code(404).send({ error: 'not_found' });
    const state = inviteState(i);
    return { state, plan: state === 'ok' ? { title: i.title, starts_on: i.starts_on } : null, expires_at: i.expires_at };
  });

  app.post('/api/v1/plan-invites/:token/join', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { token } = req.params as any;
    if (!isLinkToken(token)) return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`plan-join:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await tx(async (c) => {
      const i = (await c.query(`SELECT i.id, i.plan_id, i.expires_at, i.revoked_at, i.max_uses, i.uses, p.owner_id FROM plan_invites i JOIN plans p ON p.id = i.plan_id
        WHERE i.token_hash = $1 FOR UPDATE OF i`, [hashLinkToken(token)])).rows[0];
      if (!i) return { error: 'not_found' as const };
      if (i.owner_id === u.id) return { planId: i.plan_id as string, already: true };
      const existing = (await c.query('SELECT status FROM plan_members WHERE plan_id = $1 AND user_id = $2', [i.plan_id, u.id])).rows[0];
      if (existing?.status === 'accepted') return { planId: i.plan_id as string, already: true };
      const state = inviteState(i);
      if (state !== 'ok') return { error: state };
      if ((await c.query('SELECT 1 FROM blocks WHERE user_id = $1 AND blocked_id = $2', [i.owner_id, u.id])).rowCount) return { error: 'not_found' as const };
      await c.query('UPDATE plan_invites SET uses = uses + 1 WHERE id = $1', [i.id]);
      await c.query(`INSERT INTO plan_members(plan_id, user_id, status, joined_via, invite_id) VALUES ($1,$2,'accepted','link',$3)
        ON CONFLICT (plan_id, user_id) DO UPDATE SET status = 'accepted', joined_via = 'link', invite_id = $3`, [i.plan_id, u.id, i.id]);
      return { planId: i.plan_id as string, already: false, owner: i.owner_id as string };
    });
    if ('error' in r) return reply.code(r.error === 'not_found' ? 404 : 410).send({ error: r.error });
    if (!r.already && r.owner) await notify(r.owner, 'plan.joined', { planId: r.planId });
    return { planId: r.planId, joined: !r.already };
  });

  app.patch('/api/v1/plans/:id/me', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role === 'owner') return reply.code(acc ? 409 : 404).send({ error: acc ? 'owner_has_no_member_prefs' : 'not_found' });
    const p = planMemberPrefsSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const row = await one(`UPDATE plan_members SET show_profile = coalesce($3, show_profile), show_attendance = coalesce($4, show_attendance)
      WHERE plan_id = $1 AND user_id = $2 RETURNING show_profile, show_attendance, status`, [acc.plan.id, u.id, p.data.showProfile ?? null, p.data.showAttendance ?? null]);
    return { me: row };
  });

  app.post('/api/v1/plans/:id/leave', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc) return reply.code(404).send({ error: 'not_found' });
    if (acc.role === 'owner') return reply.code(409).send({ error: 'owner_cannot_leave' });
    await pool.query('DELETE FROM plan_votes WHERE user_id = $2 AND plan_item_id IN (SELECT id FROM plan_items WHERE plan_id = $1)', [acc.plan.id, u.id]);
    await pool.query('DELETE FROM plan_members WHERE plan_id = $1 AND user_id = $2', [acc.plan.id, u.id]);
    await pool.query('DELETE FROM plan_alert_subs WHERE plan_id = $1 AND user_id = $2', [acc.plan.id, u.id]);
    return { ok: true };
  });

  /* Plan continuity: opt-in change alerts, acknowledge a change, deterministic alternatives, owner-checked replacement. */
  app.put('/api/v1/plans/:id/alerts', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role === 'invited') return reply.code(404).send({ error: 'not_found' });
    const p = planAlertsSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (p.data.enabled) await pool.query('INSERT INTO plan_alert_subs(plan_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [acc.plan.id, u.id]);
    else await pool.query('DELETE FROM plan_alert_subs WHERE plan_id = $1 AND user_id = $2', [acc.plan.id, u.id]);
    return { alerts: p.data.enabled };
  });

  app.post('/api/v1/plans/:id/items/:itemId/acknowledge', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, itemId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role === 'invited' || !isUuid(itemId)) return reply.code(404).send({ error: 'not_found' });
    if (acc.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    const r = await one(`UPDATE plan_items i SET ack_revision = e.revision, ack_at = now() FROM events e
      WHERE i.id = $2 AND i.plan_id = $1 AND i.kind = 'event' AND e.id = i.ref_id RETURNING i.ack_revision`, [acc.plan.id, itemId]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(u.id, 'plan.change_acknowledged', { kind: 'plan', id: acc.plan.id }, { item: itemId, revision: r.ack_revision });
    return { ok: true, ack_revision: r.ack_revision };
  });

  app.get('/api/v1/plans/:id/items/:itemId/alternatives', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, itemId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role === 'invited' || !isUuid(itemId)) return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`plan-alt:${u.id}`, 120, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const alts = await alternatives(acc.plan.id, itemId);
    if (!alts) return reply.code(404).send({ error: 'not_found' });
    return { alternatives: alts };
  });

  /** Swap the event behind an item in place: notes, votes, position and the item id are kept. Optimistic check on the current event. */
  app.post('/api/v1/plans/:id/items/:itemId/replace', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, itemId } = req.params as any;
    const acc = await planAccess(id, u.id);
    if (!acc || acc.role === 'invited' || !isUuid(itemId)) return reply.code(404).send({ error: 'not_found' });
    if (acc.role !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    const p = planReplaceSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (p.data.eventId === p.data.fromEventId) return reply.code(400).send({ error: 'same_event' });
    if (!(await refIsPublic('event', p.data.eventId))) return reply.code(404).send({ error: 'ref_not_found' });
    const r = await tx(async (c) => {
      // Lock order: plans first, then items (same as decision confirm), so replace and confirm cannot deadlock.
      await c.query('SELECT 1 FROM plans WHERE id = $1 FOR UPDATE', [acc.plan.id]);
      if ((await c.query(`SELECT 1 FROM plan_items WHERE plan_id = $1 AND kind = 'event' AND ref_id = $2`, [acc.plan.id, p.data.eventId])).rowCount) return 'already_in_plan' as const;
      const row = (await c.query(`UPDATE plan_items SET ref_id = $3, starts_at = NULL, ends_at = NULL, ack_revision = (SELECT revision FROM events WHERE id = $3), ack_at = now()
        WHERE id = $2 AND plan_id = $1 AND kind = 'event' AND ref_id = $4 RETURNING id`, [acc.plan.id, itemId, p.data.eventId, p.data.fromEventId])).rows[0];
      if (!row) return 'plan_changed' as const;
      await syncEventIds(acc.plan.id, c);
      await bumpRevision(acc.plan.id, c);
      return 'ok' as const;
    });
    if (r !== 'ok') return reply.code(409).send({ error: r });
    await audit(u.id, 'plan.item_replaced', { kind: 'plan', id: acc.plan.id }, { item: itemId, from: p.data.fromEventId, to: p.data.eventId });
    return { ok: true };
  });

  // Explicit, read-only download. Never serialize the plan, participant or full item rows.
  app.get('/api/v1/plans/:id/day', async (req, reply) => {
    reply.header('cache-control', 'private, no-store');
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role === 'invited') return reply.code(404).send({ error: 'not_found' });
    const items = await planItems(acc.plan.id, u.id);
    const city = await one<{ timezone: string }>('SELECT timezone FROM cities WHERE id = $1', [acc.plan.city_id]);
    const checked = Date.now();
    const stops: OfflineDay['stops'] = items.flatMap((i, index) => {
      const start = i.starts_at ?? i.event_starts_at;
      if (!start || !i.title || i.kind === 'note') return [];
      const end = i.ends_at ?? i.event_ends_at;
      const startMs = new Date(start).getTime();
      const endMs = end && new Date(end).getTime() > startMs ? new Date(end).getTime() : startMs + DEFAULT_STOP_MS;
      if (endMs + OFFLINE_GRACE_MS <= checked || startMs > checked + 48 * 3600_000) return [];
      return [{
        id: String(index), title: i.title, starts_at: new Date(start).toISOString(),
        ends_at: end ? new Date(end).toISOString() : null, timezone: i.timezone || city?.timezone || 'Europe/Lisbon',
        state: continuityState({ ...i, updated_at: i.event_updated_at }, new Date(checked)),
        venue: [i.venue_name ?? i.place_address, i.city].filter(Boolean).join(', ') || null,
        verified_at: i.last_verified_at ? new Date(i.last_verified_at).toISOString() : null,
      }];
    });
    const ordered = dayItinerary(stops, checked).stops;
    const expiry = Math.min(offlineExpiry(ordered, checked),
      Math.max(checked, ...ordered.map((stop) => stop.end! + OFFLINE_GRACE_MS)));
    return { revision: acc.plan.revision, checked_at: new Date(checked).toISOString(),
      expires_at: new Date(expiry).toISOString(), stops } satisfies OfflineDay;
  });

  /** Calendar export of the plan's timed items (members only). */
  app.get('/api/v1/plans/:id/calendar.ics', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const acc = await planAccess((req.params as any).id, u.id);
    if (!acc || acc.role === 'invited') return reply.code(404).send({ error: 'not_found' });
    const items = await planItems(acc.plan.id, u.id);
    reply.header('cache-control', 'private, no-store');
    const ics = icsForPlan(acc.plan, items.filter((i) => i.kind !== 'note' && i.title).map((i) => ({
      id: i.id, title: i.title, starts_at: i.starts_at ?? i.event_starts_at, ends_at: i.ends_at ?? i.event_ends_at,
      location: [i.venue_name ?? i.place_address, i.city].filter(Boolean).join(', ') || null,
      note: null, sequence: i.kind === 'event' ? Math.max(0, (i.revision ?? 1) - 1) : 0,
      cancelled: i.kind === 'event' && i.event_status === 'cancelled', updated_at: i.event_updated_at ?? null,
      url: i.kind === 'event' && i.slug ? `${config.publicUrl}/events/${i.slug}` : i.kind === 'place' && i.slug ? `${config.publicUrl}/places/${i.slug}` : null,
    })));
    reply.header('content-type', 'text/calendar; charset=utf-8').header('content-disposition', 'attachment; filename="openpride-plan.ics"');
    return ics;
  });
}

export async function createInviteLink(planId: string, userId: string, expiresInHours = 72, maxUses = 10, c: Q = pool) {
  const t = newLinkToken();
  const expires = inviteExpiry(expiresInHours);
  const row = await one<{ id: string }>(`INSERT INTO plan_invites(plan_id, token_hash, expires_at, max_uses, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [planId, t.hash, expires, maxUses, userId], c);
  await audit(userId, 'plan.invite_link_created', { kind: 'plan', id: planId }, { invite: row!.id, maxUses, expiresAt: expires.toISOString() }, 'user', c);
  return { id: row!.id, token: t.raw, url: `${config.publicUrl}/plan-invites/${t.raw}`, expiresAt: expires.toISOString(), maxUses };
}
