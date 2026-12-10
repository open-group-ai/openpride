import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-10-01 §2: "Activity in your groups" only shows joined groups; synthetic nonmember, pending, invited, banned
// (removed), left, blocked and moderator cases; hidden groups (moderation), appeal/restoration; labelled public suggestions.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any;
const users: string[] = []; const groups: string[] = [];
const tag = randomBytes(4).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(name: string, city: string | null = null) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, city) VALUES ($1,$2,'real','{member}',$3) RETURNING id`,
    [`gm-${randomBytes(4).toString('hex')}@mail.pt`, `${name} ${tag}`, city])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
async function mkGroup(name: string, visibility: string, city = 'Porto') {
  const id = (await pool.query(`INSERT INTO groups(slug, name, visibility, city) VALUES ($1,$2,$3,$4) RETURNING id`,
    [`gm-${name}-${tag}`, `${name} ${tag}`, visibility, city])).rows[0].id;
  groups.push(id); return id as string;
}
const member = (g: string, u: string, status = 'active', role = 'member') =>
  pool.query(`INSERT INTO group_members(group_id, user_id, status, role) VALUES ($1,$2,$3,$4) ON CONFLICT (group_id, user_id) DO UPDATE SET status = $3, role = $4`, [g, u, status, role]);
const post = async (g: string, author: string, body: string) =>
  (await pool.query(`INSERT INTO posts(author_id, group_id, body) VALUES ($1,$2,$3) RETURNING id`, [author, g, `${body} ${tag}`])).rows[0].id;
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const home = async (u: any) => { const r = await call('GET', '/api/v1/me/home', u); assert.equal(r.statusCode, 200); return r.json(); };
const bodies = (h: any) => h.groupsActivity.map((p: any) => p.body);

let owner: any; let author: any; let pub: string; let priv: string; let invite: string;
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  owner = await mkUser('Owner'); author = await mkUser('Author');
  pub = await mkGroup('public', 'public'); priv = await mkGroup('private', 'private'); invite = await mkGroup('invite', 'invite');
  for (const g of [pub, priv, invite]) { await member(g, owner.id, 'active', 'owner'); await member(g, author.id); }
  await post(pub, author.id, 'pub-post'); await post(priv, author.id, 'priv-post'); await post(invite, author.id, 'invite-post');
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM groups WHERE id = ANY($1::uuid[])', [groups]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  await app?.close();
});

test('nonmember sees no group activity, only labelled public suggestions (never private/invite groups)', { skip }, async () => {
  const u = await mkUser('Nonmember', 'Porto');
  const h = await home(u);
  assert.equal(h.groupsActivity.length, 0);
  assert.equal(h.hasGroups, false);
  const slugs = h.suggestedGroups.map((g: any) => g.slug);
  assert.ok(!slugs.includes(`gm-private-${tag}`) && !slugs.includes(`gm-invite-${tag}`));
  // private groups show name only and no posts; invite groups do not exist for nonmembers
  const pr = (await call('GET', `/api/v1/groups/gm-private-${tag}`, u)).json();
  assert.equal(pr.canRead, false); assert.equal(pr.posts.length, 0);
  assert.equal((await call('GET', `/api/v1/groups/gm-invite-${tag}`, u)).statusCode, 404);
});

test('pending, invited and banned (removed) members see nothing from that group; suggestions never re-advertise it', { skip }, async () => {
  for (const status of ['pending', 'invited', 'banned']) {
    const u = await mkUser(status, 'Porto');
    for (const g of [pub, priv, invite]) await member(g, u.id, status);
    const h = await home(u);
    assert.deepEqual(bodies(h), [], status);
    assert.ok(!h.suggestedGroups.some((g: any) => g.slug === `gm-public-${tag}`), `${status} re-advertised`);
    const pr = (await call('GET', `/api/v1/groups/gm-private-${tag}`, u)).json();
    assert.equal(pr.canRead, false, status); assert.equal(pr.posts.length, 0);
    assert.equal((await call('GET', `/api/v1/groups/${priv}/members`, u)).statusCode, 403);
  }
});

test('active member sees joined groups only; activity vanishes on leave and on removal', { skip }, async () => {
  const u = await mkUser('Joiner');
  await member(priv, u.id);
  let h = await home(u);
  assert.deepEqual(bodies(h), [`priv-post ${tag}`]);
  assert.equal(h.hasGroups, true); assert.deepEqual(h.suggestedGroups, []);
  assert.ok((await call('GET', '/api/v1/groups', u)).json().mine.some((g: any) => g.id === priv));
  // leave
  assert.equal((await call('POST', `/api/v1/groups/${priv}/leave`, u)).statusCode, 200);
  h = await home(u);
  assert.deepEqual(bodies(h), []);
  assert.ok(!(await call('GET', '/api/v1/groups', u)).json().mine.some((g: any) => g.id === priv));
  // rejoin as active, then removal (ban) by moderator
  await member(invite, u.id);
  assert.deepEqual(bodies(await home(u)), [`invite-post ${tag}`]);
  await member(invite, u.id, 'banned');
  assert.deepEqual(bodies(await home(u)), []);
  assert.equal((await call('GET', `/api/v1/groups/gm-invite-${tag}`, u)).json().canRead, false);
});

test('blocks hide posts in both directions', { skip }, async () => {
  const u = await mkUser('Blocker'); const v = await mkUser('Blocked');
  await member(pub, u.id); await member(pub, v.id);
  assert.ok(bodies(await home(u)).includes(`pub-post ${tag}`));
  await pool.query(`INSERT INTO blocks(user_id, blocked_id) VALUES ($1,$2)`, [u.id, author.id]);
  assert.ok(!bodies(await home(u)).includes(`pub-post ${tag}`), 'blocker still sees blocked author');
  await pool.query(`INSERT INTO blocks(user_id, blocked_id) VALUES ($1,$2)`, [author.id, v.id]);
  assert.ok(!bodies(await home(v)).includes(`pub-post ${tag}`), 'blocked user still sees blocker');
});

test('moderation-hidden group disappears everywhere except for its moderators; restoration brings it back', { skip }, async () => {
  const g = await mkGroup('hidden', 'public');
  const mod = await mkUser('Moderator'); const m = await mkUser('Member'); const guest = null;
  await member(g, mod.id, 'active', 'moderator'); await member(g, m.id); await post(g, mod.id, 'hidden-post');
  assert.ok(bodies(await home(m)).includes(`hidden-post ${tag}`));
  await pool.query('UPDATE groups SET hidden_at = now() WHERE id = $1', [g]);
  assert.ok(!bodies(await home(m)).includes(`hidden-post ${tag}`));
  assert.equal((await call('GET', `/api/v1/groups/gm-hidden-${tag}`, m)).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/groups/gm-hidden-${tag}`, guest)).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/groups/gm-hidden-${tag}`, mod)).statusCode, 200, 'moderator needs access for appeal');
  assert.ok(!(await call('GET', `/api/v1/groups?q=${tag}`, guest)).json().groups.some((x: any) => x.id === g));
  assert.ok(!(await call('GET', '/api/v1/feed', guest)).json().posts.some((p: any) => p.body === `hidden-post ${tag}`));
  assert.ok(!(await call('GET', '/api/v1/groups', m)).json().mine.some((x: any) => x.id === g));
  const nm = await mkUser('Newcomer', 'Porto');
  assert.ok(!(await home(nm)).suggestedGroups.some((x: any) => x.id === g));
  await pool.query('UPDATE groups SET hidden_at = NULL WHERE id = $1', [g]);
  assert.ok(bodies(await home(m)).includes(`hidden-post ${tag}`));
  assert.equal((await call('GET', `/api/v1/groups/gm-hidden-${tag}`, m)).statusCode, 200);
});
