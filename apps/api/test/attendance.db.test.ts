import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-09-03 §3 (batch B): ways to attend, attend filter, viewer-zone window and the private choice.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';
const skip = !enabled && 'no local test database';

let app: any; let pool: any;
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Attendance test (QA synthetic)','real',$2, now()) RETURNING id`,
    [`attend-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const tag = randomBytes(3).toString('hex');
async function mkEvent(owner: string, title: string, startsAt: string, venue: string | null, extra = '') {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, source_kind, languages ${extra ? ', price_status' : ''})
    VALUES ($1,$2,$3,'community',$4::timestamptz, $4::timestamptz + interval '2 hours','Europe/Lisbon','Lisboa','PT','published','public',$5,'organizer','{pt,en}' ${extra ? ', $6' : ''}) RETURNING id`,
    extra ? [`attend-${tag}-${randomBytes(3).toString('hex')}`, owner, title, startsAt, venue, extra] : [`attend-${tag}-${randomBytes(3).toString('hex')}`, owner, title, startsAt, venue])).rows[0].id as string;
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('viewerWindow: half-open local days across DST; invalid input refused', async () => {
  const { viewerWindow, deriveFormat } = await import('../src/lib/attendance.ts');
  assert.deepEqual(viewerWindow('Asia/Bangkok', '2027-03-29', ''), { from: '2027-03-28T17:00:00.000Z', toExclusive: '2027-03-29T17:00:00.000Z' });
  // Lisbon's 23-hour day (DST starts 28 March 2027).
  assert.deepEqual(viewerWindow('Europe/Lisbon', '2027-03-28', '2027-03-28'), { from: '2027-03-28T00:00:00.000Z', toExclusive: '2027-03-28T23:00:00.000Z' });
  // 25-hour day (DST ends 31 October 2027).
  assert.deepEqual(viewerWindow('Europe/Lisbon', '2027-10-31', null), { from: '2027-10-30T23:00:00.000Z', toExclusive: '2027-11-01T00:00:00.000Z' });
  for (const bad of [['Mars/Base', '2027-03-29'], ['Asia/Bangkok', '2027-02-30'], ['Asia/Bangkok', '29-03-2027'], ['ICT', '2027-03-29']]) assert.equal(viewerWindow(bad[0], bad[1], null), null, bad.join(' '));
  assert.equal(viewerWindow('Asia/Bangkok', '2027-03-29', '2027-03-28'), null);
  assert.equal(viewerWindow('Asia/Bangkok', '2027-01-01', '2027-03-01'), null);
  assert.equal(deriveFormat([], 'Library'), 'in_person'); assert.equal(deriveFormat([], null), 'unknown');
  assert.equal(deriveFormat([{ mode: 'online', status: 'scheduled' }, { mode: 'in_person', status: 'scheduled' }], 'x'), 'hybrid');
  assert.equal(deriveFormat([{ mode: 'online', status: 'cancelled' }, { mode: 'in_person', status: 'scheduled' }], 'x'), 'in_person');
});

