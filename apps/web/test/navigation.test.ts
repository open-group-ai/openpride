import test from 'node:test';
import assert from 'node:assert/strict';
import { authHref, primarySection } from '../src/lib/navigation.ts';

test('deep links highlight only their own primary destination', () => {
  for (const path of ['/me/plans/42', '/me/calendar', '/plan-invites/token']) assert.equal(primarySection(path), 'plan');
  for (const path of ['/news/story', '/community', '/events/show', '/discover']) assert.equal(primarySection(path), 'discover');
  assert.equal(primarySection('/concierge'), 'concierge');
  assert.equal(primarySection('/me/saved'), 'personal');
  assert.equal(primarySection('/me/inbox'), 'inbox');
  assert.equal(primarySection('/me/profile'), 'personal');
  assert.equal(primarySection('/'), null);
});

test('header sign-in returns to the page being read', () => {
  const at = (pathname: string, search = '', hash = '') => authHref('/signin', { pathname, search, hash });
  assert.equal(at('/places'), '/signin?next=%2Fplaces');
  assert.equal(at('/discover', '?city=Porto', '#results'), '/signin?next=%2Fdiscover%3Fcity%3DPorto%23results');
  assert.equal(at('/'), '/signin');
  assert.equal(at('/signup', '?next=%2Fplaces'), '/signin?next=%2Fplaces');
  assert.equal(at('/signin'), '/signin');
  for (const path of ['/auth/reset', '/auth/magic', '/auth/verify', '/unsubscribe']) assert.equal(at(path, '?token=abc'), '/signin');
});
