import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-07-02 §3: private decision rounds on a plan (answers, deterministic scoring, small-group privacy, confirm).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any;
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Decision test','real','{member}', now()) RETURNING id`,
    [`decide-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
const skip = !enabled && 'no local test database';
// Fixed UTC+0 zone so local wall-clock times in assertions do not depend on daylight saving.
const TZ = 'Atlantic/Reykjavik';
const day = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
const next = new Date(Date.now() + 4 * 86400_000).toISOString().slice(0, 10);
async function mkEvent(owner: string, o: { start: string; end: string | null; free?: boolean; cost?: number | null; access?: string[] }) {
  return (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, is_free, cost_min, currency, accessibility, last_verified_at)
    VALUES ($1,$2,$3,'community',$4,$5,$6,'Lisboa','PT','published','public','Test venue',$7,$8,'EUR',$9, now()) RETURNING id`,
    [`decide-${randomBytes(5).toString('hex')}`, owner, `Decision event ${randomBytes(2).toString('hex')}`, o.start, o.end, TZ, o.free ?? false, o.cost ?? null, o.access ?? []])).rows[0].id as string;
}
async function mkPlanWithItems(owner: any, events: string[]) {
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Decision test plan') RETURNING id`, [owner.id])).rows[0].id as string;
  const items: string[] = [];
  for (const e of events) items.push((await call('POST', `/api/v1/plans/${plan}/items`, owner, { kind: 'event', refId: e })).json().id);
  return { plan, items };
}
async function invite(owner: any, plan: string) {
  return (await call('POST', `/api/v1/plans/${plan}/invites`, owner, { expiresInHours: 24, maxUses: 5 })).json() as { id: string; token: string };
}
const deadline = (days = 2) => new Date(Date.now() + days * 86400_000).toISOString();
const view = async (plan: string, u: any) => (await call('GET', `/api/v1/plans/${plan}/decision`, u)).json();
const answer = (plan: string, round: string, u: any, body: unknown) => call('PUT', `/api/v1/plans/${plan}/decision/${round}/answers`, u, body);
const choices = (opts: string[], c: string[]) => ({ answers: opts.map((optionId, i) => ({ optionId, choice: c[i] })) });

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM plans WHERE owner_id = ANY($1)', [users]);
  await pool.query('DELETE FROM agent_runs WHERE user_id = ANY($1)', [users]);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('pure scoring: local time zone, overnight end, budget currency, step-free facts, ranking', { skip: false }, async () => {
  const { checkConstraint, evaluateOption, rankOptions, localParts } = await import('../src/lib/planDecisions.ts');
  const base: any = { kind: 'event', in_plan: true, replaced: false, title: 'x', timezone: 'America/New_York', event_status: 'published', revision: 1, event_revision: 1,
    is_free: false, cost_min: 15, currency: 'EUR', event_accessibility: [], venue_accessibility: null, starts_at: '2030-01-16T01:00:00Z', ends_at: '2030-01-16T04:00:00Z' };
  const none = { earliest_start: null, latest_end: null, max_budget: null, needs_step_free: false };
  assert.deepEqual(localParts('2030-01-16T01:00:00Z', 'America/New_York'), { date: '2030-01-15', time: '20:00' });
  // 20:00 local in New York satisfies "not before 19:00" even though it is 01:00 UTC.
  assert.deepEqual(checkConstraint(base, { ...none, earliest_start: '19:00' }, 'EUR').conflicts, []);
  assert.deepEqual(checkConstraint(base, { ...none, latest_end: '22:00' }, 'EUR').conflicts, ['time']); // ends 23:00 local
  assert.deepEqual(checkConstraint(base, { ...none, latest_end: '01:00' }, 'EUR').conflicts, []); // after midnight = next day
  assert.deepEqual(checkConstraint(base, { ...none, max_budget: 10 }, 'EUR').conflicts, ['budget']);
  assert.deepEqual(checkConstraint(base, { ...none, max_budget: 10 }, 'USD').unchecked, ['budget']); // other currency stays unknown
  assert.deepEqual(checkConstraint({ ...base, is_free: true }, { ...none, max_budget: 0 }, 'USD').conflicts, []);
  assert.deepEqual(checkConstraint(base, { ...none, needs_step_free: true }, 'EUR').unchecked, ['access']);
  assert.deepEqual(checkConstraint({ ...base, venue_accessibility: { step_free: { value: false } } }, { ...none, needs_step_free: true }, 'EUR').conflicts, ['access']);
  assert.deepEqual(checkConstraint({ ...base, event_accessibility: ['step_free'] }, { ...none, needs_step_free: true }, 'EUR'), { conflicts: [], unchecked: [] });
  const ev = evaluateOption({ ...base, ends_at: null, cost_min: null }, [{ ...none, latest_end: '22:00' }], 'EUR', new Date('2030-01-01'));
  assert.deepEqual(ev.unknown, ['end_time', 'price', 'step_free']);
  assert.equal(ev.fitsAll, true); assert.deepEqual(ev.unchecked, ['time']);
  assert.equal(evaluateOption({ ...base, event_status: 'cancelled' }, [], 'EUR').unavailable, 'cancelled');
  assert.equal(evaluateOption(base, [], 'EUR', new Date('2031-01-01')).unavailable, 'past');
  assert.equal(evaluateOption({ ...base, title: null }, [], 'EUR').unavailable, 'removed');
  const r = rankOptions([
    { id: 'a', position: 0, available: true, fitsAll: false, counts: { yes: 9, maybe: 0, no: 0 } },
    { id: 'b', position: 1, available: true, fitsAll: true, counts: { yes: 1, maybe: 2, no: 0 } },
    { id: 'c', position: 2, available: true, fitsAll: true, counts: { yes: 1, maybe: 3, no: 0 } },
    { id: 'd', position: 3, available: false, fitsAll: true, counts: { yes: 9, maybe: 9, no: 0 } },
  ]);
  assert.deepEqual(r.map((x) => x.id), ['c', 'b', 'a', 'd']);
});

