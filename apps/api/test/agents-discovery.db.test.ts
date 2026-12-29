import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Task 2026-12-10 §4: agent discovery endpoints answer with their own content type (never the SPA shell),
// are generated from the tool registry, and MCP exposes only public read tools with a real round trip.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
const dist = mkdtempSync(join(tmpdir(), 'op-web-'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>OpenPride</title></head><body><div id="root"></div></body></html>');
mkdirSync(join(dist, 'assets'));
writeFileSync(join(dist, 'assets', 'index-abc.js'), '1');
process.env.WEB_DIST = dist;
let app: any;
const rpc = (body: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: '/mcp', headers: { 'content-type': 'application/json', ...headers }, payload: JSON.stringify(body) });

before(async () => {
  if (!enabled) return;
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  await (await import('../src/db.ts')).pool.query(`DELETE FROM rate_limits WHERE bucket LIKE 'mcp:%'`);
});
after(async () => { await app?.close(); rmSync(dist, { recursive: true, force: true }); });

test('page files do not count towards the request limit, everything else does', { skip }, async () => {
  const file = await app.inject({ method: 'GET', url: '/assets/index-abc.js' });
  assert.equal(file.statusCode, 200);
  assert.equal(file.headers['x-ratelimit-limit'], undefined);
  assert.equal(String((await app.inject({ method: 'GET', url: '/llms.txt' })).headers['x-ratelimit-limit']), '600');
});

test('discovery documents use their own content types, not the SPA shell', { skip }, async () => {
  const expect: [string, RegExp][] = [
    ['/AGENTS.md', /text\/markdown/], ['/agents.md', /text\/markdown/], ['/agents', /text\/html/],
    ['/llms.txt', /text\/plain/], ['/llms-full.txt', /text\/plain/], ['/openapi.json', /application\/json/],
    ['/api/docs', /text\/html/], ['/.well-known/agent-card.json', /application\/json/],
    ['/.well-known/agents.json', /application\/json/],
  ];
  for (const [url, ct] of expect) {
    const r = await app.inject({ method: 'GET', url });
    assert.equal(r.statusCode, 200, url);
    assert.match(String(r.headers['content-type']), ct, url);
    assert.doesNotMatch(r.body, /<div id="root">/, `${url} must not be the SPA shell`);
  }
  const html = (await app.inject({ method: 'GET', url: '/agents' })).body;
  for (const path of ['/AGENTS.md', '/llms.txt', '/openapi.json', '/api/docs', '#mcp']) {
    assert.ok(html.includes(`href="${path}"`), path);
  }
  assert.ok(html.includes('<h2 id="mcp">MCP tools (POST /mcp)'));
  assert.ok((await app.inject({ method: 'GET', url: '/api/docs' })).body.includes('href="/agents"'));
  const md = (await app.inject({ method: 'GET', url: '/AGENTS.md' })).body;
  assert.match(md, /^# Agents – Start here!/);
  assert.match(md, /plans\.series_search/);
  assert.match(md, /key_conflict/);
  assert.doesNotMatch(md, /plans\.series_save/);
  assert.match(md, /city\.search_events/);
  assert.doesNotMatch(md, /plans\.create_private|captures\.inspect|events\.extract_draft/, 'member and fetch/inference tools are not advertised for anonymous use');
  const full = (await app.inject({ method: 'GET', url: '/llms-full.txt' })).body;
  assert.match(full, /"type": "object"/, 'full index carries input schemas');
  const oa = JSON.parse((await app.inject({ method: 'GET', url: '/openapi.json' })).body);
  assert.match(full, /plan_outing/);
  assert.match(JSON.stringify(oa), /plan_outing/);
  assert.equal(oa.openapi, '3.1.0');
  assert.ok(oa.paths['/mcp'].post && oa.paths['/api/v1/events'].get);
  const card = JSON.parse((await app.inject({ method: 'GET', url: '/.well-known/agent-card.json' })).body);
  const alias = await app.inject({ method: 'GET', url: '/.well-known/agents.json' });
  assert.deepEqual(alias.json(), card);
  assert.ok(md.includes('/.well-known/agents.json'));
  assert.match(card.url, /\/mcp$/);
  assert.ok(card.skills.some((s: any) => s.id === 'plan_outing' && s.tags.includes('member:read')));
  assert.ok(card.skills.some((s: any) => s.tags.includes('public:read')));
  assert.ok(card.skills.some((s: any) => s.tags.includes('member:read')));
  assert.deepEqual(card.authentication.schemes, ['none', 'Bearer']);
  assert.match(full, /plans\.decision_summary/);
  assert.match(md, /-32001/);
  assert.deepEqual(oa.paths['/mcp'].post.security, [{}, { memberToken: [] }, { oauth: ['member:read'] }, { oauth: ['inbox:read'] }, { oauth: ['inbox:write'] }]);
  assert.equal((await app.inject({ method: 'GET', url: '/.well-known/oauth-protected-resource' })).statusCode, 200);
});

test('MCP: initialize, tools/list scoped to public reads, and a real tools/call round trip', { skip }, async () => {
  const init = JSON.parse((await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } })).body);
  assert.equal(init.id, 1); assert.ok(init.result.protocolVersion); assert.ok(init.result.capabilities.tools);
  assert.equal((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' })).statusCode, 202);

  const list = JSON.parse((await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).body).result.tools;
  const names = list.map((t: any) => t.name).sort();
  assert.deepEqual(names, ['city.overview', 'city.resolve', 'city.search_events', 'city.search_places', 'events.find_duplicates', 'resources.search']);
  for (const t of list) { assert.equal(t.inputSchema.type, 'object', t.name); assert.equal(t.annotations.readOnlyHint, true); }

  const call = JSON.parse((await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'resources.search', arguments: { q: 'health' } } })).body);
  assert.equal(call.result.isError, false);
  assert.ok(Array.isArray(call.result.structuredContent?.resources ?? call.result.structuredContent?.items ?? Object.values(call.result.structuredContent)[0]));
  assert.equal(call.result.content[0].type, 'text');
  const city = JSON.parse((await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'city.resolve', arguments: { city: 'lisboa' } } })).body);
  assert.equal(city.result.isError, false);
  // The id another tool returned works in the event search too, and an unknown one finds nothing.
  const search = async (args: object) => JSON.parse((await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'city.search_events', arguments: { from: '2026-01-01', to: '2027-12-31', ...args } } })).body).result;
  assert.equal((await search({ cityId: city.result.structuredContent.city?.id ?? '00000000-0000-4000-8000-000000000000' })).isError, false);
  assert.deepEqual((await search({ cityId: '00000000-0000-4000-8000-000000000000' })).structuredContent.events, []);
  assert.equal((await search({})).isError, false);
});