test('Bangkok reader, Lisbon book club: options, attend filter, viewer-zone basis, private choice and exact change', { skip }, async () => {
  const host = await mkUser(); const reader = await mkUser(); const other = await mkUser();
  const club = await mkEvent(host.id, `Book club ${tag} (QA synthetic)`, '2027-03-28T19:30:00+01:00', 'Biblioteca Synthetic');
  const legacy = await mkEvent(host.id, `Legacy talk ${tag} (QA synthetic)`, '2027-03-28T18:00:00+01:00', 'Sala Synthetic');
  const online = await mkEvent(host.id, `Online only ${tag} (QA synthetic)`, '2027-03-29T09:00:00+01:00', null);

  // Organizer maintains distinct ways to attend; a room link is refused without echo.
  const bad = await call('PUT', `/api/v1/organize/events/${club}/attendance-options`, host, { options: [{ mode: 'online', registration: 'required', actionUrl: 'https://zoom.us/j/00000000000' }] });
  assert.equal(bad.statusCode, 422); assert.equal(bad.json().error, 'meeting_link'); assert.ok(!bad.body.includes('zoom.us'));
  assert.equal((await call('PUT', `/api/v1/organize/events/${club}/attendance-options`, host, { options: [{ mode: 'online', registration: 'walk_in' }] })).statusCode, 400);
  assert.equal((await call('PUT', `/api/v1/organize/events/${club}/attendance-options`, other, { options: [] })).statusCode, 403);
  const put = await call('PUT', `/api/v1/organize/events/${club}/attendance-options`, host, { options: [
    { mode: 'in_person', registration: 'walk_in', priceStatus: 'free', language: 'pt' },
    { mode: 'online', registration: 'required', actionUrl: 'https://lisboa-pride-example.pt/book-club/register', cutoffAt: '2027-03-27T19:30:00+00:00', cutoffTz: 'Europe/Lisbon', priceStatus: 'free', language: 'en' },
  ] });
  assert.equal(put.statusCode, 200, put.body);
  assert.equal(put.json().options.length, 2);
  await call('PUT', `/api/v1/organize/events/${online}/attendance-options`, host, { options: [{ mode: 'online', registration: 'optional', priceStatus: 'paid', costMin: 5, currency: 'eur', language: 'en' }] });

  // Detail: derived format and public option facts.
  const d = (await call('GET', `/api/v1/events/${club}`, null)).json().event;
  assert.equal(d.format, 'hybrid');
  assert.equal(d.attendance_options.find((o: any) => o.mode === 'online').registration, 'required');

  // attend filter: every option-level filter applies to the SAME option.
  const ids = async (qs: string) => (await call('GET', `/api/v1/events?q=${tag}&${qs}`, null)).json().events.map((e: any) => e.id).sort();
  assert.deepEqual(await ids('attend=online'), [club, online].sort());
  assert.deepEqual(await ids('dates=first&attend=online'), [club, online].sort());
  assert.deepEqual(await ids('dates=first&attend=online&free=true'), [club]);
  assert.deepEqual(await ids('attend=in_person'), [club, legacy].sort());
  assert.deepEqual(await ids('attend=hybrid'), [club]);
  assert.deepEqual(await ids('attend=online&free=true'), [club]);
  assert.deepEqual(await ids('attend=online&language=pt'), []);           // the PT language belongs to the in-person option
  assert.deepEqual(await ids('attend=in_person&language=pt'), [club, legacy].sort());
  assert.deepEqual(await ids('attend=online&maxCost=5'), [club, online].sort());

  // Viewer-zone basis: 19:30 Lisbon on 28 March is 01:30 on 29 March in Bangkok.
  const bkk = await call('GET', `/api/v1/events?q=${tag}&attend=online&basis=viewer&tz=Asia/Bangkok&fromDate=2027-03-29`, null);
  assert.equal(bkk.json().time_basis, 'viewer', bkk.body);
  assert.deepEqual(bkk.json().events.map((e: any) => e.id).sort(), [club, online].sort());
  const local = await call('GET', `/api/v1/events?q=${tag}&from=2027-03-29T00:00:00Z&to=2027-03-29T23:59:59Z`, null);
  assert.equal(local.json().time_basis, 'event_local');
  assert.deepEqual(local.json().events.map((e: any) => e.id), [online]);
  const night = await call('GET', `/api/v1/events?q=${tag}&basis=viewer&tz=Asia/Bangkok&fromDate=2027-03-29&startAfter=01:00&startBefore=02:00`, null);
  assert.deepEqual(night.json().events.map((e: any) => e.id), [club]);
  assert.equal((await call('GET', `/api/v1/events?q=${tag}&basis=viewer&tz=Mars/Base&fromDate=2027-03-29`, null)).json().time_basis, 'event_local');
  // Order: instant, then stable id.
  const all = (await call('GET', `/api/v1/events?q=${tag}`, null)).json().events.map((e: any) => e.id);
  assert.deepEqual(all, [legacy, club, online]);

  // Private choice: owner-only, no-store, revision-checked.
  assert.equal((await call('PUT', `/api/v1/me/event-options/${club}`, null, { mode: 'online' })).statusCode, 401);
  const c1 = await call('PUT', `/api/v1/me/event-options/${club}`, reader, { mode: 'online' });
  assert.equal(c1.statusCode, 200, c1.body); assert.equal(c1.headers['cache-control'], 'private, no-store');
  assert.equal(c1.json().choice.mode, 'online'); assert.deepEqual(c1.json().choice.changes, []);
  assert.equal((await call('PUT', `/api/v1/me/event-options/${club}`, reader, { mode: 'in_person' })).statusCode, 409);   // no revision → stale
  assert.equal((await call('PUT', `/api/v1/me/event-options/${club}`, reader, { mode: 'in_person', revision: 9 })).statusCode, 409);
  assert.equal((await call('GET', `/api/v1/me/event-options/${club}`, other)).json().choice, null);
  assert.equal((await call('PUT', `/api/v1/me/event-options/${legacy}`, reader, { mode: 'online' })).json().error, 'option_unavailable');
  assert.equal((await call('PUT', `/api/v1/me/event-options/${legacy}`, reader, { mode: 'in_person' })).statusCode, 200);
  // Nothing about the choice is visible publicly.
  const pub = (await call('GET', `/api/v1/events/${club}`, host)).body;
  assert.ok(!pub.includes(reader.id));

  // Host cancels the online option: the reader sees exactly what changed.
  await call('PUT', `/api/v1/organize/events/${club}/attendance-options`, host, { options: [
    { mode: 'in_person', registration: 'walk_in', priceStatus: 'free', language: 'pt' },
    { mode: 'online', registration: 'required', actionUrl: 'https://lisboa-pride-example.pt/book-club/register', cutoffAt: '2027-03-27T19:30:00+00:00', cutoffTz: 'Europe/Lisbon', status: 'cancelled', priceStatus: 'free', language: 'en' },
  ] });
  const after = (await call('GET', `/api/v1/me/event-options/${club}`, reader)).json().choice;
  assert.deepEqual(after.changes, [{ field: 'status', from: 'scheduled', to: 'cancelled' }]);
  assert.equal((await call('GET', `/api/v1/events/${club}`, null)).json().event.format, 'in_person');
  assert.deepEqual(await ids('attend=online'), [online]);
  assert.deepEqual(await ids('dates=first&attend=online'), [online]);
  assert.deepEqual(await ids('dates=first&attend=online&free=true'), []);
  assert.equal((await call('PUT', `/api/v1/me/event-options/${club}`, reader, { mode: 'online', revision: after.revision })).json().error, 'option_cancelled');

  // Export and deletion include the choice.
  const exp = (await call('GET', '/api/v1/me/export', reader)).json();
  assert.equal(exp.event_option_choices.length, 2);
  const del = await call('DELETE', `/api/v1/me/event-options/${club}?revision=${after.revision}`, reader);
  assert.equal(del.statusCode, 200); assert.equal(del.json().choice, null);
  assert.equal((await call('GET', `/api/v1/me/event-options/${club}`, reader)).json().choice, null);
});

