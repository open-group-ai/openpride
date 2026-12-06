import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
// OP-EVO-2026-12-06-02 B1 guest inputs: start-time window in each event's own time zone, including windows past midnight.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
let pool: any; let searchEvents: any; let filtersFrom: any;
const city = `Windowtown ${randomBytes(3).toString('hex')}`;
const skip = !enabled && 'no local test database';
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  ({ searchEvents } = await import('../src/lib/discovery.ts'));
  ({ filtersFrom } = await import('../src/routes/public.ts'));
});
after(async () => { if (!enabled) return; await pool.query('DELETE FROM events WHERE city = $1', [city]); await pool.end?.(); });

test('start window filters by local wall-clock time and wraps past midnight', { skip }, async () => {
  const mk = async (local: string, tz: string, title: string) => pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, visibility)
    VALUES ($1,$2,'community', ((current_date + 5)::text || ' ' || $3)::timestamp AT TIME ZONE $4, $4, $5, 'PT','published','public')`, [`win-${randomBytes(4).toString('hex')}`, title, local, tz, city]);
  await mk('10:00', 'Europe/Lisbon', 'Morning'); await mk('19:30', 'Europe/Lisbon', 'Evening'); await mk('23:30', 'Atlantic/Azores', 'Late Azores'); await mk('01:00', 'Europe/Lisbon', 'After midnight');
  const titles = async (qs: any) => (await searchEvents(filtersFrom({ city, ...qs }))).map((e: any) => e.title).sort();
  assert.deepEqual(await titles({ startAfter: '18:00', startBefore: '23:59' }), ['Evening', 'Late Azores']);
  assert.deepEqual(await titles({ startAfter: '22:00', startBefore: '02:00' }), ['After midnight', 'Late Azores']);
  assert.deepEqual(await titles({ startBefore: '12:00' }), ['After midnight', 'Morning']);
  assert.equal((await titles({ startAfter: '25:00' })).length, 4, 'invalid time is ignored, not an error');
  assert.equal((await titles({ startAfter: "10:00'; DROP TABLE events;--" })).length, 4);
});
