import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-06-02 C/B2: Agenda Cultural de Lisboa connector (factual fields, LGBTQ+ filter, stated times only),
// cross-source merge with field mismatches surfaced to organizers, rollback, scheduled refresh.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { parseAgendaLx, agendaLxTime, decodeHtml, fieldMismatches, fetchAgendaLx } = await import('../src/lib/sourceImport.ts');

const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date(Date.now() + n * 86400_000));
const D5 = day(5), D6 = day(6), D9 = day(9);
const venue = (name: string) => ({ [name.toLowerCase().replace(/\W+/g, '-')]: { id: 1, slug: 'v', name } });
// Shapes copied from the live API (agendalx.pt/wp-json/agendalx/v1/events); content is synthetic test data.
const FEED = [
  { id: 900001, title: { rendered: 'Noite Drag &#8211; Cabaret (QA synthetic)' }, subtitle: '', description: ['<p>Espetáculo drag.</p>'], featured_media_large: 'https://www.agendalx.pt/x.jpg',
    venue: venue('Teatro Exemplo'), categories_name_list: { teatro: { name: 'teatro' } }, tags_name_list: {}, link: 'https://www.agendalx.pt/events/event/noite-drag/',
    occurences: ['2001-01-01', D5, D6], StartDate: D5, LastDate: D6, string_times: '21h30', price_cat: 'value', price_val: 'a:1:{}' },
  { id: 900002, title: { rendered: 'Visita LGBTQ+ ao museu (QA synthetic)' }, subtitle: '', description: [], venue: venue('Museu Exemplo'),
    categories_name_list: { 'visitas-guiadas': { name: 'visitas guiadas' } }, tags_name_list: { gratuito: { name: 'gratuito' } }, link: 'https://www.agendalx.pt/events/event/visita/',
    occurences: [D5, D9], StartDate: D5, LastDate: D9, string_times: 'vários horários', price_cat: 'free', price_val: '' },
  { id: 900003, title: { rendered: 'Concerto de piano (QA synthetic)' }, subtitle: 'Igor', description: ['Obras trans-românticas.'], venue: venue('Sala X'),
    categories_name_list: {}, tags_name_list: {}, link: 'https://www.agendalx.pt/events/event/piano/', occurences: [D5], StartDate: D5, LastDate: D5, string_times: '19h', price_cat: 'free' },
  { id: 900004, title: { rendered: 'Cinema queer em Lisboa (QA synthetic)' }, subtitle: '', description: [], venue: venue('Cinema Exemplo'), categories_name_list: { cinema: { name: 'cinema' } },
    tags_name_list: {}, link: 'https://www.agendalx.pt/events/event/cinema-queer/', occurences: [], StartDate: D9, LastDate: D9, string_times: 'às 18h', price_cat: 'unknown' },
];

test('AgendaLX parsing: LGBTQ+ filter, stated single times only, upcoming occurrences, factual fields', () => {
  assert.deepEqual(agendaLxTime('21h00'), [21, 0]); assert.deepEqual(agendaLxTime('às 18h'), [18, 0]); assert.deepEqual(agendaLxTime('9:15'), [9, 15]);
  for (const v of ['', 'vários horários', 'sáb: 10h30; dom: 10h30', '25h', 'dom: 1.º mês, às 11h']) assert.equal(agendaLxTime(v), null, v);
  assert.equal(decodeHtml('A &amp; B &#8211; <b>C</b>&nbsp;D'), 'A & B – C D');
  const rows = parseAgendaLx(FEED, 'Europe/Lisbon', 'community');
  assert.equal(rows.filter((r) => r.sourceRecordId.startsWith('agendalx:900003')).length, 0, '"trans-românticas" is not a match');
  const drag = rows.filter((r) => r.sourceRecordId.startsWith('agendalx:900001:'));
  assert.deepEqual(drag.map((r) => r.sourceRecordId), [`agendalx:900001:${D5}`, `agendalx:900001:${D6}`], 'past occurrence dropped, one row per date');
  assert.equal(drag[0].title, 'Noite Drag – Cabaret (QA synthetic)'); assert.equal(drag[0].venue, 'Teatro Exemplo'); assert.equal(drag[0].category, 'culture');
  assert.equal(drag[0].isFree, false); assert.equal(drag[0].description, '', 'no long descriptions stored'); assert.equal(drag[0].url, 'https://www.agendalx.pt/events/event/noite-drag/');
  assert.equal(new Date(drag[0].startsAt).toLocaleTimeString('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit' }), '21:30');
  const visit = rows.find((r) => r.sourceRecordId === 'agendalx:900002')!;
  assert.deepEqual(visit.issues, ['time_not_stated'], 'several times → not guessed'); assert.equal(visit.isFree, true);
  const cine = rows.find((r) => r.sourceRecordId === `agendalx:900004:${D9}`)!;
  assert.ok(cine, 'single-day StartDate used when no occurrences'); assert.equal(cine.isFree, null);
});

