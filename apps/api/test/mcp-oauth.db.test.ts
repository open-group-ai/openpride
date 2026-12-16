import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Task 2026-12-10 §4: OAuth 2.1 (registration, PKCE S256, consent, single-use codes, revocation) for MCP clients.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
const dist = mkdtempSync(join(tmpdir(), 'op-web-'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>OpenPride</title></head><body><div id="root"></div></body></html>');
import { createHash, randomBytes } from 'node:crypto';
let app: any;
let cookie = ''; let csrf = '';
const verifier = randomBytes(40).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const REDIRECT = 'http://127.0.0.1:33418/callback';
const form = (url: string, body: Record<string, string>) =>
  app.inject({ method: 'POST', url, headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams(body).toString() });
const me = (method: string, url: string, body?: unknown) =>
  app.inject({ method, url, headers: { cookie, 'x-csrf-token': csrf, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { payload: JSON.stringify(body) } : {}) });
const mcp = (bearer: string) => app.inject({ method: 'POST', url: '/mcp', headers: { 'content-type': 'application/json', authorization: `Bearer ${bearer}` }, payload: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });

before(async () => {
  if (!enabled) return;
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  const { pool } = await import('../src/db.ts');
  await pool.query(`DELETE FROM rate_limits WHERE bucket LIKE 'mcp:%' OR bucket LIKE 'demo-login:%' OR bucket LIKE 'oauth-%'`);
  await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ('demo-member@openpride.invalid','Demo Member','demo',ARRAY['member'], now())
    ON CONFLICT (email) DO UPDATE SET account_type = 'demo', roles = ARRAY['member'], suspended_at = NULL`);
  await pool.query(`DELETE FROM agent_tokens WHERE user_id = (SELECT id FROM users WHERE email = 'demo-member@openpride.invalid')`);
  const r = await app.inject({ method: 'POST', url: '/api/v1/auth/demo', headers: { 'content-type': 'application/json' }, payload: '{}' });
  cookie = String(r.headers['set-cookie']).split(';')[0];
  csrf = JSON.parse(r.body).csrf;
});
after(async () => { await app?.close(); rmSync(dist, { recursive: true, force: true }); });

test('discovery metadata points MCP clients at the authorization server', { skip }, async () => {
  const pr = JSON.parse((await app.inject({ method: 'GET', url: '/.well-known/oauth-protected-resource' })).body);
  assert.match(pr.resource, /\/mcp$/);
  const as = JSON.parse((await app.inject({ method: 'GET', url: '/.well-known/oauth-authorization-server' })).body);
  assert.deepEqual(as.code_challenge_methods_supported, ['S256']);
  assert.deepEqual(as.grant_types_supported, ['authorization_code']);
  assert.ok(as.registration_endpoint && as.token_endpoint && as.authorization_endpoint);
  const bad = await app.inject({ method: 'POST', url: '/mcp', headers: { 'content-type': 'application/json', authorization: 'Bearer opat_x' }, payload: '{"jsonrpc":"2.0","id":1,"method":"ping"}' });
  assert.match(String(bad.headers['www-authenticate']), /oauth-protected-resource/);
});

test('registration rejects unsafe redirect URIs', { skip }, async () => {
  const reg = (uris: string[]) => app.inject({ method: 'POST', url: '/oauth/register', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ client_name: 'X', redirect_uris: uris }) });
  assert.equal((await reg(['http://evil.example/cb'])).statusCode, 400);
  assert.equal((await reg(['javascript:alert(1)'])).statusCode, 400);
  assert.equal((await reg(['https://ok.example/cb#frag'])).statusCode, 400);
  assert.equal((await reg(['https://ok.example/cb'])).statusCode, 201);
});

test('full flow: consent → single-use code with PKCE → token in Agent access → MCP → RFC 7009 revoke', { skip }, async () => {
  const { pool } = await import('../src/db.ts');
  const reg = JSON.parse((await app.inject({ method: 'POST', url: '/oauth/register', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ client_name: 'Test Desktop Assistant', redirect_uris: [REDIRECT] }) })).body);
  const request = { response_type: 'code', client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz', scope: 'member:read' };
  const qs = new URLSearchParams(request).toString();

  const authz = await app.inject({ method: 'GET', url: `/oauth/authorize?${qs}` });
  assert.equal(authz.statusCode, 302);
  assert.match(String(authz.headers.location), /^\/oauth\/consent\?/);
  const wrongRedirect = await app.inject({ method: 'GET', url: `/oauth/authorize?${new URLSearchParams({ ...request, redirect_uri: 'https://evil.example/cb' })}` });
  assert.equal(wrongRedirect.statusCode, 400, 'never redirect to an unregistered URI');
  const plain = await app.inject({ method: 'GET', url: `/oauth/authorize?${new URLSearchParams({ ...request, code_challenge_method: 'plain' })}` });
  assert.equal(plain.statusCode, 400);

  assert.equal((await app.inject({ method: 'GET', url: `/api/v1/oauth/consent?${qs}` })).statusCode, 401, 'consent needs sign-in');
  const info = JSON.parse((await me('GET', `/api/v1/oauth/consent?${qs}`)).body);
  assert.equal(info.client.name, 'Test Desktop Assistant');
  assert.ok(info.tools.includes('plans.decision_summary'));

  const noCsrf = await app.inject({ method: 'POST', url: '/api/v1/oauth/consent', headers: { cookie, 'content-type': 'application/json' }, payload: JSON.stringify({ request, approve: true }) });
  assert.equal(noCsrf.statusCode, 403);
  const denied = JSON.parse((await me('POST', '/api/v1/oauth/consent', { request, approve: false })).body);
  assert.equal(new URL(denied.redirect).searchParams.get('error'), 'access_denied');
  assert.equal(new URL(denied.redirect).searchParams.get('state'), 'xyz');

  const ok = new URL(JSON.parse((await me('POST', '/api/v1/oauth/consent', { request, approve: true })).body).redirect);
  assert.equal(ok.origin + ok.pathname, REDIRECT);
  const code = ok.searchParams.get('code')!;
  assert.ok(code);

  const exchange = (extra: Record<string, string> = {}) => form('/oauth/token', { grant_type: 'authorization_code', code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier, ...extra });
  const wrongVerifier = await exchange({ code_verifier: randomBytes(40).toString('base64url') });
  assert.equal(JSON.parse(wrongVerifier.body).error, 'invalid_grant');
  assert.equal(JSON.parse((await exchange()).body).error, 'invalid_grant', 'a failed attempt burns the code');

  const ok2 = new URL(JSON.parse((await me('POST', '/api/v1/oauth/consent', { request, approve: true })).body).redirect);
  const code2 = ok2.searchParams.get('code')!;
  const tok = await form('/oauth/token', { grant_type: 'authorization_code', code: code2, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier });
  assert.equal(tok.statusCode, 200);
  const t = JSON.parse(tok.body);
  assert.equal(t.token_type, 'Bearer');
  assert.match(t.access_token, /^opat_/);
  assert.equal(tok.headers['cache-control'], 'no-store');
  const replay = await form('/oauth/token', { grant_type: 'authorization_code', code: code2, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier });
  assert.equal(JSON.parse(replay.body).error, 'invalid_grant', 'codes are single use');

  assert.equal((await mcp(t.access_token)).statusCode, 200);
  const list = JSON.parse((await me('GET', '/api/v1/me/agent-tokens')).body);
  assert.ok(list.tokens.some((x: any) => x.label === 'Test Desktop Assistant'), 'OAuth grants appear in Agent access');
  const audits = await pool.query(`SELECT action FROM audit_events WHERE target_id = $1 ORDER BY id`, [reg.client_id]);
  assert.deepEqual(audits.rows.map((r: any) => r.action), ['oauth.denied', 'oauth.approved', 'oauth.approved']);

  const write = { ...request, scope: 'inbox:write' };
  const grant = (await me('POST', '/api/v1/oauth/consent', { request: write, approve: true })).json();
  const writer = (await exchange({ code: new URL(grant.redirect).searchParams.get('code')! })).json();
  assert.equal(writer.scope, 'public:read inbox:write');
  const tools = (await mcp(writer.access_token)).json().result.tools;
  assert.equal(tools.find((x:any) => x.name === 'inbox.add').annotations.readOnlyHint,false);
  assert.ok(!tools.some((x:any) => ['inbox.list','plans.decision_summary'].includes(x.name)));
  const args = { idempotencyKey: crypto.randomUUID(), kind:'invite', value:'Invite\nVenue: Hall\nPrice: 5 EUR' };
  const call = async (bearer:string) => (await app.inject({method:'POST',url:'/mcp',headers:{authorization:'Bearer '+bearer},
    payload:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'inbox.add',arguments:args}}})).json();
  assert.equal((await call(t.access_token)).error.code,-32602);
  const item = (await call(writer.access_token)).result.structuredContent;
  assert.ok(item.id);
  assert.deepEqual((await call(writer.access_token)).result.structuredContent,item);
  const saved = (await me('GET','/api/v1/me/inbox')).json().items.find((x:any)=>x.id===item.id);
  assert.equal(saved.facts.venue,'Hall');
  const { listPrivate } = await import('../src/lib/privateInbox.ts');
  assert.deepEqual((await listPrivate(crypto.randomUUID())).items,[]);
  await me('DELETE','/api/v1/me/inbox/'+item.id);
  for (const url of ['/openapi.json','/llms-full.txt','/.well-known/agent-card.json']) {
    const doc = (await app.inject({url})).body;
    for (const term of ['inbox.add','inbox.list','inbox:write']) assert.ok(doc.includes(term),url+' '+term);
  }

  assert.equal((await form('/oauth/revoke', { token: t.access_token })).statusCode, 200);
  assert.equal((await mcp(t.access_token)).statusCode, 401);
  assert.equal((await form('/oauth/revoke', { token: 'opat_unknown' })).statusCode, 200);
});
