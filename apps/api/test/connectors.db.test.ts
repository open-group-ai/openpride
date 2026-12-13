import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { ANALYTICS_EVENTS, sanitizeAnalyticsBatch } from '@openpride/shared';

// HTTP-level tests for OP-EVO-015 (calendar feed, Web Push) and OP-EVO-017 (analytics).
// DB tests run against a disposable local database only (DATABASE_URL must point at a *_local or *_test DB).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
// Push must be unconfigured for these tests regardless of the caller's environment.
delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY; delete process.env.VAPID_SUBJECT;
process.env.OPENPRIDE_ENV ??= 'test';
// Imported after the environment is fixed (config is read at import time).
const { connectorCapabilities } = await import('../src/lib/integrations.ts');
const { isSyntheticAccount, optedOut } = await import('../src/lib/analytics.ts');

/* ---------------- Pure checks (no database) ---------------- */
test('analytics allowlist: unknown, server-only and api-surface items are dropped', () => {
  const out = sanitizeAnalyticsBatch([
    { event: 'page_view.landing', surface: 'web' }, { event: 'page_view.admin', surface: 'web' }, { event: 'search_performed', surface: 'ios' },
    { event: 'signup_completed', surface: 'web' }, { event: 'event_saved', surface: 'api' }, { event: 'event_saved', surface: 'android' },
    { event: 'event_saved', surface: 'web', userId: 'x', text: 'free text' }, 'junk', null,
  ]);
  assert.deepEqual(out, [{ event: 'page_view.landing', surface: 'web' }, { event: 'search_performed', surface: 'ios' }, { event: 'event_saved', surface: 'web' }]);
  assert.ok(ANALYTICS_EVENTS.includes('page_view.city_hub' as any));
  assert.equal(sanitizeAnalyticsBatch(Array.from({ length: 30 }, () => ({ event: 'search_performed', surface: 'web' }))).length, 20);
});

test('opt-out signals and synthetic account detection', () => {
  assert.equal(optedOut({ dnt: '1' } as any), true);
  assert.equal(optedOut({ 'sec-gpc': '1' } as any), true);
  assert.equal(optedOut({ dnt: '0' } as any), false);
  assert.equal(isSyntheticAccount({ account_type: 'demo', email: 'x@y.org' }), true);
  assert.equal(isSyntheticAccount({ account_type: 'ai', email: 'x@y.org' }), true);
  assert.equal(isSyntheticAccount({ account_type: 'test', email: 'x@y.org' }), true);
  assert.equal(isSyntheticAccount({ account_type: 'real', email: 'demo-member@openpride.invalid' }), true);
  assert.equal(isSyntheticAccount({ account_type: 'real', email: 'someone@example.com' }), true);
  assert.equal(isSyntheticAccount({ account_type: 'real', email: 'someone@mail.pt' }), false);
});

test('connector capabilities are truthful about configuration', () => {
  const off = connectorCapabilities(false);
  const by = (r: typeof off) => Object.fromEntries(r.rows.map((x) => [x.capability, x.status]));
  assert.deepEqual(by(off), { calendar_feed: 'available', web_push: 'not_configured', apple_push: 'not_configured', apple_sign_in: 'not_configured' });
  assert.equal(by(connectorCapabilities(true)).web_push, 'available');
  assert.match(off.rows.find((r) => r.capability === 'apple_push')!.detail, /Apple/);
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; const events: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = '__Host-op_session';

async function mkUser(kind: { type: string; email: string; analyticsConsent?: boolean; admin?: boolean }) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Conn test',$2,$3) RETURNING id`,
    [kind.email, kind.type, kind.admin ? ['member', 'admin'] : ['member']])).rows[0].id;
  users.push(id);
  if (kind.analyticsConsent !== undefined) await pool.query(`INSERT INTO consents(user_id, kind, granted) VALUES ($1,'analytics',$2)`, [id, kind.analyticsConsent]);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `${COOKIE}=${raw}`, 'x-csrf-token': csrf } };
}
async function count(event: string, surface = 'web') {
  return (await pool.query(`SELECT coalesce(sum(count),0)::int AS n FROM analytics_daily WHERE day = (now() AT TIME ZONE 'UTC')::date AND event = $1 AND surface = $2`, [event, surface])).rows[0].n as number;
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  const { buildServer } = await import('../src/server.ts');
  app = await buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE id = ANY($1)', [events]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close(); // also ends the pool
});

