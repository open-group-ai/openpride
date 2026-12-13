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
