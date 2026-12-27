import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// R3-O01: opt-in verified places near a plan's stops, without bars or clubs beside care, youth or alcohol-free stops.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';
const skip = !enabled && 'no local test database';

let app: any; let pool: any; let city: string;
const users: string[] = []; const tag = randomBytes(4).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Nearby test','real','{member}', now()) RETURNING id`, [`near-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
async function mkPlace(name: string, kind: string, dlat: number, trust = 'source_verified') {
  return (await pool.query(`INSERT INTO places(slug, name, kind, description, city_id, lat, lng, status, source_provider, trust_status, verified_at, last_checked_at)
    VALUES ($1,$2,$3,'Test place',$4,$5,10,'active','openpride',$6, CASE WHEN $6 = 'source_verified' THEN now() END, now()) RETURNING id`,
    [`${name}-${tag}`, name, kind, city, 50 + dlat, trust])).rows[0].id as string;
}
async function mkEvent(owner: string, alcoholFree: boolean) {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, city_id, country, status, visibility, lat, lng, alcohol_free)
    VALUES ($1,$2,'Evening meetup','community', now() + interval '2 days', now() + interval '50 hours','Europe/Lisbon','Test',$3,'PT','published','public',50,10,$4) RETURNING id`,
    [`near-${randomBytes(5).toString('hex')}`, owner, city, alcoholFree])).rows[0].id as string;
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  city = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency, lat, lng) VALUES ($1,$1,'PT','Europe/Lisbon','pt-PT','EUR',50,10) RETURNING id`, [`near-${tag}`])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM plans WHERE owner_id = ANY($1)', [users]);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM places WHERE city_id = $1', [city]);
  await pool.query('DELETE FROM cities WHERE id = $1', [city]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('nearby rules: order, short trips only, and stops that leave out bars and clubs', async () => {
  const { orderNearby, leavesOutNightlife, distanceKm } = await import('../src/lib/planNearby.ts');
  assert.ok(Math.abs(distanceKm({ lat: 38.7139, lng: -9.1394 }, { lat: 41.1496, lng: -8.611 })! - 274) < 3); // Lisbon to Porto
  const stop = { title: 'Meetup', lat: 50, lng: 10 };
  const out = orderNearby([{ name: 'No map', lat: null, lng: null }, { name: 'Far', lat: 50.1, lng: 10 }, { name: 'Close', lat: 50.001, lng: 10 }], [stop]);
  assert.deepEqual(out.map((p) => [p.name, p.near]), [['Close', 'Meetup'], ['Far', null], ['No map', null]]);
  assert.equal(leavesOutNightlife([{ ...stop, category: 'party', alcohol_free: null, family_friendly: false }]), false);
  assert.equal(leavesOutNightlife([{ ...stop, alcohol_free: true }]), true);
  assert.equal(leavesOutNightlife([{ ...stop, family_friendly: true }]), true);
  assert.equal(leavesOutNightlife([{ ...stop, category: 'wellbeing' }]), true);
  for (const title of ['Trans youth meetup', 'Grupo de apoio', 'Encontro de jovens', 'Noche sin alcohol', 'Sober social']) assert.equal(leavesOutNightlife([{ ...stop, title }]), true, title);
  assert.equal(leavesOutNightlife([], 'Recovery circle weekend'), true);
});

test('nearby places: participants only, verified only, nearest first, never added by themselves', { skip }, async () => {
  const [owner, invited, other] = [await mkUser(), await mkUser(), await mkUser()];
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Saturday') RETURNING id`, [owner.id])).rows[0].id;
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'invited')`, [plan, invited.id]);
  const url = `/api/v1/plans/${plan}/nearby`;
  assert.deepEqual((await call('GET', url, owner)).json(), { places: [], nightlifeHidden: false, hasCity: false });

  const cafe = await mkPlace('cafe', 'cafe', 0.004); const bar = await mkPlace('bar', 'bar', 0.001);
  await mkPlace('rumour', 'cafe', 0.002, 'community_reported');
  await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: await mkEvent(owner.id, false) });
  for (const u of [invited, other]) assert.equal((await call('GET', url, u)).statusCode, 404);
  assert.equal((await call('GET', url, null)).statusCode, 401);

  let d = (await call('GET', url, owner)).json();
  assert.deepEqual(d.places.map((p: any) => [p.id, p.near]), [[bar, 'Evening meetup'], [cafe, 'Evening meetup']]);
  assert.equal(d.nightlifeHidden, false);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, owner)).json().items.length, 1); // browsing changes nothing

  await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: await mkEvent(owner.id, true) });
  d = (await call('GET', url, owner)).json();
  assert.deepEqual(d.places.map((p: any) => p.id), [cafe]);
  assert.equal(d.nightlifeHidden, true);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'place', refId: cafe })).statusCode, 201);
  assert.deepEqual((await call('GET', url, owner)).json().places, []); // already in the plan
});
