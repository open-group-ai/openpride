import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-01 third pass: moderation gaps (§2.5), volunteer shift limits (§2.4), stale auto-hide (§2.1).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = ''; // triage falls back to deterministic rules; no network in tests

let app: any; let pool: any;
const users: string[] = []; const orgs: string[] = []; const groups: string[] = []; const cities: string[] = [];
const tag = randomBytes(4).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Moderation test','real',$2) RETURNING id`,
    [`mod-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
async function mkEvent(owner: string, extra = '') {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility ${extra ? ', ' + extra.split('=')[0] : ''})
    VALUES ($1,$2,'Moderation test event','community', now() + interval '5 days', now() + interval '5 days 4 hours','Europe/Lisbon','Lisboa','PT','published','public' ${extra ? ', ' + extra.split('=')[1] : ''}) RETURNING id, slug`,
    [`mod-${randomBytes(5).toString('hex')}`, owner])).rows[0];
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM reports WHERE reporter_id = ANY($1)', [users]);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM events WHERE city_id = ANY($1)', [cities]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = ANY($1)', [cities]);
  await pool.query('DELETE FROM cities WHERE id = ANY($1)', [cities]);
  await pool.query('DELETE FROM groups WHERE id = ANY($1)', [groups]);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('moderation: real targets only, one open report per reporter, owners can appeal once, exact restore on overturn', { skip }, async () => {
  const [owner, reporter, mod] = [await mkUser(), await mkUser(), await mkUser('{member,moderator}')];
  assert.equal((await call('POST', '/api/v1/reports', reporter, { targetKind: 'event', targetId: '00000000-0000-4000-8000-000000000000', reason: 'spam' })).statusCode, 404);

  // A group with invite-only visibility: hiding restricts it; overturning restores invite (not public).
  const g = (await pool.query(`INSERT INTO groups(slug, name, created_by, visibility) VALUES ($1,'Mod test group',$2,'invite') RETURNING id`, [`mod-g-${tag}`, owner.id])).rows[0].id; groups.push(g);
  await pool.query(`INSERT INTO group_members(group_id, user_id, role, status) VALUES ($1,$2,'owner','active')`, [g, owner.id]);
  const r1 = (await call('POST', '/api/v1/reports', reporter, { targetKind: 'group', targetId: g, reason: 'impersonation' })).json();
  const r2 = (await call('POST', '/api/v1/reports', reporter, { targetKind: 'group', targetId: g, reason: 'impersonation', details: 'again' })).json();
  assert.equal(r2.id, r1.id); assert.equal(r2.duplicate, true);
  let r = await call('POST', `/api/v1/admin/reports/${r1.id}/resolve`, mod, { action: 'hide', note: 'Impersonates a real collective' });
  assert.equal(r.statusCode, 200);
  let row = (await pool.query('SELECT visibility, hidden_at FROM groups WHERE id = $1', [g])).rows[0];
  assert.equal(row.visibility, 'private'); assert.ok(row.hidden_at);
  // Restricted group is frozen: even its owner cannot post.
  assert.equal((await call('POST', '/api/v1/posts', owner, { groupId: g, kind: 'post', body: 'still here?' })).json().error, 'group_restricted');
  // The group's creator sees the decision and can appeal exactly once.
  const mine = (await call('GET', '/api/v1/me/moderation', owner)).json().decisions;
  assert.deepEqual(mine.map((d: any) => d.id), [r1.id]);
  assert.equal((await call('POST', `/api/v1/reports/${r1.id}/appeal`, owner, { body: 'We are the real collective, see our site.' })).statusCode, 200);
  assert.equal((await call('POST', `/api/v1/reports/${r1.id}/appeal`, owner, { body: 'Second appeal on the same decision' })).statusCode, 409);
  assert.equal((await call('POST', `/api/v1/reports/${r1.id}/appeal`, reporter, { body: 'Not my content but appealing' })).statusCode, 404);
  const ap = (await pool.query('SELECT id FROM appeals WHERE report_id = $1', [r1.id])).rows[0].id;
  assert.equal((await call('POST', `/api/v1/admin/appeals/${ap}`, mod, { decision: 'overturned', note: 'Verified ownership' })).statusCode, 200);
  row = (await pool.query('SELECT visibility, hidden_at FROM groups WHERE id = $1', [g])).rows[0];
  assert.equal(row.visibility, 'invite'); assert.equal(row.hidden_at, null);

  // Organizations can be hidden from every public surface and restored.
  const o = (await pool.query(`INSERT INTO organizations(slug, name, kind, created_by) VALUES ($1,'Mod test org','community',$2) RETURNING id, slug`, [`mod-o-${tag}`, owner.id])).rows[0]; orgs.push(o.id);
  const ro = (await call('POST', '/api/v1/reports', reporter, { targetKind: 'organization', targetId: o.id, reason: 'scam' })).json();
  assert.equal((await call('POST', `/api/v1/admin/reports/${ro.id}/resolve`, mod, { action: 'hide', note: 'Fake fundraiser' })).statusCode, 200);
  assert.equal((await call('GET', `/api/v1/organizations/${o.slug}`, null)).statusCode, 404);
  assert.ok(!(await call('GET', '/api/v1/search?q=Mod%20test%20org', null)).json().organizations.some((x: any) => x.id === o.id));
  const notes = (await pool.query(`SELECT kind FROM notifications WHERE user_id = $1 AND kind = 'moderation.action'`, [owner.id])).rows;
  assert.equal(notes.length, 2); // group + organization owner notified, with recourse
});

