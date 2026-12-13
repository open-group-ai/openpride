import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

/* §3.4: organizers review likely duplicates before creating a draft; other people's drafts are never revealed. */
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
let pool: any; let app: any; const users: string[] = [];
const tag = randomBytes(3).toString('hex');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type) VALUES ($1,'Dupes test','real') RETURNING id`, [`od-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const start = new Date(Date.now() + 10 * 86400_000);
const at = (h: number) => new Date(start.getTime() + h * 3600_000).toISOString();
const mkEvent = async (by: string, title: string, o: { h?: number; status?: string; visibility?: string; source?: string } = {}) =>
  (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, timezone, venue_name, city, country, status, visibility, source_url)
    VALUES ($1,$2,$3,'community',$4,'Europe/Lisbon','Venue','Lisboa','PT',$5,$6,$7) RETURNING id`,
    [`od-${randomBytes(3).toString('hex')}-${tag}`, by, title, at(o.h ?? 0), o.status ?? 'published', o.visibility ?? 'public', o.source ?? null])).rows[0].id;
const check = (u: any, body: object) => app.inject({ method: 'POST', url: '/api/v1/organize/duplicates', headers: u.headers, payload: body });

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query(`DELETE FROM events WHERE slug LIKE $1`, [`od-%-${tag}`]);
  await pool.query('DELETE FROM idempotency_keys WHERE user_id = ANY($1::uuid[])', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  await app?.close();
});

test('duplicate candidates: folded title or same link near the start; foreign drafts and far dates excluded', { skip }, async () => {
  const me = await mkUser(); const other = await mkUser();
  const pub = await mkEvent(other.id, `Noite de Poesia Queer ${tag}`, { h: 2 });
  const byLink = await mkEvent(other.id, `Totally different name ${tag}`, { h: -20, source: `https://example.org/ev/${tag}` });
  const myDraft = await mkEvent(me.id, `Noite de poesia queer ${tag}`, { status: 'draft' });
  await mkEvent(other.id, `Noite de Poesia Queer ${tag}`, { status: 'draft' }); // someone else's draft: never revealed
  await mkEvent(other.id, `Noite de Poesia Queer ${tag}`, { h: 24 * 5 }); // too far away
  await mkEvent(other.id, `Noite de Poesia Queer ${tag}`, { visibility: 'unlisted' }); // not public

  assert.equal((await app.inject({ method: 'POST', url: '/api/v1/organize/duplicates', payload: { title: 'x', startsAt: at(0) } })).statusCode, 401);
  assert.equal((await check(me, { title: 'Poesia', startsAt: at(0), q: 'free text' })).statusCode, 400);
  const r = await check(me, { title: `NOITE DE POÉSIA QUEER ${tag}`, startsAt: at(0), sourceUrl: `https://example.org/ev/${tag}/` });
  assert.equal(r.statusCode, 200);
  const c = r.json().candidates;
  assert.deepEqual(new Set(c.map((x: any) => x.id)), new Set([pub, byLink, myDraft]));
  assert.equal(c[0].id, byLink); // a shared link ranks first
  assert.equal(c[0].sameLink, true);
  assert.equal(c.find((x: any) => x.id === myDraft).mine, true);
  assert.equal(c.find((x: any) => x.id === pub).mine, false);
  // Excluding the event being edited.
  const ex = (await check(me, { title: `Noite de Poesia Queer ${tag}`, startsAt: at(0), excludeId: myDraft })).json().candidates;
  assert.ok(!ex.some((x: any) => x.id === myDraft));
});

const publication = (user: any, id: string, payload?: object) => app.inject({
  method: 'POST', url: `/api/v1/organize/events/${id}/${payload ? 'publish' : 'publication-review'}`,
  headers: user.headers, ...(payload ? { payload } : {}),
});
const verified = async () => {
  const u = await mkUser();
  await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [u.id]);
  return u;
};

