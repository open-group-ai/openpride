import { test } from 'node:test';
import assert from 'node:assert/strict';
// OP-EVO-2026-12-06-01 §2.3: extracted poster times stay wall-clock in the city's zone when no zone is stated.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { settleTimezone } = await import('../src/ai/agents.ts');
const { pool } = await import('../src/db.ts');

test('settleTimezone: guessed offsets dropped, zone from known city, unknown city flagged', { skip: !enabled }, async () => {
  const city = (await pool.query("SELECT name, timezone FROM cities ORDER BY name LIMIT 1")).rows[0];
  assert.ok(city, 'needs a seeded city');
  const d1: any = { city: city.name.toUpperCase(), starts_at: '2027-06-12T15:00:00-04:00', ends_at: '2027-06-12T18:00Z', timezone: null };
  const u1: string[] = []; await settleTimezone(d1, u1);
  assert.deepEqual([d1.starts_at, d1.ends_at, d1.timezone, u1], ['2027-06-12T15:00', '2027-06-12T18:00', city.timezone, []]);
  const d2: any = { city: 'Nowhere QA', starts_at: '2027-06-12T15:00+02:00', timezone: 'Not/AZone' };
  const u2: string[] = []; await settleTimezone(d2, u2);
  assert.deepEqual([d2.starts_at, d2.timezone, u2], ['2027-06-12T15:00', null, ['timezone']]);
  const d3: any = { city: 'Nowhere QA', starts_at: '2027-06-12T15:00+01:00', timezone: 'Europe/Lisbon' };
  await settleTimezone(d3, []); assert.equal(d3.starts_at, '2027-06-12T15:00+01:00'); // stated zone: untouched
  await pool.end();
});
