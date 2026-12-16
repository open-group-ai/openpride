import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-06-01 §2.1 source import pipeline: parsers, time zones, preview/commit/rollback, dedup.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { parseIcs, parseCsv, zonedToUtc, validateRow, applyAllowedFields } = await import('../src/lib/sourceImport.ts');

const y = new Date().getUTCFullYear() + 1;
test('time zones: Lisbon wall-clock to UTC across DST', () => {
  assert.equal(zonedToUtc(y, 7, 1, 20, 0, 0, 'Europe/Lisbon').toISOString(), `${y}-07-01T19:00:00.000Z`);
  assert.equal(zonedToUtc(y, 1, 15, 20, 0, 0, 'Europe/Lisbon').toISOString(), `${y}-01-15T20:00:00.000Z`);
  assert.equal(zonedToUtc(y, 7, 1, 20, 0, 0, 'Europe/Madrid').toISOString(), `${y}-07-01T18:00:00.000Z`);
});

const ICS = [
  'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a-1@partner', 'SUMMARY:Queer book club\\, July', 'DTSTART;TZID=Europe/Lisbon:' + y + '0701T190000',
  'DTEND;TZID=Europe/Lisbon:' + y + '0701T210000', 'LOCATION:Livraria Exemplo', 'URL:https://partner.example.org/e/1', 'CATEGORIES:culture',
  'DESCRIPTION:Monthly meet-up.\\nAll welcome.', ' Continued line.', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a-2@partner', 'SUMMARY:Run club', 'DTSTART:' + y + '0702T080000Z', 'STATUS:CANCELLED', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('ICS: TZID, UTC, folding, escapes, categories, cancellation', () => {
  const rows = parseIcs(ICS, 'Europe/Lisbon', 'community');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].title, 'Queer book club, July');
  assert.equal(rows[0].startsAt, `${y}-07-01T18:00:00.000Z`);
  assert.equal(rows[0].category, 'culture');
  assert.equal(rows[0].description, 'Monthly meet-up.\nAll welcome.Continued line.');
  assert.equal(rows[1].startsAt, `${y}-07-02T08:00:00.000Z`);
  assert.equal(rows[1].cancelled, true); assert.equal(rows[1].category, 'community');
});

test('CSV: quoted fields, header aliases, local times, price', () => {
  const csv = `Título,Data,Local,Link,Preço,Categoria\n"Drag brunch, Porto",${y}-08-10 12:30,"Café ""Arco""",https://p.example.org/b,"12,50",party\nPicnic,${y}-08-11,Parque,,grátis,\n`;
  const { rows, mapping } = parseCsv(csv, 'Europe/Lisbon', 'community');
  assert.deepEqual(Object.keys(mapping).sort(), ['category', 'price', 'start', 'title', 'url', 'venue']);
  assert.equal(rows[0].title, 'Drag brunch, Porto'); assert.equal(rows[0].venue, 'Café "Arco"');
  assert.equal(rows[0].startsAt, `${y}-08-10T11:30:00.000Z`); assert.equal(rows[0].costMin, 12.5); assert.equal(rows[0].isFree, false);
  assert.equal(rows[1].isFree, true); assert.equal(rows[1].category, 'community'); assert.match(rows[1].sourceRecordId, /^h:/);
});

