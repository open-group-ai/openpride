import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
// §3.2 Private saved searches: structured scope only, owner-only, one private update per matching publication across
// retries, and no delivery for wrong city, unstated price under a cap, cancellation, blocks, pause or deletion.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; let deliver: any; const users: string[] = [];
const tag = randomBytes(3).toString('hex'); const city = `Watchtown ${tag}`;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'Saved search','real') RETURNING id`, [`ss-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url: `/api/v1${url}`, headers: u.headers, ...(payload ? { payload } : {}) });
let host: string;
const publish = async (slug: string, o: { city?: string | null; price?: 'free' | 'paid' | 'unknown'; cost?: number; status?: string; by?: string; series?: string } = {}) =>
  (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, venue_name, city, country, status, visibility, price_status, is_free, cost_min, series_id)
    VALUES ($1,$2,$1,'culture', now() + interval '5 days', now() + interval '5 days 2 hours','Europe/Lisbon','Synthetic venue',$3,'PT',$4,'public',$5,$6,$7,$8) RETURNING id`,
    [`${slug}-${tag}`, o.by ?? host, o.city === undefined ? city : o.city, o.status ?? 'published', o.price ?? 'free', (o.price ?? 'free') === 'free', o.cost ?? null, o.series ?? null])).rows[0].id;
const notes = async (u: any) => (await pool.query(`SELECT payload FROM notifications WHERE user_id = $1 AND kind = 'saved_search.match' ORDER BY id`, [u.id])).rows.map((r: any) => r.payload);

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  ({ deliverSavedSearches: deliver } = await import('../src/lib/savedSearches.ts'));
  host = (await mkUser()).id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM idempotency_keys WHERE user_id = ANY($1::uuid[])', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  await app?.close();
});

test('only structured, coarse filters are accepted; scope is shown back exactly', { skip }, async () => {
  const u = await mkUser();
  assert.equal((await call('POST', '/me/saved-searches', u, { city, q: 'free text' })).statusCode, 400);
  assert.equal((await call('POST', '/me/saved-searches', u, { city, lat: 38.7 })).statusCode, 400);
  assert.equal((await call('POST', '/me/saved-searches', u, { category: 'culture' })).json().error, 'city_required');
  assert.equal((await call('POST', '/me/saved-searches', u, { city, free: true, maxCost: 5 })).json().error, 'free_or_budget');
  const r = await call('POST', '/me/saved-searches', u, { city, category: 'culture', windowDays: 14, maxCost: 10, expiresInDays: 30 });
  assert.equal(r.statusCode, 201);
  assert.deepEqual(r.json().search.scope, { city, windowDays: 14, category: 'culture', attend: null, free: false, maxCost: 10 });
  assert.equal(r.json().search.status, 'active');
  const online = await call('POST', '/me/saved-searches', u, { city, attend: 'online' });
  assert.equal(online.json().search.scope.city, null); // online-only searches are not tied to a place
  // Owner-only.
  const other = await mkUser();
  assert.equal((await call('GET', '/me/saved-searches', other)).json().searches.length, 0);
  assert.equal((await call('PATCH', `/me/saved-searches/${r.json().search.id}`, other, { paused: true })).statusCode, 404);
  await call('DELETE', `/me/saved-searches/${r.json().search.id}`, other);
  assert.equal((await call('GET', '/me/saved-searches', u)).json().searches.length, 2);
});

test('one private update per matching publication across retries; non-matches never deliver', { skip }, async () => {
  const u = await mkUser();
  const s = (await call('POST', '/me/saved-searches', u, { city, maxCost: 10 })).json().search;
  const blocked = await mkUser();
  await pool.query(`INSERT INTO blocks(user_id, blocked_id) VALUES ($1,$2)`, [u.id, blocked.id]);
  const match = await publish('ss-match', { price: 'paid', cost: 8 });
  await publish('ss-wrong-city', { city: 'Elsewhere' });
  await publish('ss-unknown-price', { price: 'unknown' });
  await publish('ss-over-budget', { price: 'paid', cost: 25 });
  await publish('ss-cancelled', { status: 'cancelled' });
  await publish('ss-blocked-host', { by: blocked.id });
  await Promise.all([deliver(), deliver()]); await deliver(); // concurrent workers and a retry
  const n = await notes(u);
  assert.equal(n.length, 1);
  assert.deepEqual(n[0], { searchId: s.id, count: 1, eventId: match, title: `ss-match-${tag}` });
  // A meaningful change (new start time bumps the revision) produces exactly one further update.
  await pool.query(`UPDATE events SET starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' WHERE id = $1`, [match]);
  await deliver(); await deliver();
  assert.equal((await notes(u)).length, 2);
  const reasons = (await pool.query(`SELECT reason FROM saved_search_deliveries WHERE search_id = $1 ORDER BY event_revision`, [s.id])).rows.map((r: any) => r.reason);
  assert.deepEqual(reasons, ['new', 'changed']);
});

