import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
// OP-EVO-2026-12-10-01 §2: 429 carries an exact Retry-After; the web client recovers from a stale CSRF token once (writes only),
// retries reads once after a short server-advised pause, never auto-retries writes, and surfaces longer waits.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any;
const ip = `198.51.100.${Math.floor(Math.random() * 200) + 20}`;

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  await pool.query(`DELETE FROM rate_limits WHERE bucket = $1`, [`concierge-ip:${ip}`]);
});
after(async () => { if (enabled) { await pool.query(`DELETE FROM rate_limits WHERE bucket = $1`, [`concierge-ip:${ip}`]); await app?.close(); } });

test('a refused rate limit answers 429 with the remaining window as Retry-After', { skip }, async () => {
  await pool.query(`INSERT INTO rate_limits(bucket, count, reset_at) VALUES ($1, 10, now() + interval '1234 seconds')`, [`concierge-ip:${ip}`]);
  const r = await app.inject({ method: 'POST', url: '/api/v1/concierge', remoteAddress: ip, payload: { message: 'Alcohol-free events in Porto', locale: 'en' } });
  assert.equal(r.statusCode, 429);
  assert.equal(r.json().error, 'rate_limited');
  const s = Number(r.headers['retry-after']);
  assert.ok(s >= 1225 && s <= 1235, `retry-after ${s}`);
  // a non-rate-limited response has no Retry-After
  const ok = await app.inject({ url: '/api/v1/news' });
  assert.equal(ok.headers['retry-after'], undefined);
});

async function member(tag: string) {
  const { createSession } = await import('../src/auth.ts');
  const { hashPassword } = await import('../src/lib/security.ts');
  const email = `limit-${tag}-${randomBytes(4).toString('hex')}@example.org`;
  const { rows: [u] } = await pool.query(`INSERT INTO users(email, password_hash, display_name, account_type) VALUES ($1,$2,'Limit test','test') RETURNING id`, [email, await hashPassword('Correct-horse-9')]);
  const cookies: string[] = [];
  const reply: any = { setCookie: (n: string, v: string) => { cookies.push(`${n}=${v}`); return reply; }, header: () => reply };
  const csrf = await createSession(reply, u.id, 'test');
  return { id: u.id as string, email, headers: { cookie: cookies.join('; '), 'x-csrf-token': csrf as string } };
}

test('shared address: signed-in writes count per account, and reads or beacons never use up writes', { skip }, async () => {
  const shared = `203.0.113.${Math.floor(Math.random() * 200) + 20}`;
  const [a, b] = [await member('a'), await member('b')];
  const save = (m: Awaited<ReturnType<typeof member>>) => app.inject({ method: 'DELETE', url: '/api/v1/me/saved-searches/00000000-0000-4000-8000-000000000000', remoteAddress: shared, headers: m.headers });
  for (let i = 0; i < 130; i++) await app.inject({ url: '/healthz-none', remoteAddress: shared });
  for (let i = 0; i < 121; i++) await app.inject({ method: 'POST', url: '/api/v1/analytics/events', remoteAddress: shared, payload: {} });
  assert.notEqual((await save(a)).statusCode, 429, 'reads and beacons on this address do not block a write');
  let last = 0;
  for (let i = 0; i < 120; i++) last = (await save(a)).statusCode;
  assert.equal(last, 429, 'one account still has a write limit');
  assert.notEqual((await save(b)).statusCode, 429, 'another account on the same address is unaffected');
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [[a.id, b.id]]);
});

test('a signed-in write needs the CSRF token and our own origin, also when the address is written in encoded form', { skip }, async () => {
  const m = await member('e');
  const id = '00000000-0000-4000-8000-000000000000';
  const remove = (url: string, headers: Record<string, string>) => app.inject({ method: 'DELETE', url, remoteAddress: ip, headers });
  for (const url of [`/api/v1/me/saved-searches/${id}`, `/%61pi/v1/me/saved-searches/${id}`]) {
    const bare = await remove(url, { cookie: m.headers.cookie });
    assert.deepEqual([url, bare.statusCode, bare.json().error], [url, 403, 'csrf']);
    const foreign = await remove(url, { ...m.headers, origin: 'https://outside.example' });
    assert.deepEqual([url, foreign.statusCode, foreign.json().error], [url, 403, 'bad_origin']);
    assert.notEqual((await remove(url, m.headers)).statusCode, 403);
  }
  await pool.query('DELETE FROM users WHERE id = $1', [m.id]);
});

