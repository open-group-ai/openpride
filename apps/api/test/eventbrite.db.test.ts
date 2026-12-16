import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-09-03 §4 batch C: Eventbrite organization connector contract tests. A fake fetcher stands in for the
// provider — no network, no real token. Shapes follow the public v3 API; all content is synthetic test data.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const eb = await import('../src/lib/eventbrite.ts');
const { ebGet, fetchEventbriteOrg, parseEventbrite, retryAfterSeconds, eventbriteCapability, EventbriteError, setEventbriteFetcherForTests } = eb;

const iso = (days: number, h = 19) => { const d = new Date(Date.now() + days * 86400_000); d.setUTCHours(h, 0, 0, 0); return d.toISOString().replace('.000Z', 'Z'); };
const ev = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: { text: `Queer meetup ${id} (QA synthetic)` }, summary: 'Synthetic', url: `https://www.eventbrite.com/e/qa-synthetic-tickets-${id}`,
  start: { utc: iso(5), timezone: 'Europe/Lisbon' }, end: { utc: iso(5, 21), timezone: 'Europe/Lisbon' },
  status: 'live', listed: true, shareable: true, invite_only: false, online_event: false, is_free: false, currency: 'eur',
  venue: { name: 'Sala Exemplo' }, ...over,
});
const page = (events: unknown[], more: string | null) => JSON.stringify({ events, pagination: { has_more_items: !!more, continuation: more ?? undefined } });
const noSleep = async () => {};

test('parse: exclusions are counted, never staged; only online_event marks online; duplicates collapse', () => {
  const items = [
    ev('1001'), ev('1001', { name: { text: 'dup' } }),
    ev('1002', { online_event: true, venue: null }),
    ev('1003', { venue: null }),
    ev('1004', { online_event: true }),
    ev('1005', { listed: false }), ev('1006', { invite_only: true }), ev('1007', { shareable: false }),
    ev('1008', { is_locked: true }), ev('1009', { status: 'draft' }), ev('1010', { start: null }),
    ev('1011', { url: 'https://zoom.us/j/99887766' }), ev('1012', { url: 'http://www.eventbrite.com/e/x-1012' }),
    { id: 'abc' }, null, ev('1013', { status: 'canceled', is_free: true }),
  ];
  const { rows, excluded } = parseEventbrite(items, 'community');
  assert.deepEqual(rows.map((r) => r.sourceRecordId), ['eventbrite:1001', 'eventbrite:1002', 'eventbrite:1003', 'eventbrite:1004', 'eventbrite:1013']);
  assert.equal(rows[0].title, 'Queer meetup 1001 (QA synthetic)', 'first copy wins');
  assert.deepEqual(excluded, { unlisted: 1, invite_only: 2, password_protected: 1, draft_or_unknown_status: 1, no_start: 1, not_public_url: 2, malformed: 2 });
  const by = Object.fromEntries(rows.map((r) => [r.sourceRecordId.slice(11), r]));
  assert.equal(by['1001'].attendance, 'in_person'); assert.equal(by['1001'].venue, 'Sala Exemplo'); assert.equal(by['1001'].priceStatus, 'unknown');
  assert.equal(by['1002'].attendance, 'online'); assert.equal(by['1002'].venue, null);
  assert.equal(by['1003'].attendance, undefined, 'missing venue is not online evidence'); assert.deepEqual(by['1003'].warnings, ['no_venue_not_online_evidence']);
  assert.deepEqual(by['1004'].warnings, ['hybrid_needs_organizer_confirmation']);
  assert.equal(by['1013'].cancelled, true); assert.equal(by['1013'].isFree, true); assert.equal(by['1013'].priceStatus, 'free');
  for (const r of rows) assert.ok(!JSON.stringify(r).includes('zoom.us'), 'no private access link ever staged');
});