test('online-only occurrence: no place, withheld from venue-assuming clients, online option kept', { skip }, async () => {
  const host = await mkUser();
  const geo = { 'x-op-geo': 'optional' };
  const body = { title: `Online circle ${tag} (QA synthetic)`, category: 'community', startsAt: '2027-04-02T19:00:00+01:00', timezone: 'Europe/Lisbon' };
  // Half a place or a venue without a city is refused (no placeholder geography).
  assert.equal((await call('POST', '/api/v1/organize/events', host, { ...body, city: 'Lisboa' })).statusCode, 400);
  assert.equal((await call('POST', '/api/v1/organize/events', host, { ...body, venueName: 'Somewhere' })).statusCode, 400);
  assert.equal((await call('POST', '/api/v1/organize/events', host, { ...body, outdoor: true })).statusCode, 400);
  const venue = { ...body, city: 'Lisboa', country: 'PT', venueName: 'Park', outdoor: true };
  const park = await call('POST', '/api/v1/organize/events', host, venue);
  assert.equal(park.statusCode, 200, park.body);
  const path = '/api/v1/organize/events/' + park.json().id;
  assert.equal((await call('GET', path, host)).json().event.outdoor, true);
  assert.equal((await call('PUT', path, host, { ...venue, outdoor: false })).statusCode, 200);
  assert.equal((await call('GET', path, host)).json().event.outdoor, false);
  const created = await call('POST', '/api/v1/organize/events', host, body);
  assert.equal(created.statusCode, 200, created.body);
  const id = created.json().id;
  const row = (await pool.query('SELECT city, country, venue_name FROM events WHERE id = $1', [id])).rows[0];
  assert.deepEqual(row, { city: null, country: null, venue_name: null });
  // The online option exists from creation; an in-person option or removing the online one is refused.
  assert.deepEqual((await pool.query('SELECT mode, registration FROM event_attendance_options WHERE event_id = $1', [id])).rows, [{ mode: 'online', registration: 'unknown' }]);
  assert.equal((await call('PUT', `/api/v1/organize/events/${id}/attendance-options`, host, { options: [{ mode: 'in_person', registration: 'walk_in' }] })).json().error, 'needs_place');
  assert.equal((await call('PUT', `/api/v1/organize/events/${id}/attendance-options`, host, { options: [] })).json().error, 'online_only_needs_option');
  assert.equal((await call('PUT', `/api/v1/organize/events/${id}/attendance-options`, host,
    { options: [{ mode: 'online', registration: 'required', actionUrl: 'https://circle.example.org/register', priceStatus: 'free' }] })).statusCode, 200);
  await pool.query(`UPDATE events SET status = 'published' WHERE id = $1`, [id]);
  // Old clients (no x-op-geo) never receive the row; new clients do, with format online.
  const ids = (r: any) => r.json().events.map((e: any) => e.id);
  assert.ok(!ids(await app.inject({ method: 'GET', url: `/api/v1/events?q=${tag}` })).includes(id));
  assert.equal((await app.inject({ method: 'GET', url: `/api/v1/events/${id}` })).statusCode, 404);
  const listed = (await app.inject({ method: 'GET', url: `/api/v1/events?q=${tag}&attend=online`, headers: geo })).json().events.find((e: any) => e.id === id);
  assert.equal(listed?.format, 'online'); assert.equal(listed?.city, null); assert.equal(listed?.lat, null);
  assert.equal((await app.inject({ method: 'GET', url: `/api/v1/events/${id}`, headers: geo })).json().event.format, 'online');
  // Calendar export works without a place and never carries a conference field.
  const ics = (await app.inject({ method: 'GET', url: `/api/v1/events/${id}/calendar.ics` })).body;
  assert.match(ics, /LOCATION:Online/); assert.doesNotMatch(ics, /CONFERENCE|X-GOOGLE-CONFERENCE/);
  // Switching back to a physical place re-requires city and country; becoming online-only again clears city_id.
  assert.equal((await call('PUT', `/api/v1/organize/events/${id}`, host, { ...body, city: 'Lisboa', country: 'PT', venueName: 'Sala' })).statusCode, 200);
  await pool.query(`UPDATE events SET city_id = (SELECT id FROM cities LIMIT 1) WHERE id = $1`, [id]);
  assert.equal((await call('PUT', `/api/v1/organize/events/${id}`, host, body)).statusCode, 200);
  assert.deepEqual((await pool.query('SELECT city, city_id FROM events WHERE id = $1', [id])).rows[0], { city: null, city_id: null });
});

