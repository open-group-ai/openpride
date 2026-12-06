import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-02 B1: in-app alert history filters (category, plan, unread), scoped to the member.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Notif test','test','{member}', now()) RETURNING id`, [`nh-${randomBytes(4).toString('hex')}@test.invalid`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 hour')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM plans WHERE owner_id = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('alert history filters by category, plan and unread; never leaks other members or plans', { skip }, async () => {
  const a = await mkUser(); const b = await mkUser();
  const p1 = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Alpha plan') RETURNING id`, [a.id])).rows[0].id;
  const p2 = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Beta plan') RETURNING id`, [a.id])).rows[0].id;
  const pb = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Someone else plan') RETURNING id`, [b.id])).rows[0].id;
  const ins = (u: string, kind: string, payload: object, read = false) => pool.query(`INSERT INTO notifications(user_id, kind, payload, read_at) VALUES ($1,$2,$3, ${read ? 'now()' : 'NULL'})`, [u, kind, payload]);
  await ins(a.id, 'plan.event_changed', { planId: p1, title: 'Picnic' });
  await ins(a.id, 'plan.event_changed', { planId: p2, title: 'Film' }, true);
  await ins(a.id, 'plan.event_changed', { planId: pb, title: 'Not mine' }); // stale reference to a plan a cannot see
  await ins(a.id, 'event.cancelled', { title: 'Talk' });
  await ins(a.id, 'moderation.action', {}, true);
  await ins(b.id, 'plan.event_changed', { planId: pb, title: 'B only' });
  const get = async (qs: string) => (await app.inject({ method: 'GET', url: `/api/v1/me/notifications${qs}`, headers: a.headers })).json();

  assert.equal((await get('')).notifications.length, 5);
  const plans = await get('?category=plans');
  assert.equal(plans.notifications.length, 3);
  assert.deepEqual(plans.plans.map((p: any) => p.title), ['Alpha plan', 'Beta plan'], 'only plans the member can see');
  assert.deepEqual((await get(`?category=plans&planId=${p1}`)).notifications.map((n: any) => n.payload.title), ['Picnic']);
  assert.equal((await get('?category=events')).notifications.length, 1);
  assert.equal((await get('?category=safety')).notifications.length, 1);
  assert.equal((await get('?unread=1')).notifications.length, 3);
  assert.equal((await get('?category=plans&unread=1')).notifications.length, 2);
  assert.equal((await get(`?planId=${pb}&category=plans`)).notifications.every((n: any) => n.payload.title !== 'B only'), true);
  assert.equal((await app.inject({ method: 'GET', url: "/api/v1/me/notifications?category=plans'--", headers: a.headers })).statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/me/notifications?planId=not-a-uuid', headers: a.headers })).statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/me/notifications' })).statusCode, 401);
});
