import { providerStatus } from './providerStatus.ts';
import { seasonDrafts } from '../lib/season.ts';
import { metroStatus } from '../lib/lisbonMetro.ts';
import { jobHealth, requestJobRun, retryDeadOutbox } from '../lib/jobs.ts';
import { unservedCities } from '../lib/unservedCities.ts';
import { opsOverview } from '../lib/opsOverview.ts';
import type { FastifyInstance } from 'fastify';
import { applyHide, REPORT_DUE, targetOwner } from '../lib/moderation.ts';
import { z } from 'zod';
import { one, pool, q, tx } from '../db.ts';
import { requireRole } from '../auth.ts';
import { audit, notify } from '../lib/audit.ts';
import { provedAtSql } from '../lib/websiteProof.ts';
import { isUuid } from '../lib/security.ts';
import { checkIntegrations, listIntegrations, syncOpenPartyEvents } from '../lib/integrations.ts';
import { ingestSource, recordDecision } from '../lib/news.ts';
import { config } from '../config.ts';
import { resetInferenceFlagCache } from '../ai/gateway.ts';
import { readSource, missingFields, type Draft } from '../lib/capture.ts';
import { captureFetcher } from './captures.ts';
import { rateLimit } from '../lib/security.ts';
import { createHash } from 'node:crypto';

/**
 * Staff view of captures (OP-EVO-2026-12-07-01, OP-WEB-016). "Failed": the source page could not be read and the member has
 * not filled anything in. "Stale": unconfirmed, untouched for 3+ days and not yet expired. Both exclude expired rows.
 */
const CAPTURE_FAILED = `state = 'manual' AND expires_at > now() AND NOT evidence @> '[{"source":"member"}]'`;
const CAPTURE_STALE = `state IN ('matched','draft','manual') AND expires_at > now() AND updated_at < now() - interval '3 days'`;
/** Fields a staff retry may fill. Only empty, member-untouched fields are written. */
const RETRY_FIELDS = ['title', 'starts_at', 'ends_at', 'timezone', 'venue', 'address', 'city', 'price', 'currency', 'availability', 'is_free', 'cancelled', 'accessibility'] as const;

/** Redacted capture row: no owner, no path or query, no draft values or notes. The path hash groups repeats of the same link. */
function redactedCapture(c: any) {
  let pathHash = '';
  try { pathHash = createHash('sha256').update(new URL(c.url).pathname + new URL(c.url).search).digest('hex').slice(0, 10); } catch { /* unparseable: leave empty */ }
  return {
    id: c.id, host: c.url_host, path_hash: pathHash, state: c.state, surface: c.source_surface, revision: c.revision,
    missing: c.missing, evidence: (c.evidence ?? []).map((e: any) => ({ field: e.field, source: e.source })),
    failed: c.state === 'manual' && !(c.evidence ?? []).some((e: any) => e.source === 'member'),
    created_at: c.created_at, updated_at: c.updated_at, expires_at: c.expires_at,
  };
}

const page = (qs: any) => ({ limit: Math.min(Number(qs.limit) || 50, 200), offset: Math.max(Number(qs.offset) || 0, 0) });

