import test from 'node:test';
import assert from 'node:assert/strict';
import { primarySection } from '../src/lib/navigation.ts';

test('deep links highlight only their own primary destination', () => {
  for (const path of ['/me/plans/42', '/me/calendar', '/plan-invites/token']) assert.equal(primarySection(path), 'plan');
  for (const path of ['/news/story', '/community', '/events/show', '/discover']) assert.equal(primarySection(path), 'discover');
  assert.equal(primarySection('/concierge'), 'concierge');
  assert.equal(primarySection('/me/saved'), 'personal');
  assert.equal(primarySection('/me/inbox'), 'inbox');
  assert.equal(primarySection('/me/profile'), 'personal');
  assert.equal(primarySection('/'), null);
});