test('attendHints: mode, evening hour and time basis are read deterministically', async () => {
  const { attendHints } = await import('../src/ai/agents.ts');
  assert.deepEqual(attendHints('Find a free online book club after seven my time'), { attend: 'online', startAfter: '19:00', viewerBasis: true });
  assert.deepEqual(attendHints('clube de leitura online depois das 20h30'), { attend: 'online', startAfter: '20:30', viewerBasis: false });
  assert.deepEqual(attendHints('evento híbrido después de las 9 am'), { attend: 'hybrid', startAfter: '09:00', viewerBasis: false });
  assert.deepEqual(attendHints('drag brunch in Lisboa'), { attend: null, startAfter: null, viewerBasis: false });
  assert.equal(attendHints('after 25').startAfter, null);
});

test('Concierge: "free online book club after seven my time" from Bangkok, honest relaxation, zone never echoed', { skip }, async () => {
  const host = await mkUser();
  const id = (await call('POST', '/api/v1/organize/events', host, { title: `Online book club ${tag} (QA synthetic)`, category: 'community',
    startsAt: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 5, 14)).toISOString(), timezone: 'Europe/Lisbon' })).json().id; // 21:00 in Bangkok, 14:00–15:00 in Lisbon
  await call('PUT', `/api/v1/organize/events/${id}/attendance-options`, host, { options: [{ mode: 'online', registration: 'required', actionUrl: 'https://club.example.org/join-list', priceStatus: 'free' }] });
  await pool.query(`UPDATE events SET status = 'published', price_status = 'free' WHERE id = $1`, [id]);
  const ask = (message: string, tz?: string) => app.inject({ method: 'POST', url: '/api/v1/concierge', headers: { 'x-forwarded-for': `10.9.${randomBytes(1)[0]}.${randomBytes(1)[0]}` },
    payload: { message, locale: 'en', ...(tz ? { tz } : {}) } });
  const r = (await ask(`Find a free online book club ${tag} after seven my time`, 'Asia/Bangkok')).json();
  assert.equal(r.resolved.time_basis, 'viewer'); assert.equal(r.resolved.attend, 'online'); assert.equal(r.resolved.start_after, '19:00');
  assert.ok(r.events.some((e: any) => e.id === id), JSON.stringify(r.events.map((e: any) => e.title)));
  assert.match(r.reply, /starting after 19:00 your time/);
  assert.ok(!JSON.stringify(r).includes('Asia/Bangkok'));
  assert.ok(!r.missing.includes('city'));
  // In Lisbon the same session starts at 15:00, so "after seven" finds nothing; one relaxation is previewed.
  const l = (await ask(`Find a free online book club ${tag} after seven my time`, 'Europe/Lisbon')).json();
  assert.ok(!l.events.some((e: any) => e.id === id));
  assert.equal(l.relaxation?.kind, 'any_time'); assert.ok(l.relaxation.count >= 1);
  // "My time" without a zone asks for it instead of guessing.
  assert.ok((await ask(`online book club ${tag} after seven my time`)).json().missing.includes('timezone'));
});

