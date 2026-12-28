import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-06-01 §2.2 member activation: onboarding, topic follows, explained recommendations, opt-in alerts.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { inQuietHours, isoWeek, prefsOf, localParts } = await import('../src/lib/activation.ts');

test('quiet hours: same-day and across midnight, disabled when incomplete', () => {
  const at = (iso: string) => new Date(iso);
  const night = { quietStart: '22:00', quietEnd: '08:00' };
  assert.equal(inQuietHours(night, at('2027-01-10T23:30:00Z'), 'Europe/Lisbon'), true);
  assert.equal(inQuietHours(night, at('2027-01-10T07:59:00Z'), 'Europe/Lisbon'), true);
  assert.equal(inQuietHours(night, at('2027-01-10T08:00:00Z'), 'Europe/Lisbon'), false);
  assert.equal(inQuietHours(night, at('2027-07-10T21:30:00Z'), 'Europe/Lisbon'), true); // 22:30 summer time
  assert.equal(inQuietHours({ quietStart: '13:00', quietEnd: '14:00' }, at('2027-01-10T13:15:00Z'), 'Europe/Lisbon'), true);
  assert.equal(inQuietHours({ quietStart: '22:00', quietEnd: null }, at('2027-01-10T23:30:00Z'), 'Europe/Lisbon'), false);
});

test('ISO weeks and local dates', () => {
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
  assert.equal(isoWeek('2027-01-04'), '2027-W01');
  assert.equal(isoWeek('2026-12-31'), '2026-W53');
  assert.equal(isoWeek('2027-06-07'), '2027-W23');
  assert.equal(localParts(new Date('2027-01-10T23:30:00Z'), 'Europe/Madrid').date, '2027-01-11');
});

