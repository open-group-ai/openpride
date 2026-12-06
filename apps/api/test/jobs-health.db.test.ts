import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-02 D: persisted worker job health, "run now" requests and dead-letter retry. Local disposable DB only.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; let jobs: any; const users: string[] = []; const outboxIds: number[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Jobs test','test',$2, now()) RETURNING id`,
    [`jh-${randomBytes(4).toString('hex')}@test.invalid`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 hour')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  jobs = await import('../src/lib/jobs.ts');
  app = await (await import('../src/server.ts')).buildServer();
  await pool.query('DELETE FROM job_runs');
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM job_runs');
  await pool.query('DELETE FROM outbox WHERE id = ANY($1)', [outboxIds]);
  await pool.query('DELETE FROM audit_events WHERE actor_id = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('job health: ok, failing with redacted error, overdue, never; run-now requests; dead-letter retry; admin only and audited', { skip }, async () => {
  const { recordJobStart, recordJobResult, jobHealth, requestedJobs, redactError } = jobs;
  await recordJobStart('news'); await recordJobResult('news', 120);
  await recordJobStart('digests'); await recordJobResult('digests', 50, new Error('SMTP refused for someone@mail.pt with key abcdefghijklmnopqrstuvwxyz0123456789ABCD'));
  await recordJobStart('cleanup'); await pool.query(`UPDATE job_runs SET last_started_at = now() - interval '2 days' WHERE name = 'cleanup'`);
  await recordJobResult('cleanup', 10);
  const h = Object.fromEntries((await jobHealth()).map((j: any) => [j.name, j]));
  assert.equal(h.news.status, 'ok'); assert.equal(h.news.runs, 1); assert.equal(h.news.lastMs, 120);
  assert.equal(h.digests.status, 'failing'); assert.equal(h.digests.consecutiveFailures, 1);
  assert.ok(!/mail\.pt|abcdefghij/.test(h.digests.lastError), h.digests.lastError);
  assert.equal(h.cleanup.status, 'overdue');
  assert.equal(h.openparty.status, 'never');
  await recordJobStart('digests'); await recordJobResult('digests', 40);
  assert.equal((await jobHealth()).find((j: any) => j.name === 'digests').status, 'ok', 'a success clears the failing state');
  assert.equal(redactError('ab '.repeat(200)).length, 300);

  const admin = await mkUser('{member,admin}'); const member = await mkUser();
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/admin/jobs' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/admin/jobs', headers: member.headers })).statusCode, 403);
  const body = (await app.inject({ method: 'GET', url: '/api/v1/admin/jobs', headers: admin.headers })).json();
  assert.ok(body.jobs.length >= 14 && 'dead' in body.outbox);

  // Run now: unknown job 404; a request is visible to the worker until the job next starts.
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/admin/jobs/drop_tables/run', headers: admin.headers })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/admin/jobs/news/run', headers: member.headers })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/admin/jobs/news/run', headers: admin.headers })).statusCode, 200);
  assert.deepEqual(await requestedJobs(), ['news']);
  await recordJobStart('news');
  assert.deepEqual(await requestedJobs(), [], 'cleared once the worker starts the job');

  // Dead-letter retry: only dead, unprocessed messages are requeued.
  const mk = async (dead: boolean, processed = false) => { const id = (await pool.query(`INSERT INTO outbox(topic, payload, attempts, last_error, dead_at, processed_at)
    VALUES ('test.jobs', '{}', 6, 'boom', $1, $2) RETURNING id`, [dead ? new Date() : null, processed ? new Date() : null])).rows[0].id; outboxIds.push(Number(id)); return Number(id); };
  const d1 = await mk(true); const d2 = await mk(true); const sent = await mk(true, true); const live = await mk(false);
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/admin/outbox/retry', headers: admin.headers, payload: { id: d1 } })).json().requeued, 1);
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/admin/outbox/retry', headers: admin.headers, payload: { id: -1 } })).statusCode, 400);
  const st = async (id: number) => (await pool.query('SELECT dead_at, attempts FROM outbox WHERE id = $1', [id])).rows[0];
  assert.equal((await st(d1)).dead_at, null); assert.equal((await st(d1)).attempts, 0);
  assert.ok((await st(d2)).dead_at, 'single retry leaves others');
  const all = (await app.inject({ method: 'POST', url: '/api/v1/admin/outbox/retry', headers: admin.headers, payload: {} })).json().requeued;
  assert.ok(all >= 1); assert.equal((await st(d2)).dead_at, null);
  assert.ok((await st(sent)).dead_at, 'processed messages are never requeued'); assert.equal((await st(live)).attempts, 6);
  const acts = (await pool.query(`SELECT action FROM audit_events WHERE actor_id = $1 ORDER BY id`, [admin.id])).rows.map((r: any) => r.action);
  assert.deepEqual(acts, ['admin.job_run_requested', 'admin.outbox_retried', 'admin.outbox_retried']);
});
