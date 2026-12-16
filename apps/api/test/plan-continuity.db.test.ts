import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-02 B1: plan continuity (change detection, opt-in alerts, alternatives, owner-checked replacement).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any; let lib: any;
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Plan continuity test','real','{member}', now()) RETURNING id`,
    [`plan-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
async function mkEvent(owner: string, hoursFromNow: number, category = 'community', city = 'Lisboa') {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, last_verified_at)
    VALUES ($1,$2,$3,$4, now() + make_interval(hours => $5), now() + make_interval(hours => $5 + 2),'Europe/Lisbon',$6,'PT','published','public','Test venue', now()) RETURNING id, slug`,
    [`plan-${randomBytes(5).toString('hex')}`, owner, `Plan continuity event ${hoursFromNow}h`, category, hoursFromNow, city])).rows[0];
}
const getPlan = async (id: string, u: any) => (await call('GET', `/api/v1/plans/${id}`, u)).json();

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  lib = await import('../src/lib/planContinuity.ts');
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('pure helpers: merged diffs and travel-buffer conflicts', { skip: false }, async () => {
  const { mergeChanges, conflicts, continuityState } = await import('../src/lib/planContinuity.ts');
  assert.deepEqual(mergeChanges([{ changes: { starts_at: ['a', 'b'] } }, { changes: { starts_at: ['b', 'c'], venue_name: ['X', 'Y'] } }]),
    [{ field: 'starts_at', before: 'a', after: 'c' }, { field: 'venue_name', before: 'X', after: 'Y' }]);
  assert.deepEqual(mergeChanges([{ changes: { starts_at: ['a', 'b'] } }, { changes: { starts_at: ['b', 'a'] } }]), []); // moved back: nothing to show
  const t = (h: number) => new Date(Date.UTC(2027, 0, 1, h)).toISOString();
  const c = conflicts([{ id: 'a', starts_at: t(10), ends_at: t(12) }, { id: 'b', starts_at: t(12), ends_at: t(13) }, { id: 'c', starts_at: t(15) }], 15);
  assert.deepEqual(c.get('a'), ['b']); assert.equal(c.has('c'), false);
  assert.equal(conflicts([{ id: 'a', starts_at: t(10), ends_at: t(12) }, { id: 'b', starts_at: t(12) }], 0).size, 0); // back to back without buffer is fine
  assert.equal(continuityState({ kind: 'event', title: null }), 'unavailable');
  assert.equal(continuityState({ kind: 'event', title: 'x', revision: 3, ack_revision: 2, event_starts_at: t(10) }, new Date(t(1))), 'changed');
  assert.equal(continuityState({ kind: 'event', title: 'x', revision: 1, ack_revision: 1, event_starts_at: t(10), last_verified_at: new Date(Date.UTC(2026, 0, 1)) }, new Date(t(1))), 'stale');
});

