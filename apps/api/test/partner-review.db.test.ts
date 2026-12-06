import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-02 B2: organizer review queue — bulk confirm, apply/dispute corrections, exact undo, plan propagation.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any;
const users: string[] = []; const orgs: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Review test','real','{member}', now()) RETURNING id`,
    [`rev-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
async function mkEvent(org: string, owner: string, days: number, checkedDaysAgo: number) {
  return (await pool.query(`INSERT INTO events(slug, org_id, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, last_verified_at, updated_at)
    VALUES ($1,$2,$3,'Review test event','community', now() + make_interval(days => $4), now() + make_interval(days => $4) + interval '2 hours','Europe/Lisbon','Lisboa','PT','published','public','Old venue',
      now() - make_interval(days => $5), now() - make_interval(days => $5)) RETURNING id`, [`rev-${randomBytes(5).toString('hex')}`, org, owner, days, checkedDaysAgo])).rows[0].id;
}

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('review queue: permissions, bulk confirm + undo, correction apply/undo/dispute, propagation to plans', { skip }, async () => {
  const [owner, editorU, viewer, outsider, member] = [await mkUser(), await mkUser(), await mkUser(), await mkUser(), await mkUser()];
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind, created_by, verification) VALUES ($1,'Review test org','community',$2,'owner_claimed') RETURNING id`, [`rev-o-${randomBytes(4).toString('hex')}`, owner.id])).rows[0].id; orgs.push(org);
  await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner'),($1,$3,'editor'),($1,$4,'volunteer_lead')`, [org, owner.id, editorU.id, viewer.id]).catch(async () => {
    await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner'),($1,$3,'editor')`, [org, owner.id, editorU.id]);
  });
  const stale1 = await mkEvent(org, owner.id, 10, 40), stale2 = await mkEvent(org, owner.id, 20, 50), fresh = await mkEvent(org, owner.id, 5, 1);
  const otherOrg = (await pool.query(`INSERT INTO organizations(slug, name, kind, created_by) VALUES ($1,'Other org','community',$2) RETURNING id`, [`rev-x-${randomBytes(4).toString('hex')}`, outsider.id])).rows[0].id; orgs.push(otherOrg);
  const foreign = await mkEvent(otherOrg, outsider.id, 10, 20);

  // Permissions: outsiders get 404, non-editor members 403.
  assert.equal((await call('GET', `/api/v1/orgs/${org}/review`, outsider)).statusCode, 404);
  const isViewer = (await pool.query('SELECT 1 FROM org_members WHERE org_id = $1 AND user_id = $2', [org, viewer.id])).rowCount;
  if (isViewer) assert.equal((await call('GET', `/api/v1/orgs/${org}/review`, viewer)).statusCode, 403);
  let qd = (await call('GET', `/api/v1/orgs/${org}/review`, editorU)).json();
  const ids = qd.toConfirm.map((e: any) => e.id);
  assert.ok(ids.includes(stale1) && ids.includes(stale2) && !ids.includes(fresh));

  // Bulk confirm refuses foreign events entirely (no partial write).
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/confirm`, editorU, { eventIds: [stale1, foreign] })).statusCode, 404);
  assert.ok((await pool.query('SELECT last_verified_at < now() - interval \'10 days\' AS old FROM events WHERE id = $1', [stale1])).rows[0].old);
  const before1 = (await pool.query('SELECT last_verified_at FROM events WHERE id = $1', [stale1])).rows[0].last_verified_at;
  const conf = (await call('POST', `/api/v1/orgs/${org}/review/confirm`, editorU, { eventIds: [stale1, stale2] })).json();
  assert.equal(conf.confirmed, 2);
  qd = (await call('GET', `/api/v1/orgs/${org}/review`, editorU)).json();
  assert.equal(qd.toConfirm.length, 0);
  assert.equal(qd.batches[0].changes, 2);
  // Confirming is not a material change (no plan revision).
  assert.equal((await pool.query('SELECT revision FROM events WHERE id = $1', [stale1])).rows[0].revision, 1);
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/batches/${conf.batchId}/undo`, editorU)).json().undone, 2);
  assert.equal(new Date((await pool.query('SELECT last_verified_at FROM events WHERE id = $1', [stale1])).rows[0].last_verified_at).getTime(), new Date(before1).getTime());
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/batches/${conf.batchId}/undo`, editorU)).statusCode, 409);

  // A member has the event in a plan with alerts on; a member correction is applied by the organizer.
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Review propagation plan') RETURNING id`, [member.id])).rows[0].id;
  await call('POST', `/api/v1/plans/${plan}/items`, member, { kind: 'event', refId: stale1, note: 'keep me' });
  const corr = (await call('POST', '/api/v1/corrections', member, { entityKind: 'event', entityId: stale1, kind: 'correction', body: 'The venue moved to New venue and it starts an hour later.' }));
  assert.ok([200, 201].includes(corr.statusCode), `correction create ${corr.statusCode} ${corr.body}`);
  const cid = corr.json().id ?? (await pool.query(`SELECT id FROM corrections WHERE entity_id = $1 ORDER BY created_at DESC LIMIT 1`, [stale1])).rows[0].id;
  qd = (await call('GET', `/api/v1/orgs/${org}/review`, owner)).json();
  assert.ok(qd.corrections.some((c: any) => c.id === cid && c.venue_name === 'Old venue'));
  assert.equal((await call('POST', `/api/v1/orgs/${otherOrg}/review/corrections/${cid}/apply`, outsider, { resolution: 'nope' })).statusCode, 404);
  const start = (await pool.query('SELECT starts_at FROM events WHERE id = $1', [stale1])).rows[0].starts_at;
  const newStart = new Date(new Date(start).getTime() + 3_600_000).toISOString();
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/corrections/${cid}/apply`, owner, { startsAt: new Date(new Date(start).getTime() + 10 * 3_600_000).toISOString(), resolution: 'bad' })).json().error, 'ends_before_start');
  const ap = (await call('POST', `/api/v1/orgs/${org}/review/corrections/${cid}/apply`, owner, { startsAt: newStart, endsAt: new Date(new Date(newStart).getTime() + 7_200_000).toISOString(), venueName: 'New venue', resolution: 'Confirmed with the venue.' })).json();
  assert.deepEqual(ap.changed.sort(), ['ends_at', 'starts_at', 'venue_name']);
  assert.equal((await pool.query('SELECT status FROM corrections WHERE id = $1', [cid])).rows[0].status, 'accepted');
  let p = (await call('GET', `/api/v1/plans/${plan}`, member)).json();
  assert.equal(p.items[0].continuity.state, 'changed');
  assert.ok(p.items[0].continuity.changes.some((c: any) => c.field === 'venue_name' && c.after === 'New venue'));

  // Undo restores exact values and reopens the correction; a later edit blocks undo of an older batch.
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/batches/${ap.batchId}/undo`, owner)).json().undone, 1);
  const ev = (await pool.query('SELECT venue_name, starts_at FROM events WHERE id = $1', [stale1])).rows[0];
  assert.equal(ev.venue_name, 'Old venue'); assert.equal(new Date(ev.starts_at).getTime(), new Date(start).getTime());
  assert.equal((await pool.query('SELECT status FROM corrections WHERE id = $1', [cid])).rows[0].status, 'open');
  const ap2 = (await call('POST', `/api/v1/orgs/${org}/review/corrections/${cid}/apply`, owner, { venueName: 'New venue', resolution: 'Venue only.' })).json();
  await pool.query(`UPDATE events SET venue_name = 'Edited later' WHERE id = $1`, [stale1]);
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/batches/${ap2.batchId}/undo`, owner)).json().error, 'changed_since');

  // Dispute keeps the correction open for moderators with the organizer's note.
  const c2 = (await call('POST', '/api/v1/corrections', member, { entityKind: 'event', entityId: stale2, kind: 'stale', body: 'I think this was cancelled last year.' }));
  const cid2 = c2.json().id ?? (await pool.query(`SELECT id FROM corrections WHERE entity_id = $1 ORDER BY created_at DESC LIMIT 1`, [stale2])).rows[0].id;
  assert.equal((await call('POST', `/api/v1/orgs/${org}/review/corrections/${cid2}/dispute`, editorU, { note: 'It is happening; tickets are on sale.' })).statusCode, 200);
  const c2row = (await pool.query('SELECT status, organizer_note FROM corrections WHERE id = $1', [cid2])).rows[0];
  assert.equal(c2row.status, 'open'); assert.match(c2row.organizer_note, /tickets/);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE action IN ('listing.confirmed','listing.batch_undone','correction.applied_by_organizer','correction.disputed_by_organizer') AND actor_id = ANY($1)`, [[owner.id, editorU.id]])).rows[0].n, 6);
});
