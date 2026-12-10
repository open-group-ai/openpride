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
