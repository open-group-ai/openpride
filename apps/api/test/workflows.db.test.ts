import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.ts';
import { startWorkflow, confirmWorkflow, cancelWorkflow, resumeWorkflow } from '../src/ai/workflows.ts';
import { planAccess } from '../src/routes/plans.ts';

// Runs against a disposable local database only (DATABASE_URL must point at a *_local or *_test DB).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
after(() => pool.end());

test('plan_with_friends: plan → confirm → execute → verify → receipt; idempotent and private', { skip: !enabled && 'no local test database' }, async () => {
  const stamp = Date.now();
  const user = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'WF test','test') RETURNING id`, [`wf-${stamp}@test.invalid`])).rows[0].id;
  const other = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'WF other','test') RETURNING id`, [`wf2-${stamp}@test.invalid`])).rows[0].id;
  const city = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency, launch_status) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR','development') RETURNING id, name`, [`wf-city-${stamp}`, `Wfcity${stamp}`])).rows[0];
  const from = new Date(Date.now() + 86400_000);
  const day = from.toISOString().slice(0, 10);
  const ev = (await pool.query(`INSERT INTO events(slug, title, category, starts_at, ends_at, timezone, city, country, status, is_free)
    VALUES ($1,'WF event','community',$2,$3,'Europe/Lisbon',$4,'PT','published',true) RETURNING id`, [`wf-ev-${stamp}`, `${day}T18:00:00Z`, `${day}T20:00:00Z`, city.name])).rows[0].id;
  try {
    const key = `wf-key-${stamp}`;
    const started = await startWorkflow('plan_with_friends', user, { city: city.name, from: day, to: day }, { locale: 'en', idempotencyKey: key });
    assert.ok(!('error' in started));
    const run = (started as any).run;
    assert.equal(run.state, 'awaiting_confirmation');
    assert.equal(run.output.proposals.length, 2);
    assert.ok(run.output.proposals.every((p: any) => p.requiresConfirmation));
    assert.ok(run.steps.filter((s: any) => s.phase === 'plan').every((s: any) => s.state === 'succeeded'));
    // Nothing written before confirmation.
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM plans WHERE owner_id = $1', [user])).rows[0].n, 0);
    // Same idempotency key replays the same run.
    const again = await startWorkflow('plan_with_friends', user, { city: city.name }, { locale: 'en', idempotencyKey: key });
    assert.equal((again as any).run.id, run.id); assert.equal((again as any).replayed, true);
    // Another member cannot confirm it.
    assert.deepEqual(await confirmWorkflow(run.id, other), { error: 'not_found' });

    const done: any = await confirmWorkflow(run.id, user);
    assert.equal(done.run.state, 'completed', JSON.stringify(done.run.error));
    assert.equal(done.run.receipt.final, 'completed');
    assert.equal(done.run.receipt.authorization.method, 'explicit_member_confirmation');
    assert.ok(done.run.receipt.actions.every((a: any) => a.verification?.ok));
    const inviteSeq = run.output.proposals[1].seq;
    assert.match(done.returnedOnce[inviteSeq].url, /\/plan-invites\//); // link returned once…
    assert.doesNotMatch(JSON.stringify(done.run.receipt), /plans\/join/); // …but never stored in the receipt
    const planId = done.run.receipt.actions[0].result.planId;
    assert.equal((await planAccess(planId, user))?.role, 'owner');
    assert.equal(await planAccess(planId, other), null); // private until someone joins
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM plan_items WHERE plan_id = $1 AND ref_id = $2', [planId, ev])).rows[0].n, 1);
    // Double confirm is refused; resume of a completed run is refused.
    assert.equal(((await confirmWorkflow(run.id, user)) as any).error, 'nothing_to_confirm');
    assert.equal(((await resumeWorkflow(run.id, user)) as any).error, 'not_resumable');

    // Cancellation before confirmation writes nothing.
    const s2: any = await startWorkflow('plan_weekend', user, { city: city.name, from: day, to: day, freeOnly: true }, { locale: 'pt-PT' });
    assert.equal(s2.run.state, 'awaiting_confirmation');
    assert.equal(((await cancelWorkflow(s2.run.id, user)) as any).state, 'cancelled');
    assert.equal(((await confirmWorkflow(s2.run.id, user)) as any).error, 'nothing_to_confirm');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM plans WHERE owner_id = $1', [user])).rows[0].n, 1);

    // Missing essentials: ask only for the city.
    const s3: any = await startWorkflow('plan_weekend', user, {}, { locale: 'en' });
    assert.equal(s3.run.state, 'completed'); assert.deepEqual(s3.run.output.missing, ['city']);

    // Creator campaign: truthful provider state, draft kept, no write proposed.
    const s4: any = await startWorkflow('creator_campaign', user, { brief: 'Promote our community picnic' }, { locale: 'en' });
    assert.equal(s4.run.output.outcome, 'provider_unavailable'); assert.equal(s4.run.output.proposals.length, 0);
    assert.equal(s4.run.output.findings.draft.status, 'draft');
  } finally {
    await pool.query('DELETE FROM agent_runs WHERE user_id = $1', [user]);
    await pool.query('DELETE FROM events WHERE id = $1', [ev]);
    await pool.query('DELETE FROM plans WHERE owner_id = $1', [user]);
    await pool.query('DELETE FROM users WHERE id = ANY($1)', [[user, other]]);
    await pool.query('DELETE FROM cities WHERE id = $1', [city.id]);
  }
});