test('blocks: a blocked member cannot interact with the blocker; unblocking one kind keeps the other', { skip }, async () => {
  const [author, other] = [await mkUser(), await mkUser()];
  const ev = await mkEvent(author.id);
  const post = (await call('POST', `/api/v1/events/${ev.id}/discussion`, author, { body: 'Who is coming?' })).json().id;
  assert.equal((await call('POST', `/api/v1/posts/${post}/comments`, other, { body: 'Me!' })).statusCode, 200);
  await call('PUT', `/api/v1/me/blocks/${other.id}`, author, { kind: 'block' });
  await call('PUT', `/api/v1/me/blocks/${other.id}`, author, { kind: 'mute' });
  assert.equal((await call('POST', `/api/v1/posts/${post}/comments`, other, { body: 'Hello?' })).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/posts/${post}/react`, other)).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/events/${ev.id}/discussion`, other, { body: 'New thread' })).statusCode, 404);
  assert.equal((await call('DELETE', `/api/v1/me/blocks/${other.id}?kind=block`, author)).statusCode, 200);
  const left = (await call('GET', '/api/v1/me/blocks', author)).json().blocks.map((b: any) => b.kind);
  assert.deepEqual(left, ['mute']);
  assert.equal((await call('POST', `/api/v1/posts/${post}/comments`, other, { body: 'Back again' })).statusCode, 200);
});