test('decision round: invites, privacy threshold, corrections, simultaneous answers, stale facts, revocation, confirm races', { skip }, async () => {
  const [owner, m1, m2, m3, late, outsider] = [await mkUser(), await mkUser(), await mkUser(), await mkUser(), await mkUser(), await mkUser()];
  const A = await mkEvent(owner.id, { start: `${day}T19:00:00Z`, end: `${day}T21:00:00Z`, cost: 10, access: ['step_free'] });
  const B = await mkEvent(owner.id, { start: `${day}T22:00:00Z`, end: `${next}T02:00:00Z`, cost: 25 });
  const C = await mkEvent(owner.id, { start: `${day}T18:00:00Z`, end: null, cost: null });
  const { plan, items } = await mkPlanWithItems(owner, [A, B, C]);

  // Two members join through the existing invite flow; an expired link is refused.
  const inv = await invite(owner, plan);
  for (const m of [m1, m2]) assert.equal((await call('POST', `/api/v1/plan-invites/${inv.token}/join`, m)).statusCode, 200);
  const stale = await invite(owner, plan);
  await pool.query(`UPDATE plan_invites SET expires_at = now() - interval '1 hour' WHERE id = $1`, [stale.id]);
  const refused = await call('POST', `/api/v1/plan-invites/${stale.token}/join`, late);
  assert.equal(refused.statusCode, 410); assert.equal(refused.json().error, 'expired');
  assert.equal((await call('GET', `/api/v1/plans/${plan}/decision`, late)).statusCode, 404);

  // Opening: shortlist rules, deadline cap, one open round per plan.
  assert.equal((await call('POST', `/api/v1/plans/${plan}/decision`, owner, { itemIds: [items[0]], deadline: deadline() })).statusCode, 400);
  assert.equal((await call('POST', `/api/v1/plans/${plan}/decision`, owner, { itemIds: items, deadline: deadline(15) })).json().error, 'invalid_deadline');
  const opened = await call('POST', `/api/v1/plans/${plan}/decision`, owner, { itemIds: items, deadline: deadline(), minResponses: 2 });
  assert.equal(opened.statusCode, 201);
  const round = opened.json().id as string;
  assert.equal((await call('POST', `/api/v1/plans/${plan}/decision`, m1, { itemIds: items, deadline: deadline() })).json().error, 'round_open');

  // Non-members see nothing and cannot answer.
  assert.equal((await call('GET', `/api/v1/plans/${plan}/decision`, outsider)).statusCode, 404);
  let v = await view(plan, owner);
  const [oA, oB, oC] = items.map((it) => v.options.find((o: any) => o.item_id === it).id as string);
  assert.equal((await answer(plan, round, outsider, choices([oA], ['yes']))).statusCode, 404);
  // No free text: a "reason" (or any unknown key) is rejected.
  assert.equal((await answer(plan, round, m1, { ...choices([oA], ['yes']), reason: 'because' })).statusCode, 400);
  assert.equal((await answer(plan, round, m1, { ...choices([oA], ['yes']), constraints: { latestEnd: '23:00', why: 'x' } })).statusCode, 400);

  // Below the threshold the organizer's view does not depend on what anyone answered.
  assert.equal((await answer(plan, round, m1, choices([oA, oB, oC], ['yes', 'no', 'maybe']))).statusCode, 200);
  const v1 = await view(plan, owner);
  assert.equal((await answer(plan, round, m1, choices([oA, oB, oC], ['no', 'yes', 'yes']))).statusCode, 200);
  const v2 = await view(plan, owner);
  assert.deepEqual(v1, v2, 'an edited answer must not change what others see below the threshold');
  assert.deepEqual(v1.participation, { responded: 1, eligible: 3, threshold: 3, aggregates_visible: false, enough_responses: false });
  assert.ok(v1.options.every((o: any) => o.counts === null && o.affected === null && o.unchecked === null));
  assert.deepEqual(v1.options.map((o: any) => o.id), [oA, oB, oC], 'below the threshold options keep shortlist order (no ranking by answers)');
  assert.equal(v1.recommended_option_id, null);
  // Two responders with opposite answers: still nothing distinguishes them.
  await answer(plan, round, m2, choices([oA, oB, oC], ['yes', 'yes', 'no']));
  const v3 = await view(plan, owner);
  await answer(plan, round, m2, choices([oA, oB, oC], ['no', 'no', 'yes']));
  assert.deepEqual(await view(plan, owner), v3);
  assert.equal(v3.participation.responded, 2);
  // Only the fitting set is shown below the threshold: a time requirement drops B, with no attribution and no counts.
  await answer(plan, round, m2, { ...choices([oA], ['no']), constraints: { latestEnd: '23:00' } });
  v = await view(plan, owner);
  assert.deepEqual(v.fitting_option_ids, [oA, oC]);
  assert.equal(v.options.find((o: any) => o.id === oB).affected, null);
  const ownerJson = JSON.stringify(v);
  for (const secret of [m1.id, m2.id, '23:00']) assert.ok(!ownerJson.includes(secret));
  // Each participant sees only their own answers.
  const mine = await view(plan, m1);
  assert.deepEqual(mine.me.answers, { [oA]: 'no', [oB]: 'yes', [oC]: 'yes' });
  assert.equal((await view(plan, m2)).me.constraints.latest_end, '23:00');

  // Simultaneous responses (owner answers, m1 corrects, m2 adds a budget) all land.
  const rs = await Promise.all([
    answer(plan, round, owner, choices([oA, oB, oC], ['yes', 'maybe', 'no'])),
    answer(plan, round, m1, choices([oA], ['yes'])),
    answer(plan, round, m2, { ...choices([oA, oB, oC], ['yes', 'no', 'maybe']), constraints: { latestEnd: '23:00', maxBudget: 20 } }),
  ]);
  assert.deepEqual(rs.map((r) => r.statusCode), [200, 200, 200]);
  v = await view(plan, owner);
  assert.equal(v.participation.aggregates_visible, true);
  const byId = (id: string) => v.options.find((o: any) => o.id === id);
  assert.deepEqual(byId(oA).counts, { yes: 3, maybe: 0, no: 0 }, 'the correction (m1: no → yes) is reflected');
  assert.deepEqual(byId(oB).counts, { yes: 1, maybe: 1, no: 1 });
  assert.deepEqual(byId(oB).affected, ['time', 'budget']);
  assert.deepEqual(byId(oC).unchecked, ['time', 'budget'], 'unknown end time and price cannot be checked');
  assert.deepEqual(byId(oC).unknown, ['end_time', 'price', 'step_free']);
  assert.equal(byId(oA).step_free, true);
  assert.equal(v.options[0].id, oA); assert.equal(v.recommended_option_id, oA);
  assert.equal(byId(oA).source.freshness, 'fresh');
  for (const secret of [m1.id, m2.id, owner.id, '23:00', '"20"']) assert.ok(!JSON.stringify(v).includes(secret));

  // An event changed or cancelled after shortlisting shows as changed / unavailable.
  await pool.query(`UPDATE events SET starts_at = starts_at + interval '30 minutes' WHERE id = $1`, [C]);
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [B]);
  v = await view(plan, owner);
  assert.equal(byId(oC).changed, true);
  assert.equal(byId(oB).available, false); assert.equal(byId(oB).unavailable_reason, 'cancelled');

  // Revoking a link removes the access it granted, including round data.
  const inv2 = await invite(owner, plan);
  assert.equal((await call('POST', `/api/v1/plan-invites/${inv2.token}/join`, m3)).statusCode, 200);
  await answer(plan, round, m3, { ...choices([oA], ['no']), constraints: { needsStepFree: true } });
  assert.equal((await view(plan, owner)).participation.responded, 4);
  assert.equal((await call('DELETE', `/api/v1/plans/${plan}/invites/${inv2.id}`, owner)).json().removed, 1);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/decision`, m3)).statusCode, 404);
  assert.equal((await answer(plan, round, m3, choices([oA], ['yes']))).statusCode, 404);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_constraints WHERE user_id = $1', [m3.id])).rows[0].n, 0);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_answers WHERE user_id = $1', [m3.id])).rows[0].n, 0);
  assert.equal((await view(plan, owner)).participation.responded, 3);

  // Confirm: opt-in notice for m1 only; stale revision 409; organizer only; unavailable option refused.
  assert.equal((await call('PUT', `/api/v1/plans/${plan}/alerts`, m1, { enabled: true })).statusCode, 200);
  v = await view(plan, owner);
  const rev = v.plan_revision as number;
  const confirm = (u: any, body: Record<string, unknown>) => call('POST', `/api/v1/plans/${plan}/decision/${round}/confirm`, u, body);
  assert.equal((await confirm(owner, { optionId: oA, expectedRevision: rev - 1, idempotencyKey: 'stale-key-0001' })).statusCode, 409);
  assert.equal((await confirm(owner, { optionId: oA, expectedRevision: rev - 1, idempotencyKey: 'stale-key-0001' })).json().error, 'plan_changed');
  assert.equal((await confirm(m1, { optionId: oA, expectedRevision: rev, idempotencyKey: 'member-key-001' })).statusCode, 403);
  assert.equal((await confirm(owner, { optionId: oB, expectedRevision: rev, idempotencyKey: 'cancel-key-001' })).json().error, 'option_unavailable');
  const [c1, c2] = await Promise.all([
    confirm(owner, { optionId: oA, expectedRevision: rev, idempotencyKey: 'race-key-aaaa' }),
    confirm(owner, { optionId: oC, expectedRevision: rev, idempotencyKey: 'race-key-bbbb' }),
  ]);
  const codes = [c1.statusCode, c2.statusCode].sort();
  assert.deepEqual(codes, [200, 409], 'two concurrent confirms produce exactly one result');
  const win = c1.statusCode === 200 ? { r: c1, key: 'race-key-aaaa', opt: oA } : { r: c2, key: 'race-key-bbbb', opt: oC };
  const receipt = win.r.json().receipt;
  const retry = await confirm(owner, { optionId: win.opt, expectedRevision: rev, idempotencyKey: win.key });
  assert.equal(retry.statusCode, 200);
  assert.deepEqual(retry.json().receipt, receipt); assert.equal(retry.json().replayed, true);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_rounds WHERE plan_id = $1 AND state = $2', [plan, 'confirmed'])).rows[0].n, 1);
  const left = (await pool.query('SELECT id FROM plan_items WHERE plan_id = $1', [plan])).rows.map((r: any) => r.id);
  assert.deepEqual(left, [receipt.kept_item_id], 'one plan result: the chosen item stays, the other shortlisted items leave');
  assert.equal(receipt.plan_revision, rev + 1);
  // Generic, opt-in notification only.
  const notes = (await pool.query(`SELECT user_id, payload FROM notifications WHERE kind = 'plan.decision_confirmed' AND payload->>'planId' = $1`, [plan])).rows;
  assert.deepEqual(notes.map((n: any) => n.user_id), [m1.id]);
  assert.deepEqual(notes[0].payload, { planId: plan });
  // After the round ends nothing individual remains; the final view keeps frozen aggregates.
  for (const t of ['plan_decision_constraints', 'plan_decision_answers', 'plan_decision_responses']) {
    assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${t} WHERE round_id = $1`, [round])).rows[0].n, 0, `${t} emptied`);
  }
  v = await view(plan, m2);
  assert.equal(v.round.state, 'confirmed'); assert.equal(v.me, null); assert.equal(v.participation.responded, 3);
  // Audit events carry ids only.
  const audits = (await pool.query(`SELECT action, meta FROM audit_events WHERE target_id = $1 AND action LIKE 'plan.decision_%' ORDER BY id`, [plan])).rows;
  assert.deepEqual(audits.map((a: any) => a.action), ['plan.decision_opened', 'plan.decision_confirmed']);
  assert.ok(!JSON.stringify(audits).match(/23:00|latest|budget|step|yes|maybe/));
  // The calendar export now contains the confirmed choice only.
  const ics = await call('GET', `/api/v1/plans/${plan}/calendar.ics`, m1);
  assert.equal(ics.statusCode, 200); assert.equal((ics.body.match(/BEGIN:VEVENT/g) ?? []).length, 1);
});

