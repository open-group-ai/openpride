import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-01 §2.4 partner outcomes: overview, measured views, team audit, recurring drafts, volunteer roster.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { countableView } = await import('../src/lib/partner.ts');

test('only real browser views are counted', () => {
  assert.equal(countableView('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1', undefined), true);
  assert.equal(countableView('Googlebot/2.1', undefined), false);
  assert.equal(countableView('facebookexternalhit/1.1', undefined), false);
  assert.equal(countableView('Mozilla/5.0 Chrome/140', 'prefetch'), false);
  assert.equal(countableView(undefined, undefined), false);
});

let app: any; let pool: any;
const users: string[] = []; const orgs: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'Partner test','real') RETURNING id`, [`pt-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf, 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36' } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE org_id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('overview: measured numbers, next actions by urgency, least-privilege audit, recurring drafts keep wall-clock time', { skip }, async () => {
  const [owner, editor, viewer, outsider] = [await mkUser(), await mkUser(), await mkUser(), await mkUser()];
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind, verification) VALUES ($1,'Partner Org','community','unverified') RETURNING id`, [`pt-org-${randomBytes(4).toString('hex')}`])).rows[0].id; orgs.push(org);
  await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner'),($1,$3,'editor')`, [org, owner.id, editor.id]);
  const ev = (await pool.query(`INSERT INTO events(slug, org_id, created_by, title, category, starts_at, timezone, city, country, status, visibility, updated_at)
    VALUES ($1,$2,$3,'Partner picnic','community', now() + interval '10 days','Europe/Lisbon','Lisboa','PT','published','public', now() - interval '45 days') RETURNING id, slug`,
    [`pt-${randomBytes(5).toString('hex')}`, org, owner.id])).rows[0];
  await pool.query(`INSERT INTO corrections(entity_kind, entity_id, kind, body) VALUES ('event',$1,'correction','Start time on the poster is 16:00')`, [ev.id]);

  // Views: a real browser view counts; organizer and bot views do not.
  assert.equal((await call('GET', `/api/v1/events/${ev.slug}`, viewer)).statusCode, 200);
  assert.equal((await call('GET', `/api/v1/events/${ev.slug}`, owner)).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: `/api/v1/events/${ev.slug}`, headers: { 'user-agent': 'Googlebot/2.1' } })).statusCode, 200);
  await new Promise((r) => setTimeout(r, 50));

  let r = await call('GET', `/api/v1/orgs/${org}/overview`, outsider); assert.equal(r.statusCode, 404);
  r = await call('GET', `/api/v1/orgs/${org}/overview`, editor); if (r.statusCode !== 200) console.log('BODY', r.body); assert.equal(r.statusCode, 200);
  const o = r.json();
  assert.equal(o.totals.views30, 1); assert.equal(o.totals.upcoming, 1); assert.equal(o.totals.openCorrections, 1); assert.equal(o.totals.staleListings, 1);
  assert.deepEqual(o.next.map((n: any) => n.key), ['review_corrections', 'refresh_listings', 'request_verification']);
  assert.equal(o.corrections[0].event_slug, ev.slug); assert.equal(o.canSeeAudit, false);
  assert.equal((await call('GET', `/api/v1/orgs/${org}/audit`, editor)).statusCode, 403);

  // Recurring drafts across the 2027-03-28 DST change keep 15:00 Lisbon wall-clock time; repeating twice is idempotent.
  await pool.query(`UPDATE events SET starts_at = '2027-03-21T15:00:00Z', ends_at = '2027-03-21T17:00:00Z' WHERE id = $1`, [ev.id]);
  const { config: switches } = await import('../src/config.ts');
  switches.pauseExpansion = true;
  try {
    assert.equal((await call('POST', `/api/v1/organize/events/${ev.id}/repeat`, editor, { interval: 'weekly', count: 2 })).statusCode, 503);
  } finally { switches.pauseExpansion = false; }
  r = await call('POST', `/api/v1/organize/events/${ev.id}/repeat`, editor, { interval: 'weekly', count: 2 }); assert.equal(r.statusCode, 200);
  assert.equal(r.json().created.length, 2);
  const rows = (await pool.query(`SELECT to_char(starts_at AT TIME ZONE 'Europe/Lisbon', 'YYYY-MM-DD HH24:MI') AS local, to_char(ends_at AT TIME ZONE 'Europe/Lisbon', 'HH24:MI') AS end_local, status, series_id FROM events WHERE series_id = $1 AND id <> $1 ORDER BY starts_at`, [ev.id])).rows;
  assert.deepEqual(rows.map((x: any) => [x.local, x.end_local, x.status]), [['2027-03-28 15:00', '17:00', 'draft'], ['2027-04-04 15:00', '17:00', 'draft']]);
  r = await call('POST', `/api/v1/organize/events/${ev.id}/repeat`, editor, { interval: 'weekly', count: 2 }); assert.deepEqual([r.json().created.length, r.json().skipped], [0, 2]);
  assert.equal((await call('POST', `/api/v1/organize/events/${ev.id}/repeat`, outsider, { interval: 'weekly', count: 1 })).statusCode, 404);

  // Volunteer roster (display names only) and team audit history for the owner.
  const role = (await pool.query(`INSERT INTO volunteer_roles(event_id, title, slots) VALUES ($1,'Welcome desk',2) RETURNING id`, [ev.id])).rows[0].id;
  await pool.query(`INSERT INTO volunteer_signups(role_id, user_id) VALUES ($1,$2)`, [role, viewer.id]);
  r = await call('GET', `/api/v1/organize/events/${ev.id}`, editor); const ed = r.json();
  assert.equal(ed.volunteers.length, 1); assert.deepEqual(Object.keys(ed.volunteers[0]).sort(), ['created_at', 'display_name', 'role_id']);
  assert.equal(ed.series.length, 2);
  r = await call('GET', `/api/v1/orgs/${org}/audit`, owner); assert.equal(r.statusCode, 200);
  const a = r.json().entries; assert.ok(a.some((x: any) => x.action === 'event.repeated' && x.event_title === 'Partner picnic'));
  assert.ok(a.every((x: any) => !('meta' in x)));

  const path = `/api/v1/organize/events/${ev.id}/repeat`;
  const schedule = { interval: 'weekly', count: 4 };
  const preview = async () => (await call('POST', path, editor, { ...schedule, preview: true })).json();
  await pool.query(`UPDATE events SET starts_at=starts_at+interval '1 day', ends_at=ends_at+interval '1 day'
    WHERE series_id=$1 AND id<>$1 AND starts_at<'2027-04-01'`, [ev.id]);
  const before = await preview();
  assert.deepEqual(before.slots.map((x: any) => x.existing), [true, true, false, false]);
  await pool.query('UPDATE events SET capacity=101 WHERE id=$1', [ev.id]);
  assert.equal((await call('POST', path, editor, { ...schedule, digest: before.digest })).statusCode, 409);
  const fresh = await preview();
  const confirmed = await call('POST', path, editor, { ...schedule, digest: fresh.digest, exclude: [3] });
  assert.deepEqual(confirmed.json().created.map((x: any) => x.starts_at), [fresh.slots[3].starts_at]);
  assert.deepEqual((await preview()).slots.map((x: any) => x.existing), [true, true, false, true]);
});
