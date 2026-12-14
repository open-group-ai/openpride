import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
// QA-20261210-OP-WEB-005 / OP-IOS-001: deterministic, idempotent dev fixtures with rolling dates and a prerequisite check.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let pool: any; let fx: any; let app: any;
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  await (await import('../src/seed.ts')).seedReference();
  fx = await import('../src/lib/devFixtures.ts');
  app = await (await import('../src/server.ts')).buildServer();
});
// The test database is shared by every suite: remove the fixtures afterwards so they never satisfy another test's search.
after(async () => {
  if (enabled) {
    await pool.query(`DELETE FROM events WHERE slug LIKE 'fx-%' AND is_demo`);
    await pool.query(`DELETE FROM event_series WHERE provider_key = $1`, [fx.FIXTURE_SERIES_KEY]);
    await pool.query(`DELETE FROM groups WHERE slug = 'fx-lisboa-community'`);
    await pool.query(`DELETE FROM organizations WHERE slug = 'fx-collective'`);
    await pool.query(`DELETE FROM users WHERE email LIKE 'fixture-author-%@openpride.invalid'`);
  }
  await app?.close();
});

const counts = async () => (await pool.query(`SELECT
  (SELECT count(*) FROM events WHERE slug LIKE 'fx-%')::int AS events,
  (SELECT count(*) FROM event_attendance_options o JOIN events e ON e.id = o.event_id WHERE e.slug LIKE 'fx-%')::int AS options,
  (SELECT count(*) FROM event_series WHERE provider_key = $1)::int AS series,
  (SELECT count(*) FROM posts WHERE body LIKE '[fixture:post-%')::int AS posts,
  (SELECT count(*) FROM users WHERE email LIKE 'fixture-author-%')::int AS authors`, [fx.FIXTURE_SERIES_KEY])).rows[0];

test('fixtures cover Lisbon, Porto, online-only, hybrid series, cancellation, prices and two authors; reruns are idempotent', { skip }, async () => {
  const [a, b] = await Promise.all([fx.refreshDevFixtures(), fx.refreshDevFixtures()]); // concurrent runs serialise
  assert.equal(a.ready, true, a.missing.join()); assert.equal(b.ready, true);
  const first = await counts();
  await fx.refreshDevFixtures();
  assert.deepEqual(await counts(), first);
  assert.deepEqual(first, { events: fx.FIXTURES.length, options: 12, series: 1, posts: 2, authors: 2 });
  const online = (await pool.query(`SELECT city, country, venue_name, lat FROM events WHERE slug = 'fx-online-talk'`)).rows[0];
  assert.deepEqual(online, { city: null, country: null, venue_name: null, lat: null });
  const porto = (await pool.query(`SELECT city, price_status, cost_min FROM events WHERE slug = 'fx-porto-meetup'`)).rows[0];
  assert.equal(porto.city, 'Porto'); assert.equal(porto.price_status, 'paid'); assert.equal(Number(porto.cost_min), 5);
  const cancelled = (await pool.query(`SELECT e.status, o.status AS opt FROM events e JOIN event_attendance_options o ON o.event_id = e.id WHERE e.slug = 'fx-cancelled-gathering'`)).rows[0];
  assert.deepEqual(cancelled, { status: 'cancelled', opt: 'cancelled' });
  const hybrid = (await pool.query(`SELECT count(DISTINCT series_id)::int AS s, count(*)::int AS n FROM events WHERE slug LIKE 'fx-hybrid-circle-%'`)).rows[0];
  assert.deepEqual(hybrid, { s: 1, n: 3 });
});

test('native attendance links resolve both hybrid options and a separate withdrawn notice', { skip }, async () => {
  await fx.refreshDevFixtures();
  await fx.refreshDevFixtures();
  for (const slug of ['fx-hybrid-circle-1', 'fx-withdrawn-online']) {
    const res = await app.inject({ method: 'GET', url: `/api/v1/events/${slug}` });
    assert.equal(res.statusCode, 200);
    const e = res.json().event;
    const hybrid = slug === 'fx-hybrid-circle-1';
    assert.deepEqual(e.attendance_options.map((o: any) => o.mode).sort(), hybrid ? ['in_person', 'online'] : ['in_person']);
    if (hybrid) assert.equal(e.attendance_options.find((o: any) => o.mode === 'online').action_url, 'https://example.org/hybrid-circle');
    assert.deepEqual(e.withdrawn_options.map((o: any) => o.mode), hybrid ? [] : ['online']);
  }
  const history = await pool.query(`SELECT w.id FROM event_option_withdrawals w JOIN events e ON e.id = w.event_id WHERE e.slug = 'fx-withdrawn-online'`);
  assert.equal(history.rowCount, 1);
});

test('dates roll forward and member data on fixtures is never removed', { skip }, async () => {
  await fx.refreshDevFixtures();
  const ev = (await pool.query(`SELECT id FROM events WHERE slug = 'fx-hybrid-circle-1'`)).rows[0].id;
  const u = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ('fx-qa-' || gen_random_uuid() || '@mail.pt','QA','real') RETURNING id`)).rows[0].id;
  await pool.query(`INSERT INTO event_option_choices(user_id, event_id, mode) VALUES ($1,$2,'online')`, [u, ev]);
  await pool.query(`UPDATE events SET starts_at = now() - interval '2 days', ends_at = now() - interval '2 days' WHERE slug LIKE 'fx-%'`);
  assert.equal((await fx.checkDevFixtures()).ready, false);
  const r = await fx.refreshDevFixtures();
  assert.equal(r.ready, true, r.missing.join());
  const lisbonHour = (await pool.query(`SELECT extract(hour FROM starts_at AT TIME ZONE 'Europe/Lisbon')::int AS h FROM events WHERE slug = 'fx-hybrid-circle-1'`)).rows[0].h;
  assert.equal(lisbonHour, 18);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM event_option_choices WHERE user_id = $1`, [u])).rows[0].n, 1);
  await pool.query('DELETE FROM users WHERE id = $1', [u]);
});

test('the prerequisite endpoint reports readiness outside production', { skip }, async () => {
  await fx.refreshDevFixtures();
  const res = await app.inject({ method: 'GET', url: '/api/v1/dev/fixtures' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().ready, true);
  assert.equal(res.json().events.length, fx.FIXTURES.length);
});

test('scheduled refresh respects a moderation hold on a demo post', { skip }, async () => {
  await fx.refreshDevFixtures();
  const held = (await pool.query("UPDATE posts SET hidden_at = now() WHERE is_demo AND body LIKE '[fixture:post-1]%' RETURNING id")).rows[0];
  const result = await fx.refreshDevFixtures();
  assert.ok(result.missing.includes('posts:two_authors'));
  assert.ok((await pool.query('SELECT hidden_at FROM posts WHERE id = $1', [held.id])).rows[0].hidden_at);
});
