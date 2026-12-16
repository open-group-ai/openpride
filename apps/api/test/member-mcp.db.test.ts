import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Task 2026-12-10 §4: member-scope MCP via consented, scoped, expiring, revocable, audited agent tokens.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
const dist = mkdtempSync(join(tmpdir(), 'op-web-'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>OpenPride</title></head><body><div id="root"></div></body></html>');
let app: any;
let cookie = ''; let csrf = '';
const rpc = (body: unknown, bearer?: string) =>
  app.inject({ method: 'POST', url: '/mcp', headers: { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) }, payload: JSON.stringify(body) });
const me = (method: string, url: string, body?: unknown) =>
  app.inject({ method, url, headers: { cookie, 'x-csrf-token': csrf, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { payload: JSON.stringify(body) } : {}) });

before(async () => {
  if (!enabled) return;
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  const { pool } = await import('../src/db.ts');
  await pool.query(`DELETE FROM rate_limits WHERE bucket LIKE 'mcp:%' OR bucket LIKE 'demo-login:%' OR bucket LIKE 'agent-token:%'`);
  await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ('demo-member@openpride.invalid','Demo Member','demo',ARRAY['member'], now())
    ON CONFLICT (email) DO UPDATE SET account_type = 'demo', roles = ARRAY['member'], suspended_at = NULL`);
  await pool.query(`DELETE FROM agent_tokens WHERE user_id = (SELECT id FROM users WHERE email = 'demo-member@openpride.invalid')`);
  const r = await app.inject({ method: 'POST', url: '/api/v1/auth/demo', headers: { 'content-type': 'application/json' }, payload: '{}' });
  cookie = String(r.headers['set-cookie']).split(';')[0];
  csrf = JSON.parse(r.body).csrf;
});
after(async () => { await app?.close(); rmSync(dist, { recursive: true, force: true }); });

test('agent token needs explicit consent, a session and CSRF', { skip }, async () => {
  assert.equal((await me('POST', '/api/v1/me/agent-tokens', { label: 'My assistant' })).statusCode, 400);
  assert.equal(JSON.parse((await me('POST', '/api/v1/me/agent-tokens', { label: 'x', consent: false })).body).error, 'consent_required');
  const noCsrf = await app.inject({ method: 'POST', url: '/api/v1/me/agent-tokens', headers: { cookie, 'content-type': 'application/json' }, payload: JSON.stringify({ label: 'x', consent: true }) });
  assert.equal(noCsrf.statusCode, 403);
  const anon = await app.inject({ method: 'POST', url: '/api/v1/me/agent-tokens', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ label: 'x', consent: true }) });
  assert.equal(anon.statusCode, 401);
});

test('member token unlocks member:read tools only, is audited, and stops working once revoked', { skip }, async () => {
  const { pool } = await import('../src/db.ts');
  const c = await me('POST', '/api/v1/me/agent-tokens', { label: 'My assistant', days: 7, consent: true });
  assert.equal(c.statusCode, 201);
  const { token, agentToken } = JSON.parse(c.body);
  assert.match(token, /^opat_/);
  const stored = await pool.query(`SELECT token_hash, scopes FROM agent_tokens WHERE id = $1`, [agentToken.id]);
  assert.notEqual(stored.rows[0].token_hash, token, 'only the hash is stored');
  assert.deepEqual(stored.rows[0].scopes, ['public:read', 'member:read']);
  const list = JSON.parse((await me('GET', '/api/v1/me/agent-tokens')).body);
  assert.equal(list.tokens.length, 1);
  assert.ok(!JSON.stringify(list).includes(token));
  assert.ok(list.tools.includes('plans.decision_summary'));

  const anonTools = JSON.parse((await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).body).result.tools.map((t: any) => t.name);
  const memberTools = JSON.parse((await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, token)).body).result.tools.map((t: any) => t.name);
  assert.ok(!anonTools.includes('plans.decision_summary'));
  assert.ok(memberTools.includes('plans.decision_summary'));
  for (const forbidden of ['captures.inspect', 'plans.create_private', 'events.extract_draft']) assert.ok(!memberTools.includes(forbidden), forbidden);
  const denied = JSON.parse((await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'plans.create_private', arguments: { title: 'x' } } }, token)).body);
  assert.equal(denied.error.code, -32602);

  const call = JSON.parse((await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'plans.decision_summary', arguments: { planId: '00000000-0000-4000-8000-000000000000' } } }, token)).body);
  assert.ok(call.result, 'member tool answers (an unknown plan is a tool-level error, not a protocol error)');
  const audited = await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE action = 'agent_token.tool_called' AND target_id = $1`, [agentToken.id]);
  assert.equal(audited.rows[0].n, 1);
  const used = await pool.query(`SELECT use_count, last_used_at FROM agent_tokens WHERE id = $1`, [agentToken.id]);
  assert.ok(used.rows[0].use_count >= 3 && used.rows[0].last_used_at);

  const bad = await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, 'opat_notarealtoken');
  assert.equal(bad.statusCode, 401);
  assert.match(String(bad.headers['www-authenticate']), /invalid_token/);

  assert.equal((await me('DELETE', `/api/v1/me/agent-tokens/${agentToken.id}`)).statusCode, 200);
  assert.equal((await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/list' }, token)).statusCode, 401);
  assert.equal((await me('DELETE', `/api/v1/me/agent-tokens/${agentToken.id}`)).statusCode, 404);
  const consents = await pool.query(`SELECT granted FROM consents WHERE kind = 'agent_access' AND user_id = (SELECT user_id FROM agent_tokens WHERE id = $1) ORDER BY id DESC LIMIT 2`, [agentToken.id]);
  assert.deepEqual(consents.rows.map((r: any) => r.granted), [false, true]);
});

test('suspended members and expired tokens are refused', { skip }, async () => {
  const { pool } = await import('../src/db.ts');
  const { token, agentToken } = JSON.parse((await me('POST', '/api/v1/me/agent-tokens', { label: 'Expiring', days: 1, consent: true })).body);
  assert.equal((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, token)).statusCode, 200);
  await pool.query(`UPDATE agent_tokens SET expires_at = now() - interval '1 minute' WHERE id = $1`, [agentToken.id]);
  assert.equal((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, token)).statusCode, 401);
  const t2 = JSON.parse((await me('POST', '/api/v1/me/agent-tokens', { label: 'Suspended', consent: true })).body).token;
  await pool.query(`UPDATE users SET suspended_at = now() WHERE email = 'demo-member@openpride.invalid'`);
  try { assert.equal((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, t2)).statusCode, 401); }
  finally { await pool.query(`UPDATE users SET suspended_at = NULL WHERE email = 'demo-member@openpride.invalid'`); }
});

