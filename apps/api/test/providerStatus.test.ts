import { test } from 'node:test';
import assert from 'node:assert/strict';

test('admin status separates member and organizer credentials and exposes only switches', async () => {
  process.env.PUBLIC_URL = 'https://local.example';
  process.env.COOKIE_SECURE = 'true';
  process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = '';
  process.env.GOOGLE_INBOX_CLIENT_ID = 'test-client';
  process.env.GOOGLE_INBOX_CLIENT_SECRET = 'private-value';
  process.env.GOOGLE_INBOX_VERIFIED = 'false';
  const { providerStatus } = await import('../src/routes/providerStatus.ts');
  assert.equal(providerStatus().outputs['Google Calendar'], false);
  process.env.GOOGLE_INBOX_VERIFIED = 'true';
  const status = providerStatus();
  assert.equal(status.outputs['Google Calendar'], true);
  assert.equal(status.sources['Google Calendar'], false);
  for (const group of Object.values(status)) {
    for (const value of Object.values(group)) assert.equal(typeof value, 'boolean');
  }
  assert.doesNotMatch(JSON.stringify(status), /private-value|test-client/);
});
