import { inferenceReceipt } from './inferenceReceipt.ts';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-08-01 §2.3: Concierge recovery proposals. A fake local gateway; nothing leaves the machine.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
let srv: Server; let reply: { status: number; text: string } = { status: 200, text: '{}' }; let lastPrompt = '';
let pool: any; let app: any;
const users: string[] = [];
const CITY = `RC-${randomBytes(4).toString('hex')}`; // isolates alternatives from other test files running in parallel
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Recovery concierge test','real','{member}', now()) RETURNING id`,
    [`rc-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
async function mkEvent(owner: string, h: number, category = 'community') {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, last_verified_at)
    VALUES ($1,$2,$3,$4, now() + make_interval(hours => $5), now() + make_interval(hours => $5 + 2),'Europe/Lisbon',$6,'PT','published','public','Venue', now()) RETURNING id`,
    [`rc-${randomBytes(5).toString('hex')}`, owner, `RC event ${h}h`, category, h, CITY])).rows[0].id as string;
}

before(async () => {
  if (!enabled) return;
  srv = createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
      lastPrompt = JSON.parse(body).prompt;
      res.statusCode = reply.status; res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ text: reply.text, receipt: inferenceReceipt(body) }));
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const dir = mkdtempSync(join(tmpdir(), 'op-rc-'));
  writeFileSync(join(dir, 'token'), 'test-token-not-a-secret');
  process.env.INFERENCE_APP = 'openpride-dev';
  process.env.INFERENCE_TOKEN_FILE = join(dir, 'token');
  process.env.INFERENCE_URL = `http://127.0.0.1:${(srv.address() as any).port}/route`;
  process.env.OPENPRIDE_ENV ??= 'test';
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query(`DELETE FROM feature_flags WHERE key = 'inference.concierge.explain'`);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close(); srv.close();
});

test('Concierge suggestion: picks only among deterministic candidates, falls back when the model is down, never confirms', { skip }, async () => {
  const [owner, friend] = [await mkUser(), await mkUser()];
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title, starts_on) VALUES ($1,'RC plan secret title', current_date + 2) RETURNING id`, [owner.id])).rows[0].id;
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, friend.id]);
  const gone = await mkEvent(owner.id, 50); const keep = await mkEvent(owner.id, 60);
  const alt1 = await mkEvent(owner.id, 52, "party"); await mkEvent(owner.id, 54);
  const itemGone = (await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: gone, note: 'private member note' })).json().id;
  await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: keep });
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [gone]);
  const url = `/api/v1/plans/${plan}/recovery/suggest`;
  const rev = (await pool.query('SELECT revision FROM plans WHERE id = $1', [plan])).rows[0].revision;

  assert.equal((await call('POST', url, friend, {})).statusCode, 403);
  assert.equal((await call('POST', url, null, {})).statusCode, 401);

  // The model picks the second alternative by ref; the server maps it back to a real event id.
  reply = { status: 200, text: '{"replacements":[{"itemId":"I0","eventId":"I0A1"}],"removeItemIds":[],"bufferMin":20}' };
  let s = (await call('POST', url, owner, { priority: 'keep_time' })).json();
  assert.equal(s.source, 'concierge');
  const pickedAlt = s.candidates[0].alternatives[1].id;
  assert.deepEqual(s.input.replacements, [{ itemId: itemGone, eventId: pickedAlt }]);
  assert.equal(s.input.bufferMin, 20);
  assert.ok(!lastPrompt.includes('private member note') && !lastPrompt.includes('secret title') && !lastPrompt.includes(owner.id), 'only public event facts reach the model');
  assert.equal((await pool.query('SELECT revision FROM plans WHERE id = $1', [plan])).rows[0].revision, rev, 'a suggestion changes nothing');
  // The suggestion goes through the deterministic preview like any manual choice.
  const pv = await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { bufferMin: s.input.bufferMin, replacements: s.input.replacements, removeItemIds: s.input.removeItemIds });
  assert.equal(pv.statusCode, 201);

  // Made-up refs or raw ids are dropped; nothing usable → deterministic fallback.
  reply = { status: 200, text: `{"replacements":[{"itemId":"I0","eventId":"${alt1}"},{"itemId":"I9","eventId":"I9A0"}],"removeItemIds":["I7"],"bufferMin":null}` };
  s = (await call('POST', url, owner, { priority: 'same_type' })).json();
  assert.equal(s.source, 'deterministic'); assert.equal(s.fallback_reason, 'empty_suggestion');
  assert.equal(s.input.replacements.length, 1);
  assert.equal(s.candidates[0].alternatives.length, 2, 'only this test city');
  assert.equal(s.input.replacements[0].eventId, s.candidates[0].alternatives[0].id, "fallback takes the top-ranked deterministic alternative");

  // Model outage and operator kill switch: reproducible fallback, same answer twice.
  reply = { status: 503, text: '' };
  const a = (await call('POST', url, owner, { priority: 'keep_time' })).json();
  const b = (await call('POST', url, owner, { priority: 'keep_time' })).json();
  assert.equal(a.source, 'deterministic'); assert.equal(a.fallback_reason, 'http_503');
  assert.deepEqual(a.input, b.input);
  await pool.query(`INSERT INTO feature_flags(key, enabled) VALUES ('inference.concierge.explain', false) ON CONFLICT (key) DO UPDATE SET enabled = false`);
  (await import('../src/ai/gateway.ts')).resetInferenceFlagCache();
  const c = (await call('POST', url, owner, { priority: 'fewest_changes' })).json();
  assert.equal(c.source, 'deterministic'); assert.equal(c.fallback_reason, 'disabled');
  assert.equal(c.input.replacements.length, 1, 'cancelled item still gets a replacement under fewest_changes');
});
