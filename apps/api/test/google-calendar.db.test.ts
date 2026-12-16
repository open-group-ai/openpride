import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// Task 2026-12-10 §4: read-only Google Calendar feed for selected organizer calendars. A fake fetcher stands in for
// Google — no network, no real grant. Shapes follow Calendar API v3 events.list; all content is synthetic test data.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const g = await import('../src/lib/googleCalendar.ts');
const { parseGoogleCalendar, fetchGoogleCalendar, gcalGet, calendarIdFrom, googleCalendarCapability, GoogleCalendarError, setGoogleCalendarForTests, GCAL_FIELDS } = g;
const noSleep = async () => {};
const day = (d: number, h = 19) => { const x = new Date(Date.now() + d * 86400_000); x.setUTCHours(h, 0, 0, 0); return x.toISOString(); };
const ge = (id: string, over: Record<string, unknown> = {}) => ({
  id, status: 'confirmed', summary: `Queer book club ${id} (QA synthetic)`, description: 'Synthetic description', location: 'Sala Exemplo',
  start: { dateTime: day(5), timeZone: 'Europe/Lisbon' }, end: { dateTime: day(5, 21), timeZone: 'Europe/Lisbon' },
  visibility: 'public', sequence: 0, updated: '2026-12-01T10:00:00Z', eventType: 'default', ...over,
});
const resp = (items: unknown[], extra: Record<string, unknown> = {}) => ({ status: 200, body: JSON.stringify({ items, timeZone: 'Europe/Lisbon', ...extra }) });

test('calendar IDs: bare ids and calendar.google.com embed links only', () => {
  assert.equal(calendarIdFrom('qa-org@group.calendar.google.com'), 'qa-org@group.calendar.google.com');
  assert.equal(calendarIdFrom('https://calendar.google.com/calendar/embed?src=qa-org%40group.calendar.google.com&ctz=Europe%2FLisbon'), 'qa-org@group.calendar.google.com');
  assert.equal(calendarIdFrom('https://evil.example/calendar/embed?src=qa-org%40group.calendar.google.com'), null);
  assert.equal(calendarIdFrom('../../etc/passwd'), null);
  assert.equal(calendarIdFrom(''), null);
});

test('parse: private data never staged; descriptions only for public events; duplicate delivery keeps the newest revision', () => {
  const items = [
    ge('a1', { attendees: [{ email: 'person@mail.pt' }], hangoutLink: 'https://meet.google.com/abc-defg-hij', conferenceData: { entryPoints: [{ uri: 'https://meet.google.com/abc-defg-hij' }] }, organizer: { email: 'org@mail.pt' } }),
    ge('a2', { visibility: 'private' }), ge('a3', { visibility: 'confidential' }),
    ge('a4', { visibility: 'default', description: 'Only for invited people: door code 1234' }),
    ge('a5', { eventType: 'outOfOffice' }), ge('a6', { status: 'tentative' }), ge('a7', { start: {} }),
    ge('a8', { summary: 'old', sequence: 1, updated: '2026-12-01T10:00:00Z' }), ge('a8', { summary: 'new', sequence: 2, updated: '2026-12-02T10:00:00Z' }),
    ge('a8', { summary: 'replayed old', sequence: 1, updated: '2026-12-01T10:00:00Z' }),
    { id: 'gone1', status: 'cancelled' }, { id: '../bad' }, null,
  ];
  const { rows, cancellations, excluded } = parseGoogleCalendar(items, 'Europe/Lisbon', 'community');
  assert.deepEqual(rows.map((r) => r.sourceRecordId).sort(), ['gcal:a1', 'gcal:a4', 'gcal:a8']);
  assert.deepEqual(cancellations, [{ sourceRecordId: 'gcal:gone1' }]);
  assert.deepEqual(excluded, { private: 2, not_default_event: 1, no_start: 1, malformed: 2, tentative: 1, deleted_unknown: 0 });
  const by = Object.fromEntries(rows.map((r) => [r.sourceRecordId, r]));
  assert.equal(by['gcal:a8'].title, 'new', 'highest sequence wins regardless of delivery order');
  assert.equal(by['gcal:a4'].description, '', 'non-public description withheld');
  assert.ok(by['gcal:a4'].warnings?.includes('description_withheld_not_public'));
  assert.equal(by['gcal:a1'].description, 'Synthetic description');
  const all = JSON.stringify(rows);
  for (const leak of ['person@mail.pt', 'org@mail.pt', 'meet.google.com', 'door code']) assert.ok(!all.includes(leak), `never staged: ${leak}`);
  assert.equal(by['gcal:a1'].priceStatus, 'unknown'); assert.equal(by['gcal:a1'].url, null, 'calendar links are not public listings');
});