test('validation and allowed fields', () => {
  const base = parseIcs(ICS, 'Europe/Lisbon', 'community')[0];
  assert.deepEqual(validateRow(base), []);
  assert.deepEqual(validateRow({ ...base, startsAt: '2001-01-01T00:00:00Z', endsAt: null }), ['past']);
  assert.ok(validateRow({ ...base, url: 'javascript:alert(1)' }).includes('url'));
  const limited = applyAllowedFields(base, ['title', 'start']);
  assert.equal(limited.description, ''); assert.equal(limited.venue, null); assert.equal(limited.url, null);
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; let cityId = ''; let srcId = '';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const slug = `imptest-${stamp}`;
async function mkUser(type: string) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Import test',$2,'{member,admin}') RETURNING id`,
    [`imp-${type}-${randomBytes(4).toString('hex')}@mail.pt`, type])).rows[0].id;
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
  cityId = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`, [slug, `Importville ${stamp}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('import: preview → commit needs reviewed terms → update/reschedule/cancel → rollback', { skip }, async () => {
  const admin = await mkUser('real'); const bot = await mkUser('ai');
  srcId = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'Partner ICS', kind: 'ics', owner: 'Partner Org', canonicalUrl: 'https://partner.example.org/cal.ics' })).json().id;
  assert.equal((await call('POST', `/api/v1/admin/sources/${srcId}/imports`, bot, { inputKind: 'ics', text: ICS })).statusCode, 403);

  // An existing event from another source that the first ICS row duplicates.
  await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, city_id) VALUES ($1,'Queer Book Club July','culture',$2,'Europe/Lisbon','Importville','PT','published',$3)`,
    [`${slug}-existing`, `${y}-07-01T18:15:00Z`, cityId]);
  const ics2 = ICS.replace('BEGIN:VEVENT\r\nUID:a-1@partner', 'BEGIN:VEVENT\r\nUID:a-3@partner\r\nSUMMARY:Trans support circle\r\nDTSTART:' + y + '0703T170000Z\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:a-1@partner')
    + '\r\nBEGIN:VEVENT\r\nUID:old\r\nSUMMARY:Last year\r\nDTSTART:20010101T100000Z\r\nEND:VEVENT';
  let r = await call('POST', `/api/v1/admin/sources/${srcId}/imports`, admin, { inputKind: 'ics', text: ics2 });
  assert.equal(r.statusCode, 201); assert.equal(r.json().termsReviewed, false);
  const b1 = r.json().batch;
  assert.deepEqual({ ...b1.summary, total: undefined, truncated: undefined }, { create: 1, update: 0, unchanged: 0, duplicate: 1, expired: 1, invalid: 1, total: undefined, truncated: undefined });
  assert.equal(b1.rows.find((x: any) => x.action === 'duplicate').sourceRecordId, 'a-1@partner');
  assert.deepEqual(b1.rows.find((x: any) => x.sourceRecordId === 'a-2@partner').reasons, ['cancelled_new']);

  const { config: switches } = await import('../src/config.ts');
  switches.pauseExpansion = true;
  try {
    assert.equal((await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' })).statusCode, 503);
    assert.equal((await call('POST', `/api/v1/admin/sources/${srcId}/imports`, admin, { inputKind: 'ics', text: ics2 })).statusCode, 503);
  } finally { switches.pauseExpansion = false; }
  r = await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' });
  assert.equal(r.statusCode, 409); assert.equal(r.json().error, 'terms_not_reviewed');
  await call('PATCH', `/api/v1/admin/sources/${srcId}`, admin, { license: 'Partner data agreement' });
  await call('POST', `/api/v1/admin/sources/${srcId}/terms-review`, admin, { evidence: 'Signed agreement' });
  assert.equal((await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: '    ' })).statusCode, 400);
  r = await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' });
  assert.equal((await pool.query('SELECT summary FROM import_batches WHERE id=$1', [b1.id])).rows[0].summary.approvalReason, 'Reviewed source and dates');
  assert.equal(r.statusCode, 200); assert.equal(r.json().batch.status, 'committed'); assert.equal(r.json().batch.events, 1);
  assert.equal((await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' })).statusCode, 409); // idempotent: no double commit
  const ev = (await pool.query(`SELECT id, status, trust_status, source_kind, source_id, source_attribution, data_license, last_verified_at, first_seen_at FROM events WHERE graph_source_id = $1`, [srcId])).rows;
  assert.equal(ev.length, 1);
  assert.equal(ev[0].source_id, 'a-3@partner'); assert.equal(ev[0].source_kind, 'import'); assert.equal(ev[0].data_license, 'Partner data agreement');
  assert.equal(ev[0].source_attribution, 'Partner Org'); assert.ok(ev[0].first_seen_at && ev[0].last_verified_at);
  const src = (await pool.query('SELECT health, last_success_at FROM graph_sources WHERE id = $1', [srcId])).rows[0];
  assert.equal(src.health, 'ok'); assert.ok(src.last_success_at);
  // Merge: the duplicate row is linked to the existing event, keeping this source's record id; re-imports confirm the link.
  const link = (await pool.query(`SELECT e.slug FROM event_source_links l JOIN events e ON e.id = l.event_id WHERE l.graph_source_id = $1 AND l.source_record_id = 'a-1@partner'`, [srcId])).rows;
  assert.deepEqual(link.map((x: any) => x.slug), [`${slug}-existing`]);
  const again = (await call('POST', `/api/v1/admin/sources/${srcId}/imports`, admin, { inputKind: 'ics', text: ics2 })).json().batch;
  assert.equal(again.summary.duplicate, 0); assert.deepEqual(again.rows.find((x: any) => x.sourceRecordId === 'a-1@partner').reasons, ['linked', 'mismatch_start']); // existing event starts 15 min later (B2 mismatch)
  assert.deepEqual((await call('GET', `/api/v1/events/${slug}-existing`, admin)).json().event.also_listed_by.map((x: any) => x.name), ['Partner ICS']);

  // Second batch: the source reschedules and then cancels a-3.
  const ics3 = `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a-3@partner\r\nSUMMARY:Trans support circle\r\nDTSTART:${y}0704T170000Z\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  const b2 = (await call('POST', `/api/v1/admin/sources/${srcId}/imports`, admin, { inputKind: 'ics', text: ics3 })).json().batch;
  assert.equal(b2.summary.update, 1); assert.deepEqual(b2.rows[0].reasons.sort(), ['startsAt', 'status']);
  assert.equal((await call('POST', `/api/v1/admin/imports/${b2.id}/commit`, admin, { reason: 'Reviewed source and dates' })).statusCode, 200);
  let row = (await pool.query('SELECT status, cancel_reason, starts_at, rescheduled_from FROM events WHERE id = $1', [ev[0].id])).rows[0];
  assert.equal(row.status, 'cancelled'); assert.equal(row.cancel_reason, 'Cancelled by source');
  assert.equal(row.starts_at.toISOString(), `${y}-07-04T17:00:00.000Z`); assert.equal(row.rescheduled_from.toISOString(), `${y}-07-03T17:00:00.000Z`);

  // Roll back batch 2 → previous state restored; roll back batch 1 → created event removed.
  assert.equal((await call('POST', `/api/v1/admin/imports/${b2.id}/rollback`, admin, { reason: 'Partner sent wrong file' })).statusCode, 200);
  row = (await pool.query('SELECT status, starts_at, rescheduled_from FROM events WHERE id = $1', [ev[0].id])).rows[0];
  assert.equal(row.status, 'published'); assert.equal(row.starts_at.toISOString(), `${y}-07-03T17:00:00.000Z`); assert.equal(row.rescheduled_from, null);
  r = await call('POST', `/api/v1/admin/imports/${b1.id}/rollback`, admin, { reason: 'Undo pilot import' });
  assert.equal(r.statusCode, 200); assert.equal(r.json().counts.removed, 1); assert.equal(r.json().counts.unlinked, 1);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM events WHERE graph_source_id = $1', [srcId])).rows[0].n, 0);
  assert.equal((await call('POST', `/api/v1/admin/imports/${b1.id}/rollback`, admin, { reason: 'again' })).statusCode, 409);
  const hist = (await call('GET', `/api/v1/admin/sources/${srcId}/imports`, admin)).json().batches;
  assert.deepEqual(hist.filter((b: any) => b.status !== 'preview').map((b: any) => b.status), ['rolled_back', 'rolled_back']);
});

