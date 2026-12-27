import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// Attendees hear about a new place, accessibility or alcohol policy; the owner's invite revoke keeps people; the export is complete.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let app: any; let pool: any;
const users: string[] = [];
async function mkUser() {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Change test','real','{member}', now()) RETURNING id`,
    [`change-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [createHash('sha256').update(raw).digest('hex'), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u.headers, payload });

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM plans WHERE owner_id = ANY($1)', [users]);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  await app.close();
});

test('a changed place, accessibility or alcohol policy reaches attendees as one notice', { skip }, async () => {
  const owner = await mkUser(); const guest = await mkUser();
  const starts = new Date(Date.now() + 5 * 86400_000).toISOString();
  const input = { title: 'Change test evening', summary: 'An evening to test changes', description: 'An evening to test changes in full.', category: 'community', startsAt: starts, timezone: 'Europe/Lisbon',
    venueName: 'First hall', city: 'Lisboa', country: 'PT', visibility: 'public', accessibility: ['captions'], ageSuitability: 'all', isFree: true, currency: 'EUR',
    alcoholFree: false, familyFriendly: false, languages: ['pt'], outdoor: false };
  const id = (await pool.query(`INSERT INTO events(slug, created_by, title, summary, description, category, starts_at, timezone, venue_name, city, country, status, visibility, accessibility, age_suitability, is_free, currency, alcohol_free, languages, source_kind, last_verified_at)
    VALUES ($1,$2,$3,$4,$5,'community',$6,'Europe/Lisbon','First hall','Lisboa','PT','published','public','{captions}','all',true,'EUR',false,'{pt}','organizer', now()) RETURNING id`,
    [`change-${randomBytes(5).toString('hex')}`, owner.id, input.title, input.summary, input.description, starts])).rows[0].id;
  await pool.query(`INSERT INTO rsvps(event_id, user_id, status) VALUES ($1,$2,'going')`, [id, guest.id]);
  const notices = async () => (await pool.query(`SELECT payload, read_at FROM notifications WHERE user_id = $1 AND kind = 'event.details_changed' ORDER BY created_at`, [guest.id])).rows;
  const put = async (patch: object) => { const r = await call('PUT', `/api/v1/organize/events/${id}`, owner, { ...input, ...patch }); assert.equal(r.statusCode, 200, r.body); };

  await put({ summary: 'Only the words changed here' });
  assert.equal((await notices()).length, 0, 'wording is not a notice');
  await put({ venueName: 'Second hall' });
  assert.deepEqual((await notices()).map((n: any) => n.payload.fields), [['venue']]);
  await put({ venueName: 'Second hall', alcoholFree: true, title: 'Change test night' });
  let n = await notices();
  assert.equal(n.length, 1, 'an unread notice is extended'); assert.deepEqual([...n[0].payload.fields].sort(), ['alcohol_free', 'venue']); assert.equal(n[0].payload.title, 'Change test night');

  await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1', [guest.id]);
  const fact = (value: string) => call('PUT', `/api/v1/organize/events/${id}/practical`, owner, { facts: [{ field: 'step_free', value, note: '' }] });
  const first = await fact('no'); assert.equal(first.statusCode, 200, first.body);
  n = await notices(); assert.equal(n.length, 2); assert.deepEqual(n[1].payload.fields, ['accessibility']);
  await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1', [guest.id]);
  await fact('no');
  assert.equal((await notices()).length, 2, 'confirming the same answer is not a change');
});

test('revoking an invite link keeps people unless the owner removes them', { skip }, async () => {
  const owner = await mkUser(); const guest = await mkUser();
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Change test plan') RETURNING id`, [owner.id])).rows[0].id;
  const inv = (await call('POST', `/api/v1/plans/${plan}/invites`, owner, { expiresInHours: 24, maxUses: 5 })).json();
  assert.equal((await call('POST', `/api/v1/plan-invites/${inv.token}/join`, guest)).statusCode, 200);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, owner)).json().invites[0].joined, 1);
  assert.equal((await call('DELETE', `/api/v1/plans/${plan}/invites/${inv.id}`, owner)).json().removed, 0);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, guest)).statusCode, 200);
  assert.equal((await call('GET', `/api/v1/plans/${plan}/invites`, owner)).json().invites[0].state, 'revoked');
  assert.equal((await call('DELETE', `/api/v1/plans/${plan}/invites/${inv.id}?removeMembers=true`, owner)).json().removed, 1);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, guest)).statusCode, 404);
  await call('DELETE', `/api/v1/me/plans/${plan}`, guest);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, owner)).statusCode, 200, 'only the owner deletes');
  await call('DELETE', `/api/v1/me/plans/${plan}`, owner);
  assert.equal((await call('GET', `/api/v1/plans/${plan}`, owner)).statusCode, 404);
});

test('the export holds the private inbox, saved links and sign-in methods', { skip }, async () => {
  const u = await mkUser();
  await pool.query(`INSERT INTO private_inbox(user_id, request_id, digest, kind, source_url, facts) VALUES ($1, gen_random_uuid(), 'd', 'link', 'https://example.org/x', '{"title":"Kept"}')`, [u.id]);
  await pool.query(`INSERT INTO linked_identities(user_id, provider, subject_hash) VALUES ($1,'apple',$2)`, [u.id, randomBytes(8).toString('hex')]);
  await pool.query(`INSERT INTO passkeys(user_id, credential_id, public_key, counter) VALUES ($1,$2,'\\x00',0)`, [u.id, randomBytes(8).toString('hex')]);
  const r = await call('GET', '/api/v1/me/export', u);
  assert.equal(r.statusCode, 200, r.body);
  const d = r.json();
  assert.equal(d.private_inbox[0].facts.title, 'Kept'); assert.equal(d.linked_identities[0].provider, 'apple'); assert.equal(d.passkeys.length, 1);
  assert.ok(!/subject_hash|public_key|token_hash/.test(r.body));
});
