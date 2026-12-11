import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { sanitizeAnalyticsBatch } from '@openpride/shared';
/* §3.6: zero-result recovery, watch save/keep, alert reads, organizer time to publication and cost per confirmed action
   are aggregate-only, real accounts only, and k-suppressed; they compare against a baseline like every other metric. */
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; const users: string[] = []; let orgId: string | null = null;
const tag = randomBytes(3).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Metrics cmp','real',$2, now()) RETURNING id`,
    [`pmc-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 hour')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const metrics = async (u: any) => (await app.inject({ method: 'GET', url: '/api/v1/admin/pilot-metrics?days=30', headers: u.headers })).json().current;

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  if (orgId) await pool.query('DELETE FROM organizations WHERE id = $1', [orgId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('zero-result events are client-allowlisted and never server-only', () => {
  const kept = sanitizeAnalyticsBatch([{ event: 'zero_result_shown', surface: 'web' }, { event: 'zero_result_recovered', surface: 'ios' }, { event: 'zero_result_shown', surface: 'api' }]);
  assert.deepEqual(kept.map((k) => k.event), ['zero_result_shown', 'zero_result_recovered']);
});

test('§3.6 comparisons: recovery, watches, alert reads, organizer time, cost per confirmed action', { skip }, async () => {
  const admin = await mkUser('{member,admin}');
  const m0 = await metrics(admin);
  for (const k of ['zeroResult', 'watches', 'organizer']) assert.ok(m0[k], k);
  assert.ok('aiTokensPerConfirmedAction' in m0.cost && 'aiCallsPerConfirmedAction' in m0.cost);

  // Consented analytics counters: 10 empty searches, 4 recovered.
  const { recordAnalytics } = await import('../src/lib/analytics.ts');
  await recordAnalytics([...Array(10)].map(() => ({ event: 'zero_result_shown' as const, surface: 'web' as const })));
  await recordAnalytics([...Array(4)].map(() => ({ event: 'zero_result_recovered' as const, surface: 'web' as const })));

  // Six real members each save a watch (one pauses it) and receive one alert; three read it.
  for (let i = 0; i < 6; i++) {
    const u = await mkUser();
    await pool.query(`INSERT INTO saved_searches(user_id, city, window_days, locale, timezone, expires_at, paused_at) VALUES ($1,'Lisboa',30,'en','UTC', now() + interval '30 days', $2)`,
      [u.id, i === 0 ? new Date() : null]);
    await pool.query(`INSERT INTO notifications(user_id, kind, payload, read_at) VALUES ($1,'saved_search.match','{"count":1}', $2)`, [u.id, i < 3 ? new Date() : null]);
  }
  // Five organizer-created events published 10 hours after their draft; an imported-style event without an org is ignored.
  orgId = (await pool.query(`INSERT INTO organizations(slug, name, kind) VALUES ($1,'Metrics org','community') RETURNING id`, [`pmc-${tag}`])).rows[0].id;
  for (let i = 0; i < 5; i++)
    await pool.query(`INSERT INTO events(slug, created_by, org_id, title, category, starts_at, timezone, city, country, status, visibility, created_at)
      VALUES ($1,$2,$3,'Metrics org event','community', now() + interval '5 days','Europe/Lisbon','Lisboa','PT','published','public', now() - interval '10 hours')`,
      [`pmc-${tag}-${i}`, admin.id, orgId]);

  const m1 = await metrics(admin);
  assert.equal(m1.zeroResult.shown - m0.zeroResult.shown, 10);
  assert.equal(m1.zeroResult.recovered - m0.zeroResult.recovered, 4);
  assert.ok(m1.zeroResult.recoveryRate > 0 && m1.zeroResult.recoveryRate <= 1);
  assert.ok(m1.watches.created >= 6 && m1.watches.kept < m1.watches.created + 1);
  assert.ok(m1.watches.keptShare > 0 && m1.watches.keptShare <= 1);
  assert.ok(m1.watches.alertsDelivered >= 6 && m1.watches.alertReadRate > 0 && m1.watches.alertReadRate < 1);
  assert.ok(m1.organizer.published >= 5);
  assert.ok(m1.organizer.hoursToPublicationP50 !== null && m1.organizer.hoursToPublicationP90 >= m1.organizer.hoursToPublicationP50);
  // Aggregates only: no member id or email ever appears.
  const js = JSON.stringify(m1); assert.ok(!users.some((u) => js.includes(u)) && !js.includes('@'));
});
