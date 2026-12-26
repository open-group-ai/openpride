import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// OP-EVO-2026-12-06-01 §2.1 City Launch Studio: readiness gate, source registry, stewards, claims.
// DB tests run against a disposable local database only (DATABASE_URL must point at a *_local or *_test DB).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { evaluateGate, LAUNCH_GATE } = await import('../src/lib/cityReadiness.ts');

const full = { upcomingEvents30d: 8, eventCategories: 3, verifiedEntities: 5, independentSources: 2, publicRecords: 10, recordsWithProvenance: 9, accountableStewards: 1, criticalIssues: 0 };

test('gate: passes exactly at the documented thresholds', () => {
  const g = evaluateGate(full);
  assert.equal(g.ready, true);
  assert.equal(g.criteria.length, Object.keys(LAUNCH_GATE).length);
});
test('gate: each criterion can block launch on its own', () => {
  const cases: [string, Partial<typeof full>][] = [
    ['upcomingEvents30d', { upcomingEvents30d: 7 }], ['eventCategories', { eventCategories: 2 }], ['verifiedEntities', { verifiedEntities: 4 }],
    ['independentSources', { independentSources: 1 }], ['provenanceCoveragePct', { recordsWithProvenance: 8 }],
    ['accountableStewards', { accountableStewards: 0 }], ['criticalIssues', { criticalIssues: 1 }],
  ];
  for (const [key, patch] of cases) {
    const g = evaluateGate({ ...full, ...patch });
    assert.equal(g.ready, false, key);
    assert.deepEqual(g.criteria.filter((c) => !c.pass).map((c) => c.key), [key]);
  }
  assert.equal(evaluateGate({ ...full, publicRecords: 0, recordsWithProvenance: 0 }).ready, false); // empty city never passes coverage
});

/* ---------------- HTTP + database ---------------- */
let app: any; let pool: any;
const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const users: string[] = []; const orgs: string[] = []; let cityId = '';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = '__Host-op_session';
const slug = `launchtest-${stamp}`;

async function mkUser(type: string, admin = false) {
  const email = `cl-${type}-${randomBytes(4).toString('hex')}@${type === 'real' ? 'mail.pt' : 'test.invalid'}`;
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Launch test',$2,$3) RETURNING id`,
    [email, type, admin ? ['member', 'admin'] : ['member']])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, email, headers: { cookie: `${COOKIE}=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  const { migrate } = await import('../src/migrate.ts');
  await migrate();
  const { buildServer } = await import('../src/server.ts');
  app = await buildServer();
  cityId = (await pool.query(`INSERT INTO cities(slug, name, aliases, country, timezone, locale, currency) VALUES ($1,$2,'{}','PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`,
    [slug, `Launchtown ${stamp}`])).rows[0].id;
});
const seriesIds: string[] = [];
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM event_series WHERE id = ANY($1)', [seriesIds]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM city_stewards WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM audit_events WHERE actor_id = ANY($1)', [users]).catch(() => {});
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

const skip = !enabled && 'no local test database';

test('launch gate blocks an empty city; closing never needs the gate', { skip }, async () => {
  const admin = await mkUser('real', true);
  let r = await call('GET', `/api/v1/admin/cities/${slug}/readiness`, admin);
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().readiness.ready, false);
  assert.ok(r.json().readiness.missingCategories.length > 0);
  r = await call('POST', `/api/v1/admin/cities/${slug}/launch-status`, admin, { launchStatus: 'pilot', evidence: 'Trying to launch an empty city' });
  assert.equal(r.statusCode, 409); assert.equal(r.json().error, 'readiness_gate_not_met');
  r = await call('POST', `/api/v1/admin/cities/${slug}/launch-status`, admin, { launchStatus: 'development', evidence: 'Keep closed until ready' });
  assert.equal(r.statusCode, 200);
  assert.equal((await call('GET', `/api/v1/admin/cities/${slug}/readiness`, await mkUser('real'))).statusCode, 403);
});