test('volunteer shifts: no overlaps, per-person cap, closed shifts, slots never below roster, volunteer-only messages', { skip }, async () => {
  const [org, vol, vol2] = [await mkUser(), await mkUser(), await mkUser()];
  const ev = await mkEvent(org.id);
  const t0 = Date.now() + 5 * 86400_000;
  const iso = (h: number) => new Date(t0 + h * 3600_000).toISOString();
  const role = async (title: string, a: number, b: number, slots = 2) => (await call('POST', `/api/v1/organize/events/${ev.id}/roles`, org, { title, shiftStart: iso(a), shiftEnd: iso(b), slots })).json().id;
  assert.equal((await call('POST', `/api/v1/organize/events/${ev.id}/roles`, org, { title: 'Backwards', shiftStart: iso(2), shiftEnd: iso(1), slots: 1 })).json().error, 'shift_end_before_start');
  const setup = await role('Setup', 0, 2); const door = await role('Door', 1, 3); const bar = await role('Bar', 3, 5); const clean = await role('Cleanup', 5, 6);
  const signup = (u: any, id: string, body = {}) => call('POST', `/api/v1/volunteer-roles/${id}/signup`, u, body);
  assert.equal((await signup(vol, setup)).json().signedUp, true);
  assert.equal((await signup(vol, setup)).json().signedUp, true); // idempotent
  r(await signup(vol, door), 409, 'overlap');
  assert.equal((await signup(vol, bar)).json().signedUp, true); // back-to-back is fine
  assert.equal((await call('PUT', `/api/v1/organize/events/${ev.id}/volunteer-settings`, org, { shiftCap: 2 })).statusCode, 200);
  r(await signup(vol, clean), 409, 'shift_cap');
  assert.equal((await call('GET', `/api/v1/events/${ev.slug}`, vol)).json().event.volunteer_shift_cap, 2);
  // Slots cannot drop below the roster; shift edits notify those signed up.
  assert.equal((await signup(vol2, setup)).json().signedUp, true);
  r(await call('PATCH', `/api/v1/organize/roles/${setup}`, org, { slots: 1 }), 409, 'slots_below_filled');
  assert.equal((await call('PATCH', `/api/v1/organize/roles/${setup}`, org, { slots: 3, shiftEnd: iso(2.5) })).statusCode, 200);
  assert.equal((await pool.query(`SELECT count(*)::int n FROM notifications WHERE kind = 'volunteer.shift_changed' AND user_id = ANY($1)`, [[vol.id, vol2.id]])).rows[0].n, 2);
  // Volunteer-only message reaches exactly the roster of the chosen shift.
  let m = await call('POST', `/api/v1/organize/events/${ev.id}/volunteers/message`, org, { body: 'Doors open at 17:00', roleId: bar });
  assert.equal(m.json().recipients, 1);
  m = await call('POST', `/api/v1/organize/events/${ev.id}/volunteers/message`, org, { body: 'Thanks, everyone' });
  assert.equal(m.json().recipients, 2);
  assert.equal((await call('POST', `/api/v1/organize/events/${ev.id}/volunteers/message`, vol, { body: 'Not my event' })).statusCode, 404);
  // Past or cancelled events close signups.
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [ev.id]);
  r(await signup(vol2, clean), 409, 'closed');
  // A member the organizer blocked cannot sign up.
  const ev2 = await mkEvent(org.id);
  const r2 = (await call('POST', `/api/v1/organize/events/${ev2.id}/roles`, org, { title: 'Greeter', slots: 2 })).json().id;
  await call('PUT', `/api/v1/me/blocks/${vol2.id}`, org, { kind: 'block' });
  assert.equal((await signup(vol2, r2)).statusCode, 404);
});
function r(res: any, code: number, error: string) { assert.equal(res.statusCode, code, res.body); assert.equal(res.json().error, error); }