test('Retry-After: seconds, HTTP date, capped, unreadable', () => {
  assert.equal(retryAfterSeconds('30'), 30); assert.equal(retryAfterSeconds('99999'), 3600);
  assert.equal(retryAfterSeconds(new Date(Date.now() + 90_000).toUTCString(), Date.now()) !== null, true);
  assert.equal(retryAfterSeconds('soon'), null); assert.equal(retryAfterSeconds(null), null);
});

test('ebGet: 401/403 pause without retry, 429 keeps Retry-After, 5xx and timeouts retry then fail, bad JSON is invalid_body', async () => {
  const run = async (responses: any[]) => {
    let n = 0;
    const f = async () => { const r = responses[Math.min(n, responses.length - 1)]; n++; if (r instanceof Error) throw r; return r; };
    try { return { ok: await ebGet('https://www.eventbriteapi.com/v3/x', 'tok', f, { sleep: noSleep }), calls: n }; }
    catch (e: any) { assert.ok(e instanceof EventbriteError); return { kind: e.kind, retry: e.retryAfterSec, calls: n }; }
  };
  assert.deepEqual(await run([{ status: 401, body: '' }]), { kind: 'auth', retry: null, calls: 1 });
  assert.deepEqual(await run([{ status: 403, body: '' }]), { kind: 'auth', retry: null, calls: 1 });
  assert.deepEqual(await run([{ status: 429, body: '', retryAfter: '120' }]), { kind: 'rate_limited', retry: 120, calls: 1 });
  assert.deepEqual(await run([{ status: 429, body: '' }]), { kind: 'rate_limited', retry: 60, calls: 1 });
  assert.deepEqual(await run([{ status: 503, body: '' }]), { kind: 'unavailable', retry: null, calls: 3 });
  assert.deepEqual(await run([null]), { kind: 'timeout_or_partial', retry: null, calls: 3 });
  assert.deepEqual(await run([new Error('reset')]), { kind: 'timeout_or_partial', retry: null, calls: 3 });
  assert.deepEqual(await run([{ status: 502, body: '' }, { status: 200, body: '{"ok":1}' }]), { ok: { ok: 1 }, calls: 2 });
  assert.deepEqual(await run([{ status: 200, body: '{"events": [' }]), { kind: 'invalid_body', retry: null, calls: 1 }, 'partial body is never half-used');
  assert.deepEqual(await run([{ status: 404, body: '' }]), { kind: 'not_found', retry: null, calls: 1 });
});

test('pagination: continuation walk, bounded pages, loops and malformed pages fail closed', async () => {
  const urls: string[] = [];
  const pages: Record<string, string> = { '': page([ev('2001'), ev('2002')], 'c1'), c1: page([ev('2002'), ev('2003')], 'c2'), c2: page([ev('2004')], null) };
  const f = async (u: string, bearer: string) => { urls.push(u); assert.equal(bearer, 'tok'); return { status: 200, body: pages[new URL(u).searchParams.get('continuation') ?? ''] }; };
  const r = await fetchEventbriteOrg('12345678901', 'tok', f, { sleep: noSleep });
  assert.equal(r.complete, true); assert.equal(r.pages, 3); assert.equal(r.items.length, 5);
  assert.equal(parseEventbrite(r.items, 'community').rows.length, 4, 'overlap across pages de-duplicated');
  assert.ok(urls.every((u) => u.startsWith('https://www.eventbriteapi.com/v3/organizations/12345678901/events/')));
  assert.ok(urls.every((u) => !u.includes('tok')), 'token never in the URL');

  const capped = await fetchEventbriteOrg('12345678901', 'tok', async (u) => ({ status: 200, body: page([ev(String(3000 + urls.push(u)))], `c${urls.length}`) }), { maxPages: 2 });
  assert.equal(capped.complete, false); assert.equal(capped.pages, 2); assert.ok(capped.continuation, 'resume point kept');

  await assert.rejects(fetchEventbriteOrg('12345678901', 'tok', async () => ({ status: 200, body: page([ev('4001')], 'same') }), { continuation: 'same' }), (e: any) => e.kind === 'invalid_body');
  await assert.rejects(fetchEventbriteOrg('12345678901', 'tok', async () => ({ status: 200, body: '{"events":[]}' })), (e: any) => e.kind === 'invalid_body');
  await assert.rejects(fetchEventbriteOrg('../evil', 'tok', async () => { throw new Error('must not be called'); }), (e: any) => e.kind === 'not_found');
  let second = 0;
  await assert.rejects(fetchEventbriteOrg('12345678901', 'tok', async (u) => (new URL(u).searchParams.get('continuation') ? (second++, { status: 401, body: '' }) : { status: 200, body: page([ev('5001')], 'n') }), { sleep: noSleep }),
    (e: any) => e.kind === 'auth');
  assert.equal(second, 1, 'auth failure mid-walk stops immediately');
});