test('parse: recurring exceptions keep the original slot; all-day dates stay on their day across DST', () => {
  const { rows } = parseGoogleCalendar([
    ge('r1_20270321T190000Z', { recurringEventId: 'r1', originalStartTime: { dateTime: '2027-03-21T19:00:00Z' }, start: { dateTime: '2027-03-21T19:00:00Z' }, end: { dateTime: '2027-03-21T21:00:00Z' } }),
    // Moved exception across the DST change (Lisbon: 28 March 2027): original 19:00 UTC, now 20:00 local = 19:00 UTC.
    ge('r1_20270328T190000Z', { recurringEventId: 'r1', originalStartTime: { dateTime: '2027-03-28T19:00:00Z' }, start: { dateTime: '2027-03-28T20:30:00+01:00' }, end: { dateTime: '2027-03-28T22:00:00+01:00' } }),
    ge('allday', { start: { date: '2027-03-28' }, end: { date: '2027-03-29' } }),
  ], 'Europe/Lisbon', 'community');
  const [a, b, c] = rows;
  assert.equal(a.seriesKey, 'gcal:r1'); assert.equal(a.moved, false); assert.equal(a.originalStart, '2027-03-21T19:00:00.000Z');
  assert.equal(b.moved, true); assert.equal(b.originalStart, '2027-03-28T19:00:00.000Z'); assert.equal(b.startsAt, '2027-03-28T19:30:00.000Z');
  assert.equal(c.allDay, true); assert.equal(c.startsAt, '2027-03-28T00:00:00.000Z', 'Lisbon midnight before the switch is 00:00 UTC');
  const after = parseGoogleCalendar([ge('ad2', { start: { date: '2027-03-29' }, end: { date: '2027-03-30' } })], 'Europe/Lisbon', 'community').rows[0];
  assert.equal(after.startsAt, '2027-03-28T23:00:00.000Z', 'after the switch Lisbon midnight is 23:00 UTC the day before');
});

test('gcalGet: 401/403 auth without retry; 403 quota is rate limited; 410 invalid cursor; 5xx retried', async () => {
  const run = async (responses: any[]) => {
    let n = 0;
    const f = async () => { const r = responses[Math.min(n, responses.length - 1)]; n++; return r; };
    try { return { ok: await gcalGet('https://www.googleapis.com/x', 'tok', f, { sleep: noSleep }), calls: n }; }
    catch (e: any) { assert.ok(e instanceof GoogleCalendarError); return { kind: e.kind, calls: n }; }
  };
  assert.deepEqual(await run([{ status: 401, body: '' }]), { kind: 'auth', calls: 1 });
  assert.deepEqual(await run([{ status: 403, body: '{"error":{"errors":[{"reason":"forbidden"}]}}' }]), { kind: 'auth', calls: 1 });
  assert.deepEqual(await run([{ status: 403, body: '{"error":{"errors":[{"reason":"rateLimitExceeded"}]}}' }]), { kind: 'rate_limited', calls: 1 });
  assert.deepEqual(await run([{ status: 410, body: '' }]), { kind: 'sync_token_invalid', calls: 1 });
  assert.deepEqual(await run([{ status: 503, body: '' }, { status: 200, body: '{"items":[]}' }]), { ok: { items: [] }, calls: 2 });
});

