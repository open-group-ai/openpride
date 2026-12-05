import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.ts';
import { rsvp } from '../src/routes/member.ts';

// Runs against a disposable local database only (DATABASE_URL must point at a *_local or *_test DB).
const url = process.env.DATABASE_URL ?? '';
const enabled = /openpride_(local|test)/.test(url);
after(() => pool.end());

test('RSVP capacity, waitlist and promotion on cancel', { skip: !enabled && 'no local test database' }, async () => {
  const mk = async (n: string) => (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1::text,$1::text,'test') RETURNING id`, [`${n}-${Date.now()}@test.invalid`])).rows[0].id;
  const [a, b, c] = [await mk('a'), await mk('b'), await mk('c')];
  const ev = (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, timezone, city, country, status, capacity)
    VALUES ($1,$2,'Cap test','community', now() + interval '2 days','Europe/Lisbon','Lisboa','PT','published',2) RETURNING id`, [`cap-${Date.now()}`, a])).rows[0].id;
  assert.deepEqual(await rsvp(a, ev, 'going'), { status: 'going' });
  assert.deepEqual(await rsvp(b, ev, 'going'), { status: 'going' });
  assert.deepEqual(await rsvp(c, ev, 'going'), { status: 'waitlist' });
  assert.deepEqual(await rsvp(c, ev, 'going'), { status: 'waitlist' }); // idempotent
  await rsvp(a, ev, 'cancelled');
  const c2 = (await pool.query('SELECT status FROM rsvps WHERE event_id = $1 AND user_id = $2', [ev, c])).rows[0].status;
  assert.equal(c2, 'going');
  const note = await pool.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND kind = 'rsvp.promoted'`, [c]);
  assert.equal(note.rowCount, 1);
  await pool.query('DELETE FROM events WHERE id = $1', [ev]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [[a, b, c]]);
});
