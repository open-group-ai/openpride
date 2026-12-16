import test from 'node:test';
import assert from 'node:assert/strict';
import { changedFields, focusedItem, inboxAlertLink } from '../src/lib/inbox-alert.ts';

test('only private card changes navigate to a valid inbox fragment', () => {
  const itemId = crypto.randomUUID();
  const kind = 'inbox.changed';
  const link = inboxAlertLink({kind,payload:{itemId}});
  assert.equal(link,'/me/inbox#item-'+itemId);
  assert.equal(focusedItem(new URL(link!,'https://example.org').hash),itemId);
  assert.equal(inboxAlertLink({kind:'plan.invited',payload:{itemId}}),null);
  for (const bad of [itemId+'?x', '../', '', '#season']) {
    assert.equal(inboxAlertLink({kind,payload:{itemId:bad}}),null);
    assert.equal(focusedItem('#item-'+bad),null);
  }
  assert.equal(focusedItem('#pride='+itemId),null);
});

test('labels group related changes and omit unrecognized fields', () => {
  assert.deepEqual(changedFields(['starts_at','ends_at','currency','is_free','price','secret','cancelled']),
    ['inbox.time','inbox.price','inbox.status']);
  assert.deepEqual(changedFields(null),[]);
});