test('plan continuity: change → one opt-in notice → inspect → replace without losing notes or votes', { skip }, async () => {
  const [owner, friend, other] = [await mkUser(), await mkUser(), await mkUser()];
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title, starts_on) VALUES ($1,'Continuity test plan', current_date + 2) RETURNING id`, [owner.id])).rows[0].id;
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, friend.id]);
  const ev = await mkEvent(owner.id, 50);
  const later = await mkEvent(owner.id, 56); // non-overlapping companion item
  const alt = await mkEvent(owner.id, 52);   // replacement candidate (same category, same city)
  const clash = await mkEvent(owner.id, 56); // overlaps `later` → must not be suggested
  const elsewhere = await mkEvent(owner.id, 51, 'community', 'Porto');

  const item = (await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: ev.id, note: 'Meet at the door' })).json().id;
  await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: later.id });
  assert.equal((await call('PUT', `/api/v1/plans/${plan}/items/${item}/vote`, friend, { value: 1 })).statusCode, 200);
  let p = await getPlan(plan, owner);
  assert.equal(p.alerts, false);
  assert.equal(p.items.find((i: any) => i.id === item).continuity.state, 'ok');

  // Opt in (owner + friend); a non-member cannot.
  assert.equal((await call('PUT', `/api/v1/plans/${plan}/alerts`, owner, { enabled: true })).statusCode, 200);
  assert.equal((await call('PUT', `/api/v1/plans/${plan}/alerts`, friend, { enabled: true })).statusCode, 200);
  assert.equal((await call('PUT', `/api/v1/plans/${plan}/alerts`, other, { enabled: true })).statusCode, 404);

  // A non-material edit does not create a revision; a time + venue change does.
  await pool.query(`UPDATE events SET summary = 'new summary' WHERE id = $1`, [ev.id]);
  assert.equal((await pool.query('SELECT revision FROM events WHERE id = $1', [ev.id])).rows[0].revision, 1);
  await pool.query(`UPDATE events SET starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour', venue_name = 'New venue' WHERE id = $1`, [ev.id]);
  p = await getPlan(plan, owner);
  const changed = p.items.find((i: any) => i.id === item);
  assert.equal(changed.continuity.state, 'changed');
  assert.deepEqual(changed.continuity.changes.map((c: any) => c.field), ['starts_at', 'ends_at', 'venue_name']);
  assert.equal(changed.continuity.changes.find((c: any) => c.field === 'venue_name').after, 'New venue');
  assert.ok(!JSON.stringify(changed.continuity).includes('address_private'));

  // Exactly one notice per subscriber, deduplicated across runs and further revisions until acknowledged.
  const countNotices = async (uid: string) => (await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND kind = 'plan.event_changed'`, [uid])).rows[0].n;
  const { deliverPlanHook } = await import('../src/lib/planHooks.ts');
  const endpoint = 'https://receiver.example/hooks';
  process.env.PLAN_HOOK_SECRET = randomBytes(32).toString('hex');
  process.env.PLAN_HOOK_URL = endpoint;
  const token = (await call('POST', '/api/v1/me/agent-tokens', owner, {label:'Plan hooks', consent:true})).json().agentToken;
  const hook = '/api/v1/me/agent-tokens/' + token.id + '/plan-hook';
  const optIn = { consent:true, endpoint };
  assert.equal((await call('PUT', hook, owner, { ...optIn, endpoint:'https://other.example/' })).statusCode,400);
  assert.equal((await call('PUT', hook, friend, optIn)).statusCode,404);
  const { subscription } = (await call('PUT', hook, owner, optIn)).json();
  assert.ok(subscription);
  assert.equal((await call('PUT', hook, owner, optIn)).json().subscription,subscription);
  await lib.runPlanChangeAlerts();
  await pool.query(`UPDATE events SET venue_name = 'Newer venue' WHERE id = $1`, [ev.id]);
  await lib.runPlanChangeAlerts();
  const queued = await pool.query(`DELETE FROM outbox WHERE topic='plan.changed' AND payload->>'subscription'=$1 RETURNING payload`,[subscription]);
  assert.equal(queued.rowCount,1);
  let sends = 0;
  const send = async (url:URL, body:string, sig:string) => {
    sends++;
    assert.equal(url.href,endpoint);
    assert.equal(sig,createHmac('sha256',process.env.PLAN_HOOK_SECRET!).update(body).digest('hex'));
    assert.deepEqual(Object.keys(JSON.parse(body)).sort(),['delivery','subscription','timestamp','type']);
  };
  const fire = () => deliverPlanHook(pool,queued.rows[0].payload,send);
  await fire();
  assert.equal(sends,1);
  process.env.PLAN_HOOK_URL = 'https://new.example/';
  await fire();
  process.env.PLAN_HOOK_URL = endpoint;
  assert.equal((await call('PUT',hook,owner,{consent:false})).statusCode,200);
  await fire();
  assert.equal(sends,1);
  delete process.env.PLAN_HOOK_URL;
  delete process.env.PLAN_HOOK_SECRET;
  assert.equal(await countNotices(owner.id), 1);
  assert.equal(await countNotices(friend.id), 1);
  assert.equal(await countNotices(other.id), 0);
  const n = (await pool.query(`SELECT payload FROM notifications WHERE user_id = $1 AND kind = 'plan.event_changed'`, [friend.id])).rows[0].payload;
  assert.equal(n.planId, plan); assert.equal(n.change, 'changed');

  // Members can inspect but not acknowledge or replace (owner-checked flow).
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items/${item}/acknowledge`, friend)).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items/${item}/replace`, friend, { eventId: alt.id, fromEventId: ev.id })).statusCode, 403);

  // Cancellation is shown as cancelled; alternatives are deterministic, local, not already planned and clash-free.
  await pool.query(`UPDATE events SET status = 'cancelled', cancel_reason = 'Venue closed' WHERE id = $1`, [ev.id]);
  p = await getPlan(plan, friend);
  assert.equal(p.items.find((i: any) => i.id === item).continuity.state, 'cancelled');
  const alts = (await call('GET', `/api/v1/plans/${plan}/items/${item}/alternatives`, friend)).json().alternatives.map((a: any) => a.id);
  assert.ok(alts.includes(alt.id));
  assert.ok(!alts.includes(clash.id), 'clashing candidate excluded');
  assert.ok(!alts.includes(later.id), 'already planned excluded');
  assert.ok(!alts.includes(elsewhere.id), 'other city excluded');

  // Concurrent edit: a stale fromEventId is refused; the correct one replaces in place.
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items/${item}/replace`, owner, { eventId: alt.id, fromEventId: later.id })).statusCode, 409);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items/${item}/replace`, owner, { eventId: later.id, fromEventId: ev.id })).json().error, 'already_in_plan');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items/${item}/replace`, owner, { eventId: alt.id, fromEventId: ev.id })).statusCode, 200);
  p = await getPlan(plan, owner);
  const replaced = p.items.find((i: any) => i.id === item);
  assert.equal(replaced.ref_id, alt.id);
  assert.equal(replaced.note, 'Meet at the door');
  assert.equal(replaced.up, 1);
  assert.equal(replaced.continuity.state, 'ok');
  assert.equal((await pool.query('SELECT $2 = ANY(event_ids) AS ok FROM plans WHERE id = $1', [plan, alt.id])).rows[0].ok, true);
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM audit_events WHERE action = 'plan.item_replaced' AND target_id = $1`, [plan])).rows[0].n, 1);

  // Acknowledge after a further change clears it.
  await pool.query(`UPDATE events SET starts_at = starts_at + interval '30 minutes', ends_at = ends_at + interval '30 minutes' WHERE id = $1`, [alt.id]);
  assert.equal((await getPlan(plan, owner)).items.find((i: any) => i.id === item).continuity.state, 'changed');
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items/${item}/acknowledge`, owner)).statusCode, 200);
  assert.equal((await getPlan(plan, owner)).items.find((i: any) => i.id === item).continuity.state, 'ok');

  // Removed collaborator: leaving drops their subscription, so no further notices.
  assert.equal((await call('POST', `/api/v1/plans/${plan}/leave`, friend)).statusCode, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_alert_subs WHERE plan_id = $1 AND user_id = $2', [plan, friend.id])).rows[0].n, 0);
  await pool.query(`UPDATE events SET venue_name = 'Another venue' WHERE id = $1`, [alt.id]);
  await lib.runPlanChangeAlerts();
  assert.equal(await countNotices(friend.id), 1);
  assert.equal(await countNotices(owner.id), 2);

  // Private event → unavailable; per-plan mute stops notices; account deletion cascades subscriptions.
  await pool.query(`UPDATE events SET visibility = 'private' WHERE id = $1`, [later.id]);
  assert.equal((await getPlan(plan, owner)).items.find((i: any) => i.ref_id === later.id)?.continuity.state, 'unavailable');
  assert.equal((await call('PUT', `/api/v1/plans/${plan}/alerts`, owner, { enabled: false })).json().alerts, false);
  await pool.query(`INSERT INTO plan_alert_subs(plan_id, user_id) VALUES ($1,$2)`, [plan, owner.id]);
  await pool.query('DELETE FROM plans WHERE id = $1', [plan]);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_alert_subs WHERE plan_id = $1', [plan])).rows[0].n, 0);
});