test('a draft created before the search and published after it delivers once; one published earlier does not', { skip }, async () => {
  const u = await mkUser();
  const old = await publish('ss-already-public');
  const draft = await publish('ss-late-draft', { status: 'draft' });
  await pool.query(`UPDATE events SET created_at = now() - interval '2 days' WHERE id = ANY($1::uuid[])`, [[old, draft]]);
  await pool.query(`UPDATE events SET published_at = now() - interval '2 days' WHERE id = $1`, [old]);
  const s = (await call('POST', '/me/saved-searches', u, { city })).json().search;
  await deliver();
  assert.equal((await notes(u)).length, 0); // a draft is not eligible; an earlier publication is not news
  await pool.query(`UPDATE events SET status = 'published' WHERE id = $1`, [draft]);
  const pub = (await pool.query(`SELECT published_at FROM events WHERE id = $1`, [draft])).rows[0].published_at;
  assert.ok(pub && new Date(pub) >= new Date(s.created_at));
  await Promise.all([deliver(), deliver()]); await deliver();
  const n = await notes(u);
  assert.equal(n.length, 1);
  assert.equal(n[0].eventId, draft);
});

test('pause, expiry, deletion and a followed series stop delivery; export lists searches; account deletion removes them', { skip }, async () => {
  const u = await mkUser();
  const s = (await call('POST', '/me/saved-searches', u, { city, category: 'culture' })).json().search;
  assert.equal((await call('PATCH', `/me/saved-searches/${s.id}`, u, { paused: true })).json().search.status, 'paused');
  await publish('ss-while-paused');
  await deliver();
  assert.equal((await notes(u)).length, 0);
  // Resuming does not replay what was published before? It does: the occurrence still qualifies and was never delivered.
  assert.equal((await call('PATCH', `/me/saved-searches/${s.id}`, u, { paused: false })).json().search.status, 'active');
  const series = (await pool.query(`INSERT INTO event_series(title) VALUES ('Synthetic series') RETURNING id`)).rows[0].id;
  await pool.query(`INSERT INTO series_follows(user_id, series_id) VALUES ($1,$2)`, [u.id, series]);
  await publish('ss-followed-series', { series });
  await deliver();
  const n = await notes(u);
  assert.equal(n.length, 1); assert.equal(n[0].count, 1); assert.equal(n[0].title, `ss-while-paused-${tag}`); // the followed series is coalesced
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM saved_search_deliveries WHERE search_id = $1 AND outcome = 'skipped' AND reason = 'series_follow'`, [s.id])).rows[0].n, 1);
  await pool.query(`UPDATE saved_searches SET expires_at = now() - interval '1 minute' WHERE id = $1`, [s.id]);
  await publish('ss-after-expiry');
  await deliver();
  assert.equal((await notes(u)).length, 1);
  const exp = (await call('GET', '/me/export', u)).json();
  assert.equal(exp.saved_searches.length, 1); assert.equal(exp.saved_searches[0].city, city);
  await call('DELETE', `/me/saved-searches/${s.id}`, u);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM saved_search_deliveries WHERE search_id = $1`, [s.id])).rows[0].n, 0);
  await call('POST', '/me/saved-searches', u, { city });
  assert.equal((await call('POST', '/me/delete', u, { confirm: 'DELETE' })).statusCode, 200);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM saved_searches WHERE user_id = $1`, [u.id])).rows[0].n, 0);
  await pool.query(`DELETE FROM event_series WHERE id = $1`, [series]);
});

test('a member can keep at most ten saved searches', { skip }, async () => {
  const u = await mkUser();
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/me/saved-searches', u, { city: `${city} ${i}` })).statusCode, 201);
  const r = await call('POST', '/me/saved-searches', u, { city });
  assert.equal(r.statusCode, 409); assert.equal(r.json().error, 'saved_search_limit');
});

test('simultaneous alert saves return one search and retries cannot revive a deletion', { skip }, async () => {
  const member = await mkUser();
  const request = { ...member, headers: { ...member.headers, 'idempotency-key': randomUUID() } };
  const save = () => call('POST', '/me/saved-searches', request, { city, free: true });
  const [a, b] = await Promise.all([save(), save()]);
  assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 201]);
  assert.equal(a.json().search.id, b.json().search.id);
  assert.equal((await call('POST', '/me/saved-searches', request, { city, free: false })).statusCode, 409);
  assert.equal((await call('GET', '/me/saved-searches', member)).json().searches.length, 1);
  await call('DELETE', '/me/saved-searches/' + a.json().search.id, member);
  assert.equal((await save()).statusCode, 410);
  assert.equal((await call('GET', '/me/saved-searches', member)).json().searches.length, 0);
});