test('field mismatches ignore unknowns and small venue wording differences', () => {
  const r = parseAgendaLx(FEED, 'Europe/Lisbon', 'community')[0];
  assert.deepEqual(fieldMismatches(r, { starts_at: r.startsAt, venue_name: 'Teatro Exemplo, Lisboa', is_free: null, status: 'published' }), []);
  const m = fieldMismatches(r, { starts_at: new Date(Date.parse(r.startsAt) + 30 * 60_000), venue_name: 'Outro Sítio', is_free: true, status: 'cancelled' });
  assert.deepEqual(m.map((x) => x.field), ['start', 'venue', 'price', 'cancelled']);
});

test('AgendaLX fetch paginates politely and stops at the first empty page', async () => {
  const urls: string[] = [];
  const pages: Record<string, string> = { 1: JSON.stringify(FEED.slice(0, 2)), 2: JSON.stringify(FEED.slice(2)), 3: '[]' };
  const r = await fetchAgendaLx('https://www.agendalx.pt/wp-json/agendalx/v1/events', async (u) => { urls.push(u); return { status: 200, body: pages[new URL(u).searchParams.get('page')!] }; }, { delayMs: 0 });
  assert.equal(r.ok, true); assert.equal(r.items.length, 4); assert.equal(r.pages, 2); assert.equal(urls.length, 3);
  const bad = await fetchAgendaLx('https://www.agendalx.pt/x', async () => ({ status: 403, body: 'challenge' }), { delayMs: 0 });
  assert.deepEqual([bad.ok, bad.ok ? '' : bad.error], [false, 'HTTP 403']);
});

test('AgendaLX discards incomplete pages and stops at its request budget', async () => {
  const first = { status: 200, body: JSON.stringify(FEED) };
  for (const next of [null, { status: 429, body: '' }, { status: 404, body: '' }, { status: 200, body: '{' }, { status: 200, body: '{}' }, first]) {
    let calls = 0;
    const r = await fetchAgendaLx('https://www.agendalx.pt/events', async () => ++calls === 1 ? first : next, { maxPages: 2, delayMs: 0 });
    assert.equal(calls, 2);
    assert.equal(r.ok, false);
    assert.deepEqual(r.items, []);
    assert.equal(r.pages, next === first ? 2 : 1);
  }
});

