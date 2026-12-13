import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { groupInputSchema, postInputSchema } from '@openpride/shared';
import { isProd } from '../config.ts';
import { one, pool, q, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit, notify } from '../lib/audit.ts';
import { isUuid, rateLimit, uniqueSlug } from '../lib/security.ts';
import { isBlockedBy } from '../lib/moderation.ts';

type Membership = { role: string; status: string } | null;
async function membership(groupId: string, userId?: string | null): Promise<Membership> {
  if (!userId) return null;
  return one('SELECT role, status FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, userId]);
}
const isActive = (m: Membership) => m?.status === 'active';
const isMod = (m: Membership) => isActive(m) && (m!.role === 'owner' || m!.role === 'moderator');

/** Load posts with author, reactions and poll results; filters out blocked/muted authors for the viewer. */
async function loadPosts(where: string, params: unknown[], viewerId: string | null) {
  params.push(viewerId);
  const v = `$${params.length}`;
  const posts = await q(`SELECT p.id, p.kind, p.body, p.poll_options, p.image_url, p.alt_text, p.created_at, p.group_id, p.event_id, p.is_demo,
      a.id AS author_id, a.display_name AS author_name, a.account_type AS author_type,
      (SELECT count(*)::int FROM reactions r WHERE r.post_id = p.id) AS reactions,
      EXISTS(SELECT 1 FROM reactions r WHERE r.post_id = p.id AND r.user_id = ${v}) AS reacted,
      (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL AND c.hidden_at IS NULL) AS comments,
      (SELECT jsonb_agg(jsonb_build_object('i', option_index, 'n', n)) FROM (SELECT option_index, count(*)::int n FROM poll_votes pv WHERE pv.post_id = p.id GROUP BY option_index) x) AS poll_counts,
      (SELECT option_index FROM poll_votes pv WHERE pv.post_id = p.id AND pv.user_id = ${v}) AS my_vote
    FROM posts p JOIN users a ON a.id = p.author_id
    WHERE ${where} AND p.deleted_at IS NULL AND p.hidden_at IS NULL
      ${isProd ? 'AND NOT p.is_demo' : ''}
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ${v}::uuid AND b.blocked_id = p.author_id)
        OR (b.user_id = p.author_id AND b.blocked_id = ${v}::uuid AND b.kind = 'block'))
    ORDER BY p.kind = 'announcement' DESC, p.created_at DESC LIMIT 50`, params);
  return posts;
}

export function communityRoutes(app: FastifyInstance) {
  app.post('/api/v1/groups', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = groupInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`group:${u.id}`, 5, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const g = await tx(async (c) => {
      const g = (await c.query(`INSERT INTO groups(slug, name, description, visibility, city, topic, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, slug`,
        [uniqueSlug(p.data.name), p.data.name, p.data.description, p.data.visibility, p.data.city ?? null, p.data.topic ?? null, u.id])).rows[0];
      await c.query(`INSERT INTO group_members(group_id, user_id, role, status) VALUES ($1,$2,'owner','active')`, [g.id, u.id]);
      return g;
    });
    await audit(u.id, 'group.created', { kind: 'group', id: g.id });
    return g;
  });

  app.get('/api/v1/groups/:slug', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const { slug } = req.params as any;
    const g = await one(`SELECT g.id, g.slug, g.name, g.description, g.visibility, g.city, g.topic, g.org_id, g.is_demo, g.created_at, (g.hidden_at IS NOT NULL) AS hidden,
        (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'active') AS members
      FROM groups g WHERE g.slug = $1 ${isProd ? 'AND g.is_demo = false' : ''}`, [slug]);
    if (!g) return reply.code(404).send({ error: 'not_found' });
    const m = await membership(g.id, req.user?.id);
    // Invite-only groups are invisible to non-members (404, no existence leak). Private groups show only name/description.
    if (g.visibility === 'invite' && !m) return reply.code(404).send({ error: 'not_found' });
    // A moderation-hidden group is visible only to its own moderators/owners (for appeal and restoration), otherwise 404.
    if (g.hidden && !isMod(m)) return reply.code(404).send({ error: 'not_found' });
    const canRead = g.visibility === 'public' || isActive(m);
    const posts = canRead ? await loadPosts('p.group_id = $1', [g.id], req.user?.id ?? null) : [];
    const pending = isMod(m) ? await q(`SELECT m.user_id, u.display_name, m.status, m.created_at FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = $1 AND m.status = 'pending'`, [g.id]) : [];
    return { group: { ...g, members: canRead ? g.members : null }, membership: m, canRead, posts, pending };
  });

  app.get('/api/v1/groups/:id/members', async (req, reply) => {
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const m = await membership(id, req.user?.id);
    if (!isActive(m)) return reply.code(403).send({ error: 'members_only' }); // membership lists are never public
    const group = await one(`SELECT hidden_at FROM groups WHERE id = $1 ${isProd ? 'AND NOT is_demo' : ''}`, [id]);
    if (!group || (group.hidden_at && !isMod(m))) return reply.code(404).send({ error: 'not_found' });
    reply.header('cache-control', 'no-store');
    return { members: await q(`SELECT u.id, u.display_name, m.role FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = $1 AND m.status = 'active' ORDER BY m.role, u.display_name`, [id]) };
  });

  app.post('/api/v1/groups/:id/join', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const result = await tx(async c => {
      const g = await one(`SELECT visibility, name FROM groups WHERE id = $1 AND hidden_at IS NULL ${isProd ? 'AND NOT is_demo' : ''} FOR UPDATE`, [id], c);
      if (!g) return { error: 'not_found' };
      const m = await one('SELECT status FROM group_members WHERE group_id = $1 AND user_id = $2 FOR UPDATE', [id, u.id], c);
      if (m?.status === 'active' || m?.status === 'pending') return { status: m.status };
      if (g.visibility === 'invite' && m?.status !== 'invited') return { error: 'not_found' };
      if (m?.status === 'banned') return { error: 'banned' };
      const status = g.visibility === 'private' && m?.status !== 'invited' ? 'pending' : 'active';
      await c.query(`INSERT INTO group_members(group_id, user_id, status) VALUES ($1,$2,$3)
        ON CONFLICT (group_id, user_id) DO UPDATE SET status = $3 WHERE group_members.status = 'invited'`, [id, u.id, status]);
      return { status, notifyMods: status === 'pending', name: g.name };
    });
    if (result.error) return reply.code(result.error === 'banned' ? 403 : 404).send({ error: result.error });
    if (result.notifyMods) {
      const mods = await q(`SELECT user_id FROM group_members WHERE group_id = $1 AND role IN ('owner','moderator') AND status = 'active'`, [id]);
      for (const mod of mods) await notify(mod.user_id, 'group.join_request', { groupId: id, group: result.name });
    }
    return { status: result.status };
  });
  app.post('/api/v1/groups/:id/leave', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const m = await membership(id, u.id);
    if (m?.role === 'owner') {
      const owners = await one<{ n: number }>(`SELECT count(*)::int n FROM group_members WHERE group_id = $1 AND role = 'owner' AND status = 'active'`, [id]);
      if ((owners?.n ?? 0) <= 1) return reply.code(409).send({ error: 'last_owner' });
    }
    await pool.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2 AND status <> 'banned'", [id, u.id]);
    return { ok: true };
  });
  app.post('/api/v1/groups/:id/members/:userId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, userId } = req.params as any;
    const p = z.object({ action: z.enum(['approve', 'reject', 'promote', 'demote', 'ban']) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!isMod(await membership(id, u.id))) return reply.code(403).send({ error: 'forbidden' });
    const hidden = await one('SELECT hidden_at FROM groups WHERE id = $1', [id]);
    if (hidden?.hidden_at && ['approve','promote'].includes(p.data.action)) return reply.code(403).send({ error: 'group_restricted' });
    const target = await membership(id, userId);
    if (!target || target.role === 'owner') return reply.code(404).send({ error: 'not_found' });
    if (['approve', 'reject'].includes(p.data.action) && target.status !== 'pending') return reply.code(409).send({ error: 'invalid' });
    if (['promote', 'demote'].includes(p.data.action) && target.status !== 'active') return reply.code(409).send({ error: 'invalid' });
    const sql = { approve: `status = 'active'`, reject: null, promote: `role = 'moderator'`, demote: `role = 'member'`, ban: `status = 'banned'` }[p.data.action];
    const changed = await pool.query(`${sql ? 'UPDATE group_members SET ' + sql : 'DELETE FROM group_members'}
      WHERE group_id = $1 AND user_id = $2 AND status = $3 AND role = $4`, [id, userId, target.status, target.role]);
    if (!changed.rowCount) return reply.code(409).send({ error: 'invalid' });
    await audit(u.id, `group.member_${p.data.action}`, { kind: 'group', id }, { member: userId });
    if (p.data.action === 'approve') await notify(userId, 'group.approved', { groupId: id });
    return { ok: true };
  });
  app.post('/api/v1/groups/:id/invite', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const p = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!isMod(await membership(id, u.id))) return reply.code(403).send({ error: 'forbidden' });
    if (!(await rateLimit(`ginvite:${u.id}`, 50, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const t = await one<{ id: string }>('SELECT id FROM users WHERE email = $1', [p.data.email]);
    const g = await one<{ name: string }>('SELECT name FROM groups WHERE id = $1 AND hidden_at IS NULL', [id]);
    if (!g) return reply.code(403).send({ error: 'group_restricted' });
    // Someone who blocked the inviter never receives their invitations (same response either way).
    if (t && !(await isBlockedBy(t.id, u.id)) && !(await one('SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2', [id, t.id]))) {
      await pool.query(`INSERT INTO group_members(group_id, user_id, status) VALUES ($1,$2,'invited')`, [id, t.id]);
      await notify(t.id, 'group.invited', { groupId: id, group: g?.name });
    }
    return { ok: true }; // identical response whether or not the email has an account
  });

  /* Posts */
  app.get('/api/v1/feed', async (req) => {
    // Public community feed: posts in public groups only.
    const posts = await loadPosts(`p.group_id IN (SELECT id FROM groups WHERE visibility = 'public' AND hidden_at IS NULL ${isProd ? 'AND is_demo = false' : ''})`, [], req.user?.id ?? null);
    const groups = await q(`SELECT id, slug, name FROM groups WHERE id = ANY($1::uuid[])`, [[...new Set(posts.map((p) => p.group_id))]]);
    return { posts: posts.map((p) => ({ ...p, group: groups.find((g) => g.id === p.group_id) ?? null })) };
  });

  app.post('/api/v1/posts', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = postInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`post:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    if (!p.data.groupId) return reply.code(400).send({ error: 'group_required' });
    const m = await membership(p.data.groupId, u.id);
    if (!isActive(m)) return reply.code(403).send({ error: 'members_only' });
    if (await one('SELECT 1 FROM groups WHERE id = $1 AND hidden_at IS NOT NULL', [p.data.groupId])) return reply.code(403).send({ error: 'group_restricted' });
    if (p.data.kind === 'announcement' && !isMod(m)) return reply.code(403).send({ error: 'moderators_only' });
    if (p.data.kind === 'poll' && !p.data.pollOptions) return reply.code(400).send({ error: 'poll_options_required' });
    const r = await one(`INSERT INTO posts(author_id, group_id, event_id, kind, body, poll_options, image_url, alt_text) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, created_at`,
      [u.id, p.data.groupId, p.data.eventId ?? null, p.data.kind, p.data.body, p.data.kind === 'poll' ? JSON.stringify(p.data.pollOptions) : null, p.data.imageUrl ?? null, p.data.altText ?? null]);
    return r;
  });
  app.delete('/api/v1/posts/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const post = await one<{ author_id: string; group_id: string }>('SELECT author_id, group_id FROM posts WHERE id = $1', [(req.params as any).id]);
    if (!post) return reply.code(404).send({ error: 'not_found' });
    if (post.author_id !== u.id && !isMod(await membership(post.group_id, u.id))) return reply.code(403).send({ error: 'forbidden' });
    await pool.query('UPDATE posts SET deleted_at = now() WHERE id = $1', [(req.params as any).id]);
    if (post.author_id !== u.id) await audit(u.id, 'post.removed_by_moderator', { kind: 'post', id: (req.params as any).id });
    return { ok: true };
  });

  async function canReadPost(postId: string, userId: string | null) {
    if (!isUuid(postId)) return null;
    const p = await one<{ group_id: string | null; visibility: string | null; event_public: boolean | null; author_id: string; group_hidden: boolean }>(`SELECT p.group_id, g.visibility, p.author_id,
      (e.id IS NOT NULL AND e.visibility = 'public' AND e.status <> 'draft' AND e.stale_hidden_at IS NULL) AS event_public, (g.hidden_at IS NOT NULL) AS group_hidden
      FROM posts p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN events e ON e.id = p.event_id WHERE p.id = $1 AND p.deleted_at IS NULL AND p.hidden_at IS NULL
        ${isProd ? 'AND NOT p.is_demo AND NOT coalesce(g.is_demo, false) AND NOT coalesce(e.is_demo, false)' : ''}`, [postId]);
    if (!p) return null;
    // Apply the same bidirectional block and one-way mute rule as the feed.
    if (userId && await one(`SELECT 1 FROM blocks WHERE (user_id=$1 AND blocked_id=$2)
      OR (user_id=$2 AND blocked_id=$1 AND kind='block')`, [userId, p.author_id])) return null;
    // Event discussions have no group: readable when the event is public; any signed-in member may participate.
    if (!p.group_id) return p.event_public ? { ...p, read: true, write: !!userId } : null;
    const m = await membership(p.group_id, userId);
    // Only the group's own moderators can review hidden content for an appeal.
    if (p.group_hidden && !isMod(m)) return null;
    return { ...p, read: p.visibility === 'public' || isActive(m), write: isActive(m) && !p.group_hidden };
  }
  app.get('/api/v1/posts/:id/comments', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canReadPost(id, req.user?.id ?? null);
    if (!acc?.read) return reply.code(404).send({ error: 'not_found' });
    return { comments: await q(`SELECT c.id, c.body, c.created_at, u.id AS author_id, u.display_name AS author_name, u.account_type AS author_type FROM comments c JOIN users u ON u.id = c.author_id
      WHERE c.post_id = $1 AND c.deleted_at IS NULL AND c.hidden_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM blocks b WHERE (b.user_id=$2::uuid AND b.blocked_id=c.author_id)
          OR (b.user_id=c.author_id AND b.blocked_id=$2::uuid AND b.kind='block')) ORDER BY c.created_at`, [id, req.user?.id ?? null]) };
  });
  app.post('/api/v1/posts/:id/comments', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const p = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`comment:${u.id}`, 60, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const acc = await canReadPost(id, u.id); if (!acc?.write) return reply.code(403).send({ error: 'members_only' });
    return one('INSERT INTO comments(post_id, author_id, body) VALUES ($1,$2,$3) RETURNING id, created_at', [id, u.id, p.data.body]);
  });
  app.post('/api/v1/posts/:id/react', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const acc = await canReadPost(id, u.id); if (!acc?.write) return reply.code(403).send({ error: 'members_only' });
    const existing = await one('SELECT 1 FROM reactions WHERE post_id = $1 AND user_id = $2', [id, u.id]);
    if (existing) await pool.query('DELETE FROM reactions WHERE post_id = $1 AND user_id = $2', [id, u.id]);
    else await pool.query(`INSERT INTO reactions(post_id, user_id) VALUES ($1,$2)`, [id, u.id]);
    return { reacted: !existing };
  });
  app.post('/api/v1/posts/:id/vote', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const p = z.object({ option: z.number().int().min(0).max(5) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const acc = await canReadPost(id, u.id); if (!acc?.write) return reply.code(403).send({ error: 'members_only' });
    const post = await one<{ poll_options: string[] }>(`SELECT poll_options FROM posts WHERE id = $1 AND kind = 'poll'`, [id]);
    if (!post || p.data.option >= post.poll_options.length) return reply.code(400).send({ error: 'invalid' });
    await pool.query('INSERT INTO poll_votes(post_id, user_id, option_index) VALUES ($1,$2,$3) ON CONFLICT (post_id, user_id) DO UPDATE SET option_index = $3', [id, u.id, p.data.option]);
    return { ok: true };
  });

  /* Event discussions */
  app.get('/api/v1/events/:id/discussion', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const e = await one<{ visibility: string }>(`SELECT visibility FROM events WHERE id = $1 AND status <> 'draft' AND stale_hidden_at IS NULL ${isProd ? 'AND NOT is_demo' : ''}`, [id]);
    if (!e || e.visibility === 'private') return { posts: [] };
    return { posts: await loadPosts('p.event_id = $1 AND p.group_id IS NULL', [id], req.user?.id ?? null) };
  });
  app.post('/api/v1/events/:id/discussion', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const p = z.object({ body: z.string().trim().min(1).max(2000) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`post:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const e = await one<{ visibility: string; created_by: string }>(`SELECT visibility, created_by FROM events WHERE id = $1 AND status = 'published' AND stale_hidden_at IS NULL ${isProd ? 'AND NOT is_demo' : ''}`, [id]);
    if (!e || e.visibility === 'private' || (await isBlockedBy(e.created_by, u.id))) return reply.code(404).send({ error: 'not_found' });
    return one(`INSERT INTO posts(author_id, event_id, kind, body) VALUES ($1,$2,'post',$3) RETURNING id, created_at`, [u.id, id, p.data.body]);
  });
}
