import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isWebPage, WEB_ROUTES } from '@openpride/shared/src/i18n/core.ts';

test('the server knows every page the router has', () => {
  const src = readFileSync(new URL('../src/router.tsx', import.meta.url), 'utf8');
  const router = [...src.matchAll(/path: '([^']*)'/g)].map((m) => m[1].replace(/^\//, '')).filter((p) => p !== '*');
  assert.deepEqual([...new Set(router)].sort(), [...WEB_ROUTES].sort());
});

test('unknown pages are not pages', () => {
  for (const p of ['/', '/discover', '/discover/', '/events/some-show', '/me/plans/42', '/organize/orgs/1/review']) assert.ok(isWebPage(p), p);
  for (const p of ['/nope', '/events', '/events/a/b', '/wp-admin/setup']) assert.ok(!isWebPage(p), p);
});
