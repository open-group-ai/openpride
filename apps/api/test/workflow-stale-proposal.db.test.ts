import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.ts';
import { confirmWorkflow, referencedEvents, replanWorkflow, startWorkflow } from '../src/ai/workflows.ts';
// §3.5: a Concierge proposal is bound to the revisions of the events it names. If one changes, is cancelled or becomes
// unavailable before confirmation, the proposal is revoked without writing and the member replans from fresh data.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.AI_GATEWAY_URL = '';
after(() => pool.end());

test('referencedEvents finds plan items and event id fields only', () => {
  const a = '11111111-1111-4111-8111-111111111111'; const b = '22222222-2222-4222-8222-222222222222';
  assert.deepEqual(referencedEvents([{ items: [{ kind: 'event', refId: a }, { kind: 'place', refId: b }] }, { eventId: b, eventIds: [a, 'x'] }]).sort(), [a, b]);
  assert.deepEqual(referencedEvents([{ title: a }]), []);
});

test('changed, cancelled or hidden sources revoke the proposal; a fresh replan confirms', { skip: !enabled && 'no local test database' }, async () => {
  const stamp = Date.now();
  const user = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'WFS','test') RETURNING id`, [`wfs-${stamp}@test.invalid`])).rows[0].id;
  const cityName = `Wfscity${stamp}`;
  await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency, launch_status) VALUES ($1,$2,'PT','Europe/Lisbon','pt-PT','EUR','development')`, [`wfs-${stamp}`, cityName]);
  const day = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  const ev = async (local: string, title: string) => (await pool.query(`INSERT INTO events(slug, title, category, starts_at, ends_at, timezone, city, country, status, is_free)
    VALUES ($1,$2,'community', ($3::text || ' ' || $4)::timestamp AT TIME ZONE 'Europe/Lisbon', ($3::text || ' ' || $4)::timestamp AT TIME ZONE 'Europe/Lisbon' + interval '90 minutes','Europe/Lisbon',$5,'PT','published',true) RETURNING id`,
    [`wfs-${local.replace(':', '')}-${stamp}`, title, day, local, cityName])).rows[0].id;
  const a = await ev('10:00', 'Morning walk'); const b = await ev('19:00', 'Evening talk');
  const plans = async () => (await pool.query('SELECT count(*)::int AS n FROM plans WHERE owner_id = $1', [user])).rows[0].n;
  const plan = async () => (await startWorkflow('plan_weekend', user, { city: cityName, from: day, to: day, freeOnly: true }, { locale: 'en' }) as any).run;
  try {
    // 1. A meaningful change (new start time bumps the revision) after the preview was shown.
    let run = await plan();
    assert.deepEqual(run.output.sources.map((s: any) => s.eventId).sort(), [a, b].sort());
    await pool.query(`UPDATE events SET starts_at = starts_at + interval '30 minutes', ends_at = ends_at + interval '30 minutes' WHERE id = $1`, [b]);
    let r: any = await confirmWorkflow(run.id, user, undefined, run.confirm_digest);
    assert.equal(r.error, 'proposal_stale');
    assert.deepEqual(r.changed, [{ eventId: b, reason: 'changed' }]);
    assert.equal(await plans(), 0);
    const st = (await pool.query(`SELECT state, confirm_digest, error FROM agent_runs WHERE id = $1`, [run.id])).rows[0];
    assert.deepEqual([st.state, st.confirm_digest, st.error], ['cancelled', null, 'proposal_stale']);
    assert.equal((await confirmWorkflow(run.id, user, undefined, run.confirm_digest) as any).error, 'nothing_to_confirm');
    // Replanning from the revoked run uses fresh data and can be confirmed exactly once.
    const fresh = (await replanWorkflow(run.id, user, {}, 'en') as any).run;
    assert.equal(fresh.replanned_from, run.id);
    r = await confirmWorkflow(fresh.id, user, undefined, fresh.confirm_digest);
    assert.ok(!r.error, JSON.stringify(r));
    assert.equal(await plans(), 1);
    // 2. Cancelled after preview.
    run = await plan();
    await pool.query(`UPDATE events SET status = 'cancelled', cancel_reason = 'Weather' WHERE id = $1`, [a]);
    r = await confirmWorkflow(run.id, user, undefined, run.confirm_digest);
    assert.equal(r.error, 'proposal_stale');
    assert.deepEqual(r.changed, [{ eventId: a, reason: 'cancelled' }]);
    // 3. Hidden as stale after preview.
    run = await plan();
    await pool.query(`UPDATE events SET stale_hidden_at = now() WHERE id = $1`, [b]);
    r = await confirmWorkflow(run.id, user, undefined, run.confirm_digest);
    assert.deepEqual(r.changed, [{ eventId: b, reason: 'unavailable' }]);
    assert.equal(await plans(), 1);
  } finally {
    await pool.query(`DELETE FROM users WHERE id = $1`, [user]);
    await pool.query(`DELETE FROM events WHERE slug LIKE $1`, [`wfs-%-${stamp}`]);
    await pool.query(`DELETE FROM cities WHERE slug = $1`, [`wfs-${stamp}`]);
  }
});