test('calendar feed: create → public fetch → rotate → revoke (404); only the hash is stored', { skip: !enabled && 'no local test database' }, async () => {
  const u = await mkUser({ type: 'test', email: `cal-${stamp}@test.invalid` });
  const ev = (await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, is_free)
    VALUES ($1,'Feed test event','community', now() + interval '3 days','Europe/Lisbon','Lisboa','PT','published',true) RETURNING id`, [`feed-${stamp}`])).rows[0].id;
  events.push(ev);
  await pool.query(`INSERT INTO saved_items(user_id, kind, ref_id) VALUES ($1,'event',$2)`, [u.id, ev]);

  let r = await app.inject({ method: 'GET', url: '/api/v1/me/calendar-feed', headers: u.headers });
  assert.equal(r.statusCode, 200); assert.equal(r.json().enabled, false);
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/me/calendar-feed' })).statusCode, 401);

  r = await app.inject({ method: 'POST', url: '/api/v1/me/calendar-feed', headers: u.headers });
  assert.equal(r.statusCode, 200);
  const created = r.json();
  assert.match(created.url, /\/api\/v1\/calendar\/[A-Za-z0-9_-]{20,64}\.ics$/);
  assert.match(created.webcalUrl, /^webcal:\/\//);
  assert.equal(created.googleUrl, `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(created.webcalUrl)}`);
  const path1 = new URL(created.url).pathname;
  const raw1 = path1.split('/').pop()!.replace(/\.ics$/, '');
  const stored = (await pool.query('SELECT token_hash FROM calendar_feeds WHERE user_id = $1', [u.id])).rows[0].token_hash;
  assert.equal(stored, sha(raw1)); assert.notEqual(stored, raw1);

  r = await app.inject({ method: 'GET', url: '/api/v1/me/calendar-feed', headers: u.headers });
  assert.equal(r.json().enabled, true); assert.equal(r.json().url, undefined); // status only, never the URL again

  r = await app.inject({ method: 'GET', url: path1 }); // no session
  assert.equal(r.statusCode, 200);
  assert.match(r.headers['content-type'], /text\/calendar/);
  assert.match(r.body, /BEGIN:VCALENDAR/); assert.match(r.body, /SUMMARY:Feed test event/);

  const read = async () => (await app.inject({ method: 'GET', url: path1 })).body;
  assert.match(String(r.headers['cache-control']), /no-store/);
  const uid = 'UID:' + ev + '@openpride.run';
  assert.ok(r.body.includes(uid));
  await pool.query("UPDATE events SET visibility='unlisted', title='Withdrawn title' WHERE id=$1", [ev]);
  assert.doesNotMatch(await read(), /VEVENT|Withdrawn title/);
  assert.doesNotMatch((await app.inject({ method:'GET', url:'/api/v1/me/calendar', headers:u.headers })).body, /Withdrawn title/);
  await pool.query("UPDATE events SET visibility='public', starts_at=starts_at+interval '1 hour' WHERE id=$1", [ev]);
  const moved = await read();
  assert.ok(moved.includes(uid)); assert.match(moved, /SEQUENCE:2\r\n/);
  await pool.query("UPDATE events SET status='cancelled' WHERE id=$1", [ev]);
  const cancelled = await read();
  assert.ok(cancelled.includes(uid)); assert.match(cancelled, /SEQUENCE:3\r\n/);
  assert.match(cancelled, /STATUS:CANCELLED/);
  const series = (await pool.query('INSERT INTO event_series DEFAULT VALUES RETURNING id')).rows[0].id;
  try {
    await pool.query('UPDATE events SET series_id=$1 WHERE id=$2', [series,ev]);
    await pool.query('INSERT INTO series_follows(user_id,series_id) VALUES ($1,$2)', [u.id,series]);
    await pool.query('DELETE FROM saved_items WHERE user_id=$1', [u.id]);
    await pool.query("UPDATE events SET status='published' WHERE id=$1", [ev]);
    assert.doesNotMatch(await read(), /VEVENT/);
  } finally { await pool.query('DELETE FROM event_series WHERE id=$1', [series]); }

  // Export includes the feed status (not the token); rotation invalidates the old link.
  r = await app.inject({ method: 'GET', url: '/api/v1/me/export', headers: u.headers });
  assert.ok(r.json().calendar_feed?.created_at); assert.doesNotMatch(r.body, new RegExp(raw1));
  r = await app.inject({ method: 'POST', url: '/api/v1/me/calendar-feed', headers: u.headers });
  assert.equal(r.json().rotated, true);
  const path2 = new URL(r.json().url).pathname;
  assert.notEqual(path2, path1);
  assert.equal((await app.inject({ method: 'GET', url: path1 })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: path2 })).statusCode, 200);

  r = await app.inject({ method: 'DELETE', url: '/api/v1/me/calendar-feed', headers: u.headers });
  assert.equal(r.statusCode, 200); assert.equal(r.json().enabled, false);
  assert.equal((await app.inject({ method: 'GET', url: path2 })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/calendar/not-a-real-token-value-000000.ics' })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/calendar/..%2F..%2Fetc.ics' })).statusCode, 404);
});

test('push: unconfigured server reports 404 for the public key and refuses subscriptions', { skip: !enabled && 'no local test database' }, async () => {
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/push/public-key' })).statusCode, 404);
  const u = await mkUser({ type: 'test', email: `push-${stamp}@test.invalid` });
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } };
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/me/push-subscriptions', headers: u.headers, payload: sub })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/me/push-subscriptions/test', headers: u.headers })).statusCode, 404);
  const r = await app.inject({ method: 'GET', url: '/api/v1/me/push-subscriptions', headers: u.headers });
  assert.equal(r.json().configured, false);
});

test('analytics: allowlist, DNT/GPC drop, synthetic and non-consenting exclusion, admin-only summary', { skip: !enabled && 'no local test database' }, async () => {
  const post = (payload: unknown, headers: Record<string, string> = {}) => app.inject({ method: 'POST', url: '/api/v1/analytics/events', headers: { 'content-type': 'application/json', ...headers }, payload: JSON.stringify(payload) });

  // Anonymous visitor: allowlisted items counted, unknown/server-only dropped.
  let before = await count('page_view.landing'); const sBefore = await count('signup_completed');
  let r = await post({ events: [{ event: 'page_view.landing', surface: 'web' }, { event: 'nope', surface: 'web' }, { event: 'signup_completed', surface: 'web' }] });
  assert.equal(r.statusCode, 204);
  assert.equal(await count('page_view.landing'), before + 1);
  assert.equal(await count('signup_completed'), sBefore);
  assert.equal((await post({ events: Array.from({ length: 21 }, () => ({ event: 'page_view.landing', surface: 'web' })) })).statusCode, 400);

  // DNT / GPC: 204 and nothing recorded.
  before = await count('page_view.landing');
  assert.equal((await post([{ event: 'page_view.landing', surface: 'web' }], { dnt: '1' })).statusCode, 204);
  assert.equal((await post([{ event: 'page_view.landing', surface: 'web' }], { 'sec-gpc': '1' })).statusCode, 204);
  assert.equal(await count('page_view.landing'), before);

  // Synthetic accounts are excluded even with consent; real members only when they opted in.
  const demo = await mkUser({ type: 'demo', email: `demo-${stamp}@openpride.invalid`, analyticsConsent: true });
  const realNo = await mkUser({ type: 'real', email: `real-no-${stamp}@mail.pt` });
  const realYes = await mkUser({ type: 'real', email: `real-yes-${stamp}@mail.pt`, analyticsConsent: true });
  before = await count('page_view.discover');
  for (const u of [demo, realNo]) assert.equal((await post([{ event: 'page_view.discover', surface: 'web' }], { cookie: u.headers.cookie })).statusCode, 204);
  assert.equal(await count('page_view.discover'), before);
  assert.equal((await post([{ event: 'page_view.discover', surface: 'web' }], { cookie: realYes.headers.cookie })).statusCode, 204); // beacon: no CSRF header
  assert.equal(await count('page_view.discover'), before + 1);

  // Server-side counter path excludes synthetic accounts too.
  const { trackServer } = await import('../src/lib/analytics.ts');
  const p0 = await count('plan_created', 'api');
  trackServer('plan_created', demo.id); trackServer('plan_created', realNo.id); trackServer('plan_created', realYes.id);
  await new Promise((res) => setTimeout(res, 300));
  assert.equal(await count('plan_created', 'api'), p0 + 1);

  // Admin summary: 401 anonymous, 403 for non-admins, 200 for admins.
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/admin/analytics?days=30' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/api/v1/admin/analytics?days=30', headers: realYes.headers })).statusCode, 403);
  const admin = await mkUser({ type: 'internal', email: `admin-${stamp}@mail.pt`, admin: true });
  r = await app.inject({ method: 'GET', url: '/api/v1/admin/analytics?days=30', headers: admin.headers });
  assert.equal(r.statusCode, 200);
  const s = r.json();
  assert.equal(s.days, 30); assert.ok(s.events.some((e: any) => e.event === 'page_view.landing' && e.total >= 1));
  assert.deepEqual(s.stored, ['day', 'event', 'surface', 'count']);
  // The table has no column that could hold anything about a person.
  const cols = (await pool.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'analytics_daily' ORDER BY ordinal_position`)).rows.map((c: any) => c.column_name);
  assert.deepEqual(cols, ['day', 'event', 'surface', 'count']);
});
