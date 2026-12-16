import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { demoDatabase } from '../src/lib/demo.ts';
import { seedReference, seedDemo, parseDemoPasswords } from '../src/seed.ts';
import { pool } from '../src/db.ts';

// Use a fresh, dedicated database. This scenario deliberately owns all eight canonical role addresses.
const enabled = process.env.OPENPRIDE_ENV === 'test' && /\/openpride_test_roles[a-z0-9]+(?:\?|$)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'dedicated empty openpride_test_roles* database required';
let app: any;
const password = () => randomBytes(32).toString('base64url');
const keys = ['member','organizer','nonprofit','creator','moderator','admin','aiMember','aiOrganizer'];
const credentials = Object.fromEntries(keys.map(k => [k, password()]));
const encoded = JSON.stringify(credentials);
const post = (url: string, payload: object) => app.inject({ method: 'POST', url: '/api/v1/auth/' + url, payload });
const get = (url: string, cookie: string) => app.inject({ method: 'GET', url: '/api/v1/' + url, headers: { cookie } });
const state = async () => (await pool.query('SELECT id,email,roles,account_type,password_hash FROM users ORDER BY email')).rows;

before(async () => {
  if (!enabled) return;
  assert.match((await pool.query('SELECT current_database() db')).rows[0].db, /^openpride_test_roles[a-z0-9]+$/);
  await (await import('../src/migrate.ts')).migrate();
  assert.equal((await state()).length, 0);
  await seedReference();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => { if (app) await app.close(); else await pool.end(); });

test('demo work requires both an allowed environment and a matching database', () => {
  assert.equal(demoDatabase('development','openpride_dev'), true);
  assert.equal(demoDatabase('test','openpride_test_roles123'), true);
  assert.equal(demoDatabase('test','openpride_dev'), false);
  assert.equal(demoDatabase('development','openpride_prod'), false);
  assert.equal(demoDatabase('production','openpride_dev'), false);
  assert.equal(demoDatabase('staging','openpride_dev'), false);
});
test('invalid maps fail without reflecting any submitted secret', () => {
  for (const value of [encoded.slice(1), '{}', JSON.stringify({...credentials, admin:'short'}),
    JSON.stringify({...credentials,admin:credentials.member}), JSON.stringify({...credentials,extra:password()})]) {
    assert.throws(() => parseDemoPasswords(value), { message: 'invalid_demo_credentials' });
  }
});
test('reserved names cannot register, an existing real address rolls back the whole seed', { skip }, async () => {
  const email = 'demo-admin@openpride.invalid';
  assert.equal((await get('auth/methods','')).json().demo, false);
  assert.equal((await post('signup',{ email: email.toUpperCase(), password:password(), displayName:'Test', acceptTerms:true })).statusCode, 400);
  await pool.query("INSERT INTO users(email, display_name) VALUES ($1,'Existing')", [email]);
  const prior = await state();
  await assert.rejects(seedDemo(encoded), /demo_identity_conflict/);
  assert.deepEqual(await state(), prior);
  await pool.query('DELETE FROM users WHERE id=$1',[prior[0].id]);
});
test('managed roles are distinct, repeatable and have only the intended privileges', { skip }, async () => {
  await seedDemo(encoded);
  const first = await state();
  assert.equal(first.length, 8);
  assert.equal(new Set(first.map(u => u.password_hash)).size, 8);
  await Promise.all([seedDemo(encoded),seedDemo()]);
  assert.deepEqual(await state(), first);
  assert.equal((await pool.query('SELECT count(*) n FROM plans')).rows[0].n,1);
  for (const key of keys) {
    const email = 'demo-' + key.replace(/^ai/, 'ai-').toLowerCase() + '@openpride.invalid';
    const res = await post('login',{email,password:credentials[key]});
    assert.equal(res.statusCode, 200, key);
    const cookie = res.headers['set-cookie'].split(';')[0];
    const user = res.json().user;
    assert.equal(user.account_type, key.startsWith('ai') ? 'ai' : 'demo');
    assert.deepEqual(user.organizations.map((o: any) => o.role), ['organizer','nonprofit','creator'].includes(key) ? ['owner'] : key === 'aiOrganizer' ? ['editor'] : []);
    assert.equal((await get('admin/users',cookie)).statusCode, key==='admin' ? 200 : 403);
    assert.equal((await get('admin/overview',cookie)).statusCode, ['admin','moderator'].includes(key) ? 200 : 403);
  }
});
test('rotating one secret ends only its sessions and agent grants', { skip }, async () => {
  await pool.query(`INSERT INTO agent_tokens(user_id,label,token_hash,prefix,expires_at)
    SELECT id, 'test', id::text, 'test', now()+interval '1 day' FROM users`);
  await seedDemo(JSON.stringify({...credentials, admin:password()}));
  for (const table of ['sessions','agent_tokens']) {
    const rows = (await pool.query('SELECT email FROM '+table+' JOIN users u ON user_id=u.id WHERE revoked_at IS NOT NULL')).rows;
    assert.deepEqual(rows,[{ email:'demo-admin@openpride.invalid' }]);
  }
  assert.equal((await post('login',{email:'demo-admin@openpride.invalid', password:credentials.admin})).statusCode,401);
});
test('shared login disappears when the account gains organization access', { skip }, async () => {
  const demo = await post('demo',{});
  assert.equal(demo.statusCode,200);
  const cookie = demo.headers['set-cookie'].split(';')[0];
  await pool.query(`INSERT INTO org_members(org_id,user_id,role)
    SELECT o.id,u.id,'editor' FROM organizations o,users u WHERE o.slug='demo-collective' AND u.email='demo-member@openpride.invalid'`);
  assert.equal((await get('auth/methods','')).json().demo,false);
  assert.equal((await post('demo',{})).statusCode,404);
  assert.equal((await get('me',cookie)).json().user,null);
});
test('reviewer reset uses a separate managed member identity', { skip }, async () => {
  const reviewer = password();
  const raw = JSON.stringify({...credentials, reviewer});
  await seedDemo(raw);
  await seedDemo(raw);
  const email = 'appreview@openpride.run';
  const rows = (await state()).filter(u => u.email === email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].account_type, 'demo');
  assert.deepEqual(rows[0].roles, ['member']);
  assert.equal((await post('login', {email, password: reviewer})).statusCode, 200);
});
