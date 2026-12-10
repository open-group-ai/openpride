import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
// OP-EVO-2026-12-10-01 §2: the 10 Dec dev "Lisbon 500" was Postgres refusing new connections (53300, shared cluster out of
// slots). Connection-open failures are retried with backoff; if they persist the API answers 503 service_busy + Retry-After.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let pg: any; let db: any; let app: any; let realConnect: any;
const refuse = () => Object.assign(new Error('remaining connection slots are reserved for roles with the SUPERUSER attribute'), { code: '53300' });
function failNext(n: number) {
  let left = n; let calls = 0;
  pg.Pool.prototype.connect = function (this: any, ...a: any[]) { calls++; if (!a.length && left > 0) { left--; return Promise.reject(refuse()); } return realConnect.apply(this, a); };
  return () => calls;
}
before(async () => {
  if (!enabled) return;
  pg = (await import('pg')).default; realConnect = pg.Pool.prototype.connect;
  db = await import('../src/db.ts');
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => { if (enabled) { pg.Pool.prototype.connect = realConnect; await app?.close(); } });

test('a refused connection is retried and the statement runs exactly once', { skip }, async () => {
  const calls = failNext(2);
  const t0 = Date.now();
  assert.deepEqual(await db.q('SELECT 1 AS ok'), [{ ok: 1 }]);
  assert.equal(calls(), 3); assert.ok(Date.now() - t0 < 2000);
  pg.Pool.prototype.connect = realConnect;
});

test('persistent refusal becomes 503 service_busy with Retry-After, not a 500', { skip }, async () => {
  failNext(100);
  const r = await app.inject({ url: '/api/v1/cities/lisboa' });
  pg.Pool.prototype.connect = realConnect;
  assert.equal(r.statusCode, 503);
  assert.equal(r.json().error, 'service_busy');
  assert.equal(r.headers['retry-after'], '5');
  // and once the cluster has room again the same request is a normal answer (200 or an honest 404), never 5xx
  const ok = await app.inject({ url: '/api/v1/cities/lisboa' });
  assert.ok(ok.statusCode < 500, String(ok.statusCode));
});

test('SQL errors are not retried or masked as busy', { skip }, async () => {
  const calls = failNext(0);
  await assert.rejects(db.q('SELECT * FROM no_such_table_xyz'), (e: any) => e.code === '42P01' && !db.isTransientConnect(e));
  assert.equal(calls(), 1);
  pg.Pool.prototype.connect = realConnect;
});
