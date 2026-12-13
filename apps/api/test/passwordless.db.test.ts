import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

test('signup requires an unused email-bound link and consent before account creation', {
  skip: !/openpride_(local|test)/.test(process.env.DATABASE_URL ?? ''),
}, async () => {
  process.env.SMTP_URL = 'smtp://127.0.0.1:1'; // outbox only, no worker
  const { pool } = await import('../src/db.ts');
  const app = await (await import('../src/server.ts')).buildServer();
  const email = randomUUID() + '@example.org';
  const post = (path: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: '/api/v1/auth/' + path, payload });
  const mail = async () => (await pool.query("SELECT payload FROM outbox WHERE topic='mail.send' AND payload->>'to'=$1", [email])).rows;
  try {
    assert.equal((await post('email-signup', { email })).statusCode, 200);
    const token = (await mail())[0].payload.text.split('#join=')[1].split(/\s/)[0];
    const data = { email, token, displayName: 'Member', acceptTerms: true };
    assert.equal((await post('magic-link/verify', { token })).statusCode, 400);
    assert.equal((await post('signup', { ...data, acceptTerms: false })).statusCode, 400);
    assert.equal((await post('signup', { ...data, email: 'other@example.org' })).statusCode, 400);
    assert.equal((await pool.query('SELECT id FROM users WHERE email=$1', [email])).rowCount, 0);
    assert.equal((await post('signup', { ...data, password: 'incompatible' })).statusCode, 400);
    const results = await Promise.all([post('signup', data), post('signup', data)]);
    assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 400]);
    const user = results.find(r => r.statusCode === 200)!.json().user;
    assert.ok(user.email_verified_at);
    assert.deepEqual(user.roles, ['member']);
    assert.equal((await pool.query('SELECT password_hash FROM users WHERE id=$1', [user.id])).rows[0].password_hash, null);
    assert.equal((await pool.query("SELECT 1 FROM consents WHERE user_id=$1 AND granted AND kind='terms_and_privacy'", [user.id])).rowCount, 1);
    assert.equal((await post('email-signup', { email })).statusCode, 200);
    assert.equal((await mail()).length, 1);
    assert.equal((await post('magic-link', { email })).statusCode, 200);
    const magic = (await mail()).find(r => r.payload.text.includes('/auth/magic#')).payload.text.split('#token=')[1].split(/\s/)[0];
    assert.equal((await post('magic-link/verify', { token: magic })).json().user.id, user.id);
    const another = randomUUID() + '@example.org';
    assert.equal((await post('email-signup', { email: another })).statusCode, 200);
    const expired = (await pool.query("SELECT payload FROM outbox WHERE topic='mail.send' AND payload->>'to'=$1", [another])).rows[0].payload.text.split('#join=')[1].split(/\s/)[0];
    await pool.query('UPDATE login_tokens SET expires_at = now() WHERE email=$1', [another]);
    assert.equal((await post('signup', { ...data, email: another, token: expired })).statusCode, 400);
    assert.equal((await pool.query('SELECT id FROM users WHERE email=$1', [another])).rowCount, 0);
  } finally {
    await app.close();
  }
});