test('source registry: human-only writes, license before terms review, material edits reset review, kill switch needs a reason', { skip }, async () => {
  const human = await mkUser('real', true); const bot = await mkUser('ai', true);
  const body = { citySlug: slug, name: 'City events feed', kind: 'ics', owner: 'Test Partner A', canonicalUrl: 'https://partner-a.example.org/events.ics' };
  assert.equal((await call('POST', '/api/v1/admin/sources', bot, body)).statusCode, 403);
  assert.equal((await call('POST', '/api/v1/admin/sources', human, { ...body, canonicalUrl: 'javascript:alert(1)' })).statusCode, 400);
  let r = await call('POST', '/api/v1/admin/sources', human, body);
  assert.equal(r.statusCode, 201); const id = r.json().id;
  r = await call('POST', `/api/v1/admin/sources/${id}/terms-review`, human, { evidence: 'Reviewed the partner terms page' });
  assert.equal(r.statusCode, 409); assert.equal(r.json().error, 'license_required');
  await call('PATCH', `/api/v1/admin/sources/${id}`, human, { license: 'CC-BY-4.0' });
  r = await call('POST', `/api/v1/admin/sources/${id}/terms-review`, human, { evidence: 'Reviewed the partner terms page' });
  assert.equal(r.statusCode, 200); assert.ok(r.json().source.terms_reviewed_at);
  // Toggling the kill switch alone must not touch licence, fields or the terms review.
  r = await call('PATCH', `/api/v1/admin/sources/${id}`, human, { enabled: false, disabledReason: 'Temporary pause' });
  assert.ok(r.json().source.terms_reviewed_at, 'kill switch kept the terms review');
  r = await call('PATCH', `/api/v1/admin/sources/${id}`, human, { enabled: true });
  assert.ok(r.json().source.terms_reviewed_at);
  let row = (await pool.query('SELECT license, enabled, disabled_reason FROM graph_sources WHERE id = $1', [id])).rows[0];
  assert.deepEqual(row, { license: 'CC-BY-4.0', enabled: true, disabled_reason: null });
  r = await call('PATCH', `/api/v1/admin/sources/${id}`, human, { canonicalUrl: 'https://partner-a.example.org/new.ics' });
  assert.equal(r.json().source.terms_reviewed_at, null);
  assert.equal((await call('PATCH', `/api/v1/admin/sources/${id}`, human, { enabled: false })).statusCode, 400);
  r = await call('PATCH', `/api/v1/admin/sources/${id}`, human, { enabled: false, disabledReason: 'Partner asked us to pause' });
  assert.equal(r.json().source.enabled, false);
  r = await call('GET', `/api/v1/admin/sources?city=${slug}`, human);
  assert.equal(r.json().sources.find((s: any) => s.id === id).disabled_reason, 'Partner asked us to pause');
});

test('stewards: real people only, no duplicates, revocable', { skip }, async () => {
  const admin = await mkUser('real', true); const tester = await mkUser('test'); const person = await mkUser('real');
  const note = 'Local partner accountable for corrections';
  assert.equal((await call('POST', `/api/v1/admin/cities/${slug}/stewards`, admin, { email: tester.email, role: 'moderator', note })).statusCode, 422);
  let r = await call('POST', `/api/v1/admin/cities/${slug}/stewards`, admin, { email: person.email, role: 'moderator', note });
  assert.equal(r.statusCode, 201); const sid = r.json().id;
  assert.equal((await call('POST', `/api/v1/admin/cities/${slug}/stewards`, admin, { email: person.email, role: 'moderator', note })).statusCode, 409);
  assert.equal((await call('DELETE', `/api/v1/admin/stewards/${sid}`, admin)).statusCode, 200);
  assert.equal((await call('DELETE', `/api/v1/admin/stewards/${sid}`, admin)).statusCode, 404);
});