test('import: disabled sources, national sources and allowed fields are enforced', { skip }, async () => {
  const admin = await mkUser('real');
  const nat = (await call('POST', '/api/v1/admin/sources', admin, { name: 'National', kind: 'csv', owner: 'Nat', canonicalUrl: 'https://n.example.org/x.csv' })).json().id;
  assert.equal((await call('POST', `/api/v1/admin/sources/${nat}/imports`, admin, { inputKind: 'csv', text: 'title,start\nA,2099-01-01' })).json().error, 'city_required');
  await pool.query('DELETE FROM graph_sources WHERE id = $1', [nat]);
  const lim = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'Limited', kind: 'csv', owner: 'Lim', canonicalUrl: 'https://l.example.org/x.csv', allowedFields: ['title', 'start'] })).json().id;
  let r = await call('POST', `/api/v1/admin/sources/${lim}/imports`, admin, { inputKind: 'csv', text: `title,start,venue,description\nPride quiz,${y}-09-01 20:00,Bar X,Long text` });
  assert.equal(r.statusCode, 201); assert.equal(r.json().batch.rows[0].venue, null); assert.equal(r.json().batch.rows[0].description, '');
  const review = (await call('POST', `/api/v1/admin/sources/${lim}/imports`, admin, { inputKind: 'csv', text: `title,start\nQuiz 18+,${y}-09-01 20:00` })).json().batch;
  assert.ok(review.rows[0].warnings.includes('age_review'));
  const url = `/api/v1/admin/imports/${review.id}`;
  assert.equal((await call('POST', url + '/reject', admin, { reason: 'free text' })).statusCode, 400);
  assert.equal((await call('POST', url + '/reject', admin, { reason: 'age' })).statusCode, 200);
  assert.equal((await call('POST', url + '/reject', admin, { reason: 'rights' })).statusCode, 409);
  assert.equal((await call('POST', url + '/commit', admin, { reason: 'Reviewed source and dates' })).json().error, 'not_preview');
  const history = (await call('GET', `/api/v1/admin/sources/${lim}/imports`, admin)).json().batches;
  assert.equal(history.find((b: any) => b.id === review.id).rejection, 'age');
  await call('PATCH', `/api/v1/admin/sources/${lim}`, admin, { enabled: false, disabledReason: 'Paused' });
  assert.equal((await call('POST', `/api/v1/admin/sources/${lim}/imports`, admin, { inputKind: 'csv', text: 'title,start\nA,2099-01-01' })).json().error, 'source_disabled');
  assert.equal((await call('POST', `/api/v1/admin/imports/${r.json().batch.id}/commit`, admin, { reason: 'Reviewed source and dates' })).json().error, 'source_disabled');
});