test('alert prefs default to opt-in, tolerate old shapes and reject bad times', () => {
  assert.deepEqual(prefsOf(null), { quietStart: null, quietEnd: null, digest: 'off', reminders: false, eventChanges: true });
  assert.equal(prefsOf({ digest: 'weekly', quietStart: null, quietEnd: null }).reminders, false);
  assert.equal(prefsOf({ digest: 'weekly', quietStart: '25:00', quietEnd: null }).digest, 'off'); // invalid → safe defaults
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any; let act: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; const cities: string[] = []; const orgs: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(extra: Record<string, unknown> = {}) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, notification_prefs) VALUES ($1,'Activation test','real',$2) RETURNING id`,
    [`act-${randomBytes(4).toString('hex')}@mail.pt`, extra.prefs ?? { quietStart: null, quietEnd: null, digest: 'off' }])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
async function mkCity(tag: string) {
  const r = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id, slug, name`,
    [`act-${tag}-${stamp}`, `Activ${tag} ${stamp}`])).rows[0];
  cities.push(r.id); return r;
}
async function mkEvent(city: any, title: string, category: string, hours: number, extra: Record<string, unknown> = {}) {
  return (await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, visibility, city_id, org_id, accessibility)
    VALUES ($1,$2,$3, now() + make_interval(hours => $4::int),'Europe/Lisbon',$5,'PT','published','public',$6,$7,$8) RETURNING id`,
    [`act-${randomBytes(5).toString('hex')}`, title, category, hours, city.name, city.id, extra.org ?? null, extra.access ?? '{}'])).rows[0].id;
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  act = await import('../src/lib/activation.ts');
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE city_id = ANY($1)', [cities]);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM cities WHERE id = ANY($1)', [cities]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('onboarding: guests refused, skip is one click, completion sets follows without sensitive fields', { skip }, async () => {
  const city = await mkCity('a'); const u = await mkUser();
  assert.equal((await call('PUT', '/api/v1/me/onboarding', null, { skipped: true })).statusCode, 401);
  let r = await call('PUT', '/api/v1/me/onboarding', u, { skipped: true });
  assert.equal(r.statusCode, 200, r.body); assert.equal(r.json().user.onboarding.done, true); assert.equal(r.json().user.onboarding.skipped, true);
  assert.equal((await call('PUT', '/api/v1/me/onboarding', u, { citySlug: 'nowhere-xyz' })).json().error, 'unknown_city');
  assert.equal((await call('PUT', '/api/v1/me/onboarding', u, { categories: ['not-a-category'] })).statusCode, 400);
  assert.equal((await call('PUT', '/api/v1/me/onboarding', u, { role: 'admin' })).statusCode, 400); // a role preference can never grant permissions
  r = await call('PUT', '/api/v1/me/onboarding', u, { citySlug: city.slug, categories: ['culture', 'wellbeing'], accessibility: ['step_free'], role: 'organizer', locale: 'es' });
  assert.equal(r.statusCode, 200);
  const me = r.json().user;
  assert.equal(me.city, city.name); assert.equal(me.locale, 'es'); assert.deepEqual(me.interests, ['culture', 'wellbeing']);
  assert.equal(me.onboarding.role, 'organizer'); assert.deepEqual(me.onboarding.accessibility, ['step_free']); assert.equal(me.onboarding.skipped, false);
  assert.deepEqual(me.roles, ['member']);
  assert.equal(me.pronouns ?? null, null);
  const f = (await call('GET', '/api/v1/me/follows', u)).json();
  assert.deepEqual(f.cities.map((c: any) => c.slug), [city.slug]); assert.deepEqual(f.categories, ['culture', 'wellbeing']);
  // Re-running replaces the topic set rather than accumulating it.
  await call('PUT', '/api/v1/me/onboarding', u, { categories: ['party'] });
  assert.deepEqual((await call('GET', '/api/v1/me/follows', u)).json().categories, ['party']);
});

test('follows + for-you: explicit reasons, RSVPed events excluded, follow validation', { skip }, async () => {
  const a = await mkCity('b'); const b = await mkCity('c'); const u = await mkUser();
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind, city, country) VALUES ($1,'Act Org','community',$2,'PT') RETURNING id`, [`act-org-${stamp}`, b.name])).rows[0].id; orgs.push(org);
  const eCulture = await mkEvent(a, 'Culture night', 'culture', 48, { access: ['step_free'] });
  const eParty = await mkEvent(a, 'Party night', 'party', 50);
  const eOtherCity = await mkEvent(b, 'Elsewhere culture', 'culture', 52);
  const eOrg = await mkEvent(b, 'Org meetup', 'community', 54, { org });
  const eGoing = await mkEvent(a, 'Already going', 'culture', 56);
  const eFar = await mkEvent(a, 'Far future', 'culture', 24 * 40);
  await pool.query(`INSERT INTO rsvps(event_id, user_id, status) VALUES ($1,$2,'going')`, [eGoing, u.id]);
  await pool.query(`UPDATE users SET onboarding = onboarding || '{"accessibility":["step_free"]}' WHERE id = $1`, [u.id]);

  assert.equal((await call('PUT', '/api/v1/me/follows/city/does-not-exist', u)).statusCode, 404);
  assert.equal((await call('PUT', '/api/v1/me/follows/category/nsfw', u)).statusCode, 404);
  assert.equal((await call('PUT', '/api/v1/me/follows/group/x', u)).statusCode, 404);
  assert.equal((await call('PUT', `/api/v1/me/follows/city/${a.slug}`, null)).statusCode, 401);
  assert.equal((await call('PUT', `/api/v1/me/follows/city/${a.slug}`, u)).statusCode, 200);
  assert.equal((await call('PUT', `/api/v1/me/follows/city/${a.slug}`, u)).statusCode, 200); // idempotent

  // City only → everything in that city (except RSVPed / too far).
  let ids = (await act.forYou(u.id)).map((e: any) => e.id);
  assert.ok(ids.includes(eCulture) && ids.includes(eParty)); assert.ok(!ids.includes(eGoing) && !ids.includes(eFar) && !ids.includes(eOtherCity));
  // City + category → only that category in the city; followed org events anywhere.
  await call('PUT', '/api/v1/me/follows/category/culture', u);
  await call('PUT', `/api/v1/me/follows/organization/${org}`, u);
  const rec = (await call('GET', '/api/v1/me/home', u)).json().forYou;
  ids = rec.map((e: any) => e.id);
  assert.ok(ids.includes(eCulture) && ids.includes(eOrg)); assert.ok(!ids.includes(eParty) && !ids.includes(eOtherCity));
  assert.equal(rec[0].id, eOrg); // followed organization first
  assert.deepEqual(rec.find((e: any) => e.id === eCulture).why, ['city', 'category', 'accessible']);
  assert.deepEqual(rec.find((e: any) => e.id === eOrg).why, ['org']);
  // No city → category anywhere.
  await call('DELETE', `/api/v1/me/follows/city/${a.slug}`, u);
  ids = (await act.forYou(u.id)).map((e: any) => e.id);
  assert.ok(ids.includes(eCulture) && ids.includes(eOtherCity)); assert.ok(!ids.includes(eParty));
});

