import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWebsite, validateRow } from '../src/lib/sourceImport.ts';

const parse = (...events: object[]) => parseWebsite('<script type="application/ld+json">' +
  JSON.stringify({ '@graph': events.map(e => ({ '@type': 'Event', name: 'Fixture', startDate: '2099-10-01T20:00:00+01:00', ...e })) }) +
  '</script>', 'https://example.org/events', 'Lisboa', 'Europe/Lisbon', 'community');

test('website occurrences retain identity across reschedules, never infer free admission', () => {
  const [a,b] = parse({ '@id': 'a' }, { url: '/b', eventStatus: 'https://schema.org/EventCancelled' });
  assert.deepEqual(validateRow(a), []);
  assert.equal(a.startsAt, '2099-10-01T19:00:00.000Z');
  assert.equal(a.priceStatus, 'unknown');
  assert.equal(a.sourceRecordId, parse({ '@id': 'a', startDate: '2099-11-01T20:00Z' })[0].sourceRecordId);
  assert.equal(b.cancelled, true);
  assert.equal(b.url, 'https://example.org/b');
});
test('holds ambiguous, undated and out-of-city records and strips join links', () => {
  for (const rows of [parse({}, {}), parse({ startDate: '2099-01-01' }), parse({ endDate: '2099-02-31T20:00Z' }),
    parse({ location: { address: { addressLocality: 'Porto' } } }), parse({ url: 'https://zoom.us/j/123456789' })]) {
    assert.ok(validateRow(rows[0]).length);
    assert.doesNotMatch(JSON.stringify(rows), /zoom\.us/);
  }
});