test('sign-in: failures lock one account and address, not the network; success is not counted; forged headers change nothing', { skip }, async () => {
  const shared = `192.0.2.${Math.floor(Math.random() * 200) + 20}`;
  const [a, b] = [await member('c'), await member('d')];
  const login = (email: string, password: string, addr = shared, fwd?: string) => app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: addr,
    headers: fwd ? { 'x-forwarded-for': fwd } : {}, payload: { email, password } });
  for (let i = 0; i < 12; i++) assert.equal((await login(b.email, 'Correct-horse-9')).statusCode, 200, 'successful sign-ins are not counted');
  for (let i = 0; i < 10; i++) assert.equal((await login(a.email, 'wrong-password', shared, `10.0.0.${i}`)).statusCode, 401);
  const locked = await login(a.email, 'Correct-horse-9', shared, '10.0.0.99');
  assert.equal(locked.statusCode, 429); assert.ok(Number(locked.headers['retry-after']) > 0);
  assert.equal((await login(b.email, 'Correct-horse-9')).statusCode, 200, 'another member on the same address can sign in');
  assert.equal((await login(a.email, 'Correct-horse-9', '192.0.2.250')).statusCode, 200, 'the owner can sign in from elsewhere');
  await pool.query('UPDATE rate_limits SET count = 30 WHERE bucket = $1', [`login-account:${a.email}`]);
  assert.equal((await login(a.email, 'Correct-horse-9', '192.0.2.251')).statusCode, 429, 'guessing spread over addresses is stopped');
  await pool.query('UPDATE rate_limits SET count = 60 WHERE bucket = $1', [`login-ip:${shared}`]);
  assert.equal((await login(b.email, 'Correct-horse-9')).statusCode, 429, 'one address trying many accounts is stopped');
  await pool.query(`DELETE FROM rate_limits WHERE bucket LIKE 'login%' AND (bucket LIKE '%' || $1 || '%' OR bucket LIKE '%' || $2 || '%' OR bucket LIKE '%' || $3 || '%')`, [a.email, b.email, shared]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [[a.id, b.id]]);
});

// ---- web client (apps/web/src/lib/api.ts) with a scripted fetch ----
type Step = { status: number; body?: unknown; headers?: Record<string, string> };
async function client(script: Record<string, Step[]>) {
  const calls: { url: string; method: string; csrf?: string }[] = [];
  (globalThis as any).fetch = async (url: string, init: any = {}) => {
    const method = init.method ?? 'GET'; calls.push({ url, method, csrf: init.headers?.['x-csrf-token'] });
    const q = script[`${method} ${url}`]; const step = q.length > 1 ? q.shift()! : q[0];
    return new Response(step.body === undefined ? '' : JSON.stringify(step.body), { status: step.status, headers: step.headers });
  };
  const mod = await import(`../../web/src/lib/api.ts?${randomBytes(4).toString('hex')}`);
  return { mod, calls };
}

test('stale CSRF: refresh the token once and retry the write; no loop when the token is unchanged', async () => {
  const { mod, calls } = await client({
    'POST /api/v1/groups/x/join': [{ status: 403, body: { error: 'csrf' } }, { status: 200, body: { ok: true } }],
    'GET /api/v1/me': [{ status: 200, body: { user: { id: 'u' }, csrf: 'fresh' } }],
  });
  mod.setCsrf('stale', 'u');
  assert.deepEqual(await mod.post('/groups/x/join'), { ok: true });
  assert.deepEqual(calls.map((c) => `${c.method} ${c.url} ${c.csrf ?? ''}`.trim()),
    ['POST /api/v1/groups/x/join stale', 'GET /api/v1/me', 'POST /api/v1/groups/x/join fresh']);

  const b = await client({ 'POST /api/v1/p': [{ status: 403, body: { error: 'csrf' } }], 'GET /api/v1/me': [{ status: 200, body: { user: { id: 'u' }, csrf: 'same' } }] });
  b.mod.setCsrf('same', 'u');
  await assert.rejects(b.mod.post('/p'), (e: any) => e.status === 403 && e.code === 'csrf');
  assert.equal(b.calls.filter((c) => c.method === 'POST').length, 1);
});

test('signed out in another tab: stale CSRF reports session lost instead of retrying', async () => {
  const { mod, calls } = await client({ 'POST /api/v1/p': [{ status: 403, body: { error: 'csrf' } }], 'GET /api/v1/me': [{ status: 200, body: { user: null, csrf: null } }] });
  let lost = 0; mod.onAuthLost(() => { lost++; }); mod.setCsrf('old', 'u');
  await assert.rejects(mod.post('/p'), (e: any) => e.code === 'csrf');
  assert.equal(lost, 1); assert.equal(calls.filter((c) => c.method === 'POST').length, 1);
});

