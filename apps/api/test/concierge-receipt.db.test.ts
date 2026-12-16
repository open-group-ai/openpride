import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
test('Concierge binds each turn to the reviewed events and replays one durable, private plan receipt', { skip: !enabled }, async () => {
  process.env.OPENPRIDE_ENV = 'test';
  process.env.INFERENCE_TOKEN_FILE = '';
  const { pool, one, q } = await import('../src/db.ts');
  const app = await (await import('../src/server.ts')).buildServer();
  const tag = randomBytes(8).toString('hex');
  const city = 'Receipt' + tag.replace(/[0-9]/g, 'z');
  const raw = randomBytes(24).toString('base64url');
  const headers = { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': tag };
  const user = await one(`INSERT INTO users(email,display_name,account_type,roles,email_verified_at)
    VALUES ($1,'Receipt','real','{member}',now()) RETURNING id`, [`receipt-${tag}@test.invalid`]);
  try {
    await pool.query("INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES ($1,$2,$3,now()+interval '1 hour')",
      [createHash('sha256').update(raw).digest('hex'), user.id, tag]);
    const event = await one(`INSERT INTO events(slug,title,category,starts_at,timezone,city,country,status,visibility,last_verified_at)
      VALUES ($1,'Walk','community',date_trunc('day',now())+interval '2 days 12 hours','UTC',$2,'PT','published','public',now()) RETURNING id,starts_at`, [tag, city]);
    const { memberMcpTools, publicMcpTools } = await import('../src/routes/agents.ts');
    assert.ok(!publicMcpTools().some(t => t.name === 'plan_outing'));
    const tool = memberMcpTools().find(t => t.name === 'plan_outing')!;
    const input = tool.input.parse({ city, from: new Date().toISOString(), to: new Date(Date.now() + 4 * 86400000).toISOString() });
    const draft = async () => tool.output.parse(await tool.run({ userId: user.id } as any, input));
    const first = (await draft()).stops[0];
    assert.equal(first.id, event.id);
    assert.equal(first.gapMinutes, null);
    assert.equal(first.metro, null);
    assert.equal(first.forecast, null);
    await pool.query('UPDATE events SET is_demo=true WHERE id=$1', [event.id]);
    assert.deepEqual((await draft()).stops, []);
    await pool.query('UPDATE events SET is_demo=false WHERE id=$1', [event.id]);
    const post = (path: string, payload: Record<string, unknown>) => app.inject({ method: 'POST', url: '/api/v1/concierge' + path, headers, payload });
    const propose = async (runId?: string) => {
      const r = await post('', { message: `plan in ${city} ${event.starts_at.toISOString().slice(0,10)}`, locale: 'en', runId });
      assert.equal(r.statusCode, 200, r.body);
      assert.equal(r.json().proposedActions[1]?.type, 'create_plan', r.body);
      assert.equal(r.json().events[0].directionsAvailable, false);
      return r.json().runId;
    };
    const confirm = (id: string) => post('/' + id + '/confirm', { actions: [1, 1] });
    const { searchEvents } = await import('../src/lib/discovery.ts');
    const day = event.starts_at.toISOString().slice(0, 10);
    const calendar = { first: day, last: day };
    await pool.query("UPDATE events SET timezone = 'Pacific/Kiritimati' WHERE id = $1", [event.id]);
    assert.equal((await searchEvents({ city, calendar })).length, 0);
    assert.equal((await searchEvents({ city, calendar, viewerTz: 'UTC' })).length, 1);
    await pool.query("UPDATE events SET timezone = 'UTC' WHERE id = $1", [event.id]);
    await pool.query(`INSERT INTO event_attendance_options(event_id,mode,registration,cutoff_at)
      VALUES ($1,'in_person','required',now()+interval '1 hour')`, [event.id]);
    const closed = await propose();
    await pool.query("UPDATE event_attendance_options SET cutoff_at=now()-interval '1 minute' WHERE event_id=$1", [event.id]);
    assert.equal((await confirm(closed)).json().error, 'proposal_changed');
    assert.deepEqual(await q('SELECT id FROM plans WHERE owner_id=$1', [user.id]), []);
    await pool.query('DELETE FROM event_attendance_options WHERE event_id=$1', [event.id]);
    const old = await propose();
    const stale = await propose(old);
    assert.notEqual(stale, old);
    assert.equal((await confirm(old)).statusCode, 409);
    await pool.query("UPDATE events SET title = 'Walk moved', starts_at = starts_at + interval '1 second' WHERE id = $1", [event.id]);
    assert.equal((await confirm(stale)).json().error, 'proposal_changed');
    const expired = await propose();
    await pool.query("UPDATE agent_runs SET confirm_expires_at = now() - interval '1 minute' WHERE id = $1", [expired]);
    assert.equal((await confirm(expired)).json().error, 'proposal_changed');
    const cancelled = await propose();
    await pool.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [event.id]);
    assert.equal((await confirm(cancelled)).json().error, 'proposal_changed');
    const result = (await post('', { message: `plan in ${city} ${day}`, locale: 'en' })).json();
    assert.deepEqual(result.events, []);
    assert.deepEqual(result.proposedActions, []);
    assert.equal((await searchEvents({ city, dateSelection: 'all' })).length, 0);
    assert.equal((await searchEvents({ city, dateSelection: 'all', includeCancelled: true })).length, 1);
    await pool.query("UPDATE events SET status = 'published' WHERE id = $1", [event.id]);
    assert.deepEqual(await q('SELECT id FROM plans WHERE owner_id = $1', [user.id]), []);
    const id = await propose();
    const [a, b] = await Promise.all([confirm(id), confirm(id)]);
    assert.equal(a.statusCode, 200, a.body);
    assert.deepEqual(a.json(), b.json());
    assert.equal(a.json().results[0].detail.items, 1);
    assert.equal((await post('/' + id + '/confirm', { actions: [0] })).statusCode, 409);
    await propose(id);
    assert.deepEqual((await confirm(id)).json(), a.json());
    assert.deepEqual(await q(`SELECT p.id, p.event_ids, i.ref_id, i.ack_revision = e.revision AS synced FROM plans p
      LEFT JOIN plan_items i ON p.id = i.plan_id LEFT JOIN events e ON e.id = i.ref_id WHERE p.owner_id = $1`, [user.id]),
      [{ id: a.json().results[0].detail.planId, event_ids: [event.id], ref_id: event.id, synced: true }]);
    const base = '/api/v1/plans/' + a.json().results[0].detail.planId;
    const url = base + '/calendar.ics';
    const exported = await app.inject({ url, headers });
    assert.equal(exported.statusCode, 200);
    assert.match(exported.body, /SUMMARY:Walk/);
    assert.doesNotMatch(exported.body, /STATUS:CANCELLED/);
    assert.equal(exported.headers['cache-control'], 'private, no-store');
    assert.equal((await app.inject({ url })).statusCode, 401);
    assert.equal((await app.inject({ url: base + '/decision', headers })).statusCode, 200);
    assert.equal((await app.inject({ url: base, headers })).json().alerts, false);
    assert.equal((await app.inject({ method: 'PUT', url: base + '/alerts', headers, payload: { enabled: true } })).json().alerts, true);
    await pool.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [event.id]);
    assert.match((await app.inject({ url, headers })).body, /STATUS:CANCELLED/);
    const other = await one(`INSERT INTO users(email,display_name,account_type,roles,email_verified_at)
      VALUES ($1,'Other','real','{member}',now()) RETURNING id`, [`other-${tag}@test.invalid`]);
    try {
      const token = randomBytes(24).toString('base64url');
      await pool.query("INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES ($1,$2,$3,now()+interval '1 hour')",
        [createHash('sha256').update(token).digest('hex'), other.id, tag]);
      assert.equal((await app.inject({ url, headers: { cookie: `__Host-op_session=${token}` } })).statusCode, 404);
    } finally {
      await pool.query('DELETE FROM users WHERE id = $1', [other.id]);
    }
  } finally {
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
    await pool.query('DELETE FROM events WHERE slug = $1', [tag]);
    await app.close();
  }
});