test('a city that genuinely meets every criterion can open; demo inventory never counts', { skip }, async () => {
  const admin = await mkUser('real', true); const steward = await mkUser('real');
  const cats = ['community', 'culture', 'sports'];
  for (let i = 0; i < 8; i++) {
    await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, visibility, is_free, city_id, source_url, last_verified_at)
      VALUES ($1,$2,$3, now() + ($4 || ' days')::interval,'Europe/Lisbon','Launchtown','PT','published','public',true,$5,'https://partner-a.example.org/e', now())`,
      [`${slug}-e${i}`, `Gate event ${i}`, cats[i % 3], String(i + 1), cityId]);
  }
  // Demo events must not satisfy the gate.
  await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, visibility, is_free, city_id, is_demo)
    VALUES ($1,'Demo','party', now() + interval '2 days','Europe/Lisbon','Launchtown','PT','published','public',true,$2,true)`, [`${slug}-demo`, cityId]);
  for (let i = 0; i < 5; i++) {
    orgs.push((await pool.query(`INSERT INTO organizations(slug, name, kind, website, city_id, verification, last_checked_at) VALUES ($1,$2,'community','https://org.example.org',$3,'verified', now()) RETURNING id`,
      [`${slug}-o${i}`, `Gate org ${i}`, cityId])).rows[0].id);
  }
  for (const title of ['Weekly', 'Excluded']) {
    seriesIds.push((await pool.query('INSERT INTO event_series(title) VALUES ($1) RETURNING id', [title])).rows[0].id);
  }
  await pool.query('UPDATE events SET series_id=$1, org_id=$2 WHERE slug=ANY($3)', [seriesIds[0], orgs[0], [`${slug}-e0`, `${slug}-e1`]]);
  await pool.query('UPDATE events SET org_id=$1 WHERE slug=$2', [orgs[1], `${slug}-e2`]);
  await pool.query('UPDATE events SET series_id=$1, org_id=$2 WHERE slug=$3', [seriesIds[1], orgs[2], `${slug}-demo`]);
  await pool.query(`INSERT INTO events(slug,title,category,starts_at,timezone,city,country,status,visibility,city_id,series_id,org_id)
    VALUES ($1,'Later','party',now()+interval '31 days','Europe/Lisbon','Launchtown','PT','published','public',$2,$3,$4)`,
    [`${slug}-later`, cityId, seriesIds[1], orgs[2]]);
  let r = await call('GET', `/api/v1/admin/cities/${slug}/readiness`, admin);
  const { upcoming30d, series30d, organizers30d } = r.json().readiness.breakdown.events;
  assert.deepEqual([upcoming30d, series30d, organizers30d], [8, 1, 2]);
  const m = r.json().readiness.metrics;
  assert.equal(m.upcomingEvents30d, 8); assert.equal(m.eventCategories, 3); assert.equal(m.verifiedEntities, 5);
  assert.equal(r.json().readiness.ready, false); // still no reviewed sources or steward

  for (const owner of ['Gate Partner B', 'Gate Partner C']) {
    const id = (await call('POST', '/api/v1/admin/sources', admin, { citySlug: slug, name: `${owner} listings`, kind: 'manual', owner, canonicalUrl: 'https://p.example.org', license: 'Partner agreement' })).json().id;
    assert.equal((await call('POST', `/api/v1/admin/sources/${id}/terms-review`, admin, { evidence: 'Signed partner data agreement on file' })).statusCode, 200);
  }
  await call('POST', `/api/v1/admin/cities/${slug}/stewards`, admin, { email: steward.email, role: 'partner', note: 'Accountable local partner for the pilot' });
  r = await call('GET', `/api/v1/admin/cities/${slug}/readiness`, admin);
  assert.equal(r.json().readiness.ready, true, JSON.stringify(r.json().readiness.criteria));
  r = await call('POST', `/api/v1/admin/cities/${slug}/launch-status`, admin, { launchStatus: 'pilot', evidence: 'All gate criteria met in test' });
  assert.equal(r.statusCode, 200); assert.equal(r.json().city.launch_status, 'pilot');
  // A demo city never launches, even with the same inventory.
  await pool.query(`UPDATE cities SET is_demo = true, launch_status = 'development' WHERE id = $1`, [cityId]);
  r = await call('POST', `/api/v1/admin/cities/${slug}/launch-status`, admin, { launchStatus: 'pilot', evidence: 'Demo city must be refused' });
  assert.equal(r.statusCode, 409);
  await pool.query(`UPDATE cities SET is_demo = false WHERE id = $1`, [cityId]);
});

