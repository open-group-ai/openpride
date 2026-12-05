import type { FastifyInstance } from 'fastify';
import { trackServer } from '../lib/analytics.ts';
import { z } from 'zod';
import { passportEntryInputSchema, passportEntryPatchSchema, passportSettingsSchema } from '@openpride/shared';
import { config } from '../config.ts';
import { one, pool, q, type Q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { isUuid, rateLimit } from '../lib/security.ts';
import { hashLinkToken, isLinkToken, newLinkToken } from '../lib/linkTokens.ts';
import { resolvePublic } from '../lib/cityGraph.ts';

/**
 * Pride Passport: a private, member-owned collection. Never exposed in public routes, search,
 * sitemaps, maps or analytics. Sharing is item-by-item, member-initiated and revocable.
 */
const ENTRY_COLS = `id, kind, ref_kind, ref_id, title, body, occurred_on, attestation,
  (share_token_hash IS NOT NULL AND share_revoked_at IS NULL) AS shared, shared_at, created_at, updated_at`;

export async function passportSettings(userId: string, c: Q = pool) {
  const s = await one<{ enabled: boolean; paused: boolean; retention_days: number | null; updated_at: string | null }>(
    'SELECT enabled, paused, retention_days, updated_at FROM passport_settings WHERE user_id = $1', [userId], c);
  return s ?? { enabled: true, paused: false, retention_days: null, updated_at: null };
}

/** Delete entries older than each member's retention window (worker job). */
export async function applyPassportRetention() {
  const r = await pool.query(`DELETE FROM passport_entries pe USING passport_settings s
    WHERE s.user_id = pe.user_id AND s.retention_days IS NOT NULL AND pe.created_at < now() - make_interval(days => s.retention_days)`);
  return { deleted: r.rowCount ?? 0 };
}

/** A referenced public entity must exist and be public; private items (e.g. plans) must belong to the member. */
async function refValid(userId: string, kind: string, id: string) {
  if (kind === 'plan') return !!(await one(`SELECT 1 FROM plans WHERE id = $1 AND (owner_id = $2 OR id IN (SELECT plan_id FROM plan_members WHERE user_id = $2 AND status = 'accepted'))`, [id, userId]));
  if (kind === 'group') return !!(await one(`SELECT 1 FROM groups WHERE id = $1 AND (visibility = 'public' OR id IN (SELECT group_id FROM group_members WHERE user_id = $2 AND status = 'active'))`, [id, userId]));
  return !!(await resolvePublic(kind, id));
}

export function passportRoutes(app: FastifyInstance) {
  app.get('/api/v1/me/passport', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const kind = (req.query as any).kind;
    const params: unknown[] = [u.id];
    if (typeof kind === 'string' && kind) params.push(kind);
    const entries = await q(`SELECT ${ENTRY_COLS} FROM passport_entries WHERE user_id = $1 ${params.length > 1 ? 'AND kind = $2' : ''}
      ORDER BY coalesce(occurred_on, created_at::date) DESC, created_at DESC LIMIT 500`, params);
    return { settings: await passportSettings(u.id), entries };
  });

  app.post('/api/v1/me/passport', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = passportEntryInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const s = await passportSettings(u.id);
    if (!s.enabled || s.paused) return reply.code(409).send({ error: s.enabled ? 'passport_paused' : 'passport_disabled' });
    if (!(await rateLimit(`passport:${u.id}`, 200, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const d = p.data;
    if (d.refKind && d.refId && !(await refValid(u.id, d.refKind, d.refId))) return reply.code(404).send({ error: 'ref_not_found' });
    // A self check-in is always an explicit, self-reported member action; never inferred from location or devices.
    const entry = await one(`INSERT INTO passport_entries(user_id, kind, ref_kind, ref_id, title, body, occurred_on, attestation)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'self_reported') RETURNING ${ENTRY_COLS}`,
      [u.id, d.kind, d.refKind ?? null, d.refId ?? null, d.title, d.body, d.occurredOn ?? null]);
    trackServer('passport_entry_saved', u.id, req);
    return reply.code(201).send({ entry });
  });

  app.patch('/api/v1/me/passport/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = passportEntryPatchSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const has = Object.hasOwn((req.body ?? {}) as object, 'occurredOn');
    const entry = await one(`UPDATE passport_entries SET title = coalesce($3, title), body = coalesce($4, body),
        occurred_on = CASE WHEN $6 THEN $5::date ELSE occurred_on END, updated_at = now()
      WHERE id = $1 AND user_id = $2 RETURNING ${ENTRY_COLS}`, [id, u.id, p.data.title ?? null, p.data.body ?? null, p.data.occurredOn ?? null, has]);
    if (!entry) return reply.code(404).send({ error: 'not_found' });
    return { entry };
  });

  app.delete('/api/v1/me/passport/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await pool.query('DELETE FROM passport_entries WHERE id = $1 AND user_id = $2', [id, u.id]);
    if (!r.rowCount) return reply.code(404).send({ error: 'not_found' });
    return { ok: true };
  });

  app.get('/api/v1/me/passport/settings', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return { settings: await passportSettings(u.id) };
  });
  app.put('/api/v1/me/passport/settings', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = passportSettingsSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const cur = await passportSettings(u.id);
    const next = {
      enabled: p.data.enabled ?? cur.enabled, paused: p.data.paused ?? cur.paused,
      retention_days: p.data.retentionDays !== undefined ? p.data.retentionDays : cur.retention_days,
    };
    await pool.query(`INSERT INTO passport_settings(user_id, enabled, paused, retention_days, updated_at) VALUES ($1,$2,$3,$4,now())
      ON CONFLICT (user_id) DO UPDATE SET enabled = $2, paused = $3, retention_days = $4, updated_at = now()`, [u.id, next.enabled, next.paused, next.retention_days]);
    // Disabling revokes every outstanding share link so nothing stays visible.
    if (!next.enabled) await pool.query(`UPDATE passport_entries SET share_revoked_at = now() WHERE user_id = $1 AND share_token_hash IS NOT NULL AND share_revoked_at IS NULL`, [u.id]);
    await pool.query('INSERT INTO access_history(user_id, action) VALUES ($1, $2)', [u.id, 'passport_settings_changed']);
    return { settings: await passportSettings(u.id) };
  });

  app.get('/api/v1/me/passport/export', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const data = {
      exported_at: new Date().toISOString(),
      settings: await passportSettings(u.id),
      entries: await q(`SELECT ${ENTRY_COLS} FROM passport_entries WHERE user_id = $1 ORDER BY created_at`, [u.id]),
    };
    await pool.query('INSERT INTO access_history(user_id, action) VALUES ($1, $2)', [u.id, 'passport_export']);
    reply.header('content-disposition', 'attachment; filename="openpride-passport.json"');
    return data;
  });

  app.post('/api/v1/me/passport/delete-all', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ confirm: z.literal('DELETE') }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'confirmation_required' });
    const r = await pool.query('DELETE FROM passport_entries WHERE user_id = $1', [u.id]);
    await audit(u.id, 'passport.deleted_all', { kind: 'user', id: u.id }, { count: r.rowCount ?? 0 });
    return { ok: true, deleted: r.rowCount ?? 0 };
  });

  /** Member creates a share link for exactly one entry. The raw token is returned once; only its hash is stored. */
  app.post('/api/v1/me/passport/:id/share', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const s = await passportSettings(u.id);
    if (!s.enabled) return reply.code(409).send({ error: 'passport_disabled' });
    if (!(await rateLimit(`passport-share:${u.id}`, 50, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const t = newLinkToken();
    const r = await one(`UPDATE passport_entries SET share_token_hash = $3, shared_at = now(), share_revoked_at = NULL, updated_at = now()
      WHERE id = $1 AND user_id = $2 RETURNING id`, [id, u.id, t.hash]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await pool.query('INSERT INTO access_history(user_id, action) VALUES ($1, $2)', [u.id, 'passport_item_shared']);
    return { token: t.raw, url: `${config.publicUrl}/passport/shared/${t.raw}` };
  });
  app.delete('/api/v1/me/passport/:id/share', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await pool.query(`UPDATE passport_entries SET share_revoked_at = now(), share_token_hash = NULL, updated_at = now() WHERE id = $1 AND user_id = $2`, [id, u.id]);
    if (!r.rowCount) return reply.code(404).send({ error: 'not_found' });
    return { ok: true };
  });

  /** Public view of one shared entry. No member identity, no other entries. */
  app.get('/api/v1/passport/shared/:token', async (req, reply) => {
    const { token } = req.params as any;
    if (!isLinkToken(token)) return reply.code(404).send({ error: 'not_found' });
    const e = await one(`SELECT pe.kind, pe.ref_kind, pe.ref_id, pe.title, pe.body, pe.occurred_on, pe.attestation, pe.shared_at
      FROM passport_entries pe LEFT JOIN passport_settings s ON s.user_id = pe.user_id
      WHERE pe.share_token_hash = $1 AND pe.share_revoked_at IS NULL AND coalesce(s.enabled, true)`, [hashLinkToken(token)]);
    if (!e) return reply.code(404).send({ error: 'not_found' });
    // Only public references are resolved; a private ref (plan, private group) is never revealed.
    const ref = e.ref_kind && e.ref_id && !['plan', 'group'].includes(e.ref_kind) ? await resolvePublic(e.ref_kind, e.ref_id) : null;
    const { ref_id, ...rest } = e;
    return { entry: { ...rest, ref: ref ? { kind: e.ref_kind, id: ref_id, ...ref } : null } };
  });
}
