import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

test('public registration always starts with member permissions', {
  skip: !/openpride_(local|test)/.test(process.env.DATABASE_URL ?? ''),
}, async () => {
  const email = randomUUID() + '@example.org';
  process.env.ADMIN_EMAILS = email;
  const app = await (await import('../src/server.ts')).buildServer();
  try {
    const result = await app.inject({
      method: 'POST', url: '/api/v1/auth/signup',
      payload: { email, password: randomUUID(), displayName: 'Member', acceptTerms: true },
    });
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.json().user.roles, ['member']);
    assert.equal(result.json().user.email_verified_at, null);
  } finally {
    await app.close();
  }
});