/** Hide or restore reported content. Returns false when the target kind cannot be hidden. */
export function adminRoutes(app: FastifyInstance) {
  app.get('/api/v1/admin/overview', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const c = await one(`SELECT
      (SELECT count(*)::int FROM users WHERE account_type = 'real') AS users,
      (SELECT count(*)::int FROM users WHERE account_type = 'real' AND created_at > now() - interval '7 days') AS users_7d,
      (SELECT count(*)::int FROM events WHERE status = 'published' AND starts_at > now() AND is_demo = false) AS upcoming_events,
      (SELECT count(*)::int FROM organizations WHERE is_demo = false) AS orgs,
      (SELECT count(*)::int FROM reports WHERE status = 'open') AS open_reports,
      (SELECT count(*)::int FROM reports r WHERE r.status = 'open' AND ${REPORT_DUE()} < now()) AS overdue_reports,
      (SELECT count(*)::int FROM appeals WHERE status = 'open') AS open_appeals,
      (SELECT count(*)::int FROM org_claims WHERE status = 'open') AS open_claims,
      (SELECT count(*)::int FROM news_items WHERE status = 'review') AS news_review,
      (SELECT count(*)::int FROM news_items WHERE status = 'published' AND fetched_at > now() - interval '24 hours') AS news_24h,
      (SELECT count(*)::int FROM outbox WHERE processed_at IS NULL AND dead_at IS NULL) AS outbox_pending,
      (SELECT count(*)::int FROM outbox WHERE dead_at IS NOT NULL) AS outbox_dead,
      (SELECT count(*)::int FROM ai_usage WHERE created_at > now() - interval '24 hours') AS ai_calls_24h,
      (SELECT count(*)::int FROM ai_usage WHERE created_at > now() - interval '24 hours' AND NOT ok) AS ai_failures_24h,
      (SELECT count(*)::int FROM captures WHERE ${CAPTURE_FAILED}) AS captures_failed,
      (SELECT count(*)::int FROM captures WHERE ${CAPTURE_STALE}) AS captures_stale,
      (SELECT count(*)::int FROM source_suggestions WHERE status = 'waiting') AS suggestions_waiting`);
    return { counts: c, integrations: await listIntegrations() };
  });

  /* Users */
  app.get('/api/v1/admin/users', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const qs = req.query as any; const { limit, offset } = page(qs);
    const users = await q(`SELECT id, email, display_name, roles, account_type, plan, email_verified_at, suspended_at, created_at FROM users
      WHERE ($1::text IS NULL OR op_fold(email) LIKE op_fold('%' || $1 || '%') OR op_fold(display_name) LIKE op_fold('%' || $1 || '%')) ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [qs.q || null, limit, offset]);
    return { users };
  });
  app.patch('/api/v1/admin/users/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ roles: z.array(z.enum(['member', 'moderator', 'editor', 'admin'])).optional(), suspended: z.boolean().optional(),
      accountType: z.enum(['real', 'test', 'demo', 'ai', 'internal']).optional(), reason: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (id === a.id && p.data.roles && !p.data.roles.includes('admin')) return reply.code(409).send({ error: 'cannot_demote_self' });
    await pool.query(`UPDATE users SET roles = COALESCE($2, roles), suspended_at = CASE WHEN $3::boolean IS NULL THEN suspended_at WHEN $3 THEN now() ELSE NULL END,
      account_type = COALESCE($4, account_type), updated_at = now() WHERE id = $1`, [id, p.data.roles ?? null, p.data.suspended ?? null, p.data.accountType ?? null]);
    if (p.data.suspended) await pool.query('DELETE FROM sessions WHERE user_id = $1', [id]);
    await audit(a.id, 'admin.user_updated', { kind: 'user', id }, { roles: p.data.roles, suspended: p.data.suspended, accountType: p.data.accountType, reason: p.data.reason }, 'admin');
    return { ok: true };
  });

  /* Organizations: verification + claims */
  app.get('/api/v1/admin/orgs', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const orgs = await q(`SELECT o.id, o.slug, o.name, o.kind, o.verification, o.city, o.website, o.is_demo, o.created_at,
      (SELECT count(*)::int FROM events e WHERE e.org_id = o.id) AS events, ${provedAtSql} AS website_proved_at FROM organizations o ORDER BY o.verification <> 'verified', o.created_at DESC LIMIT 200`);
    const claims = await q(`SELECT c.id, c.org_id, o.name AS org_name, c.user_id, u.display_name, u.email, c.evidence, c.status, c.created_at
      FROM org_claims c JOIN organizations o ON o.id = c.org_id JOIN users u ON u.id = c.user_id WHERE c.status = 'open' ORDER BY c.created_at`);
    return { orgs, claims };
  });
  app.post('/api/v1/admin/orgs/:id/verification', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const { id } = req.params as any;
    const p = z.object({ verification: z.enum(['unverified', 'owner_claimed', 'community_submitted', 'verified']), note: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one('UPDATE organizations SET verification = $2, updated_at = now() WHERE id = $1 RETURNING id', [id, p.data.verification]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await audit(a.id, 'admin.org_verification', { kind: 'organization', id }, { verification: p.data.verification, note: p.data.note }, 'admin');
    return { ok: true };
  });
  app.post('/api/v1/admin/claims/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    // A claim is verified only by a human reviewer; AI-operated, demo and test accounts cannot decide.
    if (a.account_type !== 'real' && a.account_type !== 'internal') return reply.code(403).send({ error: 'human_reviewer_required' });
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ decision: z.enum(['approved', 'rejected']) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const c = await tx(async (cx) => {
      const c = (await cx.query(`UPDATE org_claims SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1 AND status = 'open' RETURNING org_id, user_id`, [id, p.data.decision, a.id])).rows[0];
      if (c && p.data.decision === 'approved') {
        await cx.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT (org_id, user_id) DO UPDATE SET role = 'owner'`, [c.org_id, c.user_id]);
        await cx.query(`UPDATE organizations SET verification = CASE WHEN verification = 'verified' THEN verification ELSE 'owner_claimed' END WHERE id = $1`, [c.org_id]);
      }
      return c;
    });
    if (!c) return reply.code(409).send({ error: 'already_decided' });
    await notify(c.user_id, `org.claim_${p.data.decision}`, { orgId: c.org_id });
    await audit(a.id, `admin.claim_${p.data.decision}`, { kind: 'organization', id: c.org_id }, {}, 'admin');
    return { ok: true };
  });

  app.post('/api/v1/admin/claims/:id/revoke', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    if (a.account_type !== 'real' && a.account_type !== 'internal') return reply.code(403).send({ error: 'human_reviewer_required' });
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ reason: z.string().trim().min(10).max(500) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const c = await tx(async (cx) => {
      const c = (await cx.query(`UPDATE org_claims SET status = 'revoked', revoked_by = $2, revoked_at = now() WHERE id = $1 AND status = 'approved' RETURNING org_id, user_id`, [id, a.id])).rows[0];
      if (c) {
        await cx.query(`DELETE FROM org_members WHERE org_id = $1 AND user_id = $2 AND role = 'owner'`, [c.org_id, c.user_id]);
        // Drop back from owner_claimed only when no other approved claim remains; admin-verified orgs keep their status.
        await cx.query(`UPDATE organizations SET verification = 'unverified', updated_at = now() WHERE id = $1 AND verification = 'owner_claimed'
          AND NOT EXISTS (SELECT 1 FROM org_claims WHERE org_id = $1 AND status = 'approved')`, [c.org_id]);
      }
      return c;
    });
    if (!c) return reply.code(409).send({ error: 'not_approved' });
    await notify(c.user_id, 'org.claim_revoked', { orgId: c.org_id });
    await audit(a.id, 'admin.claim_revoked', { kind: 'organization', id: c.org_id }, { reason: p.data.reason }, 'admin');
    return { ok: true };
  });
  app.get('/api/v1/admin/claims', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const status = String((req.query as any).status ?? 'approved');
    if (!['open', 'approved', 'rejected', 'revoked'].includes(status)) return reply.code(400).send({ error: 'invalid' });
    return { claims: await q(`SELECT c.id, c.org_id, o.name AS org_name, u.display_name, c.status, c.created_at, c.decided_at, c.revoked_at
      FROM org_claims c JOIN organizations o ON o.id = c.org_id JOIN users u ON u.id = c.user_id WHERE c.status = $1 ORDER BY coalesce(c.decided_at, c.created_at) DESC LIMIT 100`, [status]) };
  });

  /* Moderation */
  app.get('/api/v1/admin/reports', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const status = ((req.query as any).status ?? 'open') as string;
    const reports = await q(`SELECT r.id, r.target_kind, r.target_id, r.reason, r.details, r.status, r.priority, r.triage, r.resolution, r.created_at, ${REPORT_DUE()} AS due_at, (r.status = 'open' AND ${REPORT_DUE()} < now()) AS overdue,
        CASE r.target_kind
          WHEN 'post' THEN (SELECT left(body, 500) FROM posts WHERE id::text = r.target_id)
          WHEN 'comment' THEN (SELECT left(body, 500) FROM comments WHERE id::text = r.target_id)
          WHEN 'event' THEN (SELECT title FROM events WHERE id::text = r.target_id)
          WHEN 'user' THEN (SELECT display_name FROM users WHERE id::text = r.target_id)
          WHEN 'group' THEN (SELECT name FROM groups WHERE id::text = r.target_id)
          WHEN 'organization' THEN (SELECT name FROM organizations WHERE id::text = r.target_id)
          WHEN 'news' THEN (SELECT title FROM news_items WHERE id::text = r.target_id) END AS target_preview,
        (SELECT count(*)::int FROM reports r2 WHERE r2.target_kind = r.target_kind AND r2.target_id = r.target_id) AS report_count
      FROM reports r WHERE r.status = $1 ORDER BY (r.status = 'open' AND ${REPORT_DUE()} < now()) DESC, r.priority, r.created_at LIMIT 100`, [['open', 'actioned', 'dismissed'].includes(status) ? status : 'open']);
    return { reports };
  });
  app.post('/api/v1/admin/reports/:id/resolve', async (req, reply) => {
    const a = requireRole(req, reply, 'moderator'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ action: z.enum(['dismiss', 'hide', 'suspend_author']), note: z.string().trim().min(3).max(1000) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one<{ target_kind: string; target_id: string; status: string; reporter_id: string | null }>('SELECT target_kind, target_id, status, reporter_id FROM reports WHERE id = $1', [id]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    if (r.status !== 'open') return reply.code(409).send({ error: 'already_resolved' });
    let affectedUser: string | null = null;
    let restore: Record<string, unknown> | null = null;
    if (p.data.action === 'hide') {
      const prior = await applyHide(r.target_kind, r.target_id, true);
      if (prior === false) return reply.code(400).send({ error: 'cannot_hide_kind' });
      restore = prior;
    } else if (p.data.action === 'suspend_author') {
      if (!a.roles.includes('admin')) return reply.code(403).send({ error: 'admin_required' });
      affectedUser = await targetOwner(r.target_kind, r.target_id);
      if (!affectedUser) return reply.code(400).send({ error: 'no_author' });
      await applyHide('user', affectedUser, true);
      await pool.query('DELETE FROM sessions WHERE user_id = $1', [affectedUser]);
      if (r.target_kind === 'post' || r.target_kind === 'comment') await applyHide(r.target_kind, r.target_id, true);
    }
    const status = p.data.action === 'dismiss' ? 'dismissed' : 'actioned';
    // Resolve every open report on the same target together; remember the prior state for appeals.
    await pool.query(`UPDATE reports SET status = $3, resolution = $4, resolved_by = $5, resolved_at = now(), restore = $6 WHERE target_kind = $1 AND target_id = $2 AND status = 'open'`,
      [r.target_kind, r.target_id, status, `${p.data.action}: ${p.data.note}`, a.id, restore]);
    if (r.reporter_id) await notify(r.reporter_id, 'report.resolved', { reportId: id, outcome: status });
    if (status === 'actioned') {
      const owner = affectedUser ?? await targetOwner(r.target_kind, r.target_id);
      if (owner) await notify(owner, 'moderation.action', { reportId: id, kind: r.target_kind, action: p.data.action, canAppeal: true });
    }
    await audit(a.id, `moderation.${p.data.action}`, { kind: r.target_kind, id: r.target_id }, { reportId: id, note: p.data.note }, 'admin');
    return { ok: true, status };
  });
  app.get('/api/v1/admin/appeals', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    return { appeals: await q(`SELECT a.id, a.report_id, a.body, a.status, a.created_at, r.target_kind, r.target_id, r.reason, r.resolution, u.display_name
      FROM appeals a JOIN reports r ON r.id = a.report_id JOIN users u ON u.id = a.user_id WHERE a.status = 'open' ORDER BY a.created_at`) };
  });
  app.post('/api/v1/admin/appeals/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'moderator'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ decision: z.enum(['upheld', 'overturned']), note: z.string().trim().min(3).max(1000) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const ap = await one<{ user_id: string; report_id: string }>(`UPDATE appeals SET status = $2 WHERE id = $1 AND status = 'open' RETURNING user_id, report_id`, [id, p.data.decision]);
    if (!ap) return reply.code(409).send({ error: 'already_decided' });
    if (p.data.decision === 'overturned') {
      const r = await one<{ target_kind: string; target_id: string; resolution: string; restore: Record<string, unknown> | null }>('SELECT target_kind, target_id, resolution, restore FROM reports WHERE id = $1', [ap.report_id]);
      if (r) {
        await applyHide(r.target_kind, r.target_id, false, r.restore);
        if (r.resolution?.startsWith('suspend_author')) await applyHide('user', ap.user_id, false);
      }
    }
    await notify(ap.user_id, 'appeal.decided', { appealId: id, decision: p.data.decision });
    await audit(a.id, `moderation.appeal_${p.data.decision}`, { kind: 'appeal', id }, { note: p.data.note }, 'admin');
    return { ok: true };
  });

  /* News editorial */
  app.get('/api/v1/admin/news/sources', async (req, reply) => {
    if (!requireRole(req, reply, 'editor')) return;
    return { sources: await q(`SELECT s.*, (SELECT count(*)::int FROM news_items i WHERE i.source_id = s.id) AS items FROM news_sources s ORDER BY s.name`) };
  });
  app.post('/api/v1/admin/news/sources', async (req, reply) => {
    const a = requireRole(req, reply, 'editor'); if (!a) return;
    const p = z.object({ name: z.string().trim().min(2).max(120), owner: z.string().trim().min(2).max(160), homepage: z.string().url(), feedUrl: z.string().url(),
      geography: z.string().max(40).default('global'), language: z.string().max(10).default('en'), topics: z.array(z.string().max(30)).max(8).default([]),
      defaultKind: z.enum(['reporting', 'opinion', 'official', 'community']).default('reporting'), reliabilityNotes: z.string().max(1000).default('') }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const d = p.data;
    const s = await one(`INSERT INTO news_sources(name, owner, homepage, feed_url, type, geography, language, topics, default_kind, reliability_notes, review_status)
      VALUES ($1,$2,$3,$4,'rss',$5,$6,$7,$8,$9,'pending') ON CONFLICT (feed_url) DO NOTHING RETURNING id`,
      [d.name, d.owner, d.homepage, d.feedUrl, d.geography, d.language, d.topics, d.defaultKind, d.reliabilityNotes]);
    if (!s) return reply.code(409).send({ error: 'exists' });
    await audit(a.id, 'news.source_added', { kind: 'news_source', id: s.id }, {}, 'admin');
    return s;
  });
  app.patch('/api/v1/admin/news/sources/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'editor'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ reviewStatus: z.enum(['approved', 'pending', 'suspended']), note: z.string().trim().min(3).max(500) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    await pool.query('UPDATE news_sources SET review_status = $2 WHERE id = $1', [id, p.data.reviewStatus]);
    await audit(a.id, 'news.source_review', { kind: 'news_source', id }, { status: p.data.reviewStatus, note: p.data.note }, 'admin');
    return { ok: true };
  });
  app.post('/api/v1/admin/news/sources/:id/fetch', async (req, reply) => {
    const a = requireRole(req, reply, 'editor'); if (!a) return;
    const s = await one(`SELECT id, feed_url, language, geography, topics, default_kind FROM news_sources WHERE id = $1 AND review_status = 'approved'`, [(req.params as any).id]);
    if (!s) return reply.code(404).send({ error: 'not_found_or_not_approved' });
    const r = await ingestSource(s);
    await audit(a.id, 'news.source_fetched', { kind: 'news_source', id: s.id }, {}, 'admin');
    return r;
  });
  app.get('/api/v1/admin/news/items', async (req, reply) => {
    if (!requireRole(req, reply, 'editor')) return;
    const status = ((req.query as any).status ?? 'review') as string;
    return { items: await q(`SELECT i.id, i.title, i.url, i.published_at, i.status, i.sensitive, i.summary, i.excerpt, i.kind, i.topics, i.hold_reason, i.duplicate_of, i.reviewed_at, s.name AS source_name,
        (SELECT json_agg(json_build_object('decision', d.decision, 'reason', d.reason, 'actor', d.actor, 'at', d.created_at) ORDER BY d.created_at DESC) FROM news_decisions d WHERE d.item_id = i.id) AS history
      FROM news_items i JOIN news_sources s ON s.id = i.source_id WHERE i.status = $1 ORDER BY i.published_at DESC LIMIT 100`, [['pending', 'published', 'review', 'retracted'].includes(status) ? status : 'review']) };
  });
  app.patch('/api/v1/admin/news/items/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'editor'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ status: z.enum(['published', 'review', 'retracted']).optional(), summary: z.string().max(600).nullable().optional(),
      kind: z.enum(['reporting', 'opinion', 'official', 'community']).optional(), correction: z.string().trim().min(3).max(1000).optional() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const prior = await one<{ status: string }>('SELECT status FROM news_items WHERE id = $1', [id]);
    if (!prior) return reply.code(404).send({ error: 'not_found' });
    await pool.query(`UPDATE news_items SET status = COALESCE($2, status), hold_reason = CASE WHEN $2 = 'published' THEN NULL ELSE hold_reason END, reviewed_at = now(), summary = CASE WHEN $3::boolean THEN $4 ELSE summary END,
      summary_model = CASE WHEN $3::boolean THEN 'editor' ELSE summary_model END, kind = COALESCE($5, kind), updated_at = now() WHERE id = $1`,
      [id, p.data.status ?? null, p.data.summary !== undefined, p.data.summary ?? null, p.data.kind ?? null]);
    if (p.data.correction || p.data.status === 'retracted') {
      await pool.query('INSERT INTO news_corrections(item_id, note, kind, by_user) VALUES ($1,$2,$3,$4)',
        [id, p.data.correction ?? 'Removed by editors.', p.data.status === 'retracted' ? 'retraction' : 'correction', a.id]);
    }
    if (p.data.status && p.data.status !== prior.status) {
      const decision = p.data.status === 'published' ? (prior.status === 'review' ? 'restore' : 'publish') : p.data.status === 'retracted' ? 'retract' : 'hold';
      await recordDecision(id, decision, 'editor', prior.status, `user:${a.id}`);
    }
    await audit(a.id, 'news.item_edited', { kind: 'news', id }, { status: p.data.status }, 'admin');
    return { ok: true };
  });

  /* Integrations, flags, AI, audit */
  app.get('/api/v1/admin/integrations', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    return { integrations: await listIntegrations(), providers: providerStatus(), metro: metroStatus() };
  });
  app.post('/api/v1/admin/integrations/check', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    await checkIntegrations();
    await audit(a.id, 'admin.integrations_checked', null, {}, 'admin');
    return { integrations: await listIntegrations(), providers: providerStatus(), metro: metroStatus() };
  });
  app.post('/api/v1/admin/integrations/openparty/sync', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const r = await syncOpenPartyEvents();
    await audit(a.id, 'admin.openparty_sync', null, r as any, 'admin');
    return r;
  });
  app.get('/api/v1/admin/flags', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    return { flags: await q('SELECT key, enabled, note, updated_at FROM feature_flags ORDER BY key') };
  });
  app.put('/api/v1/admin/flags/:key', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const { key } = req.params as any;
    const p = z.object({ enabled: z.boolean(), note: z.string().max(300).default('') }).safeParse(req.body);
    if (!p.success || !/^[a-z0-9_.-]{2,60}$/.test(key)) return reply.code(400).send({ error: 'invalid' });
    await pool.query(`INSERT INTO feature_flags(key, enabled, note) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET enabled = $2, note = $3, updated_at = now()`, [key, p.data.enabled, p.data.note]);
    if (key === 'inference' || key.startsWith('inference.')) resetInferenceFlagCache();
    await audit(a.id, 'admin.flag_set', { kind: 'flag', id: key }, { enabled: p.data.enabled }, 'admin');
    return { ok: true };
  });
  app.get('/api/v1/admin/ai', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const byPurpose = await q(`SELECT purpose, count(*)::int AS calls, sum(CASE WHEN ok THEN 0 ELSE 1 END)::int AS failures, sum(tokens_in)::int AS tokens_in,
        sum(tokens_out)::int AS tokens_out, round(avg(latency_ms))::int AS avg_latency_ms, max(model) AS model
      FROM ai_usage WHERE created_at > now() - interval '30 days' GROUP BY purpose ORDER BY calls DESC`);
    const runs = await q(`SELECT agent, status, count(*)::int AS n FROM agent_runs WHERE created_at > now() - interval '30 days' GROUP BY agent, status ORDER BY agent, status`);
    const recentErrors = await q(`SELECT purpose, error, created_at FROM ai_usage WHERE NOT ok ORDER BY created_at DESC LIMIT 20`);
    // Per-user budget metrics: aggregate distribution only, never identities or content.
    const perUser = (await q(`WITH u AS (SELECT user_id, count(*) FILTER (WHERE provider <> 'none')::int AS calls,
          count(*) FILTER (WHERE error = 'user_budget')::int AS refused, sum(tokens_in + tokens_out)::int AS tokens
        FROM ai_usage WHERE user_id IS NOT NULL AND created_at > now() - interval '24 hours' GROUP BY user_id)
      SELECT count(*)::int AS users, coalesce(sum(calls),0)::int AS calls, coalesce(sum(tokens),0)::int AS tokens,
        coalesce(percentile_disc(0.5) WITHIN GROUP (ORDER BY calls),0)::int AS p50_calls, coalesce(percentile_disc(0.95) WITHIN GROUP (ORDER BY calls),0)::int AS p95_calls,
        coalesce(max(calls),0)::int AS max_calls, count(*) FILTER (WHERE refused > 0)::int AS users_at_cap, coalesce(sum(refused),0)::int AS refused_calls FROM u`))[0];
    const flags = await q(`SELECT key, enabled, updated_at FROM feature_flags WHERE key = 'inference' OR key LIKE 'inference.%' ORDER BY key`);
    const disabledRefusals24h = (await q(`SELECT count(*)::int AS n FROM ai_usage WHERE error = 'disabled' AND created_at > now() - interval '24 hours'`))[0].n;
    return { byPurpose, runs, recentErrors, perUser: { ...perUser, dailyCap: config.inference.userDailyCalls, windowHours: 24 }, killSwitch: { flags, disabledRefusals24h } };
  });
  app.get('/api/v1/admin/audit', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const qs = req.query as any; const { limit, offset } = page(qs);
    return { events: await q(`SELECT a.id, a.actor_id, u.display_name AS actor_name, a.actor_kind, a.action, a.target_kind, a.target_id, a.meta, a.created_at
      FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id WHERE ($1::text IS NULL OR a.action LIKE $1 || '%') ORDER BY a.id DESC LIMIT $2 OFFSET $3`, [qs.action || null, limit, offset]) };
  });
  /* §3.4 Unserved cities: coarse opt-in demand from saved searches (k-suppressed, bucketed, never who) against 30-day supply. Admin only. */
  /* §3.4 Combined operations view: read-only summary of every queue that needs an operator. */
  app.get('/api/v1/admin/ops', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    reply.header('cache-control', 'no-store');
    return opsOverview();
  });
  app.get('/api/v1/admin/unserved-cities', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    reply.header('cache-control', 'no-store');
    return unservedCities();
  });
  /* Worker job health and failed-job controls. Jobs only run in the worker: "run now" records a request it picks up within seconds. */
  app.get('/api/v1/admin/jobs', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const outbox = (await q(`SELECT count(*) FILTER (WHERE processed_at IS NULL AND dead_at IS NULL)::int AS pending,
        count(*) FILTER (WHERE dead_at IS NOT NULL AND processed_at IS NULL)::int AS dead,
        min(created_at) FILTER (WHERE processed_at IS NULL AND dead_at IS NULL) AS oldest_pending FROM outbox`))[0];
    return { jobs: await jobHealth(), outbox };
  });
  app.post('/api/v1/admin/jobs/:name/run', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const { name } = req.params as { name: string };
    if (!(await requestJobRun(name, a.id))) return reply.code(404).send({ error: 'unknown_job' });
    await audit(a.id, 'admin.job_run_requested', { kind: 'job', id: name }, {}, 'admin');
    return { ok: true };
  });
  app.post('/api/v1/admin/outbox/retry', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const p = z.object({ id: z.number().int().positive().optional() }).safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const requeued = await retryDeadOutbox(p.data.id);
    await audit(a.id, 'admin.outbox_retried', p.data.id ? { kind: 'outbox', id: String(p.data.id) } : null, { requeued }, 'admin');
    return { requeued };
  });
  app.get('/api/v1/admin/outbox', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    // Payloads may contain recipient addresses: return topic and status only.
    return { items: await q(`SELECT id, topic, attempts, last_error, available_at, processed_at, dead_at, created_at FROM outbox ORDER BY id DESC LIMIT 100`) };
  });

  /* Captures: failed or stale intakes, redacted, with a scoped retry and the audit trail. */
  app.get('/api/v1/admin/source-suggestions', async (req,reply) => {
    if (!requireRole(req,reply,'moderator')) return;
    return {seasonDrafts, items: await q("SELECT id,public_url,host,provenance,submitted_at FROM source_suggestions WHERE status='waiting' ORDER BY submitted_at, id LIMIT 100")};
  });
  /** Close a suggested link: it was listed, it is not suitable, or the whole site is blocked (all its waiting links close too). */
  app.post('/api/v1/admin/source-suggestions/:id', async (req, reply) => {
    const a = requireRole(req, reply, 'moderator'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ status: z.enum(['listed', 'dismissed', 'blocked']) }).strict().safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    return tx(async (cx) => {
      const s = (await cx.query(`UPDATE source_suggestions SET status = $2, decided_at = now() WHERE id = $1 AND status = 'waiting' RETURNING id, host`, [id, p.data.status])).rows[0];
      if (!s) {
        const known = (await cx.query('SELECT 1 FROM source_suggestions WHERE id = $1', [id])).rows[0];
        return reply.code(known ? 409 : 404).send({ error: known ? 'already_decided' : 'not_found' });
      }
      if (p.data.status === 'blocked') await cx.query(`UPDATE source_suggestions SET status = 'dismissed', decided_at = now() WHERE host = $1 AND status = 'waiting'`, [s.host]);
      await audit(a.id, 'admin.source_suggestion', { kind: 'source_suggestion', id }, { host: s.host, result: p.data.status }, 'admin', cx);
      return { id, status: p.data.status };
    });
  });

  app.get('/api/v1/admin/captures', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const qs = req.query as any; const { limit, offset } = page(qs);
    const filter = qs.filter === 'stale' ? CAPTURE_STALE : CAPTURE_FAILED;
    const rows = await q(`SELECT * FROM captures WHERE ${filter} ORDER BY updated_at DESC LIMIT $1 OFFSET $2`, [limit, offset]);
    const counts = await one(`SELECT (SELECT count(*)::int FROM captures WHERE ${CAPTURE_FAILED}) AS failed, (SELECT count(*)::int FROM captures WHERE ${CAPTURE_STALE}) AS stale`);
    return { captures: rows.map(redactedCapture), counts };
  });
  app.get('/api/v1/admin/captures/:id/history', async (req, reply) => {
    if (!requireRole(req, reply, 'moderator')) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    return { events: await q(`SELECT a.id, a.actor_kind, a.action, a.meta, a.created_at FROM audit_events a
      WHERE a.target_kind = 'capture' AND a.target_id = $1 ORDER BY a.id DESC LIMIT 50`, [id]) };
  });
  /**
   * Scoped retry: re-read the public source page with the same SSRF-guarded fetcher and fill only fields that are still empty
   * and were not edited by the member. Never confirms, never changes the state of a matched or confirmed capture.
   */
  app.post('/api/v1/admin/captures/:id/retry', async (req, reply) => {
    const a = requireRole(req, reply, 'moderator'); if (!a) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    if (!config.features.captureFetch) return reply.code(503).send({ error: 'capture_fetch_disabled' });
    if (!(await rateLimit(`admin-capture-retry:${id}`, 1, 300))) return reply.code(429).send({ error: 'rate_limited' });
    const c = await one(`SELECT * FROM captures WHERE id = $1`, [id]);
    if (!c) return reply.code(404).send({ error: 'not_found' });
    if (new Date(c.expires_at) <= new Date()) return reply.code(410).send({ error: 'expired' });
    if (c.state !== 'draft' && c.state !== 'manual') return reply.code(409).send({ error: 'not_retryable' });
    const src = await readSource(c.url, captureFetcher());
    const filled: string[] = [];
    let row = c;
    if (src) {
      const edited = new Set((c.evidence ?? []).filter((e: any) => e.source === 'member').map((e: any) => e.field));
      row = await tx(async (cx) => {
        const cur = (await cx.query(`SELECT * FROM captures WHERE id = $1 FOR UPDATE`, [id])).rows[0];
        if (!cur || (cur.state !== 'draft' && cur.state !== 'manual')) return cur;
        const draft: Record<string, unknown> = { ...cur.draft };
        for (const f of RETRY_FIELDS) {
          const v = (src.draft as any)[f];
          const empty = draft[f] === null || draft[f] === undefined || draft[f] === '' || (f === 'cancelled' && draft[f] === false);
          if (empty && v !== null && v !== undefined && v !== '' && !(f === 'cancelled' && v === false) && !edited.has(f)) { draft[f] = v; filled.push(f); }
        }
        if (!filled.length) return cur;
        const evidence = [...(cur.evidence ?? []), ...src.evidence.filter((e) => filled.includes(e.field))];
        return (await cx.query(`UPDATE captures SET draft = $2, missing = $3, evidence = $4, state = CASE WHEN state = 'manual' AND ($2::jsonb ->> 'title') IS NOT NULL THEN 'draft' ELSE state END,
          revision = revision + 1, updated_at = now() WHERE id = $1 RETURNING *`, [id, draft, missingFields(draft as Draft), JSON.stringify(evidence)])).rows[0];
      });
    }
    const result = !src ? 'unreadable' : filled.length ? 'filled' : 'no_change';
    await audit(a.id, 'admin.capture_retry', { kind: 'capture', id }, { host: c.url_host, result, fields: filled }, 'admin');
    return { result, fields: filled, capture: redactedCapture(row ?? c) };
  });
}
