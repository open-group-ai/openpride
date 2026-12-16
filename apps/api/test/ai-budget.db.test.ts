import { inferenceReceipt } from './inferenceReceipt.ts';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-06-02 B3: per-user inference budget, budget metrics and the operator kill switch.
// A fake local gateway counts upstream calls; nothing leaves the machine. Local disposable DB only.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
let hits = 0; let srv: Server;
let override: Record<string, unknown> = {};
let pool: any; let gw: any; let agents: any; let app: any;
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

before(async () => {
  if (!enabled) return;
  srv = createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
      hits++;
      const sys = JSON.parse(body).system as string;
      const text = sys.includes('JSON') ? '{"intent":"discover_events","city":null,"date_from":null,"date_to":null,"categories":[],"budget_max":null,"group_size":null,"free_only":null,"family":null,"alcohol_free":null,"keywords":[],"resource_category":null}' : 'ok';
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ text, receipt: { ...inferenceReceipt(body), ...override } }));
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const dir = mkdtempSync(join(tmpdir(), 'op-ai-'));
  writeFileSync(join(dir, 'token'), 'test-token-not-a-secret');
  process.env.INFERENCE_APP = 'openpride-dev';
  process.env.INFERENCE_TOKEN_FILE = join(dir, 'token');
  process.env.INFERENCE_URL = `http://127.0.0.1:${(srv.address() as any).port}/route`;
  process.env.INFERENCE_USER_DAILY_CALLS = '3';
  process.env.INFERENCE_USER_MONTHLY_CALLS = '4';
  process.env.OPENPRIDE_ENV ??= 'test';
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  gw = await import('../src/ai/gateway.ts');
  agents = await import('../src/ai/agents.ts');
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query(`UPDATE feature_flags SET enabled = true WHERE key = 'inference'`);
  await pool.query(`DELETE FROM feature_flags WHERE key = 'inference.social.draft'`);
  await pool.query(`DELETE FROM ai_usage WHERE user_id = ANY($1)`, [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close(); srv.close();
});

async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'AI budget test','test',$2, now()) RETURNING id`,
    [`aib-${randomBytes(4).toString('hex')}@test.invalid`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 hour')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}

test('per-user daily cap, deterministic fallback, kill switch (global and per purpose), aggregate metrics', { skip }, async () => {
  const a = await mkUser(); const b = await mkUser(); const admin = await mkUser('{member,admin}');
  // Within budget: upstream is called and the call is attributed to the member (no content stored).
  for (let i = 0; i < 3; i++) assert.equal(await gw.infer('concierge.explain', 'sys', 'p', { userId: a.id }), 'ok');
  assert.equal(hits, 3);
  const rows = (await pool.query(`SELECT user_id, ok, provider FROM ai_usage WHERE user_id = $1`, [a.id])).rows;
  assert.equal(rows.length, 3); assert.ok(rows.every((r: any) => r.ok && r.provider === 'anthropic'));

  // Over the cap: refused before any upstream call, recorded as a refusal.
  await assert.rejects(gw.infer('concierge.explain', 'sys', 'p', { userId: a.id }), (e: any) => e.message === 'user_budget');
  assert.equal(hits, 3);
  // The Concierge stays useful: deterministic reply, ai=false, still no upstream call.
  const r = await agents.runConcierge('events this weekend', { locale: 'en', userId: a.id });
  assert.equal(r.ai, false); assert.ok(r.reply.length > 0); assert.equal(hits, 3);
  const usage = (headers?: Record<string, string>) => app.inject({ method: 'GET', url: '/api/v1/me/ai-usage', headers });
  assert.equal((await usage()).statusCode, 401);
  const mine = await usage(a.headers);
  assert.match(mine.headers['cache-control'], /no-store/);
  assert.deepEqual(mine.json(), { used: 3, limit: 3, remaining: 0, windowHours: 24, monthUsed: 3, monthLimit: 4 });
  assert.deepEqual((await usage(b.headers)).json(), { used: 0, limit: 3, remaining: 3, windowHours: 24, monthUsed: 0, monthLimit: 4 });
  // Other members and system jobs are unaffected.
  assert.equal(await gw.infer('concierge.explain', 'sys', 'p', { userId: b.id }), 'ok');
  assert.equal(await gw.infer('news.summarize', 'sys', 'p'), 'ok');
  assert.equal(hits, 5);

  // Kill switch (per purpose): only that purpose stops.
  assert.equal((await app.inject({ method: 'PUT', url: '/api/v1/admin/flags/inference.social.draft', headers: a.headers, payload: { enabled: false } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'PUT', url: '/api/v1/admin/flags/inference.social.draft', headers: admin.headers, payload: { enabled: false, note: 'test' } })).statusCode, 200);
  await assert.rejects(gw.infer('social.draft', 'sys', 'p', { userId: b.id }), (e: any) => e.message === 'disabled');
  assert.equal(await gw.infer('concierge.explain', 'sys', 'p', { userId: b.id }), 'ok');
  assert.equal(hits, 6);
  // Kill switch (global): every purpose stops at once (cache reset on flip), and is audited.
  assert.equal((await app.inject({ method: 'PUT', url: '/api/v1/admin/flags/inference', headers: admin.headers, payload: { enabled: false, note: 'incident drill' } })).statusCode, 200);
  await assert.rejects(gw.infer('news.summarize', 'sys', 'p'), (e: any) => e.message === 'disabled');
  await assert.rejects(gw.infer('concierge.intent', 'sys', 'p', { userId: b.id }), (e: any) => e.message === 'disabled');
  const r2 = await agents.runConcierge('events this weekend', { locale: 'en', userId: b.id });
  assert.equal(r2.ai, false); assert.equal(hits, 6);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE actor_id = $1 AND action = 'admin.flag_set'`, [admin.id])).rows[0].n, 2);

  // Metrics: admin only, aggregate only (no user ids), shows the cap, refusals and the switch state.
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/admin/ai', headers: a.headers })).statusCode, 403);
  const m = (await app.inject({ method: 'GET', url: '/api/v1/admin/ai', headers: admin.headers })).json();
  assert.equal(m.perUser.dailyCap, 3);
  assert.ok(m.perUser.users >= 2 && m.perUser.users_at_cap >= 1 && m.perUser.refused_calls >= 2 && m.perUser.max_calls >= 3);
  assert.ok(!JSON.stringify(m.perUser).includes(a.id));
  assert.equal(m.killSwitch.flags.find((f: any) => f.key === 'inference').enabled, false);
  assert.ok(m.killSwitch.disabledRefusals24h >= 3);

  // The public capability registry reflects the switch immediately (not only at the next 15-minute check).
  await pool.query(`INSERT INTO integrations(app, status, capabilities, detail) VALUES ('inference','available','{"concierge":"available"}','Gateway.') ON CONFLICT (app) DO NOTHING`);
  const pub = (await app.inject({ method: 'GET', url: '/api/v1/integrations' })).json();
  const inf = pub.integrations.find((x: any) => x.app === 'inference');
  if (inf.status !== 'not_configured') { assert.equal(inf.status, 'unavailable'); assert.match(inf.detail, /kill switch/); }
  // Re-enable: calls flow again.
  await app.inject({ method: 'PUT', url: '/api/v1/admin/flags/inference', headers: admin.headers, payload: { enabled: true } });
  assert.equal(await gw.infer('news.summarize', 'sys', 'p'), 'ok');
  assert.equal(hits, 7);
  // Prior refusal records remain available for operators, but they cannot strand the member after the window moves.
  await pool.query("UPDATE ai_usage SET created_at = now() - interval '25 hours' WHERE user_id = $1 AND provider <> 'none'", [a.id]);
  assert.equal((await usage(a.headers)).json().remaining, 1); // Monthly usage still counts.
  assert.equal(await gw.infer('concierge.explain', 'sys', 'p', { userId: a.id }), 'ok');
  assert.equal((await usage(a.headers)).json().used, 1);
});