test('scheduled refresh: confirms unchanged records, relists stale ones, queues changes for review, records failures', { skip }, async () => {
  const admin = await mkUser('real');
  const { scheduledRefresh, staleSweep } = await import('../src/lib/sourceImport.ts');
  const feed = (extra = '') => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:r-1@feed\r\nSUMMARY:Rainbow choir rehearsal\r\nDTSTART:${y}0905T180000Z\r\nEND:VEVENT${extra}\r\nEND:VCALENDAR`;
  const id = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'Choir feed', kind: 'ics', owner: 'Choir', canonicalUrl: 'https://choir.example.org/cal.ics', license: 'Partner agreement', refreshPolicy: 'daily' })).json().id;
  await call('POST', `/api/v1/admin/sources/${id}/terms-review`, admin, { evidence: 'Signed' });
  const { config: switches } = await import('../src/config.ts');
  switches.pauseImports = true;
  try {
    assert.equal((await scheduledRefresh()).refreshed, 0);
    assert.equal((await call('POST', `/api/v1/admin/sources/${id}/imports`, admin, { inputKind: 'ics', text: feed() })).statusCode, 503);
  } finally { switches.pauseImports = false; }
  const mine = async (fetcher: any) => (await scheduledRefresh(fetcher, 100)).sources.find((s: any) => s.sourceId === id) as any;
  // Never refreshed before a human-committed import.
  assert.equal(await mine(async () => ({ status: 200, contentType: 'text/calendar', etag: '"v1"', body: feed() })), undefined);
  const b = (await call('POST', `/api/v1/admin/sources/${id}/imports`, admin, { inputKind: 'ics', text: feed() })).json().batch;
  assert.equal((await call('POST', `/api/v1/admin/imports/${b.id}/commit`, admin, { reason: 'Reviewed source and dates' })).statusCode, 200);
  switches.pauseExpansion = true;
  try {
    assert.equal(await mine(async () => ({ status: 200, contentType: 'text/calendar', body: feed() })), undefined);
  } finally { switches.pauseExpansion = false; }
  const evId = (await pool.query('SELECT id FROM events WHERE graph_source_id = $1', [id])).rows[0].id;
  await pool.query(`UPDATE events SET last_verified_at = now() - interval '40 days' WHERE id = $1`, [evId]);
  await staleSweep();
  assert.equal((await pool.query('SELECT visibility FROM events WHERE id = $1', [evId])).rows[0].visibility, 'unlisted');

  const extra = `\r\nBEGIN:VEVENT\r\nUID:r-2@feed\r\nSUMMARY:Choir concert\r\nDTSTART:${y}0920T190000Z\r\nEND:VEVENT`;
  let urlSeen = '';
  const r1 = await mine(async (url: string) => { urlSeen = url; return { status: 200, contentType: 'text/calendar', etag: '"v1"', body: feed(extra) }; });
  assert.equal(urlSeen, 'https://choir.example.org/cal.ics');
  assert.equal(r1.confirmed, 1); assert.deepEqual(r1.pending, { create: 1, update: 0, duplicate: 0 });
  const ev = (await pool.query('SELECT visibility, stale_hidden_at, last_verified_at > now() - interval \'1 minute\' AS fresh FROM events WHERE id = $1', [evId])).rows[0];
  assert.equal(ev.visibility, 'public'); assert.equal(ev.stale_hidden_at, null); assert.equal(ev.fresh, true);
  // The new record is not published automatically; the admin is told a review is waiting.
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM events WHERE graph_source_id = $1', [id])).rows[0].n, 1);
  const notes = (await pool.query(`SELECT payload FROM notifications WHERE user_id = $1 AND kind = 'source.changes_pending'`, [admin.id])).rows;
  assert.equal(notes.length, 1); assert.equal(notes[0].payload.count, 1); assert.equal(notes[0].payload.title, 'Choir feed');
  // Not due again until the policy interval passes.
  assert.equal(await mine(async () => ({ status: 200, contentType: 'text/calendar', etag: '"v1"', body: feed(extra) })), undefined);
  // Same waiting count on the next run: no repeat notification. A failure marks the source failing.
  const due = () => pool.query(`UPDATE graph_sources SET last_refresh=last_refresh - 'retryAt',last_refresh_at=now()-interval '2 days' WHERE id=$1`, [id]);
  await due();
  const same = await mine(async (_url: string, opts: any) => {
    assert.equal(opts.ifNoneMatch, '"v1"');
    return { status: 304, body: '' };
  });
  assert.equal(same.notModified, true);
  await due();
  assert.equal((await mine(async () => ({ status: 200, body: feed(), contentType: 'text/html' }))).ok, false);
  await due();
  assert.equal(await mine(async () => {
    await pool.query('UPDATE graph_sources SET enabled=false, updated_at=now() WHERE id=$1', [id]);
    return { status: 200, body: feed(), contentType: 'text/calendar' };
  }), undefined);
  await pool.query('UPDATE graph_sources SET enabled=true,last_refresh=last_refresh - \'leaseUntil\' WHERE id=$1', [id]);
  await pool.query(`UPDATE graph_sources SET last_refresh_at = now() - interval '2 days' WHERE id = $1`, [id]);
  await mine(async () => ({ status: 200, contentType: 'text/calendar', etag: '"v1"', body: feed(extra) }));
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND kind = 'source.changes_pending'`, [admin.id])).rows[0].n, 1);
  await pool.query(`UPDATE graph_sources SET last_refresh_at = now() - interval '2 days' WHERE id = $1`, [id]);
  const r3 = await mine(async () => ({ status: 503, body: '' }));
  assert.equal(r3.ok, false); assert.equal(r3.error, 'HTTP 503');
  const src = (await call('GET', '/api/v1/admin/sources', admin)).json();
  const row = (src.sources ?? src).find((s: any) => s.id === id);
  assert.equal(row.health, 'failing'); assert.equal(row.last_refresh.ok, false); assert.ok(row.last_refresh_at);
  assert.ok(row.last_commit && row.last_refresh.oldestPendingAt);
  assert.equal(await mine(async () => null), undefined);
  await due();
  const rate = await mine(async () => ({ status: 429, body: '', retryAfter: '400' }));
  assert.ok(Date.parse(rate.retryAt) > Date.now()+399000);
  await due();
  assert.equal((await mine(async () => null)).attempt, 3);
  await due();
  assert.equal((await mine(async () => null)).dead, true);
  await due();
  assert.equal(await mine(async () => null), undefined);
  const replay = (who = admin) => call('POST', `/api/v1/admin/sources/${id}/replay`, who, {});
  assert.equal((await replay(await mkUser('ai'))).statusCode, 403);
  assert.equal((await replay()).statusCode, 200);
  assert.equal((await replay()).statusCode, 409);
  assert.equal((await mine(async () => ({ status: 403, body: '' }))).paused, true);
  await due();
  assert.equal(await mine(async () => null), undefined);
  assert.equal((await replay()).statusCode, 200);
  const changed = async () => ({ status: 200, contentType: 'text/calendar', body: feed(extra.replace('concert','festival')) });
  const jobs = await Promise.all([mine(changed), mine(changed)]);
  assert.equal(jobs.filter(Boolean).length, 1);
  assert.equal(jobs.find(Boolean).confirmed, 1);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND kind='source.changes_pending'`, [admin.id])).rows[0].n,2);
  await due();
  const broken = await mine(async () => ({ status: 200, contentType: 'text/calendar', body: feed(extra.replace('DTSTART:', 'BROKEN:')) }));
  assert.equal(broken.dead, true); assert.equal(broken.error, 'invalid_snapshot');
});

test('calendar proposals require verified owners, independent review and continuing rights', { skip }, async () => {
  const owner = await mkUser('real'), staff = await mkUser('internal');
  const org = (await pool.query(`INSERT INTO organizations(slug,name,kind,created_by)
    VALUES ($1,'Test choir','community',$2) RETURNING id`, [slug,owner.id])).rows[0].id;
  try {
    const root = '/api/v1/orgs/' + org + '/calendars';
    const data = { citySlug: slug, name: 'Test choir', feed: 'https://choir.example.org/events.ics',
      license: 'Public listings', evidence: 'https://choir.example.org/terms', withdrawal: 'https://choir.example.org/contact',
      attribution: 'Test choir', publicSchedule: true, until: new Date(Date.now()+86400000).toISOString() };
    await pool.query("INSERT INTO org_members(org_id,user_id,role) VALUES ($1,$2,'owner')", [org,owner.id]);
    assert.equal((await call('POST', root, owner, data)).statusCode,409);
    await pool.query("UPDATE organizations SET verification='verified' WHERE id=$1", [org]);
    for (const feed of ['http://example.org/a','https://localhost/secret','https://127.0.0.1/a','https://feed.org/cal?token=a','https://feed.org/private/a.ics'])
      assert.equal((await call('POST', root, owner, { ...data, feed })).statusCode,400,feed);
    assert.equal((await call('POST', root, staff, data)).statusCode,409);
    const site = { ...data, format: 'jsonld', feed: 'https://choir.example.org/shows' };
    assert.equal((await call('POST', root, owner, { ...site, format: 'html' })).statusCode,400);
    assert.equal((await call('POST', root, owner, { ...site, feed: site.feed + '?token=x' })).statusCode,400);
    const website = await call('POST', root, owner, site);
    assert.equal(website.statusCode,201,website.body);
    const source = website.json().id;
    const admin = '/api/v1/admin/sources/' + source;
    const preview = (inputKind: string) => call('POST',admin+'/imports',staff,{inputKind,fetch:true});
    assert.equal((await preview('jsonld')).statusCode,409);
    assert.equal((await call('POST',admin+'/terms-review',staff,{evidence:'Public license valid'})).statusCode,200);
    assert.equal((await call('PATCH',admin,staff,{enabled:true})).statusCode,200);
    assert.equal((await preview('ics')).statusCode,409);
    const pending = { create: 1, update: 2, duplicate: 0 };
    await pool.query('UPDATE graph_sources SET last_refresh=$2 WHERE id=$1',[source,{pending}]);
    const first = async () => (await call('GET',root,owner)).json().calendars[0];
    assert.equal((await first()).format,'jsonld');
    assert.deepEqual((await first()).pending,pending);
    assert.equal((await call('POST',root+'/'+source+'/withdraw',owner)).statusCode,200);
    assert.equal((await first()).pending,null);
    const submitted = await call('POST', root, owner, data);
    assert.equal(submitted.statusCode,201,submitted.body);
    const { id } = submitted.json();
    const path = '/api/v1/admin/sources/' + id;
    const enable = () => call('PATCH',path,staff,{enabled:true});
    const review = (u: any) => call('POST',path+'/terms-review',u,{evidence:'Public license valid'});
    assert.equal((await call('GET',root,owner)).json().calendars[0].enabled,false);
    assert.equal((await enable()).statusCode,409);
    assert.equal((await review(owner)).statusCode,409);
    assert.equal((await review(staff)).statusCode,200);
    assert.equal((await enable()).statusCode,200);
    assert.equal((await call('PATCH',path,staff,{name:'Renamed'})).statusCode,409);
    assert.equal((await call('POST',path+'/imports',staff,{inputKind:'ics',text:ICS})).statusCode,409);
    const { scheduledRefresh, planRows, holdRows } = await import('../src/lib/sourceImport.ts');
    const body = ICS.replace('Queer book club', 'Organizer workshop').replaceAll('0701T','0810T');
    await scheduledRefresh(async url => url === data.feed ? { status: 200, contentType: 'text/calendar', body } : null, 100);
    const { inbox } = await first();
    assert.ok(inbox.drafts.some((d: any) => d.title.startsWith('Organizer workshop')));
    assert.ok(!JSON.stringify(inbox).includes('a-1@partner'));
    const decide = (user: any, decision: string, fingerprint = inbox.fingerprint) =>
      call('POST',root+'/'+id+'/review',user,{ decision, fingerprint });
    assert.equal((await decide(staff,'approved')).statusCode,409);
    assert.equal((await decide(owner,'approved','f'.repeat(64))).statusCode,409);
    assert.equal((await decide(owner,'held')).statusCode,200);
    const src = (await pool.query('SELECT * FROM graph_sources WHERE id=$1',[id])).rows[0];
    const rows = await planRows(holdRows(parseIcs(body,'Europe/Lisbon','community')).map(r => applyAllowedFields(r,src.allowed_fields)),id,src.city_id);
    const batch = (await pool.query(`INSERT INTO import_batches(source_id,city_id,input_kind,rows,summary,created_by)
      VALUES ($1,$2,'ics',$3,'{}',$4) RETURNING id`,[id,src.city_id,JSON.stringify(rows),staff.id])).rows[0];
    const commit = () => call('POST','/api/v1/admin/imports/'+batch.id+'/commit',staff, { reason: 'Reviewed source and dates' });
    assert.equal((await commit()).json().error,'organizer_review_required');
    assert.equal((await decide(owner,'approved')).statusCode,200);
    assert.equal((await first()).inbox.decision,'approved');
    // Changing a title alone preserves the ordinary plan digest, but must invalidate approval.
    await pool.query("UPDATE import_batches SET rows=jsonb_set(rows,'{0,title}',to_jsonb('Another title'::text)) WHERE id=$1",[batch.id]);
    assert.equal((await commit()).json().error,'organizer_review_required');
    await pool.query("UPDATE import_batches SET rows=$2 WHERE id=$1",[batch.id,JSON.stringify(rows)]);
    const result = await commit();
    assert.equal(result.statusCode,200,result.body);
    assert.equal((await first()).inbox,null);
    await pool.query("UPDATE graph_sources SET rights_until=now()-interval '1 day' WHERE id=$1",[id]);
    await (await import('../src/lib/sourceImport.ts')).staleSweep();
    assert.equal((await enable()).statusCode,409);
    await pool.query("UPDATE graph_sources SET rights_until=now()+interval '1 day' WHERE id=$1",[id]);
    assert.equal((await call('POST',root+'/'+id+'/withdraw',staff)).statusCode,404);
    assert.equal((await call('POST',root+'/'+id+'/withdraw',owner)).statusCode,200);
    assert.equal((await enable()).statusCode,409);
  } finally { await pool.query('DELETE FROM organizations WHERE id=$1',[org]); }
});

const { candidates, setOverpassForTests } = await import('../src/lib/overpass.ts');
const tags = { name: 'Test fixture', lgbtq: 'welcome', amenity: 'cafe' };
const node = { type: 'node', id: Date.now(), lat: 38.72, lon: -9.14, tags };
test('Overpass restricts venues, tags and geography and refuses partial results', () => {
  const elements = [node, node, { ...node, id: 2, lat: 0 },
    ...[{ access: 'private' }, { building: 'apartments' }, { lgbtq: 'no' }, { amenity: 'school' }]
      .map((extra,i) => ({ ...node, id: i+3, tags: { ...tags, ...extra } }))];
  assert.equal(candidates('lisboa', { elements }).length, 1);
  assert.equal(candidates('porto', { elements }).length, 0);
  assert.throws(() => candidates('porto', { elements, remark: 'timeout' }));
});

test('Overpass needs human review and a matching preview, retries leave a single attributed draft', { skip }, async () => {
  const admin = await mkUser('real');
  const id = (await call('POST','/api/v1/admin/sources',admin,{ citySlug:slug, name:'OSM', kind:'osm',
    owner:'OpenStreetMap', canonicalUrl:'https://overpass-api.de/api/interpreter', license:'ODbL 1.0' })).json().id;
  const path = '/api/v1/admin/sources/' + id;
  const post = (body:unknown) => call('POST',path+'/places',admin,body);
  setOverpassForTests(() => candidates('lisboa', { elements: [node] }));
  try {
    assert.equal((await post({})).statusCode,409);
    await call('POST',path+'/terms-review',admin,{evidence:'Test license review'});
    const preview = await post({});
    assert.equal(preview.statusCode,200,preview.body);
    const { digest } = preview.json();
    assert.equal((await post({digest:'0'.repeat(64)})).statusCode,409);
    const first = await post({digest});
    assert.equal(first.json().created,1,first.body);
    assert.equal((await post({digest})).json().created,0);
    const rows = (await pool.query('SELECT status, trust_status, data_license FROM places WHERE city_id=$1',[cityId])).rows;
    assert.deepEqual(rows,[{status:'draft',trust_status:'unverified',data_license:'ODbL 1.0'}]);
  } finally {
    setOverpassForTests();
    await pool.query('DELETE FROM places WHERE city_id=$1',[cityId]);
  }
});