test('sync: pagination, incremental cursor, full resync after 410, incomplete listing yields no cursor', async () => {
  const urls: string[] = [];
  const f = async (u: string, bearer: string) => {
    urls.push(u); assert.equal(bearer, 'tok');
    const q = new URL(u).searchParams;
    if (q.get('syncToken') === 'expired') return { status: 410, body: '' };
    if (q.get('syncToken') === 's1') return resp([{ id: 'x2', status: 'cancelled' }], { nextSyncToken: 's2' });
    return q.get('pageToken') === 'p2' ? resp([ge('x2'), ge('x3')], { nextSyncToken: 's1' }) : resp([ge('x1'), ge('x2')], { nextPageToken: 'p2' });
  };
  let r = await fetchGoogleCalendar('qa@group.calendar.google.com', 'tok', f, { sleep: noSleep });
  assert.deepEqual([r.mode, r.complete, r.pages, r.items.length, r.nextSyncToken], ['full', true, 2, 4, 's1']);
  const first = new URL(urls[0]);
  assert.equal(first.pathname, '/calendar/v3/calendars/qa%40group.calendar.google.com/events');
  assert.equal(first.searchParams.get('singleEvents'), 'true'); assert.equal(first.searchParams.get('fields'), GCAL_FIELDS);
  assert.ok(!GCAL_FIELDS.includes('attendees') && !GCAL_FIELDS.includes('conferenceData') && !GCAL_FIELDS.includes('hangoutLink'));
  assert.ok(urls.every((u) => !u.includes('tok')), 'token never in the URL');
  r = await fetchGoogleCalendar('qa@group.calendar.google.com', 'tok', f, { syncToken: 's1', sleep: noSleep });
  assert.deepEqual([r.mode, r.resynced, r.items.length, r.nextSyncToken], ['incremental', false, 1, 's2']);
  r = await fetchGoogleCalendar('qa@group.calendar.google.com', 'tok', f, { syncToken: 'expired', sleep: noSleep });
  assert.deepEqual([r.mode, r.resynced, r.nextSyncToken], ['full', true, 's1']);
  r = await fetchGoogleCalendar('qa@group.calendar.google.com', 'tok', f, { maxPages: 1, sleep: noSleep });
  assert.deepEqual([r.complete, r.nextSyncToken], [false, null]);
  await assert.rejects(fetchGoogleCalendar('qa@group.calendar.google.com', 'tok', async () => resp([ge('l')], { nextPageToken: 'same' }), { sleep: noSleep }).then(() =>
    fetchGoogleCalendar('qa@group.calendar.google.com', 'tok', async (u) => resp([ge('l')], { nextPageToken: new URL(u).searchParams.get('pageToken') ?? 'same' }), { sleep: noSleep })), /invalid_body/);
});