test('single-date fallback follows the same real calendar and lookahead as occurrences', () => {
  const date = '2027-02-28';
  const event = { ...FEED[0], occurences: ['2027-02-30'], StartDate: date, LastDate: date };
  const parse = (days: number) => parseAgendaLx([event], 'Europe/Lisbon', 'community', new Date('2027-02-01T10:00Z'), days);
  assert.equal(parse(26).length, 0);
  assert.equal(parse(27).length, 1);
  assert.equal(parse(35).length, 1);
  assert.ok(parse(35)[0].sourceRecordId.endsWith(date));
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; const orgs: string[] = []; let cityId = '';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const slug = `agxtest-${stamp}`;
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'AgendaLX test','real','{member,admin}') RETURNING id`,
    [`agx-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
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
  cityId = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`, [slug, `Agxville ${stamp}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('AgendaLX import: preview, merge into an organizer event with mismatches, organizer queue, rollback, refresh', { skip }, async () => {
  const admin = await mkUser();
  const id = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'Agenda Cultural de Lisboa', kind: 'municipal_dataset', owner: 'Município de Lisboa',
    canonicalUrl: 'https://www.agendalx.pt/wp-json/agendalx/v1/events', license: 'CC BY 4.0', attribution: 'Agenda Cultural de Lisboa — Município de Lisboa (CC BY 4.0)', refreshPolicy: 'daily' })).json().id;
  assert.ok(id);
  // An organizer already lists the D5 drag night, at 21:00 (source says 21:30) and as free (source says paid).
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind) VALUES ($1,'Agx Org (QA synthetic)','community') RETURNING id`, [`${slug}-org`])).rows[0].id; orgs.push(org);
  const drag5 = parseAgendaLx(FEED, 'Europe/Lisbon', 'community')[0];
  const ours = (await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, city_id, org_id, venue_name, is_free)
    VALUES ($1,'Noite Drag Cabaret (QA synthetic)','culture',$2,'Europe/Lisbon','Agxville','PT','published',$3,$4,'Teatro Exemplo',true) RETURNING id`,
    [`${slug}-ours`, new Date(Date.parse(drag5.startsAt) - 30 * 60_000).toISOString(), cityId, org])).rows[0].id;

  assert.equal((await call('POST', `/api/v1/admin/sources/${id}/imports`, admin, { inputKind: 'agendalx', text: '{not json' })).json().error, 'invalid_json');
  let r = await call('POST', `/api/v1/admin/sources/${id}/imports`, admin, { inputKind: 'agendalx', text: JSON.stringify(FEED) });
  assert.equal(r.statusCode, 201);
  const b1 = r.json().batch;
  assert.deepEqual({ create: b1.summary.create, duplicate: b1.summary.duplicate, invalid: b1.summary.invalid }, { create: 2, duplicate: 1, invalid: 1 });
  const dup = b1.rows.find((x: any) => x.action === 'duplicate');
  assert.equal(dup.sourceRecordId, `agendalx:900001:${D5}`); assert.deepEqual(dup.reasons, ['similar_event_exists', 'mismatch_start', 'mismatch_price']);
  assert.deepEqual(b1.rows.find((x: any) => x.action === 'invalid').reasons, ['time_not_stated']);

  // Terms review stays a human admin step; this test records it as the test admin.
  await call('POST', `/api/v1/admin/sources/${id}/terms-review`, admin, { evidence: 'dados.gov.pt lists CC BY 4.0 (test)' });
  r = await call('POST', `/api/v1/admin/imports/${b1.id}/commit`, admin, { reason: 'Reviewed source and dates' });
  assert.equal(r.statusCode, 200);
  const created = (await pool.query(`SELECT source_id, data_license, source_attribution, description, is_free FROM events WHERE graph_source_id = $1 ORDER BY source_id`, [id])).rows;
  assert.deepEqual(created.map((x: any) => x.source_id), [`agendalx:900001:${D6}`, `agendalx:900004:${D9}`]);
  assert.equal(created[0].data_license, 'CC BY 4.0'); assert.match(created[0].source_attribution, /Município de Lisboa \(CC BY 4.0\)/); assert.equal(created[0].description, '');
  const link = (await pool.query(`SELECT event_id, mismatch, mismatch_checked_at FROM event_source_links WHERE graph_source_id = $1`, [id])).rows;
  assert.equal(link.length, 1); assert.equal(link[0].event_id, ours); assert.deepEqual(link[0].mismatch.map((m: any) => m.field), ['start', 'price']); assert.ok(link[0].mismatch_checked_at);

  // The organizer sees it in their review queue; nothing about the event itself was changed.
  const { reviewQueue } = await import('../src/lib/partnerReview.ts');
  const q1 = await reviewQueue(org);
  assert.equal(q1.sourceMismatches.length, 1); assert.equal(q1.sourceMismatches[0].source_name, 'Agenda Cultural de Lisboa');
  assert.equal((await pool.query('SELECT is_free FROM events WHERE id = $1', [ours])).rows[0].is_free, true);

  // The organizer fixes the listing; the next refresh re-checks and the mismatch clears.
  await pool.query(`UPDATE events SET starts_at = $2, is_free = false WHERE id = $1`, [ours, drag5.startsAt]);
  const { scheduledRefresh } = await import('../src/lib/sourceImport.ts');
  const pagesFor = (u: string) => ({ status: 200, body: new URL(u).searchParams.get('page') === '1' ? JSON.stringify(FEED) : '[]' });
  const failed = (await scheduledRefresh(async (url) => new URL(url).searchParams.get('page') === '1'
    ? pagesFor(url) : { status: 503, body: '' }, 100)).sources.find((s: any) => s.sourceId === id) as any;
  assert.equal(failed.ok, false);
  assert.equal((await reviewQueue(org)).sourceMismatches.length, 1);
  await pool.query("UPDATE graph_sources SET last_refresh_at = NULL, last_refresh=last_refresh - 'retryAt' WHERE id = $1", [id]);
  const ref = (await scheduledRefresh(async (u) => pagesFor(u), 100)).sources.find((s: any) => s.sourceId === id) as any;
  assert.equal(ref.ok, true); assert.equal(ref.inputKind, 'agendalx'); assert.equal(ref.confirmed, 3);
  assert.deepEqual((await pool.query(`SELECT mismatch FROM event_source_links WHERE graph_source_id = $1`, [id])).rows[0].mismatch, []);
  assert.equal((await reviewQueue(org)).sourceMismatches.length, 0);

  // Rollback removes created events and the link; the organizer's event stays.
  r = await call('POST', `/api/v1/admin/imports/${b1.id}/rollback`, admin, { reason: 'Test rollback' });
  assert.equal(r.statusCode, 200); assert.equal(r.json().counts.removed, 2); assert.equal(r.json().counts.unlinked, 1);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM events WHERE id = $1', [ours])).rows[0].n, 1);
});