test('close and cancel delete requirements; deadline closes lazily; organizer only', { skip }, async () => {
  const [owner, m1] = [await mkUser(), await mkUser()];
  const A = await mkEvent(owner.id, { start: `${day}T19:00:00Z`, end: `${day}T21:00:00Z`, free: true });
  const B = await mkEvent(owner.id, { start: `${day}T22:00:00Z`, end: `${next}T01:00:00Z`, cost: 5 });
  const { plan, items } = await mkPlanWithItems(owner, [A, B]);
  await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, m1.id]);
  let round = (await call('POST', `/api/v1/plans/${plan}/decision`, m1, { itemIds: items, deadline: deadline(1), minResponses: 1 })).json().id;
  let v = await view(plan, m1);
  const [oA, oB] = v.options.map((o: any) => o.id);
  assert.equal(v.round.organizer, true, 'the member who opened the round organizes it');
  await answer(plan, round, owner, { ...choices([oA, oB], ['yes', 'yes']), constraints: { latestEnd: '23:30', maxBudget: 0 } });
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_constraints WHERE round_id = $1', [round])).rows[0].n, 1);
  const close = await call('POST', `/api/v1/plans/${plan}/decision/${round}/close`, m1);
  assert.equal(close.statusCode, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_constraints WHERE round_id = $1', [round])).rows[0].n, 0, 'constraints deleted at close');
  v = close.json();
  assert.equal(v.round.state, 'closed');
  assert.deepEqual(v.fitting_option_ids, [oA], 'fit is frozen from the requirements before they are deleted');
  assert.equal((await answer(plan, round, owner, choices([oA], ['no']))).json().error, 'round_closed');
  // The plan owner can also cancel; then a new round can open.
  assert.equal((await call('POST', `/api/v1/plans/${plan}/decision/${round}/cancel`, owner)).statusCode, 200);
  round = (await call('POST', `/api/v1/plans/${plan}/decision`, owner, { itemIds: items, deadline: deadline(1) })).json().id;
  assert.equal((await call('POST', `/api/v1/plans/${plan}/decision/${round}/cancel`, m1)).statusCode, 403, 'only the organizer or plan owner can cancel');
  await answer(plan, round, m1, { ...choices([oA], ['yes']), constraints: { needsStepFree: true } });
  // Leaving drops the member's requirement immediately.
  const v2 = await view(plan, owner); const oA2 = v2.options[0].id;
  await answer(plan, round, m1, { answers: [{ optionId: oA2, choice: 'yes' }], constraints: { needsStepFree: true } });
  assert.equal((await call('POST', `/api/v1/plans/${plan}/leave`, m1)).statusCode, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_constraints WHERE round_id = $1', [round])).rows[0].n, 0);
  // Deadline passed: the next access closes the round and deletes what is left.
  await answer(plan, round, owner, { answers: [{ optionId: oA2, choice: 'yes' }], constraints: { maxBudget: 3 } });
  await pool.query(`UPDATE plan_decision_rounds SET deadline = now() - interval '1 minute' WHERE id = $1`, [round]);
  v = await view(plan, owner);
  assert.equal(v.round.state, 'closed');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_decision_constraints WHERE round_id = $1', [round])).rows[0].n, 0);
  assert.deepEqual((await pool.query(`SELECT action FROM audit_events WHERE target_id = $1 AND action LIKE 'plan.decision_%' ORDER BY id`, [plan])).rows.map((r: any) => r.action),
    ['plan.decision_opened', 'plan.decision_closed', 'plan.decision_cancelled', 'plan.decision_opened', 'plan.decision_closed']);
});

