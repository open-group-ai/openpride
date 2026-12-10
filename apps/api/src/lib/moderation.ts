/**
 * Moderation helpers shared by member and admin routes (OP-EVO-2026-12-06-01 §2.5).
 * Who "owns" reported content (for notices and appeals), whether a report target exists,
 * reversible hide actions that remember the prior state, and block checks for interactions.
 */
import { one, pool, q } from '../db.ts';
import { notify } from './audit.ts';
import { isUuid } from './security.ts';

/** SQL predicate: report `r` targets something the user `$n` owns (author, creator or org owner). */
export const OWNED_TARGET = (p: string) => `(
  (r.target_kind = 'post' AND r.target_id IN (SELECT id::text FROM posts WHERE author_id = ${p}))
  OR (r.target_kind = 'comment' AND r.target_id IN (SELECT id::text FROM comments WHERE author_id = ${p}))
  OR (r.target_kind = 'user' AND r.target_id = ${p}::text)
  OR (r.target_kind = 'event' AND r.target_id IN (SELECT id::text FROM events WHERE created_by = ${p}))
  OR (r.target_kind = 'group' AND r.target_id IN (SELECT id::text FROM groups WHERE created_by = ${p}))
  OR (r.target_kind = 'organization' AND r.target_id IN (SELECT org_id::text FROM org_members WHERE user_id = ${p} AND role = 'owner'
      UNION SELECT id::text FROM organizations WHERE created_by = ${p})))`;

const OWNER_SQL: Record<string, string> = {
  post: 'SELECT author_id AS id FROM posts WHERE id::text = $1',
  comment: 'SELECT author_id AS id FROM comments WHERE id::text = $1',
  event: 'SELECT created_by AS id FROM events WHERE id::text = $1',
  group: 'SELECT created_by AS id FROM groups WHERE id::text = $1',
  organization: `SELECT coalesce((SELECT user_id FROM org_members WHERE org_id::text = $1 AND role = 'owner' ORDER BY created_at LIMIT 1), created_by) AS id FROM organizations WHERE id::text = $1`,
};

/** The member accountable for a reported item (null for news or unknown kinds). */
export async function targetOwner(kind: string, id: string): Promise<string | null> {
  if (kind === 'user') return id;
  const sql = OWNER_SQL[kind]; if (!sql) return null;
  return (await one<{ id: string | null }>(sql, [id]))?.id ?? null;
}

const EXISTS_SQL: Record<string, string> = {
  user: 'SELECT 1 FROM users WHERE id = $1::uuid',
  post: 'SELECT 1 FROM posts WHERE id = $1::uuid AND deleted_at IS NULL',
  comment: 'SELECT 1 FROM comments WHERE id = $1::uuid AND deleted_at IS NULL',
  event: `SELECT 1 FROM events WHERE id = $1::uuid AND status <> 'draft'`,
  group: 'SELECT 1 FROM groups WHERE id = $1::uuid',
  organization: 'SELECT 1 FROM organizations WHERE id = $1::uuid',
  news: 'SELECT 1 FROM news_items WHERE id = $1::uuid',
};

/** Reports must point at something real; junk ids would pollute the queue and counts. */
export async function targetExists(kind: string, id: string): Promise<boolean> {
  const sql = EXISTS_SQL[kind];
  return !!sql && isUuid(id) && !!(await one(sql, [id]));
}

/**
 * Hide or restore a reported item. Returns the prior state (stored on the report so an overturned
 * appeal restores exactly what was there), or false when the kind cannot be hidden.
 */
export async function applyHide(kind: string, id: string, hide: boolean, restore?: Record<string, any> | null): Promise<false | Record<string, unknown>> {
  if (kind === 'post' || kind === 'comment') {
    await pool.query(`UPDATE ${kind === 'post' ? 'posts' : 'comments'} SET hidden_at = ${hide ? 'now()' : 'NULL'} WHERE id::text = $1`, [id]);
    return {};
  }
  if (kind === 'event') {
    if (!hide) { await pool.query(`UPDATE events SET visibility = $2 WHERE id::text = $1`, [id, restore?.visibility ?? 'public']); return {}; }
    const prev = await one<{ visibility: string }>(`SELECT visibility FROM events WHERE id::text = $1`, [id]);
    await pool.query(`UPDATE events SET visibility = 'private' WHERE id::text = $1`, [id]);
    return { visibility: prev?.visibility ?? 'public' };
  }
  if (kind === 'group') {
    if (!hide) { await pool.query(`UPDATE groups SET visibility = $2, hidden_at = NULL WHERE id::text = $1`, [id, restore?.visibility ?? 'public']); return {}; }
    const prev = await one<{ visibility: string }>(`SELECT visibility FROM groups WHERE id::text = $1`, [id]);
    await pool.query(`UPDATE groups SET visibility = 'private', hidden_at = now() WHERE id::text = $1`, [id]);
    return { visibility: prev?.visibility ?? 'public' };
  }
  if (kind === 'organization') { await pool.query(`UPDATE organizations SET hidden_at = ${hide ? 'now()' : 'NULL'} WHERE id::text = $1`, [id]); return {}; }
  if (kind === 'news') {
    const r = await pool.query(`UPDATE news_items n SET status = ${hide ? `'review'` : `'published'`}, hold_reason = ${hide ? `'moderation'` : 'NULL'}, reviewed_at = now()
      FROM (SELECT id, status AS prior FROM news_items WHERE id::text = $1 FOR UPDATE) p WHERE n.id = p.id RETURNING n.id, p.prior`, [id]);
    if (r.rows[0]) await pool.query('INSERT INTO news_decisions(item_id, decision, reason, actor, prior_status) VALUES ($1,$2,$3,$4,$5)',
      [r.rows[0].id, hide ? 'hold' : 'restore', 'moderation', 'moderation', r.rows[0].prior]);
    return {};
  }
  if (kind === 'user') { await pool.query(`UPDATE users SET suspended_at = ${hide ? 'now()' : 'NULL'} WHERE id::text = $1`, [id]); return {}; }
  return false;
}

/** True when `ownerId` has blocked `userId` (mutes only filter what the muter sees). */
export async function isBlockedBy(ownerId: string | null | undefined, userId: string): Promise<boolean> {
  if (!ownerId || ownerId === userId) return false;
  return !!(await one(`SELECT 1 FROM blocks WHERE user_id = $1 AND blocked_id = $2 AND kind = 'block'`, [ownerId, userId]));
}

/** Review deadline by priority (§2.5): P1 within 4 hours, P2 within 24 hours, P3+ within 72 hours. */
export const REPORT_DUE = (r = 'r') => `(${r}.created_at + CASE WHEN ${r}.priority <= 1 THEN interval '4 hours' WHEN ${r}.priority = 2 THEN interval '24 hours' ELSE interval '72 hours' END)`;

/**
 * Escalate open reports that passed their review deadline: human moderators and admins get one notice per sweep
 * listing how many are newly overdue, and each report is marked so it is never escalated twice.
 */
export async function escalateOverdueReports() {
  const due = await q<{ id: string }>(`UPDATE reports r SET escalated_at = now() WHERE r.status = 'open' AND r.escalated_at IS NULL AND ${REPORT_DUE()} < now() RETURNING r.id`);
  if (!due.length) return { escalated: 0 };
  const mods = await q<{ id: string }>(`SELECT id FROM users WHERE roles && '{moderator,admin}' AND account_type IN ('real','internal') AND suspended_at IS NULL`);
  for (const m of mods) await notify(m.id, 'moderation.overdue', { count: due.length });
  return { escalated: due.length, notified: mods.length };
}
