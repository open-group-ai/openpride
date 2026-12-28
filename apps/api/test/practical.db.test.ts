import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { summarizePractical } from '@openpride/shared';
// OP-EVO-2026-12-09-01 §3: Before-you-go evidence, compare, rules shortlist, organizer attestation, admin health, kill switch.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any; let resetFlag: () => void;
const users: string[] = []; const places: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Practical test','real',$2, now()) RETURNING id`,
    [`practical-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const ip = () => `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload, remoteAddress: ip() });
const skip = !enabled && 'no local test database';
const CITY = `Practicalville ${randomBytes(2).toString('hex')}`;
const inDays = (d: number) => new Date(Date.now() + d * 86400_000).toISOString();
async function mkEvent(owner: string, o: { days: number; access?: string[]; status?: string; placeId?: string | null; verified?: string }) {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, accessibility, last_verified_at, place_id, source_url)
    VALUES ($1,$2,$3,'community',$4,$5,'Europe/Lisbon',$6,'PT',$7,'public','Test venue',$8, $9, $10, 'https://organizer.example/event') RETURNING id`,
    [`practical-${randomBytes(5).toString('hex')}`, owner, `Practical ${randomBytes(2).toString('hex')}`, inDays(o.days), inDays(o.days + 0.1), CITY, o.status ?? 'published',
      o.access ?? [], o.verified ?? new Date().toISOString(), o.placeId ?? null])).rows[0].id as string;
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  ({ resetPracticalFlagCache: resetFlag } = await import('../src/lib/practical.ts'));
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query(`DELETE FROM feature_flags WHERE key = 'practical_facts' AND note = 'test'`);
  await pool.query(`INSERT INTO feature_flags(key, enabled, note) VALUES ('practical_facts', true, 'Before-you-go evidence, compare and shortlist; off = hidden everywhere') ON CONFLICT (key) DO UPDATE SET enabled = true`);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM places WHERE id = ANY($1)', [places]);
  await pool.query('DELETE FROM audit_events WHERE actor_id = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('summary rules: venue claims never confirm an event; stale, conflicting and legacy tags', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const s = summarizePractical({
    facts: [
      { field: 'seating', value: 'yes', provider: 'organizer', source_label: 'Org', observed_at: '2026-12-01T00:00:00Z', review_state: 'approved' },
      { field: 'seating', value: 'no', provider: 'agendalx', source_label: 'AgendaLX', observed_at: '2026-12-02T00:00:00Z', review_state: 'approved' },
      { field: 'quiet_space', value: 'yes', provider: 'organizer', source_label: 'Org', observed_at: '2025-01-01T00:00:00Z', review_state: 'approved' },
      { field: 'captions', value: 'yes', provider: 'organizer', source_label: 'Org', observed_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-05T00:00:00Z', review_state: 'approved' },
      { field: 'sign_language', value: 'yes', provider: 'organizer', source_label: 'Org', observed_at: '2026-12-01T00:00:00Z', review_state: 'pending' },
    ],
    legacyTags: ['accessible_toilet'], legacyObservedAt: '2026-12-08T00:00:00Z', legacyLabel: 'Org',
    venue: { step_free: { value: true, evidence: 'Ramp at main door', checkedAt: '2026-11-01' } }, now,
  });
  const st = Object.fromEntries(s.fields.map((f) => [f.field, f.status]));
  assert.deepEqual(st, { step_free: 'venue_only', accessible_toilet: 'confirmed', seating: 'conflicting', quiet_space: 'stale', captions: 'stale', sign_language: 'unknown' });
  assert.equal(s.fields.find((f) => f.field === 'step_free')!.venue!.evidence, 'Ramp at main door');
  assert.equal(s.nextAction.kind, 'support');
});

test('event detail, compare, organizer attestation and shortlist', { skip }, async () => {
  const org = await mkUser(); const other = await mkUser();
  const place = (await pool.query(`INSERT INTO places(slug, name, kind, city_id, accessibility, status) SELECT $1, 'Venue', 'venue', id, $2, 'active' FROM cities LIMIT 1 RETURNING id`,
    [`practical-place-${randomBytes(3).toString('hex')}`, { step_free: { value: true, evidence: 'Level entrance', checkedAt: '2026-11-01' } }])).rows[0]?.id ?? null;
  if (place) places.push(place);
  const a = await mkEvent(org.id, { days: 2, placeId: place });
  const b = await mkEvent(org.id, { days: 3, access: ['step_free'] });
  const c = await mkEvent(org.id, { days: 4 });
  const draft = await mkEvent(org.id, { days: 5, status: 'draft' });

  // Venue-only claim on A stays separate from the event status.
  const d = (await call('GET', `/api/v1/events/${a}`, null)).json();
  const sf = d.event.practical.fields.find((f: any) => f.field === 'step_free');
  if (place) { assert.equal(sf.status, 'venue_only'); assert.equal(sf.venue.value, true); } else assert.equal(sf.status, 'unknown');
  assert.equal(d.event.practical.nextAction.kind, 'source');

  // Only the editor can attest; others get 404, guests 401.
  assert.equal((await call('PUT', `/api/v1/organize/events/${a}/practical`, other, { facts: [{ field: 'step_free', value: 'yes' }] })).statusCode, 404);
  assert.equal((await call('PUT', `/api/v1/organize/events/${a}/practical`, null, { facts: [{ field: 'step_free', value: 'yes' }] })).statusCode, 401);
  assert.equal((await call('PUT', `/api/v1/organize/events/${a}/practical`, org, { facts: [{ field: 'step_free', value: 'maybe' }] })).statusCode, 400);
  assert.equal((await call('PUT', `/api/v1/organize/events/${a}/practical`, org, { facts: [{ field: 'step_free', value: 'yes', sourceUrl: 'javascript:alert(1)' }] })).statusCode, 400);
  const put = await call('PUT', `/api/v1/organize/events/${a}/practical`, org, { facts: [{ field: 'step_free', value: 'yes', note: 'Ramp at side door' }, { field: 'seating', value: 'no' }] });
  assert.equal(put.statusCode, 200);
  const pr = put.json().practical.fields;
  assert.equal(pr.find((f: any) => f.field === 'step_free').status, 'confirmed');
  assert.equal(pr.find((f: any) => f.field === 'seating').status, 'not_available');
  // Idempotent replay bumps the revision but keeps one row per field/provider.
  await call('PUT', `/api/v1/organize/events/${a}/practical`, org, { facts: [{ field: 'step_free', value: 'yes', note: 'Ramp at side door' }] });
  const rows = (await pool.query(`SELECT field, revision FROM event_practical_facts WHERE event_id = $1 ORDER BY field`, [a])).rows;
  assert.deepEqual(rows.map((r: any) => [r.field, r.revision]), [['seating', 1], ['step_free', 2]]);
  assert.deepEqual((await pool.query('SELECT accessibility FROM events WHERE id = $1', [a])).rows[0].accessibility, ['step_free']);

  // Compare: max three, published only, order kept, unpublished reported.
  assert.equal((await call('GET', `/api/v1/events/compare?ids=${[a, b, c, draft].join(',')}`, null)).statusCode, 400);
  const cmp = (await call('GET', `/api/v1/events/compare?ids=${[c, a, draft].join(',')}`, null)).json();
  assert.deepEqual(cmp.events.map((e: any) => e.id), [c, a]);
  assert.deepEqual(cmp.unavailable, [draft]);
  assert.ok(cmp.events.every((e: any) => !('address_private' in e)));

  // Shortlist (guest): explicit "no" is excluded, confirmed ranks first, uncertainty is explained.
  const sl = await call('POST', '/api/v1/discover/shortlist', null, { needs: ['step_free', 'seating'], city: CITY });
  assert.equal(sl.statusCode, 200);
  const body = sl.json();
  assert.equal(body.source, 'rules');
  const ids = body.matches.map((m: any) => m.event.id);
  assert.ok(!ids.includes(a), 'event with seating=no is excluded');
  assert.equal(ids[0], b, 'legacy step-free tag (organizer statement) ranks first');
  assert.deepEqual(body.matches[0].criteria.map((x: any) => x.match), ['match', 'uncertain']);
  assert.ok(ids.includes(c) && !ids.includes(draft));
  const sl2 = (await call('POST', '/api/v1/discover/shortlist', null, { needs: ['step_free'], city: CITY, exclude: [b] })).json();
  assert.ok(!sl2.matches.some((m: any) => m.event.id === b));
  assert.equal((await call('POST', '/api/v1/discover/shortlist', null, { needs: ['wings'], city: CITY })).statusCode, 400);
  assert.equal((await call('POST', '/api/v1/discover/shortlist', null, { needs: ['seating'], disability: 'x' })).statusCode, 400, 'unknown keys rejected');

  // Needs are never persisted: no audit or analytics rows carry them.
  const leaked = (await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE created_at > now() - interval '2 minutes' AND action NOT LIKE 'event.practical_%' AND meta::text ILIKE '%seating%'`)).rows[0].n;
  assert.equal(leaked, 0);
  const counted = (await pool.query(`SELECT count(*)::int AS n FROM analytics_daily WHERE event ILIKE '%seating%' OR event ILIKE '%step_free%'`)).rows[0].n;
  assert.equal(counted, 0);

  // Withdraw removes the organizer fact and the matching tag.
  await call('PUT', `/api/v1/organize/events/${a}/practical`, org, { facts: [{ field: 'step_free', value: null }] });
  const after = (await call('GET', `/api/v1/events/${a}`, null)).json().event.practical.fields.find((f: any) => f.field === 'step_free');
  assert.equal(after.status, place ? 'venue_only' : 'unknown');
});

