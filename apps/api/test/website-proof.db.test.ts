import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
// O01: a team shows it runs its website. Staff see it; it never verifies the organisation by itself.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { setPreviewFetcher } = await import('../src/lib/calendarPreview.ts');
const { checkWebsite, hasProof, proofTag, setProofFetcher } = await import('../src/lib/websiteProof.ts');

test('only the right tag in the head counts', () => {
  const id = randomUUID(); const tag = proofTag(id);
  assert.equal(hasProof(`<!doctype html><html><head><title>A > b</title>${tag}</head><body></body></html>`, id), true);
  assert.equal(hasProof(`<head><META content='${id.toUpperCase()}' name=openpride-verification /></head>`, id), true);
  assert.equal(hasProof(`<head>${proofTag(randomUUID())}</head>`, id), false);
  assert.equal(hasProof(`<head></head><body>${tag}</body>`, id), false);
  assert.equal(hasProof(`<body>${tag}`, id), false);
  assert.equal(hasProof(`<head><!-- ${tag} --></head>`, id), false);
  assert.equal(hasProof(`<head><script>const x = '${tag}'</script></head>`, id), false);
  assert.equal(hasProof(`<head>${tag.replace('content', 'data-content')}</head>`, id), false);
  const started = Date.now(); hasProof('<meta '.repeat(300_000), id); hasProof('<!--'.repeat(400_000), id); hasProof('<script>'.repeat(200_000), id);
  assert.ok(Date.now() - started < 2000);
});

test('redirects may not leave the site and http is read over https', async () => {
  const id = randomUUID(); let seen: any;
  setProofFetcher(async (url, opts) => { seen = { url, opts }; return { status: 200, contentType: 'text/html', body: `<head>${proofTag(id)}</head>` }; });
  assert.equal(await checkWebsite('http://example.org/about', id), 'ok');
  assert.equal(seen.url, 'https://example.org/about'); assert.equal(seen.opts.httpsOnly, true);
  assert.equal(seen.opts.allowUrl('https://www.example.org/pt'), true);
  assert.equal(seen.opts.allowUrl('https://example.net/'), false);
  setProofFetcher(async () => null); assert.equal(await checkWebsite('https://example.org', id), 'website_unreachable');
  setProofFetcher(null);
});

let app: any; let pool: any; const users: string[] = []; const orgs: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles: string[] = []) {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'Proof test','real') RETURNING id`, [`wp-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  if (roles.length) await pool.query('UPDATE users SET roles = $2 WHERE id = $1', [id, roles]);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u.headers, payload });
const skip = !enabled && 'no local test database';
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  setProofFetcher(null); setPreviewFetcher(null);
  await pool.query('DELETE FROM organizations WHERE id = ANY($1)', [orgs]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('owners prove the website, staff see it, and changing the website clears it', { skip }, async () => {
  const [owner, editor, staff] = [await mkUser(), await mkUser(), await mkUser(['admin'])];
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind, verification) VALUES ($1,'Proof Org','community','unverified') RETURNING id`, [`wp-${randomBytes(4).toString('hex')}`])).rows[0].id; orgs.push(org);
  await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner'),($1,$3,'editor')`, [org, owner.id, editor.id]);
  const path = `/api/v1/orgs/${org}/website-proof`;
  assert.equal((await call('GET', path, editor)).statusCode, 404);
  assert.equal((await call('POST', path, owner, {})).json().error, 'website_missing');
  await pool.query(`UPDATE organizations SET website = 'https://example.org' WHERE id = $1`, [org]);

  setProofFetcher(async () => ({ status: 200, contentType: 'text/html', body: '<head></head>' }));
  let r = await call('POST', path, owner, {}); assert.equal(r.statusCode, 422); assert.equal(r.json().error, 'website_tag_missing');
  assert.equal((await call('GET', path, owner)).json().provedAt, null);
  setProofFetcher(async () => ({ status: 200, contentType: 'text/html', body: `<head>${proofTag(org)}</head>` }));
  assert.equal((await call('POST', path, editor, {})).statusCode, 404);
  assert.equal((await call('POST', path, owner, {})).statusCode, 200);
  assert.ok((await call('GET', path, owner)).json().provedAt);

  r = await call('GET', '/api/v1/admin/orgs', staff); assert.equal(r.statusCode, 200);
  const row = r.json().orgs.find((o: any) => o.id === org);
  assert.ok(row.website_proved_at); assert.equal(row.verification, 'unverified');
  await pool.query(`UPDATE organizations SET website = 'https://example.net' WHERE id = $1`, [org]);
  assert.equal((await call('GET', path, owner)).json().provedAt, null);
});

test('a calendar can be tried before it is submitted, and nothing is stored', { skip }, async () => {
  const [owner, editor] = [await mkUser(), await mkUser()];
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind, verification) VALUES ($1,'Preview Org','community','unverified') RETURNING id`, [`wp-${randomBytes(4).toString('hex')}`])).rows[0].id; orgs.push(org);
  await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner'),($1,$3,'editor')`, [org, owner.id, editor.id]);
  const slug = `preview-${randomBytes(4).toString('hex')}`;
  await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,'Lisboa','PT','Europe/Lisbon','pt-PT','EUR')`, [slug]);
  try {
    const path = `/api/v1/orgs/${org}/calendars/preview`; const body = { citySlug: slug, format: 'ics', feed: 'https://example.org/events.ics' };
    const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10).replace(/-/g, '');
    const event = (uid: string, title: string, n: number) => `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\nDTSTART:${day(n)}T180000Z\r\nDTEND:${day(n)}T200000Z\r\nEND:VEVENT\r\n`;
    setPreviewFetcher(async () => ({ status: 200, contentType: 'text/calendar', body: `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${event('b', 'Later meet-up', 9)}${event('a', 'Queer picnic', 3)}${event('c', 'Old party', -20)}END:VCALENDAR` }));
    assert.equal((await call('POST', path, editor, body)).statusCode, 403);
    assert.equal((await call('POST', path, owner, { ...body, feed: 'https://example.org/events.ics?token=1' })).statusCode, 400);
    let r = await call('POST', path, owner, body); assert.equal(r.statusCode, 200, r.body);
    assert.deepEqual(r.json().events.map((e: any) => e.title), ['Queer picnic', 'Later meet-up']); assert.equal(r.json().upcoming, 2);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM graph_sources WHERE owner_org_id = $1', [org])).rows[0].n, 0);
    setPreviewFetcher(async () => ({ status: 200, contentType: 'text/html', body: '<p>Not a calendar</p>' }));
    r = await call('POST', path, owner, body); assert.equal(r.statusCode, 422); assert.equal(r.json().error, 'calendar_unreadable');
  } finally { await pool.query('DELETE FROM cities WHERE slug = $1', [slug]); }
});
