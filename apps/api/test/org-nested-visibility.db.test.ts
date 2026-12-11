import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
// OP-EVO-2026-12-10-01 §2: listings nested in an organization page (events, groups) and global search follow the same
// visibility rules as the top-level listings. Synthetic records only.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; let org: { id: string; slug: string }; let owner: string;
const tag = randomBytes(3).toString('hex');
const ev = async (slug: string, extra: Record<string, unknown> = {}) => {
  const e = { visibility: 'public', status: 'published', city: 'Lisboa', country: 'PT', venue_name: 'Synthetic venue', ...extra };
  await pool.query(`INSERT INTO events(slug, org_id, created_by, title, category, starts_at, ends_at, timezone, venue_name, city, country, status, visibility)
    VALUES ($1,$2,$3,$1,'community', now() + interval '3 days', now() + interval '3 days 2 hours','Europe/Lisbon',$4,$5,$6,$7,$8)`,
    [`${slug}-${tag}`, org.id, owner, e.venue_name, e.city, e.country, e.status, e.visibility]);
};
const grp = async (slug: string, visibility: string, hidden = false) => pool.query(`INSERT INTO groups(slug, name, description, visibility, city, created_by, org_id, hidden_at)
  VALUES ($1,$1,'Synthetic group.',$2,'Lisboa',$3,$4,${hidden ? 'now()' : 'NULL'})`, [`${slug}-${tag}`, visibility, owner, org.id]);
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  owner = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'Nested owner','real') RETURNING id`, [`nested-${tag}@mail.pt`])).rows[0].id;
  org = (await pool.query(`INSERT INTO organizations(slug, name, kind, description, city, country, created_by) VALUES ($1,$1,'community','Synthetic org.','Lisboa','PT',$2) RETURNING id, slug`, [`nested-org-${tag}`, owner])).rows[0];
  await ev('nested-public'); await ev('nested-private', { visibility: 'private' }); await ev('nested-unlisted', { visibility: 'unlisted' });
  await ev('nested-draft', { status: 'draft' }); await ev('nested-online', { city: null, country: null, venue_name: null });
  await grp('nested-g-public', 'public'); await grp('nested-g-private', 'private'); await grp('nested-g-hidden', 'public', true);
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM organizations WHERE id = $1', [org.id]);
  await pool.query('DELETE FROM users WHERE id = $1', [owner]);
  await app?.close();
});
const page = async (headers: Record<string, string> = {}) => {
  const r = await app.inject({ method: 'GET', url: `/api/v1/organizations/${org.slug}`, headers });
  assert.equal(r.statusCode, 200);
  const b = r.json();
  return { events: b.events.map((e: any) => e.slug.replace(`-${tag}`, '')).sort(), groups: b.groups.map((g: any) => g.slug.replace(`-${tag}`, '')).sort() };
};

test('organization page lists only public, published events and public, unhidden groups', { skip }, async () => {
  const p = await page();
  assert.deepEqual(p.events, ['nested-public']);
  assert.deepEqual(p.groups, ['nested-g-public']);
});

test('online-only events appear in the organization page only for clients that declare optional geography', { skip }, async () => {
  assert.deepEqual((await page({ 'x-op-geo': 'optional' })).events, ['nested-online', 'nested-public']);
});

test('global search and the group share preview never expose a moderation-hidden group; restoration brings it back', { skip }, async () => {
  const search = async () => (await app.inject({ method: 'GET', url: `/api/v1/search?q=nested-g-hidden-${tag}` })).json().groups.length;
  assert.equal(await search(), 0);
  const share = await app.inject({ method: 'GET', url: `/groups/nested-g-hidden-${tag}` });
  assert.ok(!String(share.body).includes(`<title>nested-g-hidden-${tag}`));
  await pool.query(`UPDATE groups SET hidden_at = NULL WHERE slug = $1`, [`nested-g-hidden-${tag}`]);
  assert.equal(await search(), 1);
  assert.ok((await page()).groups.includes('nested-g-hidden'));
});
