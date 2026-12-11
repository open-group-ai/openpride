import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
// §3.1 Empty-search recovery: one opt-in change per option, never relaxing city, price, safety or accessibility; cancelled
// occurrences never count. Synthetic records in a synthetic city.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; let owner: string;
const tag = randomBytes(3).toString('hex'); const city = `Recoverytown ${tag}`;
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const mk = (slug: string, category: string, days: number, extra = '', status = 'published') => pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone,
  venue_name, city, country, status, visibility, is_free, cost_min, price_status) VALUES ($1,$2,$1,$3, now() + make_interval(days => $4), now() + make_interval(days => $4, hours => 2),
  'Europe/Lisbon','Synthetic venue',$5,'PT',$6,'public', ${extra === 'paid' ? `false, 20, 'paid'` : `true, NULL, 'free'`})`, [`${slug}-${tag}`, owner, category, days, city, status]);
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  owner = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'Recovery owner','real') RETURNING id`, [`rec-${tag}@mail.pt`])).rows[0].id;
  await mk('rec-culture-soon', 'culture', 2);
  await mk('rec-sports-later', 'sports', 20);
  await mk('rec-sports-paid-soon', 'sports', 3, 'paid');
  await mk('rec-sports-cancelled-soon', 'sports', 2, '', 'cancelled');
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM users WHERE id = $1', [owner]);
  await app?.close();
});
const recover = async (params: Record<string, string>) => {
  const r = await app.inject({ method: 'GET', url: `/api/v1/events/recovery?${new URLSearchParams({ city, ...params })}` });
  assert.equal(r.statusCode, 200);
  return r.json();
};

test('each option changes one condition and previews only the extra results it adds', { skip }, async () => {
  const r = await recover({ category: 'sports', free: 'true', from: `${day(0)}T00:00:00Z`, to: `${day(5)}T23:59:00Z` });
  assert.equal(r.total, 0); // sports + free + next 5 days: the paid one is excluded, the cancelled one never counts
  const by = Object.fromEntries(r.options.map((o: any) => [o.kind, o]));
  assert.equal(by.dates.count, 1); assert.deepEqual(by.dates.patch, { from: null, to: null });     // rec-sports-later
  assert.equal(by.category.count, 1); assert.deepEqual(by.category.patch, { category: null });     // rec-culture-soon
  assert.ok(!r.options.some((o: any) => ['city', 'free', 'maxCost', 'price'].includes(o.kind)));
  assert.ok(r.kept.includes('city')); assert.ok(r.kept.includes('free'));
});

test('price, safety and accessibility are never relaxed even when that is the only way to a result', { skip }, async () => {
  const r = await recover({ category: 'sports', maxCost: '5', accessible: 'true', from: `${day(0)}T00:00:00Z`, to: `${day(5)}T23:59:00Z` });
  assert.equal(r.total, 0);
  assert.ok(!r.options.some((o: any) => !['dates', 'category', 'online', 'time', 'keyword', 'attend'].includes(o.kind)));
  assert.deepEqual([...r.kept].sort(), ['accessible', 'city', 'maxCost']);
});

test('cancelled occurrences are not a way out; a matching search reports its total', { skip }, async () => {
  const r = await recover({ category: 'culture' });
  assert.equal(r.total, 1);
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE slug = $1`, [`rec-culture-soon-${tag}`]);
  assert.equal((await recover({ category: 'culture' })).total, 0);
});