test('day-of companion: plan timezone, check time, calendar SEQUENCE/cancel and access isolation (OP-EVO-2026-12-08-01)', { skip }, async () => {
  const [owner, friend, stranger] = [await mkUser(), await mkUser(), await mkUser()];
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title, starts_on) VALUES ($1,'Day-of test plan', current_date + 1) RETURNING id`, [owner.id])).rows[0].id;
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, friend.id]);
  const ev = await mkEvent(owner.id, 30);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: ev.id, note: 'Bring the banner' })).statusCode, 201);
  const d = await getPlan(plan, friend);
  assert.equal(d.plan.timezone, 'Europe/Lisbon');
  assert.ok(Math.abs(Date.parse(d.checked_at) - Date.now()) < 60_000);
  assert.equal(d.items[0].timezone, 'Europe/Lisbon');
  // Signed-out and non-member access stay closed.
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, null)).statusCode, 401);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, stranger)).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/calendar.ics`, stranger)).statusCode, 404);
  await pool.query(`INSERT INTO plan_items(plan_id,kind,note,starts_at) VALUES ($1,'note','Private rendezvous',now())`, [plan]);
  const path = `/api/v1/plans/${plan}/day`;
  const download = await call('GET', path, friend);
  assert.equal(download.statusCode, 200);
  assert.match(download.headers['cache-control'], /no-store/);
  const view = download.json();
  assert.equal(view.revision, d.plan.revision);
  assert.ok(Date.parse(view.expires_at) > Date.parse(view.checked_at));
  assert.equal(view.stops.length, 1);
  assert.equal(view.stops[0].venue, 'Test venue, Lisboa');
  assert.deepEqual(Object.keys(view.stops[0]).sort(), ['ends_at','id','starts_at','state','timezone','title','venue','verified_at']);
  assert.doesNotMatch(download.body, /Private rendezvous|Day-of test plan|Bring the banner|ticket|invite|members/);
  assert.equal((await call('GET', path, null)).statusCode, 401);
  assert.equal((await call('GET', path, stranger)).statusCode, 404);
  // A material change then a cancellation: same UID, higher SEQUENCE, STATUS:CANCELLED, never the member note.
  const ics1 = (await call('GET', `/api/v1/plans/${plan}/calendar.ics`, friend)).body;
  await pool.query(`UPDATE events SET starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' WHERE id = $1`, [ev.id]);
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [ev.id]);
  const ics2 = (await call('GET', `/api/v1/plans/${plan}/calendar.ics`, friend)).body;
  const uid = (s: string) => s.match(/UID:(\S+)/)![1];
  const seq = (s: string) => Number(s.match(/SEQUENCE:(\d+)/)![1]);
  assert.equal(uid(ics1), uid(ics2));
  assert.ok(seq(ics2) > seq(ics1));
  assert.match(ics2, /STATUS:CANCELLED/);
  assert.ok(!ics1.includes('Bring the banner') && !ics2.includes('Bring the banner'));
  const after = await getPlan(plan, friend);
  assert.equal(after.items.find((i: any) => i.kind === 'event').continuity.state, 'cancelled');
  assert.doesNotMatch(ics1 + ics2, /Private rendezvous|Day-of test plan/);
  await pool.query("UPDATE events SET visibility='unlisted' WHERE id=$1", [ev.id]);
  assert.deepEqual((await call('GET', path, friend)).json().stops, []);
  assert.doesNotMatch((await call('GET', `/api/v1/plans/${plan}/calendar.ics`, friend)).body, /BEGIN:VEVENT/);
  assert.doesNotMatch((await call('GET', `/api/v1/plans/${plan}`, friend)).body, /Test venue/);
  // A member who leaves loses access immediately (revocation on next check).
  await pool.query(`UPDATE plan_members SET status = 'declined' WHERE plan_id = $1 AND user_id = $2`, [plan, friend.id]);
  assert.equal((await call('GET', path, friend)).statusCode, 404);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, friend)).statusCode, 404);
});