test('capability is honest', () => {
  assert.equal(googleCalendarCapability(false, null).status, 'not_configured');
  assert.equal(googleCalendarCapability(true, null).status, 'unavailable');
  assert.equal(googleCalendarCapability(true, { at: '2026-12-11' }).status, 'available');
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; let cityId = ''; let sourceId = '';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const slug = `gcaltest-${stamp}`;
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Calendar test','real','{member,admin}') RETURNING id`,
    [`gc-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  cityId = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`, [slug, `Gcalville ${stamp}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  setGoogleCalendarForTests(null, null);
  if (sourceId) await pool.query('DELETE FROM events WHERE graph_source_id = $1', [sourceId]);
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('route: not configured → 422; preview → commit stores the cursor; incremental cancellation → commit → rollback; revoked → 409 and cursor cleared', { skip }, async () => {
  const admin = await mkUser();
  const created = await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'QA Collective calendar', kind: 'official_api', owner: 'QA Collective',
    canonicalUrl: 'https://calendar.google.com/calendar/embed?src=qa-collective%40group.calendar.google.com', license: 'Organizer authorization', attribution: 'QA Collective', refreshPolicy: 'manual' });
  assert.equal(created.statusCode, 201, created.body);
  sourceId = created.json().id;
  const imp = (body: Record<string, unknown> = {}) => call('POST', `/api/v1/admin/sources/${sourceId}/imports`, admin, { inputKind: 'google_calendar', text: '', ...body });
  const cursor = async () => (await pool.query('SELECT sync_cursor FROM graph_sources WHERE id = $1', [sourceId])).rows[0].sync_cursor;

  setGoogleCalendarForTests(null, null);
  let r = await imp();
  assert.deepEqual([r.statusCode, r.json().error], [422, 'provider_not_configured']);

  const seen: string[] = [];
  setGoogleCalendarForTests(async (u) => {
    seen.push(u); const q = new URL(u).searchParams;
    if (q.get('syncToken') === 'tok-1') return resp([{ id: 'c2', status: 'cancelled' }, { id: 'never-imported', status: 'cancelled' }], { nextSyncToken: 'tok-2' });
    return resp([ge('c1'), ge('c2', { summary: 'Drag night (QA synthetic)' }), ge('c3', { visibility: 'private' })], { nextSyncToken: 'tok-1' });
  }, async () => 'test-access-token');
  r = await imp();
  assert.equal(r.statusCode, 201, r.body);
  const b1 = r.json().batch;
  assert.deepEqual(b1.rows.map((x: any) => x.sourceRecordId).sort(), ['gcal:c1', 'gcal:c2']);
  assert.equal(b1.summary.sync.excluded.private, 1);
  assert.equal(await cursor(), null, 'a preview never advances the cursor');
  await call('POST', `/api/v1/admin/sources/${sourceId}/terms-review`, admin, { evidence: 'Organizer authorization (test)' });
  r = await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(await cursor(), 'tok-1');

  r = await imp();
  assert.equal(r.statusCode, 201, r.body);
  const b2 = r.json().batch;
  assert.ok(new URL(seen.at(-1)!).searchParams.get('syncToken') === 'tok-1', 'incremental sync uses the committed cursor');
  assert.deepEqual(b2.rows.map((x: any) => [x.sourceRecordId, x.action, x.cancelled]), [['gcal:c2', 'update', true]]);
  assert.equal(b2.summary.sync.excluded.deleted_unknown, 1, 'a deletion we never imported changes nothing');
  r = await call('POST', `/api/v1/admin/imports/${b2.id}/commit`, admin, { reason: 'Reviewed source and dates' });
  assert.equal(r.statusCode, 200, r.body);
  const status = async () => (await pool.query(`SELECT status FROM events WHERE graph_source_id = $1 AND source_id = 'gcal:c2'`, [sourceId])).rows[0].status;
  assert.equal(await status(), 'cancelled');
  assert.equal(await cursor(), 'tok-2');
  r = await call('POST', `/api/v1/admin/imports/${b2.id}/rollback`, admin, { reason: 'QA synthetic rollback' });
  assert.equal(r.statusCode, 200, r.body);
  assert.notEqual(await status(), 'cancelled', 'rollback reverses the imported cancellation');

  // Nothing changed since the cursor: no batch is created.
  setGoogleCalendarForTests(async () => resp([], { nextSyncToken: 'tok-3' }), async () => 'test-access-token');
  r = await imp();
  assert.equal(r.statusCode, 200); assert.equal(r.json().noChanges, true);

  // Organizer revoked access: the source pauses and the cursor is dropped so the next grant starts with a full resync.
  setGoogleCalendarForTests(async () => ({ status: 401, body: '' }), async () => 'test-access-token');
  r = await imp();
  assert.deepEqual([r.statusCode, r.json().error], [409, 'provider_auth']);
  assert.deepEqual((await pool.query('SELECT health, last_error, sync_cursor FROM graph_sources WHERE id = $1', [sourceId])).rows[0], { health: 'failing', last_error: 'google_calendar_auth_paused', sync_cursor: null });
});
