import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-08-01 §2.3: change recovery — source-backed diff, deterministic proposal, digest-bound confirmation.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any;
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Plan recovery test','real','{member}', now()) RETURNING id`,
    [`recovery-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
async function mkEvent(owner: string, hoursFromNow: number, len = 2) {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, source_url, source_kind, last_verified_at)
    VALUES ($1,$2,$3,'community', now() + make_interval(hours => $4), now() + make_interval(hours => $4 + $5),'Europe/Lisbon','Lisboa','PT','published','public','Venue A','https://example.org/source','organizer', now()) RETURNING id`,
    [`recovery-${randomBytes(5).toString('hex')}`, owner, `Recovery event ${hoursFromNow}h`, hoursFromNow, len])).rows[0].id as string;
}
const key = () => `k-${randomBytes(8).toString('hex')}`;

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('change recovery: per-viewer source diff, preview, digest-bound confirm, replay, receipts', { skip }, async () => {
  const [owner, friend, other] = [await mkUser(), await mkUser(), await mkUser()];
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title, starts_on) VALUES ($1,'Recovery test plan', current_date + 2) RETURNING id`, [owner.id])).rows[0].id;
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, friend.id]);
  const a = await mkEvent(owner.id, 50); const b = await mkEvent(owner.id, 53); const alt = await mkEvent(owner.id, 56); const spare = await mkEvent(owner.id, 60);
  const itemA = (await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: a })).json().id;
  const itemB = (await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: b })).json().id;
  const note = (await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'note', note: 'Dinner' })).json().id;

  // Nothing changed yet; signed-out, non-member and member boundaries.
  assert.equal((await call('GET', `/api/v1/plans/${plan}/changes`, owner)).json().changes.length, 0);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/changes`, null)).statusCode, 401);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/changes`, other)).statusCode, 404);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery`, friend, { bufferMin: 30 })).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery`, other, { bufferMin: 30 })).statusCode, 404);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery`, null, { bufferMin: 30 })).statusCode, 401);

  // A source change (time moves into item B, venue changes) shows as a per-viewer, source-backed diff.
  await pool.query(`UPDATE events SET starts_at = starts_at + interval '2 hours', ends_at = ends_at + interval '2 hours', venue_name = 'Venue B' WHERE id = $1`, [a]);
  let d = (await call('GET', `/api/v1/plans/${plan}/changes`, friend)).json();
  assert.equal(d.changes.length, 1);
  assert.equal(d.changes[0].item_id, itemA); assert.equal(d.changes[0].from_revision, 1); assert.equal(d.changes[0].to_revision, 2);
  assert.deepEqual(d.changes[0].changes.map((c: any) => c.field), ['starts_at', 'ends_at', 'venue_name']);
  assert.equal(d.changes[0].source_url, 'https://example.org/source');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/changes/seen`, friend, { itemIds: [itemA] })).json().marked, 1);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/changes`, friend)).json().changes.length, 0, 'seen by the friend');
  assert.equal((await call('GET', `/api/v1/plans/${plan}/changes`, owner)).json().changes.length, 1, 'still new for the owner');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/changes/seen`, other, { itemIds: [itemA] })).statusCode, 404);

  // Preview: invalid inputs are refused; a valid proposal resolves the clash with a source-backed replacement.
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery`, owner, {})).json().error, 'no_changes');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { replacements: [{ itemId: itemA, eventId: b }] })).json().error, 'already_in_plan');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { replacements: [{ itemId: note, eventId: alt }] })).statusCode, 404);
  const pv = await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { bufferMin: 20, replacements: [{ itemId: itemA, eventId: alt }] });
  assert.equal(pv.statusCode, 201);
  const prop = pv.json();
  assert.match(prop.digest, /^[0-9a-f]{64}$/);
  assert.equal(prop.proposal.conflicts_before.length, 1, 'moved event now clashes with item B');
  assert.equal(prop.proposal.conflicts_after.length, 0);
  assert.equal(prop.proposal.replacements[0].source_url, 'https://example.org/source');
  assert.deepEqual(prop.proposal.buffer, { from: 15, to: 20 });
  const rev = (await pool.query('SELECT revision FROM plans WHERE id = $1', [plan])).rows[0].revision;
  assert.equal(prop.proposal.base_revision, rev);
  const confirm = (id: string, u: any, body: any) => call('POST', `/api/v1/plans/${plan}/recovery/${id}/confirm`, u, body);

  // Wrong digest, wrong expected revision, member and non-member are refused; nothing changes.
  const k1 = key();
  assert.equal((await confirm(prop.id, owner, { digest: 'f'.repeat(64), expectedRevision: rev, idempotencyKey: k1 })).json().error, 'confirmation_mismatch');
  assert.equal((await confirm(prop.id, owner, { digest: prop.digest, expectedRevision: rev - 1 || 99, idempotencyKey: k1 })).json().error, 'plan_changed');
  assert.equal((await confirm(prop.id, friend, { digest: prop.digest, expectedRevision: rev, idempotencyKey: k1 })).statusCode, 403);
  assert.equal((await confirm(prop.id, other, { digest: prop.digest, expectedRevision: rev, idempotencyKey: k1 })).statusCode, 404);
  assert.equal((await pool.query('SELECT ref_id FROM plan_items WHERE id = $1', [itemA])).rows[0].ref_id, a);

  // Confirm, then retry with the same key: the original receipt comes back; a different key is refused.
  const ok = await confirm(prop.id, owner, { digest: prop.digest, expectedRevision: rev, idempotencyKey: k1 });
  assert.equal(ok.statusCode, 200);
  const receipt = ok.json().receipt;
  assert.equal(ok.json().replayed, false);
  assert.equal(receipt.plan_revision, rev + 1); assert.equal(receipt.replaced[0].to_event_id, alt);
  const again = await confirm(prop.id, owner, { digest: prop.digest, expectedRevision: rev, idempotencyKey: k1 });
  assert.equal(again.statusCode, 200); assert.equal(again.json().replayed, true); assert.deepEqual(again.json().receipt, receipt);
  assert.equal((await confirm(prop.id, owner, { digest: prop.digest, expectedRevision: rev, idempotencyKey: key() })).json().error, 'already_confirmed');
  assert.equal((await pool.query('SELECT ref_id FROM plan_items WHERE id = $1', [itemA])).rows[0].ref_id, alt);
  assert.equal((await pool.query('SELECT travel_buffer_min FROM plans WHERE id = $1', [plan])).rows[0].travel_buffer_min, 20);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE kind LIKE 'plan.recovery%'`)).rows[0].n, 0, 'participants are not contacted');

  // The receipt is readable by the member (another surface) but not by others.
  assert.deepEqual((await call('GET', `/api/v1/plans/${plan}/recovery`, friend)).json().receipts[0], receipt);
  assert.deepEqual((await call('GET', `/api/v1/plans/${plan}/recovery/${prop.id}`, friend)).json().receipt, receipt);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/recovery`, other)).statusCode, 404);

  // Stale preview: the plan moved on after the preview.
  const p2 = (await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { removeItemIds: [note] })).json();
  await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'note', note: 'Later' });
  const rev2 = (await pool.query('SELECT revision FROM plans WHERE id = $1', [plan])).rows[0].revision;
  assert.equal((await confirm(p2.id, owner, { digest: p2.digest, expectedRevision: rev2, idempotencyKey: key() })).json().error, 'plan_changed');

  // Source changed after the preview: refused, never applied silently.
  const p3 = (await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { replacements: [{ itemId: itemB, eventId: spare }] })).json();
  await pool.query(`UPDATE events SET venue_name = 'Venue C' WHERE id = $1`, [spare]);
  assert.equal((await confirm(p3.id, owner, { digest: p3.digest, expectedRevision: rev2, idempotencyKey: key() })).json().error, 'replacement_changed', 'never switch to a venue the organizer did not see');
  const p3b = (await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { bufferMin: 25 })).json();
  await pool.query(`UPDATE events SET venue_name = 'Venue D' WHERE id = $1`, [b]);
  assert.equal((await confirm(p3b.id, owner, { digest: p3b.digest, expectedRevision: rev2, idempotencyKey: key() })).json().error, 'source_changed');
  assert.equal((await pool.query('SELECT ref_id FROM plan_items WHERE id = $1', [itemB])).rows[0].ref_id, b);

  // Cancellation: a cancelled proposal cannot be confirmed; cancelling is idempotent; members cannot cancel.
  const p4 = (await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { bufferMin: 45 })).json();
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery/${p4.id}/cancel`, friend)).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery/${p4.id}/cancel`, owner)).json().state, 'cancelled');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery/${p4.id}/cancel`, owner)).json().state, 'cancelled');
  assert.equal((await confirm(p4.id, owner, { digest: p4.digest, expectedRevision: rev2, idempotencyKey: key() })).json().error, 'cancelled');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/recovery/${prop.id}/cancel`, owner)).json().error, 'already_confirmed');

  // Expiry.
  const p5 = (await call('POST', `/api/v1/plans/${plan}/recovery`, owner, { bufferMin: 10 })).json();
  await pool.query(`UPDATE plan_recoveries SET expires_at = now() - interval '1 second' WHERE id = $1`, [p5.id]);
  assert.equal((await confirm(p5.id, owner, { digest: p5.digest, expectedRevision: rev2, idempotencyKey: key() })).json().error, 'expired');

  // Revoked member: removal ends access to diffs and receipts.
  await pool.query('DELETE FROM plan_members WHERE plan_id = $1 AND user_id = $2', [plan, friend.id]);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/recovery`, friend)).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/changes`, friend)).statusCode, 404);
});