test('Concierge: two listed cities are both searched, and an empty answer names the wish in the way', { skip }, async () => {
  const host = await mkUser(); const soon = new Date(Date.now() + 3 * 86400_000).toISOString();
  const a = await mkEvent(host.id, `Alfama walk ${tag} (QA synthetic)`, soon, 'Sala QA'); const b = await mkEvent(host.id, `Ribeira walk ${tag} (QA synthetic)`, soon, 'Sala QA');
  const letters = tag.replace(/\d/g, (d) => "ghijklmnop"[+d]); const [one, two] = [`Alfa${letters}`, `Beta${letters}`];
  await pool.query(`UPDATE events SET city = $2, alcohol_free = true WHERE id = $1`, [a, one]);
  await pool.query(`UPDATE events SET city = $2, alcohol_free = true WHERE id = $1`, [b, two]);
  const ask = async (message: string) => (await app.inject({ method: 'POST', url: '/api/v1/concierge', headers: { 'x-forwarded-for': `10.8.${randomBytes(1)[0]}.${randomBytes(1)[0]}` },
    payload: { message, locale: 'en' } })).json();
  const both = await ask(`sober events ${one} or ${two}`);
  assert.deepEqual(both.events.map((e: any) => e.id).sort(), [a, b].sort());
  assert.match(both.reply, new RegExp(`Cities · ${one}, ${two}`));
  const none = await ask(`accessible sober events in ${one}`);
  assert.equal(none.events.length, 0);
  assert.deepEqual(none.relaxation, { kind: 'any_access', count: 1 });
  assert.match(none.reply, /Without confirmed accessibility: 1\./);
});

test('withdrawal history: withdrawn ≠ never supplied, member sees "withdrawn", re-added option continues its revision', { skip }, async () => {
  const host = await mkUser(); const reader = await mkUser();
  const ev = await mkEvent(host.id, `Hybrid talk ${tag} (QA synthetic)`, new Date(Date.now() + 6 * 86400_000).toISOString(), 'Sala QA');
  const both = [
    { mode: 'in_person', registration: 'walk_in', priceStatus: 'free' },
    { mode: 'online', registration: 'required', actionUrl: 'https://lisboa-pride-example.pt/talk/register', priceStatus: 'free' },
  ];
  assert.equal((await call('PUT', `/api/v1/organize/events/${ev}/attendance-options`, host, { options: both })).statusCode, 200);
  assert.deepEqual((await call('GET', `/api/v1/events/${ev}`, null)).json().event.withdrawn_options, [], 'never withdrawn → empty');
  assert.equal((await call('PUT', `/api/v1/me/event-options/${ev}`, reader, { mode: 'online' })).statusCode, 200);
  // Bump the online revision once so the history keeps a revision > 1.
  await call('PUT', `/api/v1/organize/events/${ev}/attendance-options`, host, { options: [both[0], { ...both[1], registration: 'optional' }] });

  // Host withdraws the online option.
  assert.equal((await call('PUT', `/api/v1/organize/events/${ev}/attendance-options`, host, { options: [both[0]] })).statusCode, 200);
  const d = (await call('GET', `/api/v1/events/${ev}`, null)).json().event;
  assert.equal(d.format, 'in_person');
  assert.deepEqual(d.withdrawn_options.map((w: any) => w.mode), ['online']);
  const hist = (await pool.query('SELECT mode, prior, prior_revision, source FROM event_option_withdrawals WHERE event_id = $1', [ev])).rows;
  assert.equal(hist.length, 1); assert.equal(hist[0].prior_revision, 2); assert.equal(hist[0].source, 'organizer');
  assert.equal(hist[0].prior.registration, 'optional'); assert.ok(!('access_note' in hist[0].prior) && !JSON.stringify(hist[0]).includes(reader.id), 'public facts only, no member data');
  const ch = (await call('GET', `/api/v1/me/event-options/${ev}`, reader)).json().choice;
  assert.equal(ch.withdrawn, true); assert.deepEqual(ch.changes, [{ field: 'status', from: 'scheduled', to: 'withdrawn' }]);
  assert.equal((await call('PUT', `/api/v1/me/event-options/${ev}`, reader, { mode: 'online', revision: ch.revision })).json().error, 'option_unavailable');

  // Re-added: no longer listed as withdrawn, and its revision continues (3), so the member's stale view is detected.
  const re = (await call('PUT', `/api/v1/organize/events/${ev}/attendance-options`, host, { options: both })).json().options;
  assert.equal(re.find((o: any) => o.mode === 'online').revision, 3);
  assert.deepEqual((await call('GET', `/api/v1/events/${ev}`, null)).json().event.withdrawn_options, []);
  const ch2 = (await call('GET', `/api/v1/me/event-options/${ev}`, reader)).json().choice;
  assert.equal(ch2.withdrawn, false); assert.deepEqual(ch2.changes, [], 'same facts as last seen');
});