test('publication requires a reviewed draft, rights and the authorized editor, with one receipt across retries', { skip }, async () => {
  const me = await mkUser(), other = await verified();
  const id = await mkEvent(me.id, 'Organizer review ' + tag, { status: 'draft', source: 'https://example.org/listing' });
  await pool.query("UPDATE events SET address_private='Never disclose', lat=38.7, lng=-9.2 WHERE id=$1", [id]);
  assert.equal((await publication(me, id)).statusCode, 403);
  await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [me.id]);
  assert.equal((await publication(other, id)).statusCode, 404);
  const r = await publication(me, id);
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.ok(!r.body.includes('Never disclose') && !('lat' in r.json().event));
  const review = r.json().review;
  assert.equal((await publication(me, id, {})).statusCode, 400);
  assert.equal((await publication(me, id, { review, rightsConfirmed: false })).statusCode, 400);
  const decision = { review, rightsConfirmed: true };
  assert.equal((await publication(other, id, decision)).statusCode, 404);
  const results = await Promise.all([publication(me, id, decision), publication(me, id, decision)]);
  assert.deepEqual(results.map(r => r.statusCode), [200, 200]);
  assert.equal(results.filter(r => r.json().replayed).length, 1);
  assert.ok(results.every(r => r.json().status === 'published'));
  const audit = (await pool.query("SELECT meta FROM audit_events WHERE target_id=$1 AND action='event.published'", [id])).rows;
  assert.equal(audit.length, 1);
  assert.equal(audit[0].meta.rightsConfirmed, true);
  assert.deepEqual(Object.keys(audit[0].meta).sort(), ['digest', 'duplicateCandidates', 'reviewedRevision', 'rightsConfirmed']);
  assert.match(audit[0].meta.digest, /^[a-f0-9]{64}$/);
  await pool.query("UPDATE events SET status='cancelled' WHERE id=$1", [id]);
  assert.equal((await publication(me, id, decision)).statusCode, 409);
});

test('a stale source, a changed option, a new duplicate or expiry requires a fresh review', { skip }, async () => {
  const me = await verified();
  const title = 'Specific draft ' + tag;
  const id = await mkEvent(me.id, title, { status: 'draft' });
  const review = async () => {
    const p = await publication(me, id);
    assert.equal(p.statusCode, 200, p.body);
    return { review: p.json().review, rightsConfirmed: true };
  };
  let body = await review();
  await pool.query("UPDATE events SET source_url='https://example.org/new' WHERE id=$1", [id]);
  assert.equal((await publication(me, id, body)).json().error, 'draft_changed');
  body = await review();
  await pool.query("INSERT INTO event_attendance_options(event_id, mode, source) VALUES ($1,'online','organizer')", [id]);
  assert.equal((await publication(me, id, body)).json().error, 'draft_changed');
  body = await review();
  await mkEvent(me.id, title);
  assert.equal((await publication(me, id, body)).json().error, 'draft_changed');
  body = await review();
  await pool.query("UPDATE idempotency_keys SET response=jsonb_set(response,'{expiresAt}',to_jsonb(now()-interval '1 day')) WHERE user_id=$1", [me.id]);
  assert.equal((await publication(me, id, body)).json().error, 'draft_changed');
  body = await review();
  await pool.query('UPDATE events SET created_by=$1 WHERE id=$2', [(await verified()).id, id]);
  assert.equal((await publication(me, id, body)).statusCode, 404);
  assert.equal((await pool.query('SELECT status FROM events WHERE id=$1', [id])).rows[0].status, 'draft');
});

test('revoked organization editors lose review and duplicate access, and old private links cannot be published', { skip }, async () => {
  const me = await verified();
  const title = 'Team listing ' + tag;
  const id = await mkEvent(me.id, title, { status: 'draft' });
  const org = (await pool.query("INSERT INTO organizations(slug, name, kind, created_by) VALUES ($1,'Test team','community',$2) RETURNING id", ['od-team-' + tag, me.id])).rows[0].id;
  try {
    await pool.query('UPDATE events SET org_id=$1 WHERE id=$2', [org, id]);
    await pool.query("INSERT INTO org_members(org_id,user_id,role) VALUES ($1,$2,'editor')", [org, me.id]);
    const review = await publication(me, id);
    assert.equal(review.json().event.org_name, 'Test team');
    await pool.query('DELETE FROM org_members WHERE org_id=$1 AND user_id=$2', [org, me.id]);
    assert.equal((await publication(me, id, { review: review.json().review, rightsConfirmed: true })).statusCode, 404);
    assert.deepEqual((await check(me, { title, startsAt: at(0) })).json().candidates, []);
    await pool.query("UPDATE events SET org_id=NULL,source_url='https://localhost/event' WHERE id=$1", [id]);
    assert.equal((await publication(me, id)).statusCode, 422);
  } finally { await pool.query('DELETE FROM organizations WHERE id=$1', [org]); }
});
