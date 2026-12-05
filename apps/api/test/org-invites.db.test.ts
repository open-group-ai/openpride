import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-06-01 §2.1/§2.4: consented team invitations, no account enumeration, owner-only admin role.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
let app: any; let pool: any; let orgId = '';
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const tag = randomBytes(4).toString('hex');
async function mkUser(name: string, verified = true) {
  const email = `inv-${name}-${tag}@mail.pt`;
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, email_verified_at) VALUES ($1,$2,'real',${verified ? 'now()' : 'NULL'}) RETURNING id`, [email, `Inv ${name}`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, email, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
const notes = async (uid: string, kind: string) => (await pool.query('SELECT payload FROM notifications WHERE user_id = $1 AND kind = $2', [uid, kind])).rows;

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  orgId = (await pool.query(`INSERT INTO organizations(slug, name, kind) VALUES ($1,'Invite test org','community') RETURNING id`, [`invtest-${tag}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM organizations WHERE id = $1', [orgId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('team invitations: consent, no enumeration, least privilege, blocks, audit', { skip }, async () => {
  const owner = await mkUser('owner'); const admin = await mkUser('admin'); const ed = await mkUser('editor');
  const unverified = await mkUser('unverified', false); const blocker = await mkUser('blocker');
  await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner'), ($1,$3,'admin')`, [orgId, owner.id, admin.id]);
  const inv = (u: any, email: string, role: string) => call('POST', `/api/v1/orgs/${orgId}/members`, u, { email, role });

  // Same response whether or not the email has an account; nobody is added before accepting.
  const a = await inv(owner, `nobody-${tag}@mail.pt`, 'editor'); const b = await inv(owner, ed.email.toUpperCase(), 'editor');
  assert.equal(a.statusCode, 200); assert.deepEqual(a.json(), b.json()); assert.deepEqual(a.json(), { ok: true, invited: true });
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM org_members WHERE org_id = $1', [orgId])).rows[0].n, 2);
  assert.equal((await notes(ed.id, 'org.invited')).length, 1);
  // Only the owner grants admin; editors cannot invite at all.
  assert.equal((await inv(admin, `x-${tag}@mail.pt`, 'admin')).json().error, 'owner_only');
  assert.equal((await inv(ed, `x-${tag}@mail.pt`, 'editor')).statusCode, 403);

  // The invitee sees it (verified email only) and accepts; the inviter is told.
  const mine = (await call('GET', '/api/v1/me/org-invites', ed)).json().invites;
  assert.equal(mine.length, 1); assert.equal(mine[0].org_name, 'Invite test org'); assert.equal(mine[0].role, 'editor');
  assert.equal((await call('POST', `/api/v1/me/org-invites/${mine[0].id}`, admin, { action: 'accept' })).statusCode, 404); // not theirs
  assert.equal((await call('POST', `/api/v1/me/org-invites/${mine[0].id}`, ed, { action: 'accept' })).statusCode, 200);
  assert.equal((await pool.query('SELECT role FROM org_members WHERE org_id = $1 AND user_id = $2', [orgId, ed.id])).rows[0].role, 'editor');
  assert.equal((await call('POST', `/api/v1/me/org-invites/${mine[0].id}`, ed, { action: 'accept' })).statusCode, 404); // single use
  assert.equal((await notes(owner.id, 'org.invite_accepted')).length, 1);

  // Unverified email: the invitation waits, invisible and unusable until the email is verified.
  await inv(admin, unverified.email, 'volunteer_lead');
  assert.equal((await call('GET', '/api/v1/me/org-invites', unverified)).json().invites.length, 0);
  const pend = (await call('GET', `/api/v1/orgs/${orgId}/invites`, admin)).json().invites;
  assert.ok(pend.some((x: any) => x.email === unverified.email));
  assert.equal((await call('GET', `/api/v1/orgs/${orgId}/invites`, ed)).statusCode, 403);

  // Someone who blocked the inviter is not notified and does not see the invitation.
  await pool.query(`INSERT INTO blocks(user_id, blocked_id, kind) VALUES ($1,$2,'block')`, [blocker.id, admin.id]);
  assert.deepEqual((await inv(admin, blocker.email, 'editor')).json(), { ok: true, invited: true });
  assert.equal((await notes(blocker.id, 'org.invited')).length, 0);
  assert.equal((await call('GET', '/api/v1/me/org-invites', blocker)).json().invites.length, 0);

  // Revoke, decline, and role changes for existing members.
  const rev = pend.find((x: any) => x.email === unverified.email);
  assert.equal((await call('DELETE', `/api/v1/orgs/${orgId}/invites/${rev.id}`, admin)).statusCode, 200);
  assert.equal((await call('DELETE', `/api/v1/orgs/${orgId}/invites/${rev.id}`, admin)).statusCode, 404);
  assert.deepEqual((await inv(owner, ed.email, 'volunteer_lead')).json(), { ok: true, updated: true });
  assert.equal((await inv(admin, owner.email, 'editor')).json().error, 'cannot_change_owner');
  assert.equal((await inv(admin, admin.email, 'editor')).json().error, 'owner_only');

  // Removal: admins cannot remove admins or the owner; anyone can leave.
  assert.equal((await call('DELETE', `/api/v1/orgs/${orgId}/members/${owner.id}`, admin)).statusCode, 409);
  const admin2 = await mkUser('admin2'); await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'admin')`, [orgId, admin2.id]);
  assert.equal((await call('DELETE', `/api/v1/orgs/${orgId}/members/${admin2.id}`, admin)).json().error, 'owner_only');
  assert.equal((await call('DELETE', `/api/v1/orgs/${orgId}/members/${ed.id}`, ed)).statusCode, 200);
  assert.equal((await call('DELETE', `/api/v1/orgs/${orgId}/members/${admin2.id}`, owner)).statusCode, 200);

  const acts = (await pool.query(`SELECT action FROM audit_events WHERE target_kind = 'organization' AND target_id = $1`, [orgId])).rows.map((r: any) => r.action);
  for (const k of ['org.member_invited', 'org.invite_accepted', 'org.invite_revoked', 'org.member_role_changed', 'org.member_removed']) assert.ok(acts.includes(k), k);
});