test('city page offers no cancelled event and real-only counts leave demo rows out', { skip }, async () => {
  const title = `Cancelled ${stamp}`;
  await pool.query(`INSERT INTO events(slug, title, category, starts_at, timezone, city, country, status, visibility, price_status, city_id)
    VALUES ($1,$2,'community', now() + interval '1 day','Europe/Lisbon','Launchtown','PT','cancelled','public','free',$3)`, [`${slug}-cancelled`, title, cityId]);
  const page = (await call('GET', `/api/v1/cities/${slug}`, null)).json();
  assert.ok(page.thisWeek.length > 0);
  assert.ok(![...page.thisWeek, ...page.free].some((e: any) => e.title === title));

  const hub = async (query: string) => (await call('GET', `/api/v1/cities${query}`, null)).json().hubs.find((h: any) => h.slug === slug);
  const real = Number((await pool.query(`SELECT count(*) FROM events WHERE city_id = $1 AND status = 'published' AND starts_at > now() AND NOT is_demo`, [cityId])).rows[0].count);
  assert.equal((await hub('?real=true')).upcoming_events, real);
  assert.equal((await hub('')).upcoming_events, real + 1); // the demo event stays visible outside real-only
  await pool.query('UPDATE cities SET is_demo = true WHERE id = $1', [cityId]);
  assert.equal(await hub('?real=true'), undefined);
  await pool.query('UPDATE cities SET is_demo = false WHERE id = $1', [cityId]);
});

test('claims: only a human reviewer decides; approved claims can be revoked', { skip }, async () => {
  const human = await mkUser('real', true); const bot = await mkUser('ai', true); const owner = await mkUser('real');
  const orgId = (await pool.query(`INSERT INTO organizations(slug, name, kind) VALUES ($1,'Claim test org','venue') RETURNING id`, [`${slug}-claim`])).rows[0].id;
  orgs.push(orgId);
  const claimId = (await pool.query(`INSERT INTO org_claims(org_id, user_id, evidence) VALUES ($1,$2,'I run this venue') RETURNING id`, [orgId, owner.id])).rows[0].id;
  assert.equal((await call('POST', `/api/v1/admin/claims/${claimId}`, bot, { decision: 'approved' })).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/admin/claims/${claimId}`, human, { decision: 'approved' })).statusCode, 200);
  assert.equal((await pool.query('SELECT verification FROM organizations WHERE id = $1', [orgId])).rows[0].verification, 'owner_claimed');
  assert.equal((await call('POST', `/api/v1/admin/claims/${claimId}/revoke`, bot, { reason: 'Owner left the venue' })).statusCode, 403);
  assert.equal((await call('POST', `/api/v1/admin/claims/${claimId}/revoke`, human, { reason: 'Owner left the venue' })).statusCode, 200);
  assert.equal((await pool.query('SELECT verification FROM organizations WHERE id = $1', [orgId])).rows[0].verification, 'unverified');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM org_members WHERE org_id = $1', [orgId])).rows[0].n, 0);
  assert.equal((await call('POST', `/api/v1/admin/claims/${claimId}/revoke`, human, { reason: 'Owner left the venue' })).statusCode, 409);
  const listed = (await call('GET', '/api/v1/admin/claims?status=revoked', human)).json().claims;
  assert.ok(listed.some((c: any) => c.id === claimId));
});