test('reminders: opt-in only, once per event, quiet hours suppress push but keep in-app', { skip }, async () => {
  const c = await mkCity('d');
  const on = await mkUser({ prefs: { quietStart: null, quietEnd: null, digest: 'off', reminders: true } });
  const off = await mkUser();
  const ev = await mkEvent(c, 'Tomorrow meetup', 'community', 20);
  const later = await mkEvent(c, 'Next week', 'community', 24 * 6);
  for (const u of [on, off]) for (const e of [ev, later]) await pool.query(`INSERT INTO rsvps(event_id, user_id, status) VALUES ($1,$2,'going')`, [e, u.id]);
  await act.runReminders(); await act.runReminders();
  const n = async (uid: string) => (await pool.query(`SELECT payload->>'eventId' AS e FROM notifications WHERE user_id = $1 AND kind = 'event.reminder'`, [uid])).rows.map((r: any) => r.e);
  assert.deepEqual(await n(on.id), [ev]); assert.deepEqual(await n(off.id), []);

  await pool.query(`UPDATE users SET notification_prefs = '{"quietStart":"00:00","quietEnd":"23:59","digest":"off","reminders":true,"eventChanges":true}' WHERE id = $1`, [on.id]);
  assert.equal(await act.pushAllowed(on.id, 'event.reminder'), false);
  await pool.query(`UPDATE users SET notification_prefs = '{"quietStart":null,"quietEnd":null,"digest":"off","eventChanges":false}' WHERE id = $1`, [on.id]);
  assert.equal(await act.pushAllowed(on.id, 'event.cancelled'), false);
  assert.equal(await act.pushAllowed(on.id, 'group.invited'), true);
});