test('MCP: errors are JSON-RPC, member tools are refused, GET is 405, wrong content type is 415', { skip }, async () => {
  assert.equal(JSON.parse((await rpc({ jsonrpc: '2.0', id: 5, method: 'nope' })).body).error.code, -32601);
  assert.equal(JSON.parse((await rpc({ id: 6, method: 'tools/list' })).body).error.code, -32600);
  for (const name of ['plans.create_private', 'captures.inspect', 'events.extract_draft', 'missing.tool']) {
    const r = JSON.parse((await rpc({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: {} } })).body);
    assert.equal(r.error.code, -32602, name);
  }
  const bad = JSON.parse((await rpc({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'city.resolve', arguments: { city: 1 } } })).body);
  assert.equal(bad.result.isError, true); assert.equal(bad.result.structuredContent.error, 'invalid_arguments');
  const g = await app.inject({ method: 'GET', url: '/mcp' });
  assert.equal(g.statusCode, 405); assert.match(String(g.headers['content-type']), /application\/json/);
  const t = await app.inject({ method: 'POST', url: '/mcp', headers: { 'content-type': 'text/plain' }, payload: '{}' });
  assert.equal(t.statusCode, 415);
  const batch = JSON.parse((await rpc([{ jsonrpc: '2.0', id: 9, method: 'ping' }, { jsonrpc: '2.0', id: 10, method: 'tools/list' }])).body);
  assert.equal(batch.length, 2);
});

test('MCP is rate limited per client with Retry-After', { skip }, async () => {
  let last: any;
  for (let i = 0; i < 62; i++) last = await rpc({ jsonrpc: '2.0', id: i, method: 'ping' }, {});
  assert.equal(last.statusCode, 429);
  assert.ok(Number(last.headers['retry-after']) >= 1);
  assert.equal(JSON.parse(last.body).error.code, -32000);
});

// QA-20261209-OP-WEB-008: outside production testers can enter as the labelled demo member, never with elevated roles.
test('demo sign-in exists outside production and only for the member-role demo account', { skip }, async () => {
  const { pool } = await import('../src/db.ts');
  await pool.query(`DELETE FROM rate_limits WHERE bucket LIKE 'demo-login:%'`);
  await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ('demo-member@openpride.invalid','Demo Member','demo',ARRAY['member'], now())
    ON CONFLICT (email) DO UPDATE SET account_type = 'demo', roles = ARRAY['member'], suspended_at = NULL`);
  const methods = JSON.parse((await app.inject({ method: 'GET', url: '/api/v1/auth/methods' })).body);
  assert.equal(methods.demo, true);
  const ok = await app.inject({ method: 'POST', url: '/api/v1/auth/demo', headers: { 'content-type': 'application/json' }, payload: '{}' });
  assert.equal(ok.statusCode, 200);
  assert.ok(String(ok.headers['set-cookie']).includes('op_session'));
  const body = JSON.parse(ok.body);
  assert.ok(body.csrf);
  assert.ok(!body.user.roles?.includes('admin'));
  await pool.query(`UPDATE users SET roles = ARRAY['member','admin'] WHERE email = 'demo-member@openpride.invalid'`);
  try {
    assert.equal((await app.inject({ method: 'POST', url: '/api/v1/auth/demo', headers: { 'content-type': 'application/json' }, payload: '{}' })).statusCode, 404);
  } finally {
    await pool.query(`UPDATE users SET roles = ARRAY['member'] WHERE email = 'demo-member@openpride.invalid'`);
  }
});
