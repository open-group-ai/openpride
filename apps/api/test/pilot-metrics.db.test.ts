import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-02 E2: aggregate pilot metrics, real accounts only, k-suppression, baselines and comparison.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; const users: string[] = []; const baselines: number[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(type = 'real', roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Metrics test',$2,$3, now()) RETURNING id`,
    [`pm-${randomBytes(4).toString('hex')}@${type === 'real' ? 'mail.pt' : 'example.org'}`, type, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 hour')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM metric_baselines WHERE id = ANY($1)', [baselines]);
  await pool.query('DELETE FROM plans WHERE owner_id = ANY($1)', [users]);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('pilot metrics: admin only, real accounts only, k-suppressed repeat use, baseline capture and comparison', { skip }, async () => {
  const admin = await mkUser('real', '{member,admin}'); const member = await mkUser();
  const get = async (u: any, qs = '') => app.inject({ method: 'GET', url: `/api/v1/admin/pilot-metrics${qs}`, headers: u?.headers });
  assert.equal((await get(null)).statusCode, 401);
  assert.equal((await get(member)).statusCode, 403);
  const m0 = (await get(admin, '?days=30')).json();
  for (const k of ['funnel', 'plans', 'corrections', 'inventory', 'providers', 'cost', 'repeatUse']) assert.ok(m0.current[k], k);
  assert.equal(m0.current.windowDays, 30);
  assert.equal((await get(admin, '?days=13')).json().current.windowDays, 30, 'unknown windows fall back to 30');

  // Baseline capture is audited; comparison appears for the same window.
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/admin/pilot-metrics/baselines', headers: admin.headers, payload: { days: 30, label: 'x' } })).statusCode, 400);
  const cap = await app.inject({ method: 'POST', url: '/api/v1/admin/pilot-metrics/baselines', headers: admin.headers, payload: { days: 30, label: 'Test baseline (synthetic)' } });
  assert.equal(cap.statusCode, 201); baselines.push(cap.json().id);
  const plans0 = m0.current.funnel.planEventAdds;

  // A real member adds an event to a plan: counted. A synthetic account doing the same is not.
  const ev = (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, timezone, city, country, status, visibility, last_verified_at, updated_at)
    VALUES ($1,$2,'Metrics test event','community', now() + interval '3 days','Europe/Lisbon','Lisboa','PT','published','public', now() - interval '40 days', now() - interval '40 days') RETURNING id`, [`pm-${randomBytes(4).toString('hex')}`, admin.id])).rows[0].id;
  const synth = await mkUser('test');
  for (const u of [member, synth]) {
    const p = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Metrics plan') RETURNING id`, [u.id])).rows[0].id;
    await pool.query(`INSERT INTO plan_items(plan_id, kind, ref_id, added_by) VALUES ($1,'event',$2,$3)`, [p, ev, u.id]);
  }
  const m1 = (await get(admin, '?days=30')).json();
  assert.equal(m1.current.funnel.planEventAdds, plans0 + 1);
  assert.equal(m1.baseline.label, 'Test baseline (synthetic)');
  assert.equal(m1.comparison['funnel.planEventAdds'].delta, 1);
  assert.ok(m1.current.inventory.stale >= 1 && m1.current.inventory.staleShare > 0);
  // Small pilots never expose individuals.
  if (m1.current.repeatUse.suppressed) { assert.equal(m1.current.repeatUse.activeMembers, null); assert.equal(m1.current.repeatUse.repeatShare, null); }
  { const js = JSON.stringify(m1); const at = js.indexOf('@'); assert.ok(!js.includes(member.id) && at < 0, js.slice(Math.max(0, at - 80), at + 40)); }
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE actor_id = $1 AND action = 'admin.metrics_baseline_captured'`, [admin.id])).rows[0].n, 1);
  // The weekly job skips when a 30-day baseline exists from the last 7 days (the one captured above).
  const { weeklyBaseline } = await import('../src/lib/pilotMetrics.ts');
  assert.deepEqual(await weeklyBaseline('test'), { captured: false });
});