test('a missing, mismatched or unsupported gateway receipt cannot authorize a result', { skip }, async () => {
  try {
    for (const change of [{ request_id: undefined }, { request_id: 'previous-call' }, { app_project: 'other.run' },
      { tier: 3 }, { verification: 'unknown' }, { effort: 'high' }, { model: 'unapproved' }]) {
      override = change;
      const user = await mkUser();
      await assert.rejects(gw.infer('concierge.explain', 'sys', 'p', { userId: user.id }), /invalid_receipt/);
      const { rows } = await pool.query('SELECT ok,error FROM ai_usage WHERE user_id=$1', [user.id]);
      assert.deepEqual(rows, [{ ok: false, error: 'invalid_receipt' }]);
    }
  } finally { override = {}; }
});

test('gateway fallback receipts retain actual model and usage without another upstream attempt', { skip }, async () => {
  const user = await mkUser();
  const baseline = hits;
  try {
    for (const [tier, model] of [[2, 'gpt-5.6-terra'], [3, 'gpt-6-luna']] as const) {
      override = { tier, model, provider: 'openai' };
      assert.equal(await gw.infer('concierge.explain', 'sys', 'p', { userId: user.id }), 'ok');
      const { rows } = await pool.query('SELECT ok, fallback, tokens_in, tokens_out FROM ai_usage WHERE user_id=$1 AND model=$2', [user.id, model]);
      assert.deepEqual(rows, [{ ok: true, fallback: true, tokens_in: 10, tokens_out: 5 }]);
    }
    assert.equal(hits - baseline, 2);
  } finally { override = {}; }
});

test('assisted native suggestions preserve the requested city, dates and independent requirements', { skip }, async () => {
  const user = await mkUser();
  const post = async (message: string, city: string) => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/concierge', headers: user.headers,
      payload: { message, city, locale: 'en', tz: 'Europe/Lisbon' } });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().ai, true);
    return r.json().intent;
  };
  const l = await post('Plan my weekend in Lisbon, alcohol-free', 'Porto');
  assert.equal(l.city, 'Lisboa');
  assert.equal(l.alcohol_free, true);
  assert.equal(l.free_only, false);
  assert.equal(new Date(l.date_to).getUTCDay(), 0);
  const p = await post('Free family events in Porto', 'Lisboa');
  assert.equal(p.city, 'Porto');
  assert.equal(p.free_only, true);
  assert.equal(p.family, true);
});

test('parallel calls respect both windows and only charged attempts consume capacity', { skip }, async () => {
  const user = await mkUser();
  const start = hits;
  const burst = () => Promise.allSettled(Array.from({ length: 9 }, () =>
    gw.infer('concierge.explain', 'sys', 'p', { userId: user.id })));
  for (const [hours, allowed] of [[0, 3], [25, 1], [721, 3]]) {
    await pool.query("UPDATE ai_usage SET created_at=now()-$2*interval '1 hour' WHERE user_id=$1", [user.id, hours]);
    const results = await burst();
    assert.equal(results.filter(r => r.status === 'fulfilled').length, allowed);
    for (const r of results) if (r.status === 'rejected') assert.equal(r.reason.message, 'user_budget');
  }
  assert.equal(hits - start, 7);
});
