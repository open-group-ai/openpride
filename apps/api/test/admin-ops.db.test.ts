import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

/* §3.4: the combined admin operations view summarises every operator queue, read-only, admin only, demo rows excluded. */
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
let pool: any; let app: any; const users: string[] = []; const sources: string[] = []; const newsSources: string[] = []; const corrections: string[] = [];
const tag = randomBytes(3).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles: string) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Ops test','real',$2) RETURNING id`,
    [`ops-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
async function mkSource(o: { name: string; health?: string; reviewedDaysAgo?: number | null; license?: string; demo?: boolean; enabled?: boolean; disabledReason?: string }) {
  const id = (await pool.query(`INSERT INTO graph_sources(name, kind, owner, canonical_url, license, health, terms_reviewed_at, is_demo, enabled, disabled_reason)
     VALUES ($1,'ics','Ops owner','https://example.org/feed.ics',$2,$3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() - make_interval(days => $4::int) END,$5,$6,$7) RETURNING id`,
    [`${o.name} ${tag}`, o.license ?? 'CC-BY-4.0', o.health ?? 'ok', o.reviewedDaysAgo === undefined ? 10 : o.reviewedDaysAgo, o.demo ?? false, o.enabled ?? true, o.disabledReason ?? null])).rows[0].id;
  sources.push(id); return id;
}
const ops = async (u: any) => app.inject({ method: 'GET', url: '/api/v1/admin/ops', headers: u.headers });

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query(`DELETE FROM corrections WHERE id = ANY($1::uuid[])`, [corrections]);
  await pool.query(`DELETE FROM news_sources WHERE id = ANY($1::uuid[])`, [newsSources]);
  await pool.query(`DELETE FROM graph_sources WHERE id = ANY($1::uuid[])`, [sources]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  await app?.close();
});

test('ops view: health, rights, held, corrections, duplicates, rollback; admin only; no reporter identity', { skip }, async () => {
  const admin = await mkUser('{member,admin}'); const mod = await mkUser('{member,moderator}');
  assert.equal((await ops(mod)).statusCode, 403);
  const before = (await ops(admin)).json().sections;

  const failing = await mkSource({ name: 'Failing feed', health: 'failing' });
  await mkSource({ name: 'Demo failing', health: 'failing', demo: true, reviewedDaysAgo: null });
  const unreviewed = await mkSource({ name: 'Unreviewed feed', reviewedDaysAgo: null });
  const expired = await mkSource({ name: 'Expired terms', reviewedDaysAgo: 400 });
  const dueSoon = await mkSource({ name: 'Due soon', reviewedDaysAgo: 350 });
  await mkSource({ name: 'Fresh terms', reviewedDaysAgo: 10 });

  const ns = (await pool.query(`INSERT INTO news_sources(name, owner, homepage, type) VALUES ($1,'Ops','https://example.org','rss') RETURNING id`, [`Ops news ${tag}`])).rows[0].id;
  newsSources.push(ns);
  for (const [i, reason] of ['classifier_rejected:policy', 'classifier_rejected:policy', 'adult_content'].entries())
    await pool.query(`INSERT INTO news_items(source_id, guid, url, title, published_at, language, content_hash, status, hold_reason)
      VALUES ($1,$2,$3,'Held item', now(),'en',$2,'review',$4)`, [ns, `ops-${tag}-${i}`, `https://example.org/${tag}/${i}`, reason]);

  for (const kind of ['correction', 'stale', 'duplicate'])
    corrections.push((await pool.query(`INSERT INTO corrections(entity_kind, entity_id, kind, body, reporter_id) VALUES ('event', gen_random_uuid(), $1, $2, $3) RETURNING id`,
      [kind, `Ops ${kind} ${tag}`, mod.id])).rows[0].id);

  const city = (await pool.query(`SELECT id FROM cities LIMIT 1`)).rows[0]?.id;
  if (city) {
    await pool.query(`INSERT INTO import_batches(source_id, city_id, status, input_kind, created_by, committed_by, committed_at) VALUES ($1,$2,'committed','ics',$3,$3, now() - interval '2 days')`, [failing, city, admin.id]);
    await pool.query(`INSERT INTO import_batches(source_id, city_id, status, input_kind, created_by, committed_by, committed_at) VALUES ($1,$2,'committed','ics',$3,$3, now() - interval '60 days')`, [failing, city, admin.id]);
  }

  const r = await ops(admin); assert.equal(r.statusCode, 200);
  assert.equal(r.headers['cache-control'], 'no-store');
  const d = r.json(); const s = d.sections;
  assert.equal(s.sourceHealth.count - before.sourceHealth.count, 1, 'one real failing source; the demo source is excluded');
  assert.equal(s.rights.count - before.rights.count, 3, 'unreviewed, expired and due-soon sources; fresh terms are fine');
  const states = Object.fromEntries(s.rights.items.filter((x: any) => [unreviewed, expired, dueSoon].includes(x.id)).map((x: any) => [x.id, x.state]));
  if (states[unreviewed]) assert.equal(states[unreviewed], 'unreviewed');
  if (states[expired]) assert.equal(states[expired], 'expired');
  if (states[dueSoon]) assert.equal(states[dueSoon], 'due_soon');
  assert.equal(s.held.count - before.held.count, 3);
  assert.ok(s.held.items.some((x: any) => x.reason === 'classifier_rejected'), 'hold reasons are grouped by prefix');
  assert.equal(s.corrections.count - before.corrections.count, 2);
  assert.equal(s.duplicates.count - before.duplicates.count, 1);
  if (city) assert.equal(s.rollback.count - before.rollback.count, 1, 'only batches inside the rollback lookback');
  assert.equal(s.rollback.tab, 'launch'); assert.equal(s.jobs.tab, 'jobs'); assert.equal(s.held.tab, 'news');
  assert.ok(d.attention >= 5);
  const body = r.body;
  assert.ok(!body.includes(mod.id), 'reporter identity is never returned');
  assert.ok(!body.includes('Demo failing'), 'demo sources are excluded');
});