test('digest: only when opted in and something matches, once per period, unsubscribe via token', { skip }, async () => {
  const c = await mkCity('e');
  const weekly = await mkUser({ prefs: { quietStart: null, quietEnd: null, digest: 'weekly' } });
  const empty = await mkUser({ prefs: { quietStart: null, quietEnd: null, digest: 'weekly' } });
  await call('PUT', `/api/v1/me/follows/city/${c.slug}`, weekly);
  await mkEvent(c, 'Digest picnic', 'community', 30);
  const at = new Date(); at.setUTCHours(12, 0, 0, 0); // midday Lisbon: past 09:00
  await act.runDigests(at); await act.runDigests(at);
  const d = (await pool.query(`SELECT user_id, items, channels FROM alert_deliveries WHERE kind = 'digest' AND user_id = ANY($1)`, [[weekly.id, empty.id]])).rows;
  assert.equal(d.find((x: any) => x.user_id === weekly.id).items, 1); assert.deepEqual(d.find((x: any) => x.user_id === weekly.id).channels, ['in_app']);
  assert.equal(d.find((x: any) => x.user_id === empty.id).items, 0);
  const notes = async (uid: string) => (await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND kind = 'digest.ready'`, [uid])).rows[0].n;
  assert.equal(await notes(weekly.id), 1); assert.equal(await notes(empty.id), 0);
  const prev = (await call('GET', '/api/v1/me/digest-preview', weekly)).json();
  assert.equal(prev.days, 7); assert.equal(prev.events.length, 1); assert.equal(prev.last.items, 1);

  await pool.query(`UPDATE users SET unsubscribe_token = $2 WHERE id = $1`, [weekly.id, `tok-${stamp}-abcdefgh`]);
  assert.equal((await call('POST', '/api/v1/unsubscribe', null, { token: 'nope-nope-nope-nope' })).statusCode, 404);
  assert.equal((await call('POST', '/api/v1/unsubscribe', null, { token: `tok-${stamp}-abcdefgh` })).statusCode, 200);
  const p = (await pool.query('SELECT notification_prefs AS p FROM users WHERE id = $1', [weekly.id])).rows[0].p;
  assert.equal(p.digest, 'off');

  // The unsubscribe button of a mail app: a form, no session, no page. Opening the same address changes nothing.
  await pool.query(`UPDATE users SET notification_prefs = notification_prefs || '{"digest":"weekly"}' WHERE id = $1`, [weekly.id]);
  const digest = async () => (await pool.query(`SELECT notification_prefs->>'digest' AS d FROM users WHERE id = $1`, [weekly.id])).rows[0].d;
  const url = (tok: string) => `/api/v1/unsubscribe/mail?token=${tok}`;
  const opened = await app.inject({ method: 'GET', url: url(`tok-${stamp}-abcdefgh`) });
  assert.equal(opened.statusCode, 302); assert.match(opened.headers.location, /\/unsubscribe\?token=tok-/); assert.equal(await digest(), 'weekly');
  const press = (tok: string) => app.inject({ method: 'POST', url: url(tok), headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'List-Unsubscribe=One-Click' });
  assert.equal((await press('nope-nope-nope-nope')).statusCode, 404); assert.equal(await digest(), 'weekly');
  assert.equal((await press(`tok-${stamp}-abcdefgh`)).statusCode, 200); assert.equal(await digest(), 'off');
});

test('weekend digest respects quiet time, combines searches and follows once and excludes demo and Monday', { skip }, async () => {
  const city = await mkCity('wk');
  const u = await mkUser({ prefs: { digest: 'weekend', quietStart: '08:00', quietEnd: '12:00' } });
  await pool.query("INSERT INTO saved_searches(user_id,city,expires_at) VALUES ($1,$2,'2100-01-01')", [u.id, city.name]);
  const at = new Date('2099-01-02T13:00:00Z'); // Friday
  assert.equal(at.getUTCDay(), 5);
  for (const [i, hours] of [2, 4, 80].entries()) {
    const id = await mkEvent(city, 'Weekend fixture', 'community', 10);
    await pool.query('UPDATE events SET starts_at=$2, is_demo=$3 WHERE id=$1', [id, new Date(+at + hours * 3600000), i === 1]);
  }
  const { weekendMatches } = await import('../src/lib/savedSearches.ts');
  assert.equal((await weekendMatches(u.id, at, 'Europe/Lisbon')).length, 1);
  await call('PUT', `/api/v1/me/follows/city/${city.slug}`, u);
  const deliveries = async () => (await pool.query("SELECT items FROM alert_deliveries WHERE user_id=$1 AND kind='digest'", [u.id])).rows;
  await act.runDigests(new Date(+at - 86400000));
  await act.runDigests(new Date(+at - 7200000));
  assert.deepEqual(await deliveries(), []);
  await act.runDigests(at); await act.runDigests(at);
  assert.deepEqual(await deliveries(), [{ items: 1 }]);
});