test('a member asks the organiser about one detail without being named, and hears the answer', { skip }, async () => {
  const org = await mkUser(); const ann = await mkUser(); const bo = await mkUser();
  const id = await mkEvent(org.id, { days: 6, access: ['seating'] });
  const ask = (u: any, field = 'step_free', event = id) => call('POST', `/api/v1/events/${event}/access-questions`, u, { field });
  const access = async (u: any) => (await call('GET', `/api/v1/events/${id}`, u)).json().viewer.access;
  const notes = async (u: any, kind: string) => (await pool.query('SELECT payload FROM notifications WHERE user_id = $1 AND kind = $2', [u.id, kind])).rows.map((r: any) => r.payload);

  assert.deepEqual(await access(null), { canAsk: true, asked: [] });
  assert.equal(await access(org), null, 'organisers answer, they do not ask');
  assert.equal((await ask(null)).statusCode, 401);
  assert.equal((await ask(org)).statusCode, 404);
  assert.equal((await ask(ann, 'wings')).statusCode, 400);
  assert.equal((await ask(ann, 'seating')).statusCode, 409, 'already confirmed');
  assert.deepEqual((await ask(ann)).json(), { ok: true, canAsk: true, asked: ['step_free'] });
  assert.equal((await ask(ann)).statusCode, 200, 'asking again changes nothing');
  assert.equal((await ask(bo)).statusCode, 200);
  assert.equal((await ask(bo, 'captions')).statusCode, 200);
  assert.deepEqual(await access(ann), { canAsk: true, asked: ['step_free'] });

  // My needs offers the same question, and never on somebody's own event.
  const card = async (u: any) => (await call('POST', '/api/v1/discover/shortlist', u, { needs: ['quiet_space'], city: CITY })).json().matches.find((m: any) => m.event.id === id)?.access;
  assert.deepEqual(await card(bo), { canAsk: true, asked: ['captions', 'step_free'] });
  assert.deepEqual(await card(null), { canAsk: true, asked: [] });
  assert.deepEqual(await card(org), { canAsk: false, asked: [] });

  // One unread notice for the organiser, with the event only: no detail, count or name.
  const told = await notes(org, 'event.access_asked');
  assert.equal(told.length, 1);
  assert.deepEqual(Object.keys(told[0]).sort(), ['eventId', 'title']);
  const view = await call('GET', `/api/v1/organize/events/${id}/practical`, org);
  assert.deepEqual(view.json().asked, ['captions', 'step_free']);
  assert.ok(!view.body.includes(ann.id) && !view.body.includes(bo.id));
  const kept = (await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE actor_id = ANY($1)`, [[ann.id, bo.id]])).rows[0].n;
  assert.equal(kept, 0);
  assert.deepEqual((await call('GET', '/api/v1/me/export', bo)).json().access_questions.map((x: any) => x.field).sort(), ['captions', 'step_free']);

  // The answer reaches both people and removes their question. The other question stays.
  assert.equal((await call('PUT', `/api/v1/organize/events/${id}/practical`, org, { facts: [{ field: 'step_free', value: 'no' }] })).statusCode, 200);
  assert.deepEqual([(await notes(ann, 'event.access_answered')).length, (await notes(bo, 'event.access_answered')).length], [1, 1]);
  assert.deepEqual(Object.keys((await notes(ann, 'event.access_answered'))[0]).sort(), ['eventId', 'title']);
  assert.deepEqual((await pool.query('SELECT field, user_id FROM event_access_questions WHERE event_id = $1', [id])).rows, [{ field: 'captions', user_id: bo.id }]);

  // Private and past events take no questions; the clean-up drops what is left once an event starts.
  const hidden = await mkEvent(org.id, { days: 6 });
  await pool.query(`UPDATE events SET visibility = 'private' WHERE id = $1`, [hidden]);
  assert.equal((await ask(ann, 'step_free', hidden)).statusCode, 404);
  await pool.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [id]);
  assert.equal((await ask(ann, 'captions')).statusCode, 404);
  await (await import('../src/lib/accessQuestions.ts')).pruneAccessQuestions();
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM event_access_questions WHERE event_id = $1', [id])).rows[0].n, 0);
});

test('shortlist honors Lisbon calendar days and rejects impossible dates', { skip }, async () => {
  const org = await mkUser();
  const id = await mkEvent(org.id, { days: 3 });
  const year = new Date().getUTCFullYear() + 1;
  const day = `${year}-07-05`;
  const search = (date: string) => call('POST', '/api/v1/discover/shortlist', null,
    { needs: ['seating'], city: 'Lisbon', from: date, to: date });
  await pool.query(`UPDATE events SET city='Lisboa', timezone='Europe/Lisbon', ends_at=NULL,
    starts_at=($2::date + time '00:15') AT TIME ZONE 'Europe/Lisbon' WHERE id=$1`, [id, day]);
  const result = (await search(day)).json();
  assert.equal(result.criteria.city, 'Lisboa');
  assert.ok(result.matches.some((m: any) => m.event.id === id));
  assert.ok(!(await search(`${year}-07-04`)).json().matches.some((m: any) => m.event.id === id));
  assert.equal((await search(`${year}-02-30`)).statusCode, 400);
});

test('moderator dispute, admin health and kill switch', { skip }, async () => {
  const org = await mkUser(); const mod = await mkUser('{member,moderator}');
  const e = await mkEvent(org.id, { days: 2 });
  await call('PUT', `/api/v1/organize/events/${e}/practical`, org, { facts: [{ field: 'quiet_space', value: 'yes' }] });
  const fact = (await pool.query(`SELECT id FROM event_practical_facts WHERE event_id = $1`, [e])).rows[0].id;
  assert.equal((await call('PATCH', `/api/v1/admin/practical-facts/${fact}`, org, { reviewState: 'disputed', reason: 'Venue says otherwise' })).statusCode, 403);
  assert.equal((await call('PATCH', `/api/v1/admin/practical-facts/${fact}`, mod, { reviewState: 'disputed', reason: 'Venue says otherwise' })).statusCode, 200);
  const st = (await call('GET', `/api/v1/events/${e}`, null)).json().event.practical.fields.find((f: any) => f.field === 'quiet_space').status;
  assert.equal(st, 'conflicting');
  const h = (await call('GET', '/api/v1/admin/practical-health', mod)).json();
  assert.ok(h.byField.quiet_space.conflicting >= 1);
  assert.ok(h.review.disputed >= 1);
  assert.equal((await call('GET', '/api/v1/admin/practical-health', org)).statusCode, 403);

  await pool.query(`INSERT INTO feature_flags(key, enabled, note) VALUES ('practical_facts', false, 'test') ON CONFLICT (key) DO UPDATE SET enabled = false, note = 'test'`);
  resetFlag();
  assert.equal((await call('GET', `/api/v1/events/${e}`, null)).json().event.practical, null);
  assert.equal((await call('POST', '/api/v1/discover/shortlist', null, { needs: ['seating'] })).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/events/compare?ids=${e}`, null)).statusCode, 404);
  await pool.query(`UPDATE feature_flags SET enabled = true WHERE key = 'practical_facts'`);
  resetFlag();
  assert.notEqual((await call('GET', `/api/v1/events/${e}`, null)).json().event.practical, null);
});

