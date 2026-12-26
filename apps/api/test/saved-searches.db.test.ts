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
  assert.deepEqual(r.json().search.scope, { city, windowDays: 14, category: 'culture', attend: null, free: false, maxCost: 10, real: false });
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

test('real listings only is kept and never matches demo events; asking twice keeps one alert', { skip }, async () => {
  const u = await mkUser();
  const place = `Realtown ${tag}`;
  await pool.query('UPDATE events SET is_demo = true WHERE id = $1', [await publish('ss-demo', { city: place })]);
  const make = (body: object, key?: string) => app.inject({ method: 'POST', url: '/api/v1/me/saved-searches', headers: { ...u.headers, ...(key ? { 'idempotency-key': key } : {}) }, payload: { city: place, ...body } });
  const real = (await make({ real: true })).json().search;
  assert.equal(real.scope.real, true); assert.equal(real.matches, 0);
  assert.equal((await call('GET', `/me/saved-searches/${real.id}/matches`, u)).json().events.length, 0);
  const all = await make({});
  assert.equal(all.statusCode, 201); assert.equal(all.json().search.matches, 1, 'without the filter the demo event still counts outside production');
  const key = randomUUID();
  const [a, b] = await Promise.all([make({ real: true, expiresInDays: 180, city: place.toUpperCase() }, key), make({ real: true })]);
  assert.deepEqual([a.statusCode, b.statusCode], [200, 200]);
  assert.deepEqual([a.json().search.id, b.json().search.id], [real.id, real.id]);
  const list = (await call('GET', '/me/saved-searches', u)).json().searches;
  assert.equal(list.length, 2);
  assert.ok(new Date(list.find((x: any) => x.id === real.id).expires_at) > new Date(real.expires_at), 'the later end date is kept');
  // An edit from an app that does not know the filter keeps it.
  assert.equal((await call('PATCH', `/me/saved-searches/${real.id}`, u, { windowDays: 14 })).json().search.scope.real, true);
  // A paused alert is not silently reported as active.
  await call('PATCH', `/me/saved-searches/${real.id}`, u, { paused: true });
  assert.equal((await make({ real: true, windowDays: 14 })).statusCode, 201);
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
  assert.deepEqual(n[0], { searchId: s.id, count: 1 });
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
  assert.deepEqual(n[0], { searchId: s.id, count: 1 });
  const deliveries = await pool.query('SELECT event_id FROM saved_search_deliveries WHERE search_id = $1', [s.id]);
  assert.deepEqual(deliveries.rows, [{ event_id: draft }]);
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
  assert.equal(n.length, 1); assert.equal(n[0].count, 1); assert.equal(n[0].searchId, s.id); // the followed series is coalesced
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

test('open reads the current private scope, rejects substitutions and rechecks eligibility on each page', { skip }, async () => {
  const member = await mkUser(), other = await mkUser();
  const town = 'Readback ' + tag;
  const saved = (await call('POST', '/me/saved-searches', member, { city: town, windowDays: 7, free: true })).json().search;
  const path = '/me/saved-searches/' + saved.id;
  const open = (params = '') => call('GET', path + '/matches' + params, member);
  assert.equal((await call('GET', path + '/matches', other)).statusCode, 404);
  assert.equal((await open('?city=Lisbon')).statusCode, 400);
  assert.equal((await open('?offset=-1')).statusCode, 400);
  const late = await publish('ss-later', { city: town });
  await pool.query("UPDATE events SET starts_at=starts_at+interval '3 days', ends_at=ends_at+interval '3 days' WHERE id=$1", [late]);
  await publish('ss-unpriced', { city: town, price: 'unknown' });
  const ids = [];
  for (let i = 0; i < 21; i++) ids.push(await publish('ss-page-' + i, { city: town }));
  const a = await open('?revision=' + saved.revision);
  assert.equal(a.statusCode, 200, a.body.slice(0, 200));
  assert.equal(a.headers['cache-control'], 'no-store');
  assert.equal(a.json().nextOffset, 20);
  const b = (await open('?offset=20')).json();
  assert.equal(b.nextOffset, null);
  const events = [...a.json().events, ...b.events];
  assert.deepEqual(events.map(e => e.id).sort(), ids.sort());
  assert.ok(events.every(e => !('address_private' in e) && e.format && Array.isArray(e.attendance_options)));
  await pool.query("UPDATE events SET status='cancelled' WHERE id=$1", [ids[0]]);
  await pool.query('UPDATE events SET stale_hidden_at=now() WHERE id=$1', [ids[1]]);
  assert.equal((await open()).json().events.length, 19);
  await pool.query("INSERT INTO blocks(user_id, blocked_id, kind) VALUES ($1,$2,'mute')", [member.id, host]);
  assert.deepEqual((await open()).json().events, []);
  await Promise.all([call('PATCH', path, member, { city: 'Changed' }), call('PATCH', path, member, { paused: true })]);
  assert.equal((await open('?revision=' + saved.revision)).statusCode, 409);
  assert.equal((await call('PATCH', path, member, { revision: saved.revision, city: 'Stale edit' })).statusCode, 409);
  const changed = (await open()).json().search;
  assert.equal(changed.status, 'paused');
  assert.equal(changed.scope.city, 'Changed');
  await pool.query("UPDATE saved_searches SET expires_at=now()-interval '1 second' WHERE id=$1", [saved.id]);
  assert.equal((await open()).statusCode, 410);
  await call('DELETE', path, member);
  assert.equal((await open()).statusCode, 404);
});

test('worker skips locked or suspended accounts and only delivers against the committed scope', { skip }, async () => {
  const member = await mkUser();
  const town = 'Locked ' + tag;
  const s = (await call('POST', '/me/saved-searches', member, { city: town })).json().search;
  await publish('ss-locked', { city: town });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("UPDATE saved_searches SET city='Changed', revision=revision+1 WHERE id=$1", [s.id]);
    await deliver();
    await c.query('COMMIT');
  } finally { await c.query('ROLLBACK'); c.release(); }
  await deliver();
  assert.deepEqual(await notes(member), []);
  await call('PATCH', '/me/saved-searches/' + s.id, member, { city: town });
  await pool.query('UPDATE users SET suspended_at=now() WHERE id=$1', [member.id]);
  await deliver();
  assert.deepEqual(await notes(member), []);
  await pool.query('UPDATE users SET suspended_at=NULL WHERE id=$1', [member.id]);
  await deliver();
  assert.deepEqual(await notes(member), [{ searchId: s.id, count: 1 }]);
  const inbox = (await call('GET', '/me/notifications?category=events', member)).json();
  assert.deepEqual(inbox.notifications[0].payload, { searchId: s.id, count: 1 });
});

test('overlapping searches produce one notification across workers and a late resume cannot override a newer pause', { skip }, async () => {
  const user = await mkUser();
  const town = 'Overlap ' + tag;
  const create = async (extra = {}) => (await call('POST', '/me/saved-searches', user, { city: town, ...extra })).json().search;
  const first = await create();
  const second = await create({ free: true });
  const event = await publish('ss-overlap', { city: town });
  await Promise.all([deliver(), deliver()]);
  assert.equal((await notes(user)).length, 1);
  const rows = await pool.query('SELECT outcome FROM saved_search_deliveries WHERE search_id=ANY($1) AND event_id=$2 ORDER BY outcome', [[first.id,second.id],event]);
  assert.deepEqual(rows.rows.map((r: any) => r.outcome), ['delivered','skipped']);
  const path = '/me/saved-searches/' + first.id;
  const paused = (await call('PATCH', path, user, { paused: true, revision: first.revision })).json().search;
  assert.equal(paused.revision, first.revision + 1);
  assert.equal((await call('PATCH', path, user, { paused: false, revision: first.revision })).statusCode, 409);
  await call('DELETE', path, user);
  await call('DELETE', '/me/saved-searches/' + second.id, user);
  assert.deepEqual(await notes(user), []);
});

test('a series batches new dates, rechecks permission on open and honours cancellation, mute and unfollow', { skip }, async () => {
  const { deliverSeriesUpdates } = await import('../src/lib/occurrenceInbox.ts');
  const member = await mkUser(), other = await mkUser();
  const town = 'Series ' + tag;
  const series = (await pool.query("INSERT INTO event_series(title) VALUES ('Private follow test') RETURNING id,public_id")).rows[0];
  const path = '/me/series-follows/' + series.public_id;
  const opens = async (u = member) => (await call('GET',path + '/updates',u)).json().dates;
  const inbox = async () => (await pool.query("SELECT payload FROM notifications WHERE user_id=$1 AND kind='event.series_update' ORDER BY id",[member.id])).rows;
  const add = (name: string) => publish('ss-follow-' + name, { city: town, series: series.id });
  await add('before');
  assert.equal((await call('PUT',path,member,{ alerts:'in_app' })).statusCode, 200);
  await call('POST','/me/saved-searches',member,{ city: town });
  const a = await add('one'); const b = await add('two');
  const hidden = await add('hidden');
  await pool.query("UPDATE events SET visibility='private' WHERE id=$1", [hidden]);
  const { config: switches } = await import('../src/config.ts');
  switches.pauseSeriesAlerts = true;
  try {
    assert.deepEqual(await deliverSeriesUpdates(), { notices: 0, dates: 0 });
  } finally { switches.pauseSeriesAlerts = false; }
  await Promise.all([deliverSeriesUpdates(), deliverSeriesUpdates(), deliver()]);
  assert.deepEqual(await notes(member), []);
  assert.deepEqual(await inbox(), [{ payload:{ seriesId: series.public_id, count:2 } }]);
  assert.deepEqual((await opens()).map((e: any) => e.id).sort(), [a,b].sort());
  assert.deepEqual(await opens(other), []);
  await pool.query("UPDATE events SET status='cancelled' WHERE id=$1",[a]);
  await pool.query('UPDATE events SET stale_hidden_at=now() WHERE id=$1',[b]);
  await deliverSeriesUpdates(); await deliverSeriesUpdates();
  assert.equal((await inbox()).length, 2);
  assert.deepEqual((await opens()).map((e: any) => e.status), ['cancelled']);
  await call('PATCH',path,member,{ muted:true });
  await add('muted'); await deliverSeriesUpdates(); await deliver();
  assert.equal((await inbox()).length, 2);
  assert.deepEqual(await notes(member), []);
  assert.deepEqual(await opens(), []);
  await call('PATCH',path,member,{ muted:false });
  await pool.query("INSERT INTO blocks(user_id,blocked_id,kind) VALUES ($1,$2,'block')",[host,member.id]);
  await deliverSeriesUpdates();
  assert.deepEqual(await opens(), []);
  const current = (await call('GET','/me/series-follows',member)).json().follows[0];
  assert.equal(current.next, null); assert.equal(current.title,'');
  assert.equal((await inbox()).length, 2);
  await call('DELETE',path,member);
  await deliverSeriesUpdates();
  assert.deepEqual(await inbox(), []);
  assert.deepEqual(await opens(), []);
  await pool.query('DELETE FROM event_series WHERE id=$1',[series.id]);
});

test('quiet hours defer delivery and a revoked follow cannot be delivered by a late worker', { skip }, async () => {
  const { deliverSeriesUpdates } = await import('../src/lib/occurrenceInbox.ts');
  const member = await mkUser();
  const series = (await pool.query("INSERT INTO event_series(title) VALUES ('Quiet series') RETURNING id,public_id")).rows[0];
  await pool.query("UPDATE users SET notification_prefs=$2 WHERE id=$1",[member.id,{ quietStart:'22:00', quietEnd:'08:00' }]);
  await pool.query('INSERT INTO series_follows(user_id,series_id) VALUES ($1,$2)', [member.id,series.id]);
  const event = await publish('ss-quiet', { series: series.id });
  const received = async () => (await pool.query('SELECT 1 FROM occurrence_inbox WHERE user_id=$1 AND event_id=$2',[member.id,event])).rowCount;
  await deliverSeriesUpdates(new Date('2027-03-28T00:30:00Z'));
  assert.equal(await received(),0);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM series_follows WHERE user_id=$1',[member.id]);
    await deliverSeriesUpdates(new Date('2027-03-28T11:00:00Z'));
    await client.query('COMMIT');
  } finally { await client.query('ROLLBACK'); client.release(); }
  await deliverSeriesUpdates(new Date('2027-03-28T11:00:00Z'));
  assert.equal(await received(),0);
  await pool.query('DELETE FROM event_series WHERE id=$1',[series.id]);
});