test('"Also look online": explicit widening of a city search, remote results labelled, default search unchanged', { skip }, async () => {
  const host = await mkUser();
  const when = new Date(Date.now() + 7 * 86400_000).toISOString();
  const local = await mkEvent(host.id, `Widen local ${tag} (QA synthetic)`, when, 'Sala Lisboa');
  const porto = await mkEvent(host.id, `Widen porto hybrid ${tag} (QA synthetic)`, when, 'Sala Porto');
  const portoOnly = await mkEvent(host.id, `Widen porto venue ${tag} (QA synthetic)`, when, 'Sala Porto 2');
  await pool.query(`UPDATE events SET city = 'Porto' WHERE id = ANY($1)`, [[porto, portoOnly]]);
  await call('PUT', `/api/v1/organize/events/${porto}/attendance-options`, host, { options: [{ mode: 'in_person', registration: 'walk_in' }, { mode: 'online', registration: 'optional' }] });
  const base = (await call('GET', `/api/v1/events?q=Widen&city=Lisboa`, null)).json().events.filter((e: any) => e.title.includes(tag));
  assert.deepEqual(base.map((e: any) => e.id), [local], 'no widening by default');
  assert.ok(base.every((e: any) => !('remote' in e)));
  const wide = (await call('GET', `/api/v1/events?q=Widen&city=Lisboa&alsoOnline=true`, null)).json().events.filter((e: any) => e.title.includes(tag));
  assert.deepEqual(wide.map((e: any) => [e.id, e.remote]).sort(), [[local, false], [porto, true]].sort(), 'in-person-only Porto event never added');
});

test('two members on one plan choose different options; neither can read the other\'s choice; concurrent writes yield one', { skip }, async () => {
  const host = await mkUser(); const a = await mkUser(); const b = await mkUser();
  const ev = await mkEvent(host.id, `Plan pair ${tag} (QA synthetic)`, new Date(Date.now() + 8 * 86400_000).toISOString(), 'Sala Par');
  await call('PUT', `/api/v1/organize/events/${ev}/attendance-options`, host, { options: [{ mode: 'in_person', registration: 'walk_in' }, { mode: 'online', registration: 'optional' }] });
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Pair plan (QA synthetic)') RETURNING id`, [a.id])).rows[0].id as string;
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, b.id]);
  await pool.query(`INSERT INTO plan_items(plan_id, kind, ref_id, added_by) VALUES ($1,'event',$2,$3)`, [plan, ev, a.id]);

  // Concurrent first writes by the same member: exactly one wins, the other is told it is stale.
  const race = await Promise.all([call('PUT', `/api/v1/me/event-options/${ev}`, a, { mode: 'in_person' }), call('PUT', `/api/v1/me/event-options/${ev}`, a, { mode: 'online' })]);
  assert.deepEqual(race.map((r) => r.statusCode).sort(), [200, 409]);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM event_option_choices WHERE user_id = $1 AND event_id = $2', [a.id, ev])).rows[0].n, 1);
  const aMode = (await call('GET', `/api/v1/me/event-options/${ev}`, a)).json().choice.mode;
  const bMode = aMode === 'online' ? 'in_person' : 'online';
  assert.equal((await call('PUT', `/api/v1/me/event-options/${ev}`, b, { mode: bMode })).statusCode, 200);
  assert.equal((await call('GET', `/api/v1/me/event-options/${ev}`, b)).json().choice.mode, bMode, 'different options on one plan');

  // Nothing shared exposes either choice: plan view, calendar export, public detail, the other member's data export.
  for (const [viewer, url] of [[a, `/api/v1/plans/${plan}`], [b, `/api/v1/plans/${plan}`], [b, `/api/v1/plans/${plan}/calendar.ics`], [null, `/api/v1/events/${ev}`], [b, `/api/v1/me/export`]] as const) {
    const body = (await call('GET', url, viewer)).body;
    assert.ok(!/event_option_choices|"choice"/.test(body) || url.endsWith('/me/export'), url);
    if (url.endsWith('/me/export')) {
      const mine = JSON.parse(body).event_option_choices ?? JSON.parse(body).data?.event_option_choices;
      assert.ok(Array.isArray(mine)); assert.ok(mine.every((c: any) => c.mode === bMode), 'export holds only the requester\'s own choice');
    }
  }
  await pool.query('DELETE FROM plans WHERE id = $1', [plan]);
});

