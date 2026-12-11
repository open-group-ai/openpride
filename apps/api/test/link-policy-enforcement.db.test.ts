import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import https from 'node:https';
import http from 'node:http';
// OP-EVO-2026-12-10-01 §2: shared link policy v2 enforced before storage, model processing or handoff. Refusals make no
// outbound request, produce no draft and are explained (meeting_link / url_not_public).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any; const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
let outbound = 0;
const realHttps = https.request; const realHttp = http.request;
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'Link policy','real','{member,organizer}') RETURNING id`, [`lp-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  (https as any).request = (...a: any[]) => { outbound++; return (realHttps as any)(...a); };
  (http as any).request = (...a: any[]) => { outbound++; return (realHttp as any)(...a); };
});
after(async () => {
  (https as any).request = realHttps; (http as any).request = realHttp;
  if (!enabled) return;
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  await app?.close();
});

const REFUSED: [string, string][] = [
  ['https://127.0.0.1/events/x', 'url_not_public'], ['https://169.254.169.254/latest/meta-data', 'url_not_public'],
  ['https://printer.local/agenda', 'url_not_public'], ['https://dev.openpride.run/events/book-club', 'url_not_public'],
  ['http://lisboa-pride-example.pt/events/x', 'url_not_public'], ['https://bit.ly/synthetic', 'url_not_public'],
  ['https://zoom.us/j/00000000000', 'meeting_link'], ['https://lisboa-pride-example.pt/e?token=synthetic', 'meeting_link'],
];

test('extraction refuses before any outbound request or model call, and returns no draft', { skip }, async () => {
  const u = await mkUser();
  for (const [url, code] of REFUSED) {
    outbound = 0;
    const r = await app.inject({ method: 'POST', url: '/api/v1/organize/extract', headers: u.headers, payload: { url } });
    assert.ok(r.statusCode === 400 || r.statusCode === 422, `${url} → ${r.statusCode}`);
    assert.equal(r.json().error, code, url);
    assert.equal(r.json().draft, undefined, `draft for ${url}`);
    assert.equal(outbound, 0, `outbound request for ${url}`);
  }
});

test('organization website and event links are refused before storage, with an explained 422', { skip }, async () => {
  const u = await mkUser();
  const org = await app.inject({ method: 'POST', url: '/api/v1/orgs', headers: u.headers, payload: { name: `LP org ${randomBytes(2).toString('hex')}`, kind: 'collective', website: 'https://svc.internal/' } });
  assert.equal(org.statusCode, 422); assert.equal(org.json().error, 'url_not_public'); assert.equal(org.json().field, 'website');
  const ev = await app.inject({ method: 'POST', url: '/api/v1/organize/events', headers: u.headers, payload: {
    title: 'Link policy event', startsAt: '2027-01-10T18:00:00Z', timezone: 'Europe/Lisbon', city: 'Lisboa', country: 'PT', categories: ['social'], ticketUrl: 'https://meet.google.com/aaa-bbbb-ccc' } });
  assert.equal(ev.statusCode, 422); assert.equal(ev.json().error, 'meeting_link'); assert.equal(ev.json().field, 'ticketUrl');
  const n = (await pool.query(`SELECT count(*)::int AS n FROM organizations WHERE website = 'https://svc.internal/'`)).rows[0].n;
  assert.equal(n, 0);
});