test('a changed date with two subscribed plans, a search and a series has one actionable notice', { skip }, async () => {
  const { deliverSeriesUpdates } = await import('../src/lib/occurrenceInbox.ts');
  const { runPlanChangeAlerts } = await import('../src/lib/planContinuity.ts');
  const member = await mkUser();
  const series = (await pool.query("INSERT INTO event_series(title) VALUES ('Plan series') RETURNING id")).rows[0];
  await pool.query('INSERT INTO series_follows(user_id,series_id) VALUES ($1,$2)', [member.id,series.id]);
  const town = 'Coalesced ' + tag;
  await call('POST','/me/saved-searches',member,{ city:town });
  const event = await publish('ss-plan', { city:town, series:series.id });
  for (let i=0;i<2;i++) {
    const plan = (await pool.query("INSERT INTO plans(owner_id,title) VALUES ($1,'Stay in sync') RETURNING id",[member.id])).rows[0].id;
    await pool.query("INSERT INTO plan_items(plan_id,kind,ref_id,ack_revision) VALUES ($1,'event',$2,1)",[plan,event]);
    await pool.query("INSERT INTO plan_alert_subs(plan_id,user_id) VALUES ($1,$2)",[plan,member.id]);
  }
  await pool.query("UPDATE events SET starts_at=starts_at+interval '15 minutes' WHERE id=$1",[event]);
  await Promise.all([deliver(),deliverSeriesUpdates()]);
  await Promise.all([runPlanChangeAlerts(),runPlanChangeAlerts()]);
  assert.deepEqual((await pool.query('SELECT kind FROM notifications WHERE user_id=$1',[member.id])).rows,[{kind:'plan.event_changed'}]);
  await pool.query("UPDATE events SET status='cancelled' WHERE id=$1",[event]);
  await Promise.all([runPlanChangeAlerts(),deliverSeriesUpdates(),deliver()]);
  await runPlanChangeAlerts();
  assert.deepEqual((await pool.query("SELECT payload->>'change' AS change FROM notifications WHERE user_id=$1 ORDER BY id",[member.id])).rows,
    [{change:'changed'},{change:'cancelled'}]);
  await pool.query('DELETE FROM event_series WHERE id=$1',[series.id]);
});
