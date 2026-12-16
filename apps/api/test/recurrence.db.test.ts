import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-09-02 batch A: recurring calendar identity (§2 P0), explicit price status (§2 P1), private series follows (§3).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { parseIcs, parsePrice, stripTracking, planRows } = await import('../src/lib/sourceImport.ts');
const { wallToUtc } = await import('../src/lib/icsRecurrence.ts');

const NOW = new Date('2027-03-01T12:00:00Z'); // fixed before 21 March 2027
const cal = (...events: string[][]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const MASTER = ['UID:bookclub', 'DTSTAMP:20270201T000000Z', 'DTSTART;TZID=Europe/Lisbon:20270321T190000', 'DTEND;TZID=Europe/Lisbon:20270321T210000',
  'RRULE:FREQ=WEEKLY;COUNT=4', 'EXDATE;TZID=Europe/Lisbon:20270404T190000', 'SUMMARY:Reading group', 'LOCATION:Biblioteca Exemplo',
  'ATTENDEE;CN=Someone:mailto:someone@example.org', 'ORGANIZER:mailto:host@example.org', 'X-GOOGLE-CONFERENCE:https://meet.example/abc'];
const MOVED = ['UID:bookclub', 'SEQUENCE:1', 'RECURRENCE-ID;TZID=Europe/Lisbon:20270328T190000', 'DTSTART;TZID=Europe/Lisbon:20270329T193000',
  'DTEND;TZID=Europe/Lisbon:20270329T213000', 'SUMMARY:Reading group'];
const CANCEL_MOVED = ['UID:bookclub', 'SEQUENCE:2', 'RECURRENCE-ID;TZID=Europe/Lisbon:20270328T190000', 'STATUS:CANCELLED']; // sparse cancellation
const ics = (...e: string[][]) => parseIcs(cal(...e), 'Europe/Lisbon', 'community', { now: NOW });
const shape = (rows: any[]) => rows.map((r) => [r.sourceRecordId, r.startsAt, !!r.moved, r.cancelled]);

test('Lisbon fixture: three distinct slots keyed by their original instant; excluded date absent', () => {
  const rows = ics(MASTER, MOVED);
  assert.deepEqual(shape(rows), [
    ['bookclub#20270321T190000Z', '2027-03-21T19:00:00.000Z', false, false],
    ['bookclub#20270328T180000Z', '2027-03-29T18:30:00.000Z', true, false],
    ['bookclub#20270411T180000Z', '2027-04-11T18:00:00.000Z', false, false],
  ]);
  assert.ok(rows.every((r) => r.seriesKey === 'bookclub' && !r.issues));
  assert.equal(rows[1].originalStart, '2027-03-28T18:00:00.000Z');
  // Component order, duplicate delivery and an older revision delivered alongside a newer one give the same schedule.
  assert.deepEqual(shape(ics(MOVED, MASTER)), shape(rows));
  assert.deepEqual(shape(ics(MASTER, MOVED, MASTER, MOVED)), shape(rows));
  const cancelled = shape(ics(MASTER, CANCEL_MOVED, MOVED));
  assert.deepEqual(cancelled, shape(ics(MOVED, MASTER, CANCEL_MOVED)));
  assert.deepEqual(cancelled[1], ['bookclub#20270328T180000Z', '2027-03-28T18:00:00.000Z', false, true]);
  assert.equal(ics(MASTER, CANCEL_MOVED)[1].title, 'Reading group'); // sparse override inherits the master
});

test('private data never leaves the parser; private and confidential calendars are withheld', () => {
  const blob = JSON.stringify(ics(MASTER, MOVED, ['UID:x', 'DTSTART:20270322T100000Z', 'SUMMARY:With alarm', 'BEGIN:VALARM', 'DESCRIPTION:secret alarm text', 'END:VALARM']));
  for (const bad of ['someone@example.org', 'host@example.org', 'meet.example', 'secret alarm text']) assert.ok(!blob.includes(bad), bad);
  for (const cls of ['PRIVATE', 'CONFIDENTIAL']) {
    const rows = ics([...MASTER, `CLASS:${cls}`]);
    assert.equal(rows.length, 1); assert.deepEqual(rows[0].issues, ['private_source']);
    assert.equal(rows[0].title, ''); assert.equal(rows[0].venue, null);
  }
  assert.equal(stripTracking('https://ex.org/e?id=4&utm_source=x&token=abc#frag'), 'https://ex.org/e?id=4');
  assert.equal(stripTracking('javascript:alert(1)'), null);
});

test('rules: monthly ordinals, month end, leap day, DST, all-day, old master, unsupported and overflow', () => {
  const at = (rows: any[]) => rows.map((r) => r.startsAt);
  const n = (start: string, rule: string, extra: string[] = []) => parseIcs(cal(['UID:r', `DTSTART;TZID=Europe/Lisbon:${start}`, 'SUMMARY:Test rule', `RRULE:${rule}`, ...extra]),
    'Europe/Lisbon', 'community', { now: new Date('2027-12-01T00:00:00Z'), horizonDays: 120 });
  // Second Thursday and last Friday of each month.
  assert.deepEqual(at(n('20271209T190000', 'FREQ=MONTHLY;BYDAY=2TH;COUNT=3')), ['2027-12-09T19:00:00.000Z', '2028-01-13T19:00:00.000Z', '2028-02-10T19:00:00.000Z']);
  assert.deepEqual(at(n('20271231T190000', 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=3')), ['2027-12-31T19:00:00.000Z', '2028-01-28T19:00:00.000Z', '2028-02-25T19:00:00.000Z']);
  // The 31st skips short months; the 29th hits the 2028 leap day.
  assert.deepEqual(at(n('20271231T120000', 'FREQ=MONTHLY;BYMONTHDAY=31;COUNT=2')), ['2027-12-31T12:00:00.000Z', '2028-01-31T12:00:00.000Z']);
  assert.ok(at(n('20271229T120000', 'FREQ=MONTHLY;COUNT=3')).includes('2028-02-29T12:00:00.000Z'));
  // Lisbon spring and fall: wall time preserved across both changes (interval 2 weeks).
  const spring = parseIcs(cal(['UID:s', 'DTSTART;TZID=Europe/Lisbon:20270321T190000', 'SUMMARY:Spring', 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=2']), 'Europe/Lisbon', 'community', { now: NOW });
  assert.deepEqual(at(spring), ['2027-03-21T19:00:00.000Z', '2027-04-04T18:00:00.000Z']);
  const fall = parseIcs(cal(['UID:f', 'DTSTART;TZID=Europe/Lisbon:20271024T190000', 'SUMMARY:Fall', 'RRULE:FREQ=WEEKLY;COUNT=2']), 'Europe/Lisbon', 'community', { now: new Date('2027-10-01T00:00:00Z') });
  assert.deepEqual(at(fall), ['2027-10-24T18:00:00.000Z', '2027-10-31T19:00:00.000Z']);
  // Nonexistent 01:30 on the spring-forward night resolves forward; the ambiguous fall-back 01:30 resolves to the first.
  assert.equal(new Date(wallToUtc({ y: 2027, mo: 3, d: 28, h: 1, mi: 30, s: 0 }, 'Europe/Lisbon')).toISOString(), '2027-03-28T01:30:00.000Z');
  assert.equal(new Date(wallToUtc({ y: 2027, mo: 10, d: 31, h: 1, mi: 30, s: 0 }, 'Europe/Lisbon')).toISOString(), '2027-10-31T00:30:00.000Z');
  // All-day series are flagged; an old master (2019) still yields its future dates; RDATE adds a slot.
  const allDay = parseIcs(cal(['UID:ad', 'DTSTART;VALUE=DATE:20270322', 'SUMMARY:Fair', 'RRULE:FREQ=DAILY;COUNT=2']), 'Europe/Lisbon', 'community', { now: NOW });
  assert.ok(allDay.every((r) => r.allDay)); assert.equal(allDay[0].sourceRecordId, 'ad#20270322');
  const old = parseIcs(cal(['UID:o', 'DTSTART;TZID=Europe/Lisbon:20190104T190000', 'SUMMARY:Old weekly', 'RRULE:FREQ=WEEKLY', 'RDATE;TZID=Europe/Lisbon:20270305T120000']),
    'Europe/Lisbon', 'community', { now: NOW, horizonDays: 14 });
  assert.deepEqual(at(old), ['2027-03-05T12:00:00.000Z', '2027-03-05T19:00:00.000Z', '2027-03-12T19:00:00.000Z']);
  // Unsupported constructs and runaway rules go to review instead of being guessed.
  assert.deepEqual(n('20271209T190000', 'FREQ=YEARLY')[0].issues, ['unsupported_rule_freq_yearly']);
  assert.deepEqual(n('20271209T190000', 'FREQ=WEEKLY;BYSETPOS=1')[0].issues, ['unsupported_rule_bysetpos']);
  assert.deepEqual(parseIcs(cal(['UID:z', 'DTSTART;TZID=Europe/Lisbon:19000101T000000', 'SUMMARY:Runaway', 'RRULE:FREQ=DAILY']), 'Europe/Lisbon', 'community', { now: NOW })[0].issues, ['excessive_expansion']);
  assert.ok(parseIcs(cal(['UID:t', 'DTSTART;TZID=Mars/Olympus:20270321T190000', 'SUMMARY:Unknown zone', 'RRULE:FREQ=WEEKLY;COUNT=2']), 'Europe/Lisbon', 'community', { now: NOW })[0].issues?.includes('uncertain_zone'));
  // An override for an excluded date is contradictory; an override with no master and no DTSTART keeps its slot.
  assert.ok(ics([...MASTER], ['UID:bookclub', 'RECURRENCE-ID;TZID=Europe/Lisbon:20270404T190000', 'DTSTART;TZID=Europe/Lisbon:20270405T190000', 'SUMMARY:Reading group'])
    .some((r) => r.issues?.includes('contradictory_exception')));
  const lone = ics(['UID:lone', 'RECURRENCE-ID:20270320T180000Z', 'SUMMARY:Lone exception']);
  assert.deepEqual(shape(lone), [['lone#20270320T180000Z', '2027-03-20T18:00:00.000Z', false, false]]);
  // Bounded input: deep nesting is a clear partial-input error.
  const deep = 'BEGIN:VCALENDAR\r\n' + 'BEGIN:X\r\n'.repeat(20) + 'END:VCALENDAR';
  assert.deepEqual(parseIcs(deep, 'Europe/Lisbon', 'community', { now: NOW })[0].issues, ['partial_input_nesting']);
});

test('price parsing: only affirmative evidence is free; malformed, negative, ambiguous and mixed are unknown', () => {
  const m = (v: string) => { const p = parsePrice(v); return [p.status, p.amount, p.currency, p.warning ?? null]; };
  assert.deepEqual(m(''), ['unknown', null, null, null]);
  assert.deepEqual(m('grátis'), ['free', 0, null, null]);
  assert.deepEqual(m('0,00 €'), ['free', 0, 'EUR', null]);
  assert.deepEqual(m('12,50 €'), ['paid', 12.5, 'EUR', null]);
  assert.deepEqual(m('5–10 €'), ['paid', 5, 'EUR', null]);
  assert.deepEqual(m('1.234,50 €'), ['paid', 1234.5, 'EUR', null]);
  assert.deepEqual(m('-5'), ['unknown', null, null, 'price_negative']);
  assert.deepEqual(m('1.234'), ['unknown', null, null, 'price_ambiguous']);
  assert.deepEqual(m('5 € or $6'), ['unknown', null, null, 'price_mixed_currency']);
  assert.deepEqual(m('donation'), ['unknown', null, null, 'price_malformed']);
});

/* ---------------- database + HTTP ---------------- */
let app: any; let pool: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; let cityId = '';
const slug = `rectest-${stamp}`;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Recurrence test','real',$2) RETURNING id`,
    [`rec-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
// Real upcoming dates for the DB journey (the fixture's structure, shifted into the 90-day import window).
const day = (n: number) => { const d = new Date(Date.now() + n * 86400_000); return { ics: d.toISOString().slice(0, 10).replace(/-/g, ''), y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const D0 = day(20), D1 = day(27), D1b = day(28), D2 = day(34);
const utcOf = (x: ReturnType<typeof day>, h: number, mi = 0) => new Date(wallToUtc({ y: x.y, mo: x.mo, d: x.d, h, mi, s: 0 }, 'Europe/Lisbon')).toISOString();
const slotId = (x: ReturnType<typeof day>) => 'club#' + utcOf(x, 19).replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const live = (...extra: string[][]) => cal(
  ['UID:club', 'DTSTART;TZID=Europe/Lisbon:' + D0.ics + 'T190000', 'DTEND;TZID=Europe/Lisbon:' + D0.ics + 'T210000', 'RRULE:FREQ=WEEKLY;COUNT=4',
    'EXDATE;TZID=Europe/Lisbon:' + D2.ics + 'T190000', 'SUMMARY:Reading group', 'ATTENDEE:mailto:someone@example.org'], ...extra);
const LIVE_MOVE = ['UID:club', 'SEQUENCE:1', 'RECURRENCE-ID;TZID=Europe/Lisbon:' + D1.ics + 'T190000', 'DTSTART;TZID=Europe/Lisbon:' + D1b.ics + 'T193000', 'SUMMARY:Reading group'];
const LIVE_CANCEL = ['UID:club', 'SEQUENCE:2', 'RECURRENCE-ID;TZID=Europe/Lisbon:' + D1.ics + 'T190000', 'STATUS:CANCELLED'];
const Y = D0.y;

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  cityId = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`, [slug, `Recurville ${stamp}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM event_series WHERE graph_source_id IN (SELECT id FROM graph_sources WHERE city_id = $1)', [cityId]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

// Each source gets its own programme title so cross-source duplicate detection does not merge test series.
const TITLES = ['Reading group', 'Poetry circle', 'Film night', 'Chess club', 'Choir practice', 'Planner probe'];
const titleOf = new Map<string, string>();
async function source(admin: any, name: string) {
  const id = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name, kind: 'ics', owner: 'Reading group org', canonicalUrl: `https://${randomBytes(3).toString('hex')}.example.org/cal.ics`, license: 'Organizer agreement' })).json().id;
  await call('POST', `/api/v1/admin/sources/${id}/terms-review`, admin, { evidence: 'Signed' });
  titleOf.set(id, TITLES[titleOf.size]);
  return id;
}
const preview = async (admin: any, id: string, text: string) =>
  (await call('POST', `/api/v1/admin/sources/${id}/imports`, admin, { inputKind: 'ics', text: text.replaceAll('Reading group', titleOf.get(id)!) })).json().batch;
const commit = (admin: any, b: any) => call('POST', `/api/v1/admin/imports/${b.id}/commit`, admin, { reason: 'Reviewed source and dates' });

test('series import: review → commit → move → cancel reaches the saved plan once → older revision ignored → rollback', { skip }, async () => {
  const admin = await mkUser('{member,admin}');
  const id = await source(admin, 'Reading group feed');
  const b1 = await preview(admin, id, live(LIVE_MOVE));
  assert.equal(b1.summary.create, 3); assert.ok(!JSON.stringify(b1.rows).includes('someone@example.org'));
  assert.equal((await commit(admin, b1)).statusCode, 200);
  const ev = (await pool.query(`SELECT id, source_id, original_start, starts_at, series_id, price_status, is_free FROM events WHERE graph_source_id = $1 ORDER BY original_start`, [id])).rows;
  assert.equal(ev.length, 3); assert.equal(new Set(ev.map((e: any) => e.series_id)).size, 1);
  assert.ok(ev.every((e: any) => e.price_status === 'unknown' && e.is_free === false)); // ICS has no price: never "free"
  const moved = ev[1];
  assert.equal(moved.original_start.toISOString(), utcOf(D1, 19)); assert.equal(moved.starts_at.toISOString(), utcOf(D1b, 19, 30));
  // Re-import of the same file: everything unchanged; identical eligible rows reconfirmed.
  assert.equal((await preview(admin, id, live(LIVE_MOVE))).summary.unchanged, 3);

  // A member saves the moved date in a plan; the source then cancels it.
  const member = await mkUser();
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title, event_ids) VALUES ($1,'June',ARRAY[$2]::uuid[]) RETURNING id`, [member.id, moved.id])).rows[0].id;
  const b2 = await preview(admin, id, live(LIVE_CANCEL, LIVE_MOVE));
  assert.equal(b2.summary.update, 1); assert.equal(b2.summary.unchanged, 2);
  assert.equal((await commit(admin, b2)).statusCode, 200);
  assert.equal((await pool.query('SELECT status FROM events WHERE id = $1', [moved.id])).rows[0].status, 'cancelled');
  // Plan continuity keys alerts on event revisions: exactly one status revision must exist for the cancellation.
  const alerts = async () => (await pool.query(`SELECT count(*)::int AS n FROM event_revisions WHERE event_id = $1 AND changes ? 'status'`, [moved.id])).rows[0].n;
  const first = await alerts(); assert.equal(first, 1);
  // Replaying the same cancellation and then an OLDER revision (the move, sequence 1) changes nothing.
  const b3 = await preview(admin, id, live(LIVE_CANCEL));
  assert.equal(b3.summary.update, 0);
  const b4 = await preview(admin, id, live(LIVE_MOVE));
  assert.deepEqual(b4.rows.find((r: any) => r.sourceRecordId === slotId(D1)).reasons, ['older_revision']);
  assert.equal(b4.summary.update, 0);
  await commit(admin, b3); await commit(admin, b4);
  assert.equal((await pool.query('SELECT status FROM events WHERE id = $1', [moved.id])).rows[0].status, 'cancelled');
  assert.equal(await alerts(), first);

  // Rollback of the cancellation restores the moved, published date.
  assert.equal((await call('POST', `/api/v1/admin/imports/${b2.id}/rollback`, admin, { reason: 'Organizer sent the wrong file' })).statusCode, 200);
  const back = (await pool.query('SELECT status, starts_at, source_sequence FROM events WHERE id = $1', [moved.id])).rows[0];
  assert.equal(back.status, 'published'); assert.equal(back.starts_at.toISOString(), utcOf(D1b, 19, 30)); assert.equal(back.source_sequence, 1);
});

test('series import: stale preview is refused with a refreshed preview; concurrent replay creates no duplicate slot', { skip }, async () => {
  const admin = await mkUser('{member,admin}');
  const id = await source(admin, 'Concurrent feed');
  const a = await preview(admin, id, live()), b = await preview(admin, id, live());
  assert.equal((await commit(admin, a)).statusCode, 200);
  const r = await commit(admin, b);
  assert.equal(r.statusCode, 409); assert.equal(r.json().error, 'stale_preview'); assert.equal(r.json().refreshed.summary.unchanged, 3);
  // Two fresh previews committed at the same time: the source lock serializes them and the slot index holds.
  const c1 = await preview(admin, id, live(LIVE_MOVE)), c2 = await preview(admin, id, live(LIVE_MOVE));
  const codes = (await Promise.all([commit(admin, c1), commit(admin, c2)])).map((x) => x.statusCode).sort();
  assert.deepEqual(codes, [200, 409]);
  const dup = (await pool.query(`SELECT count(*)::int AS n, count(DISTINCT (series_id, original_start))::int AS d FROM events WHERE graph_source_id = $1`, [id])).rows[0];
  assert.equal(dup.n, 3); assert.equal(dup.d, 3);
});

test('legacy single-UID row is adopted only for its own slot; other legacy rows are flagged', { skip }, async () => {
  const admin = await mkUser('{member,admin}');
  const id = await source(admin, 'Legacy feed');
  await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, city_id, graph_source_id, source_id, source_kind)
    VALUES ($1,'Reading group','community',$2,'Europe/Lisbon','Recurville','PT','published',$3,$4,'club','import')`, [`${slug}-legacy`, utcOf(D0, 19), cityId, id]);
  const b = await preview(admin, id, live());
  const firstRow = b.rows.find((r: any) => r.sourceRecordId === slotId(D0));
  assert.equal(firstRow.action, 'update'); assert.ok(firstRow.reasons.includes('series_identity'));
  assert.equal((await commit(admin, b)).statusCode, 200);
  const legacy = (await pool.query(`SELECT source_id, series_id, original_start FROM events WHERE slug = $1`, [`${slug}-legacy`])).rows[0];
  assert.equal(legacy.source_id, slotId(D0)); assert.ok(legacy.series_id); // same event id and slug, now a series slot
});

test('price status: unknown never matches free or budget filters; price-only change is an update and rolls back', { skip }, async () => {
  const admin = await mkUser('{member,admin}');
  const csvRes = await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'Price CSV', kind: 'csv', owner: 'Price partner', canonicalUrl: `https://price-${stamp}.example.org/x.csv`, license: 'Agreement' }); const csvSrc = csvRes.json().id; assert.ok(csvSrc, csvRes.body);
  await call('POST', `/api/v1/admin/sources/${csvSrc}/terms-review`, admin, { evidence: 'Signed' });
  const iso = (x: ReturnType<typeof day>) => `${x.y}-${String(x.mo).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
  const csv = (price: string) => `id,title,start,price\np1,Price probe,${iso(D0)} 20:00,"${price}"\np2,No price probe,${iso(D1)} 20:00,\n`;
  const pv = async (text: string) => (await call('POST', `/api/v1/admin/sources/${csvSrc}/imports`, admin, { inputKind: 'csv', text })).json().batch;
  const r1 = await call('POST', `/api/v1/admin/sources/${csvSrc}/imports`, admin, { inputKind: 'csv', text: csv('grátis') });
  assert.equal(r1.statusCode, 201, r1.body);
  const b1 = r1.json().batch;
  assert.equal((await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' })).statusCode, 200);
  const list = async (qs: string) => (await call('GET', `/api/v1/events?city=${encodeURIComponent(`Recurville ${stamp}`)}&${qs}`, null)).json().events.map((e: any) => e.title).sort();
  // City names on imported events use the hub name.
  assert.deepEqual(await list('free=true'), ['Price probe']);
  assert.deepEqual(await list('maxCost=5'), ['Price probe']); // zero false free matches: "No price probe" is unknown
  const b2 = await pv(csv('12,50 €'));
  const row = b2.rows.find((r: any) => r.sourceRecordId === 'p1');
  assert.equal(row.action, 'update'); assert.deepEqual(row.reasons.sort(), ['price', 'price_status']);
  assert.equal((await call('POST', `/api/v1/admin/imports/${b2.id}/commit`, admin, { reason: 'Reviewed source and dates' })).statusCode, 200);
  assert.deepEqual(await list('free=true'), []);
  assert.deepEqual(await list('maxCost=20'), ['Price probe']);
  assert.deepEqual(await list('maxCost=10'), []);
  const ev = (await call('GET', `/api/v1/events?city=${encodeURIComponent(`Recurville ${stamp}`)}`, null)).json().events.find((e: any) => e.title === 'No price probe');
  assert.equal(ev.price_status, 'unknown'); assert.equal(ev.is_free, false);
  await call('POST', `/api/v1/admin/imports/${b2.id}/rollback`, admin, { reason: 'Undo price change' });
  assert.deepEqual(await list('free=true'), ['Price probe']);
  // Paid → unknown when the source drops the price is also a change.
  const b3 = await pv(csv(''));
  assert.deepEqual(b3.rows.find((r: any) => r.sourceRecordId === 'p1').reasons, ['price_status']);
});

test('series dates and private follows: guest dates, idempotent follow, private list, mute, export, unfollow', { skip }, async () => {
  const admin = await mkUser('{member,admin}');
  const id = await source(admin, 'Follow feed');
  assert.equal((await commit(admin, await preview(admin, id, live(LIVE_MOVE)))).statusCode, 200);
  const slugOf = (await pool.query(`SELECT slug FROM events WHERE graph_source_id = $1 ORDER BY starts_at LIMIT 1`, [id])).rows[0].slug;
  // Guest: event detail carries a series summary; dates are paginated with a stable cursor.
  const d = (await call('GET', `/api/v1/events/${slugOf}`, null)).json();
  assert.equal(d.series.upcoming_count, 3); assert.equal(d.series.other_dates.length, 2); assert.match(d.series.public_id, /^s[0-9a-f]{20}$/);
  assert.equal(d.viewer.followingSeries, false); assert.ok(!('followers' in d.series));
  const p1 = (await call('GET', `/api/v1/series/${d.series.public_id}/dates?limit=2`, null)).json();
  assert.equal(p1.dates.length, 2); assert.ok(p1.next_cursor);
  const p2 = (await call('GET', `/api/v1/series/${d.series.public_id}/dates?limit=2&cursor=${p1.next_cursor}`, null)).json();
  assert.equal(p2.dates.length, 1); assert.equal(p2.next_cursor, null);
  assert.equal((await call('GET', `/api/v1/series/s00000000000000000000/dates`, null)).statusCode, 404);
  const bad = Buffer.from('2027-01-02T00:00:00.000Z|' + '-'.repeat(36)).toString('base64url');
  for (const query of ['limit=1.5', 'limit=NaN', 'cursor=' + bad]) {
    assert.equal((await call('GET', `/api/v1/series/${d.series.public_id}/dates?${query}`, null)).statusCode, 400);
  }
  await pool.query('UPDATE events SET title = $1 WHERE graph_source_id = $2', ['GroupedTest', id]);
  const list = async (params: string) => (await call('GET', '/api/v1/events?q=GroupedTest&' + params, null)).json().events.map((e: any) => e.id);
  assert.deepEqual(await list('dates=first'), [p1.dates[0].id]);
  assert.deepEqual(await list('dates=first&offset=1'), []);
  assert.deepEqual(await list('dates=first&from=' + encodeURIComponent(p1.dates[1].starts_at)), [p1.dates[1].id]);
  assert.deepEqual(await list('dates=all'), [...p1.dates, ...p2.dates].map(e => e.id));
  await pool.query("UPDATE events SET starts_at = starts_at + interval '1 microsecond' WHERE id = $1", [p1.dates[0].id]);
  const endpoint = `/api/v1/series/${d.series.public_id}/dates`;
  const first = (await call('GET', endpoint + '?limit=1', null)).json();
  assert.equal((await call('GET', endpoint + '?cursor=' + first.next_cursor, null)).json().dates[0].id, p1.dates[1].id);
  await pool.query('UPDATE events SET stale_hidden_at = now() WHERE graph_source_id = $1', [id]);
  assert.equal((await call('GET', endpoint, null)).statusCode, 404);
  await pool.query('UPDATE events SET stale_hidden_at = NULL WHERE graph_source_id = $1', [id]);
  // Hidden siblings are excluded from every field.
  await pool.query(`UPDATE events SET visibility = 'unlisted', stale_hidden_at = now() WHERE id = $1`, [p2.dates[0].id]);
  assert.equal((await call('GET', `/api/v1/events/${slugOf}`, null)).json().series.upcoming_count, 2);
  assert.equal((await call('GET', `/api/v1/series/${d.series.public_id}/dates`, null)).json().dates.length, 2);
  // A cancelled last date offers the eligible date closest to it, not the earliest upcoming one.
  const last = p2.dates[0];
  await pool.query(`UPDATE events SET visibility = 'public', stale_hidden_at = NULL, status = 'cancelled' WHERE id = $1`, [last.id]);
  const c = (await call('GET', `/api/v1/events/${last.slug}`, null)).json();
  assert.equal(c.series.nearest_eligible.id, p1.dates[1].id); assert.notEqual(c.series.next.id, c.series.nearest_eligible.id);
  await pool.query(`UPDATE events SET visibility = 'unlisted', stale_hidden_at = now(), status = 'published' WHERE id = $1`, [last.id]);

  // Follow: guest refused; member PUT twice is idempotent; only the member sees it.
  assert.equal((await call('PUT', `/api/v1/me/series-follows/${d.series.public_id}`, null, {})).statusCode, 401);
  const m = await mkUser(), other = await mkUser();
  assert.deepEqual((await call('PUT', `/api/v1/me/series-follows/${d.series.public_id}`, m, {})).json(), { following: true, series: d.series.public_id, alerts: 'in_app', muted: false });
  assert.equal((await call('PUT', `/api/v1/me/series-follows/${d.series.public_id}`, m, {})).statusCode, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM series_follows WHERE user_id = $1', [m.id])).rows[0].n, 1);
  const mine = (await call('GET', '/api/v1/me/series-follows', m)).json();
  assert.equal(mine.follows.length, 1); assert.equal(mine.follows[0].title, titleOf.get(id)); assert.ok(mine.follows[0].next);
  assert.equal((await call('GET', '/api/v1/me/series-follows', other)).json().follows.length, 0);
  assert.equal((await call('GET', `/api/v1/events/${slugOf}`, m)).json().viewer.followingSeries, true);
  assert.equal((await call('GET', `/api/v1/events/${slugOf}`, other)).json().viewer.followingSeries, false);
  // A follow adds nothing to the member's calendar, RSVPs or plans.
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM rsvps WHERE user_id = $1', [m.id])).rows[0].n, 0);
  assert.equal((await call('GET', '/api/v1/me/calendar', m)).json().events?.length ?? 0, 0);
  // Mute and resume; export includes the follow; unfollow is idempotent.
  assert.equal((await call('PATCH', `/api/v1/me/series-follows/${d.series.public_id}`, m, { muted: true })).json().muted, true);
  assert.equal((await call('PATCH', `/api/v1/me/series-follows/${d.series.public_id}`, m, { muted: false })).json().muted, false);
  assert.equal((await call('PATCH', `/api/v1/me/series-follows/${d.series.public_id}`, other, { muted: true })).statusCode, 404);
  assert.equal((await call('GET', '/api/v1/me/export', m)).json().series_follows.length, 1);
  assert.deepEqual((await call('DELETE', `/api/v1/me/series-follows/${d.series.public_id}`, m)).json(), { following: false });
  assert.deepEqual((await call('DELETE', `/api/v1/me/series-follows/${d.series.public_id}`, m)).json(), { following: false });
  // Suspension revokes access to the private list.
  await call('PUT', `/api/v1/me/series-follows/${d.series.public_id}`, m, {});
  await pool.query('UPDATE users SET suspended_at = now() WHERE id = $1', [m.id]);
  assert.equal((await call('GET', '/api/v1/me/series-follows', m)).statusCode, 403);
  // Account deletion removes follows.
  await pool.query('UPDATE users SET suspended_at = NULL WHERE id = $1', [m.id]);
  assert.equal((await call('POST', '/api/v1/me/delete', m, { confirm: 'DELETE' })).statusCode, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM series_follows WHERE user_id = $1', [m.id])).rows[0].n, 0);
});

test('planRows stays usable without a city row (scheduled refresh path)', { skip }, async () => {
  const rows = parseIcs(live().replaceAll('Reading group', 'Planner probe'), 'Europe/Lisbon', 'community');
  const planned = await planRows(rows, '00000000-0000-0000-0000-000000000000', cityId);
  assert.equal(planned.filter((r: any) => r.action === 'create').length, 3);
});