test('stale auto-hide: kill switch and missing confirmations unlist imported events; confirmation relists them', { skip }, async () => {
  const { staleSweep } = await import('../src/lib/sourceImport.ts');
  const admin = await mkUser('{member,admin}');
  const city = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id, slug`, [`stale-${tag}`, `Staleville ${tag}`])).rows[0]; cities.push(city.id);
  const src = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: city.slug, name: 'Stale ICS', kind: 'ics', owner: 'Partner', canonicalUrl: 'https://partner.example.org/s.ics' })).json().id;
  const mk = async (verifiedDaysAgo: number) => (await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, visibility, city_id, graph_source_id, source_id, last_verified_at)
    VALUES ($1,'Imported event','community', now() + interval '10 days','Europe/Lisbon','Staleville','PT','published','public',$2,$3,$4, now() - make_interval(days => $5)) RETURNING id, slug`,
    [`stale-${randomBytes(5).toString('hex')}`, city.id, src, randomBytes(4).toString('hex'), verifiedDaysAgo])).rows[0];
  const fresh = await mk(1); const old = await mk(40);
  await staleSweep();
  const vis = async (id: string) => (await pool.query('SELECT visibility, stale_hidden_at IS NOT NULL AS hidden FROM events WHERE id = $1', [id])).rows[0];
  assert.deepEqual(await vis(fresh.id), { visibility: 'public', hidden: false });
  assert.deepEqual(await vis(old.id), { visibility: 'unlisted', hidden: true });
  const d = (await call('GET', `/api/v1/events/${old.slug}`, null)).json();
  assert.equal(d.event.stale_unlisted, true); // still reachable by link, clearly marked
  assert.ok(!(await call('GET', `/api/v1/events?city=Staleville`, null)).json().events.some((e: any) => e.id === old.id));
  // Kill switch: unlists at once, without waiting for the hourly sweep.
  assert.equal((await call('PATCH', `/api/v1/admin/sources/${src}`, admin, { enabled: false, disabledReason: 'Licence withdrawn' })).statusCode, 200);
  assert.deepEqual(await vis(fresh.id), { visibility: 'unlisted', hidden: true });
  assert.equal((await call('PATCH', `/api/v1/admin/sources/${src}`, admin, { enabled: true })).statusCode, 200);
  assert.deepEqual(await vis(fresh.id), { visibility: 'public', hidden: false });
  assert.deepEqual(await vis(old.id), { visibility: 'unlisted', hidden: true }); // still unconfirmed
  // Moderator-hidden or organizer-unlisted events are never touched by the sweep.
  await pool.query(`UPDATE events SET visibility = 'private' WHERE id = $1`, [fresh.id]);
  await staleSweep();
  assert.equal((await vis(fresh.id)).visibility, 'private');
});

test('review deadlines: overdue reports come first, are counted, and moderators are told once', { skip }, async () => {
  const mod = await mkUser('{member,moderator}'); const reporter = await mkUser();
  const { escalateOverdueReports } = await import('../src/lib/moderation.ts');
  const mk = async (target: string, priority: number, ageHours: number) => (await pool.query(`INSERT INTO reports(reporter_id, target_kind, target_id, reason, priority, created_at)
    VALUES ($1,'user',$2,'spam',$3, now() - make_interval(hours => $4)) RETURNING id`, [reporter.id, target, priority, ageHours])).rows[0].id;
  const other = await mkUser();
  const fresh = await mk(mod.id, 2, 1); const late = await mk(other.id, 1, 5);
  try {
    const list = (await call('GET', '/api/v1/admin/reports', mod)).json().reports;
    const iLate = list.findIndex((r: any) => r.id === late); const iFresh = list.findIndex((r: any) => r.id === fresh);
    assert.ok(iLate >= 0 && iFresh >= 0 && iLate < iFresh);
    assert.equal(list[iLate].overdue, true); assert.equal(list[iFresh].overdue, false);
    assert.ok(new Date(list[iFresh].due_at).getTime() > Date.now());
    assert.ok((await call('GET', '/api/v1/admin/overview', mod)).json().counts.overdue_reports >= 1);
    const first = await escalateOverdueReports();
    assert.ok(first.escalated >= 1);
    const n = async () => (await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND kind = 'moderation.overdue'`, [mod.id])).rows[0].n;
    assert.equal(await n(), 1);
    assert.ok((await pool.query('SELECT escalated_at FROM reports WHERE id = $1', [late])).rows[0].escalated_at);
    assert.equal((await pool.query('SELECT escalated_at FROM reports WHERE id = $1', [fresh])).rows[0].escalated_at, null);
    await escalateOverdueReports();
    assert.equal(await n(), 1); // never escalated twice
  } finally { await pool.query('DELETE FROM reports WHERE id = ANY($1)', [[fresh, late]]); }
});