test('capability is honest: no token → not_configured; token without verified flow → unavailable', () => {
  assert.equal(eventbriteCapability(false, null).status, 'not_configured');
  assert.equal(eventbriteCapability(true, null).status, 'unavailable');
  assert.equal(eventbriteCapability(true, { at: '2026-12-09' }).status, 'available');
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any; let config: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; let cityId = ''; let sourceId = '';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const slug = `ebtest-${stamp}`;
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Eventbrite test','real','{member,admin}') RETURNING id`,
    [`eb-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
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
  ({ config } = await import('../src/config.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  cityId = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`, [slug, `Ebville ${stamp}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  setEventbriteFetcherForTests(null);
  if (sourceId) await pool.query('DELETE FROM events WHERE graph_source_id = $1', [sourceId]);
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('route: not configured → 422; auth → 409 + paused; 429 → Retry-After; preview/commit stages online-only events with an import option', { skip }, async () => {
  const admin = await mkUser();
  const created = await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: 'QA Collective on Eventbrite', kind: 'official_api', owner: 'QA Collective',
    canonicalUrl: 'https://www.eventbrite.com/o/qa-collective-12345678901', license: 'Eventbrite API terms', attribution: 'Eventbrite — QA Collective', refreshPolicy: 'manual' });
  assert.equal(created.statusCode, 201, created.body);
  sourceId = created.json().id;
  const imp = () => call('POST', `/api/v1/admin/sources/${sourceId}/imports`, admin, { inputKind: 'eventbrite', text: '' });

  const saved = config.eventbrite.token;
  config.eventbrite.token = '';
  assert.deepEqual([(await imp()).statusCode, (await imp()).json().error], [422, 'provider_not_configured']);
  config.eventbrite.token = 'test-token-not-real';
  try {
    setEventbriteFetcherForTests(async () => ({ status: 401, body: '' }));
    let r = await imp();
    assert.equal(r.statusCode, 409); assert.equal(r.json().error, 'provider_auth');
    assert.deepEqual((await pool.query('SELECT health, last_error FROM graph_sources WHERE id = $1', [sourceId])).rows[0], { health: 'failing', last_error: 'eventbrite_auth_paused' });

    setEventbriteFetcherForTests(async () => ({ status: 429, body: '', retryAfter: '42' }));
    r = await imp();
    assert.equal(r.statusCode, 429); assert.equal(r.headers['retry-after'], '42');

    setEventbriteFetcherForTests(async (u) => ({ status: 200, body: new URL(u).searchParams.get('continuation')
      ? page([ev('7002', { online_event: true, venue: null }), ev('7003', { listed: false })], null)
      : page([ev('7001')], 'p2') }));
    r = await imp();
    assert.equal(r.statusCode, 201, r.body);
    const batch = r.json().batch;
    assert.deepEqual(batch.rows.map((x: any) => x.sourceRecordId).sort(), ['eventbrite:7001', 'eventbrite:7002'], 'unlisted never staged');
    assert.ok(!JSON.stringify(batch).includes('7003'));

    await call('POST', `/api/v1/admin/sources/${sourceId}/terms-review`, admin, { evidence: 'Organization authorization (test)' });
    r = await call('POST', `/api/v1/admin/imports/${batch.id}/commit`, admin, { reason: 'Reviewed source and dates' });
    assert.equal(r.statusCode, 200, r.body);
    const evs = (await pool.query(`SELECT e.source_id, e.city, e.country, e.city_id, e.venue_name, o.mode, o.registration, o.action_url, o.source
        FROM events e LEFT JOIN event_attendance_options o ON o.event_id = e.id WHERE e.graph_source_id = $1 ORDER BY e.source_id`, [sourceId])).rows;
    assert.equal(evs.length, 2);
    const [inPerson, online] = evs;
    assert.equal(inPerson.source_id, 'eventbrite:7001'); assert.equal(inPerson.city_id, cityId); assert.equal(inPerson.mode, 'in_person');
    assert.equal(online.source_id, 'eventbrite:7002'); assert.equal(online.city, null); assert.equal(online.country, null); assert.equal(online.city_id, null);
    assert.equal(online.mode, 'online'); assert.equal(online.source, 'import'); assert.equal(online.action_url, 'https://www.eventbrite.com/e/qa-synthetic-tickets-7002');

    // The provider drops online_event on 7002 and gives it a venue: our imported online option is withdrawn (with
    // history), an in-person option replaces it and the source city comes back. An organizer's own online option on
    // 7001 is never touched by the provider's "false".
    const id7001 = (await pool.query(`SELECT id FROM events WHERE graph_source_id = $1 AND source_id = 'eventbrite:7001'`, [sourceId])).rows[0].id;
    const id7002 = (await pool.query(`SELECT id FROM events WHERE graph_source_id = $1 AND source_id = 'eventbrite:7002'`, [sourceId])).rows[0].id;
    await pool.query(`INSERT INTO event_attendance_options(event_id, mode, source) VALUES ($1, 'online', 'organizer')`, [id7001]);
    setEventbriteFetcherForTests(async () => ({ status: 200, body: page([ev('7001'), ev('7002')], null) }));
    r = await imp();
    assert.equal(r.statusCode, 201, r.body);
    const b2 = r.json().batch;
    const row7002 = b2.rows.find((x: any) => x.sourceRecordId === 'eventbrite:7002');
    assert.equal(row7002.action, 'update'); assert.ok(row7002.reasons.includes('attendance_withdrawn'), JSON.stringify(row7002.reasons));
    r = await call('POST', `/api/v1/admin/imports/${b2.id}/commit`, admin, { reason: 'Reviewed source and dates' });
    assert.equal(r.statusCode, 200, r.body);
    const modes = async (id: string) => (await pool.query('SELECT mode, source FROM event_attendance_options WHERE event_id = $1 ORDER BY mode', [id])).rows;
    assert.deepEqual(await modes(id7002), [{ mode: 'in_person', source: 'import' }]);
    assert.deepEqual(await modes(id7001), [{ mode: 'in_person', source: 'import' }, { mode: 'online', source: 'organizer' }]);
    assert.equal((await pool.query('SELECT city_id FROM events WHERE id = $1', [id7002])).rows[0].city_id, cityId);
    assert.deepEqual((await pool.query('SELECT mode, source, prior->>\'action_url\' AS url FROM event_option_withdrawals WHERE event_id = $1', [id7002])).rows,
      [{ mode: 'online', source: 'import', url: 'https://www.eventbrite.com/e/qa-synthetic-tickets-7002' }]);

    // Rolling the batch back restores the imported online option and the online-only place.
    r = await call('POST', `/api/v1/admin/imports/${b2.id}/rollback`, admin, { reason: 'QA synthetic rollback' });
    assert.equal(r.statusCode, 200, r.body);
    assert.ok((await modes(id7002)).some((o: any) => o.mode === 'online' && o.source === 'import'));
    assert.equal((await pool.query('SELECT city_id FROM events WHERE id = $1', [id7002])).rows[0].city_id, null);
  } finally {
    config.eventbrite.token = saved;
    setEventbriteFetcherForTests(null);
  }
});