test('review fixes: moderator decisions stick; withdrawn tags never resurface as confirmed', { skip }, async () => {
  const org = await mkUser(); const mod = await mkUser('{member,moderator}');
  const e = await mkEvent(org.id, { days: 2 });
  const statusOf = async (f: string) => (await call('GET', `/api/v1/events/${e}`, null)).json().event.practical.fields.find((x: any) => x.field === f).status;
  await call('PUT', `/api/v1/organize/events/${e}/practical`, org, { facts: [{ field: 'step_free', value: 'yes' }, { field: 'seating', value: 'yes' }] });
  const fact = async (f: string) => (await pool.query(`SELECT id, review_state FROM event_practical_facts WHERE event_id = $1 AND field = $2`, [e, f])).rows[0];
  // Moderator withdraws: tag removed, and the legacy fallback cannot bring a "yes" back.
  await call('PATCH', `/api/v1/admin/practical-facts/${(await fact('step_free')).id}`, mod, { reviewState: 'withdrawn', reason: 'Organizer could not confirm' });
  assert.equal(await statusOf('step_free'), 'unknown');
  assert.ok(!(await pool.query('SELECT accessibility FROM events WHERE id = $1', [e])).rows[0].accessibility.includes('step_free'));
  // Even if an old event-form save re-adds the tag, the withdrawn organizer row still suppresses it.
  await pool.query(`UPDATE events SET accessibility = array_append(accessibility, 'step_free'), last_verified_at = now() WHERE id = $1`, [e]);
  assert.equal(await statusOf('step_free'), 'unknown');
  // Moderator disputes seating; the organizer's next save goes back to review instead of self-approving.
  await call('PATCH', `/api/v1/admin/practical-facts/${(await fact('seating')).id}`, mod, { reviewState: 'disputed', reason: 'Venue says no chairs' });
  const again = (await call('PUT', `/api/v1/organize/events/${e}/practical`, org, { facts: [{ field: 'seating', value: 'yes', note: 'We will bring chairs' }] })).json();
  assert.deepEqual(again.pendingReview, ['seating']);
  assert.equal((await fact('seating')).review_state, 'pending');
  assert.equal(await statusOf('seating'), 'unknown', 'pending facts are not shown as confirmed');
  // A moderator approval publishes it.
  await call('PATCH', `/api/v1/admin/practical-facts/${(await fact('seating')).id}`, mod, { reviewState: 'approved', reason: 'Organizer confirmed by email' });
  assert.equal(await statusOf('seating'), 'confirmed');
  // Organizer routes honour the kill switch too.
  await pool.query(`INSERT INTO feature_flags(key, enabled, note) VALUES ('practical_facts', false, 'test') ON CONFLICT (key) DO UPDATE SET enabled = false, note = 'test'`);
  resetFlag();
  assert.equal((await call('GET', `/api/v1/organize/events/${e}/practical`, org)).statusCode, 404);
  await pool.query(`UPDATE feature_flags SET enabled = true WHERE key = 'practical_facts'`);
  resetFlag();
});