test('429: reads retry once after a short Retry-After; writes and long waits surface retryAfter', async () => {
  const { mod, calls } = await client({ 'GET /api/v1/news': [{ status: 429, body: { error: 'rate_limited' }, headers: { 'retry-after': '0' } }, { status: 200, body: { news: [] } }] });
  assert.deepEqual(await mod.get('/news'), { news: [] });
  assert.equal(calls.length, 2);

  const w = await client({ 'POST /api/v1/concierge': [{ status: 429, body: { error: 'rate_limited' }, headers: { 'retry-after': '1' } }] });
  await assert.rejects(w.mod.post('/concierge', {}), (e: any) => e.status === 429 && e.body.retryAfter === 1);
  assert.equal(w.calls.length, 1, 'writes must never auto-retry');

  const l = await client({ 'GET /api/v1/x': [{ status: 429, body: {}, headers: { 'retry-after': '1200' } }] });
  await assert.rejects(l.mod.get('/x'), (e: any) => e.code === 'rate_limited' && e.body.retryAfter === 1200);
  assert.equal(l.calls.length, 1);

  assert.equal(mod.retryAfterSeconds('90'), 90);
  assert.equal(mod.retryAfterSeconds(new Date(Date.now() + 30_000).toUTCString()), 30);
  assert.equal(mod.retryAfterSeconds('soon'), null);
  assert.equal(mod.retryAfterSeconds('999999'), 3600);
});

test('503 service_busy: reads retry once after Retry-After; writes surface it without retrying', async () => {
  const { mod, calls } = await client({ 'GET /api/v1/cities/lisboa': [{ status: 503, body: { error: 'service_busy' }, headers: { 'retry-after': '0' } }, { status: 200, body: { city: 'Lisboa' } }] });
  assert.deepEqual(await mod.get('/cities/lisboa'), { city: 'Lisboa' });
  assert.equal(calls.length, 2);
  const w = await client({ 'POST /api/v1/x': [{ status: 503, body: { error: 'service_busy' }, headers: { 'retry-after': '5' } }] });
  await assert.rejects(w.mod.post('/x', {}), (e: any) => e.status === 503 && e.code === 'service_busy' && e.body.retryAfter === 5);
  assert.equal(w.calls.length, 1);
});

test('a different member in another tab cannot inherit a pending confirmation', async () => {
  const { mod, calls } = await client({
    'POST /api/v1/concierge/fixture/confirm': [{ status: 403, body: { error: 'csrf' } }],
    'GET /api/v1/me': [{ status: 200, body: { user: { id: 'other' }, csrf: 'other-token' } }],
  });
  let lost = 0;
  mod.onAuthLost(() => { lost++; });
  mod.setCsrf('old', 'u');
  await assert.rejects(mod.post('/concierge/fixture/confirm', { action: 'save' }), { code: 'csrf' });
  assert.equal(mod.getCsrf(), null);
  assert.equal(lost, 1);
  assert.deepEqual(calls.map(c => c.method), ['POST', 'GET']);
});

test('a late token refresh cannot overwrite a new login or replay an old request', async () => {
  const { mod } = await client({});
  mod.setCsrf('old', 'u');
  let writes = 0;
  globalThis.fetch = async (url) => {
    if (url === '/api/v1/me') {
      mod.setCsrf('new-login', 'v');
      return Response.json({ user: { id: 'u' }, csrf: 'late' });
    }
    writes++;
    return Response.json({ error: 'csrf' }, { status: 403 });
  };
  await assert.rejects(mod.post('/concierge'), { code: 'csrf' });
  assert.equal(mod.getCsrf(), 'new-login');
  assert.equal(writes, 1);
});

test('temporary /me failure leaves the signed-in member and draft alone', async () => {
  const { mod, calls } = await client({
    'POST /api/v1/concierge': [{ status: 403, body: { error: 'csrf' } }],
    'GET /api/v1/me': [{ status: 503 }],
  });
  mod.setCsrf('old', 'u');
  let lost = 0;
  mod.onAuthLost(() => { lost++; });
  await assert.rejects(mod.post('/concierge'), { code: 'csrf' });
  assert.equal(mod.getCsrf(), 'old');
  assert.equal(lost, 0);
  assert.equal(calls.length, 2);
});

test('concurrent refusals share one refresh and replay only the original confirmed payloads', async () => {
  const { mod } = await client({});
  mod.setCsrf('old', 'u');
  let refreshes = 0;
  const applied: string[] = [];
  globalThis.fetch = async (url, opts) => {
    if (url === '/api/v1/me') {
      refreshes++;
      return Response.json({ user: { id: 'u' }, csrf: 'fresh' });
    }
    const headers = new Headers(opts?.headers);
    if (headers.get('x-csrf-token') !== 'fresh') return Response.json({ error: 'csrf' }, { status: 403 });
    applied.push(headers.get('idempotency-key') + ':' + String(opts?.body));
    return Response.json({ ok: true });
  };
  const action = { id: 1 };
  const headers = { 'idempotency-key': 'first' };
  const first = mod.post('/concierge/fixture/confirm', action, headers);
  action.id = 2;
  headers['idempotency-key'] = 'second';
  await Promise.all([first, mod.post('/concierge/fixture/confirm', action, headers)]);
  assert.equal(refreshes, 1);
  assert.deepEqual(applied.sort(), ['first:{"id":1}', 'second:{"id":2}']);
});