test('per-date options: a single date overrides; scope "future" applies to later editable dates, skips misfits and others\' dates', { skip }, async () => {
  const host = await mkUser(); const other = await mkUser();
  const series = (await pool.query(`INSERT INTO event_series(title) VALUES ('Weekly circle (QA synthetic)') RETURNING id`)).rows[0].id as string;
  const d = (n: number) => new Date(Date.now() + n * 86400_000).toISOString();
  const [s1, s2, s3, s4, s5] = [await mkEvent(host.id, `Circle 1 ${tag}`, d(3), 'Sala C'), await mkEvent(host.id, `Circle 2 ${tag}`, d(10), 'Sala C'),
    await mkEvent(host.id, `Circle 3 ${tag}`, d(17), null), await mkEvent(other.id, `Circle 4 ${tag}`, d(24), 'Sala C'), await mkEvent(host.id, `Circle 0 ${tag}`, d(1), 'Sala C')];
  await pool.query(`UPDATE events SET series_id = $1 WHERE id = ANY($2)`, [series, [s1, s2, s3, s4, s5]]);
  await pool.query(`UPDATE events SET city = NULL, country = NULL WHERE id = $1`, [s3]);   // online-only date
  await call('PUT', `/api/v1/organize/events/${s3}/attendance-options`, host, { options: [{ mode: 'online', registration: 'optional' }] });
  const hybrid = [{ mode: 'in_person', registration: 'walk_in' }, { mode: 'online', registration: 'required', actionUrl: 'https://lisboa-pride-example.pt/circle' }];
  const r = await call('PUT', `/api/v1/organize/events/${s1}/attendance-options`, host, { options: hybrid, scope: 'future' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().applied, 2); assert.deepEqual(r.json().skipped.sort(), [s3, s4].sort(), 'online-only date and another host\'s date untouched');
  const modes = async (id: string) => (await pool.query('SELECT mode FROM event_attendance_options WHERE event_id = $1 ORDER BY mode', [id])).rows.map((x: any) => x.mode);
  assert.deepEqual(await modes(s2), ['in_person', 'online']);
  assert.deepEqual(await modes(s3), ['online']); assert.deepEqual(await modes(s4), []); assert.deepEqual(await modes(s5), [], 'earlier dates unchanged');
  // Per-date override: date 2 drops online; date 1 keeps both.
  await call('PUT', `/api/v1/organize/events/${s2}/attendance-options`, host, { options: [hybrid[0]] });
  assert.deepEqual(await modes(s2), ['in_person']); assert.deepEqual(await modes(s1), ['in_person', 'online']);
  assert.deepEqual((await call('GET', `/api/v1/events/${s2}`, null)).json().event.withdrawn_options.map((w: any) => w.mode), ['online']);
  await pool.query('DELETE FROM event_series WHERE id = $1', [series]);
});

test('city list never contains an online-only (no-city) row — older clients and Discover read city names', { skip }, async () => {
  const host = await mkUser();
  const ev = await mkEvent(host.id, `No-city ${tag} (QA synthetic)`, new Date(Date.now() + 4 * 86400_000).toISOString(), null);
  await pool.query(`UPDATE events SET city = NULL, country = NULL WHERE id = $1`, [ev]);
  const r = await call('GET', '/api/v1/cities', null);
  assert.equal(r.statusCode, 200);
  assert.ok(r.json().cities.every((c: any) => typeof c.city === 'string' && c.city.length > 0));
});

test('migrations 0025–0028 replay twice without changing data; private event blocks the choice; account deletion removes it', { skip }, async () => {
  const { readFileSync } = await import('node:fs');
  const host = await mkUser(); const reader = await mkUser();
  const ev = await mkEvent(host.id, `Replay ${tag} (QA synthetic)`, new Date(Date.now() + 9 * 86400_000).toISOString(), 'Sala Replay');
  await call('PUT', `/api/v1/organize/events/${ev}/attendance-options`, host, { options: [{ mode: 'in_person', registration: 'walk_in' }, { mode: 'online', registration: 'optional' }] });
  assert.equal((await call('PUT', `/api/v1/me/event-options/${ev}`, reader, { mode: 'online' })).statusCode, 200);
  const snap = async () => (await pool.query(`SELECT (SELECT json_agg(o ORDER BY mode) FROM (SELECT mode, registration, revision, source FROM event_attendance_options WHERE event_id = $1) o) AS opts,
    (SELECT json_agg(c) FROM (SELECT mode, revision, seen FROM event_option_choices WHERE event_id = $1) c) AS choices`, [ev])).rows[0];
  const before = await snap();
  // Replay the additive migrations twice, as a re-run deploy or a restored snapshot would.
  for (let i = 0; i < 2; i++) for (const f of ['0025_attendance_options.sql', '0026_online_only_geography.sql', '0027_eventbrite_imports.sql', '0028_option_withdrawals.sql']) {
    await pool.query(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'));
  }
  // 0027 sets the import-kind list of its time; re-apply the latest definition so later test files see the current schema.
  await pool.query(readFileSync(new URL('../migrations/0033_google_calendar_imports.sql', import.meta.url), 'utf8'));
  assert.deepEqual(await snap(), before, 'replay is idempotent');

  // A host makes the event private: nobody can choose for it any more and the public detail is gone.
  await pool.query(`UPDATE events SET visibility = 'private' WHERE id = $1`, [ev]);
  assert.equal((await call('PUT', `/api/v1/me/event-options/${ev}`, reader, { mode: 'in_person', revision: 1 })).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/events/${ev}`, null)).statusCode, 404);
  await pool.query(`UPDATE events SET visibility = 'public' WHERE id = $1`, [ev]);

  // Account deletion removes the member's private choice.
  const del = await call('POST', '/api/v1/me/delete', reader, { confirm: 'DELETE' });
  assert.equal(del.statusCode, 200, del.body);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM event_option_choices WHERE user_id = $1', [reader.id])).rows[0].n, 0);
});

test('remote expansion and recovery use the online price, currency and access facts together', { skip }, async () => {
  const host = await mkUser();
  const title = 'RemoteScope' + tag;
  const id = await mkEvent(host.id, title, new Date(Date.now() + 86400_000).toISOString(), 'Sala', 'free');
  const search = async (extra: string, recovery = false) => {
    const r = await call('GET', '/api/v1/events' + (recovery ? '/recovery' : '') + '?city=Porto&q=' + title + '&' + extra, null);
    assert.equal(r.statusCode, 200, r.body);
    return recovery ? r.json().options.filter((o: any) => o.kind === 'online') : r.json().events;
  };
  const change = async (currency: string, accessibility: string[] = []) => {
    const r = await call('PUT', '/api/v1/organize/events/' + id + '/attendance-options', host, { options: [
      { mode: 'in_person', priceStatus: 'free', accessibility: ['step_free'], language: 'pt' },
      { mode: 'online', priceStatus: 'paid', costMin: 5, currency, accessibility, language: 'es' },
    ] });
    assert.equal(r.statusCode, 200, r.body);
  };
  await change('USD');
  for (const criteria of ['free=true', 'maxCost=7', 'language=pt', 'accessible=true', 'attend=in_person&free=true']) {
    assert.deepEqual(await search('alsoOnline=true&' + criteria), []);
    assert.deepEqual(await search(criteria, true), []);
  }
  await change('EUR', ['captions']);
  const [event] = await search('alsoOnline=true&maxCost=5&language=es&accessible=true');
  assert.equal(event.matched_mode, 'online');
  assert.equal(event.price_status, 'paid');
  assert.equal(event.is_free, false);
  assert.equal(event.cost_min, 5);
  assert.deepEqual(event.accessibility, ['captions']);
  assert.equal((await search('maxCost=5&language=es&accessible=true', true))[0].count, 1);
  await pool.query('UPDATE events SET stale_hidden_at=now() WHERE id=$1', [id]);
  assert.deepEqual(await search('alsoOnline=true'), []);
  assert.deepEqual(await search('maxCost=5', true), []);
});

test('a euro ceiling excludes a stated price in another currency, even on a legacy event', { skip }, async () => {
  const host = await mkUser();
  const title = 'Currency' + tag;
  const id = await mkEvent(host.id, title, new Date(Date.now() + 86400_000).toISOString(), 'Sala', 'paid');
  await pool.query("UPDATE events SET cost_min=1, currency='USD' WHERE id=$1", [id]);
  for (const mode of ['', '&attend=in_person']) {
    const r = await call('GET', '/api/v1/events?q=' + title + '&maxCost=10' + mode, null);
    assert.deepEqual(r.json().events, []);
  }
});

test('RSVP replies include the counts after joining, repeating, promotion and cancellation', { skip }, async () => {
  const owner = await mkUser(), first = await mkUser(), second = await mkUser();
  const id = await mkEvent(owner.id, 'Capacity', new Date(Date.now() + 86400000).toISOString(), null);
  await pool.query('UPDATE events SET capacity = 1 WHERE id = $1', [id]);
  async function change(user: typeof first, status: string) {
    const r = await call('POST', `/api/v1/events/${id}/rsvp`, user, { status });
    assert.equal(r.statusCode, 200);
    return r.json();
  }
  assert.deepEqual(await change(first, 'going'), { status: 'going', going_count: 1, waitlist: 0 });
  assert.deepEqual(await change(first, 'going'), { status: 'going', going_count: 1, waitlist: 0 });
  assert.deepEqual(await change(second, 'going'), { status: 'waitlist', going_count: 1, waitlist: 1 });
  assert.deepEqual(await change(first, 'cancelled'), { status: 'cancelled', going_count: 1, waitlist: 0 });
  assert.deepEqual(await change(second, 'cancelled'), { status: 'cancelled', going_count: 0, waitlist: 0 });
});