test('Concierge decide_plan: aggregates only, exact digest confirm, deterministic without inference', { skip }, async () => {
  const { startWorkflow, confirmWorkflow } = await import('../src/ai/workflows.ts');
  const [owner, m1, m2] = [await mkUser(), await mkUser(), await mkUser()];
  const A = await mkEvent(owner.id, { start: `${day}T19:00:00Z`, end: `${day}T21:00:00Z`, cost: 8 });
  const B = await mkEvent(owner.id, { start: `${day}T20:00:00Z`, end: `${day}T23:00:00Z`, cost: 30 });
  const { plan, items } = await mkPlanWithItems(owner, [A, B]);
  for (const m of [m1, m2]) await pool.query(`INSERT INTO plan_members(plan_id, user_id, status) VALUES ($1,$2,'accepted')`, [plan, m.id]);
  const round = (await call('POST', `/api/v1/plans/${plan}/decision`, owner, { itemIds: items, deadline: deadline(1) })).json().id;
  const [oA, oB] = (await view(plan, owner)).options.map((o: any) => o.id);
  await answer(plan, round, owner, choices([oA, oB], ['yes', 'yes']));
  await answer(plan, round, m1, { ...choices([oA, oB], ['maybe', 'yes']), constraints: { maxBudget: 20 } });
  await answer(plan, round, m2, choices([oA, oB], ['yes', 'no']));

  // A member gets the summary but no write proposal.
  const asMember: any = (await startWorkflow('decide_plan', m1.id, { planId: plan }, { locale: 'en' })).run;
  assert.equal(asMember.state, 'completed'); assert.equal(asMember.output.proposals.length, 0);
  assert.match(asMember.output.reply, /3 of 3 responded/);
  assert.match(asMember.output.reply, /affected by a budget requirement/);
  // Outsider: no data.
  const outsider = await mkUser();
  assert.equal(((await startWorkflow('decide_plan', outsider.id, { planId: plan }, { locale: 'en' })).run as any).output.outcome, 'no_data');

  const run: any = (await startWorkflow('decide_plan', owner.id, { planId: plan }, { locale: 'pt-PT' })).run;
  assert.equal(run.state, 'awaiting_confirmation');
  assert.equal(run.output.proposals[0].tool, 'plans.decision_confirm');
  assert.equal(run.output.proposals[0].input.optionId, oA, 'B is affected by a budget requirement, so A ranks first');
  assert.equal(run.usage.aiCalls, 0);
  // Nothing about individuals (or the viewer's own requirement) is persisted in step records.
  const steps = JSON.stringify((await pool.query('SELECT input, output FROM agent_steps WHERE run_id = $1', [run.id])).rows);
  for (const secret of [m1.id, m2.id, '"max_budget"', '"answers"']) assert.ok(!steps.includes(secret), secret);
  assert.equal((await confirmWorkflow(run.id, owner.id, undefined, '0'.repeat(64)) as any).error, 'confirmation_mismatch');
  const done: any = await confirmWorkflow(run.id, owner.id, undefined, run.confirm_digest);
  assert.equal(done.run.state, 'completed');
  assert.equal(done.run.receipt.actions[0].verification.ok, true);
  const r = (await pool.query('SELECT state, chosen_option_id, confirm_key FROM plan_decision_rounds WHERE id = $1', [round])).rows[0];
  assert.equal(r.state, 'confirmed'); assert.equal(r.chosen_option_id, oA); assert.equal(r.confirm_key, `wf:${run.id}`);
});
