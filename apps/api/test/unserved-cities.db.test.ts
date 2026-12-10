import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

/* §3.4: the admin unserved-city queue uses only coarse, consented, k-suppressed saved-search demand and never names anyone. */
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
let pool: any; let app: any; const users: string[] = [];
const tag = randomBytes(3).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(o: { consent?: boolean | null; type?: string; roles?: string } = {}) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Unserved test',$2,$3) RETURNING id`,
    [`uc-${randomBytes(4).toString('hex')}@mail.pt`, o.type ?? 'real', o.roles ?? '{member}'])).rows[0].id;
  users.push(id);
  const consent = o.consent === undefined ? true : o.consent;
  if (consent !== null) await pool.query(`INSERT INTO consents(user_id, kind, granted) VALUES ($1,'analytics',$2)`, [id, consent]);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const watch = (u: { id: string }, city: string) =>
  pool.query(`INSERT INTO saved_searches(user_id, city, window_days, locale, timezone, expires_at) VALUES ($1,$2,30,'en','UTC', now() + interval '30 days')`, [u.id, city]);
const get = (u: any) => app.inject({ method: 'GET', url: '/api/v1/admin/unserved-cities', headers: u.headers });

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query(`DELETE FROM events WHERE slug LIKE $1`, [`uc-%-${tag}`]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  await app?.close();
});

test('coarse consented demand, small cohorts suppressed, served cities hidden, admin only', { skip }, async () => {
  const empty = `Emptyville ${tag}`; const small = `Smallton ${tag}`; const served = `Servedburg ${tag}`;
  // Six consenting members watch an empty city (one twice): counted once each, bucketed to "5+".
  const six = await Promise.all(Array.from({ length: 6 }, () => mkUser()));
  for (const u of six) await watch(u, empty);
  await watch(six[0], ` ${empty.toUpperCase()} `);
  // Four consenting members plus non-consenting, unknown-consent and synthetic accounts: below k, so absent.
  for (const u of await Promise.all(Array.from({ length: 4 }, () => mkUser()))) await watch(u, small);
  await watch(await mkUser({ consent: false }), small);
  await watch(await mkUser({ consent: null }), small);
  await watch(await mkUser({ type: 'demo' }), small);
  // A served city: enough members, but 8 upcoming events across 3 categories.
  for (const u of await Promise.all(Array.from({ length: 5 }, () => mkUser()))) await watch(u, served);
  const host = six[0].id;
  for (let i = 0; i < 8; i++) await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, venue_name, city, country, status, visibility)
    VALUES ($1,$2,$1,$3, now() + interval '3 days', now() + interval '3 days 2 hours','Europe/Lisbon','Venue',$4,'PT','published','public')`,
    [`uc-${i}-${tag}`, host, ['culture', 'community', 'sports'][i % 3], served]);

  assert.equal((await get(six[1])).statusCode, 403);
  const admin = await mkUser({ roles: '{member,admin}' });
  const r = await get(admin);
  assert.equal(r.statusCode, 200);
  const body = r.json();
  const mine = body.cities.filter((c: any) => c.city.toLowerCase().includes(tag));
  assert.deepEqual(mine.map((c: any) => [c.city, c.members, c.upcomingEvents30d, c.gap]), [[empty, '5+', 0, 8]]);
  const text = r.body;
  for (const u of users) assert.ok(!text.includes(u), 'never names a member');
  assert.ok(!/email|user_?id/i.test(text));
});