test('one revocation preserves other grants and revoke-all ends remaining access', { skip }, async () => {
  const { pool } = await import('../src/db.ts');
  const create = async (label: string) => (await me('POST', '/api/v1/me/agent-tokens', { label, consent: true })).json();
  const a = await create('first'), b = await create('second');
  const latest = async () => (await pool.query(`SELECT granted FROM consents WHERE kind='agent_access'
    AND user_id=(SELECT user_id FROM agent_tokens WHERE id=$1) ORDER BY id DESC LIMIT 1`, [b.agentToken.id])).rows[0].granted;
  assert.equal((await me('DELETE', '/api/v1/me/agent-tokens/' + a.agentToken.id)).statusCode, 200);
  assert.equal(await latest(), true);
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  assert.equal((await rpc(list, b.token)).statusCode, 200);
  assert.equal((await me('DELETE', '/api/v1/me/agent-tokens')).statusCode, 200);
  assert.equal(await latest(), false);
  const rejected = await rpc(list, b.token);
  assert.equal(rejected.statusCode, 401);
  // The OAuth server now publishes protected resource metadata, including after revoke.
  const challenge = rejected.headers['www-authenticate'];
  assert.match(challenge, /error="invalid_token"/);
  const metadata = new URL(challenge.match(/resource_metadata="([^"]+)"/)[1]);
  assert.equal(metadata.pathname, '/.well-known/oauth-protected-resource');
  const discovery = await app.inject({ method:'GET', url:metadata.pathname });
  assert.equal(discovery.json().resource, metadata.origin+'/mcp');
});
