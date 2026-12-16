import test from 'node:test';
import assert from 'node:assert/strict';
import { canAttend, itinerary, travelLeg } from '../src/ai/outing.ts';

const stop = (id: string, minute: number) => ({
  id, starts_at: new Date(minute * 60000), ends_at: new Date((minute + 10) * 60000),
  is_free: false, currency: 'EUR', cost_max: 5.50, status: 'published', visibility: 'public', is_demo: false,
});
test('sorts, deduplicates, reserves a buffer and limits total cost', () => {
  const a = stop('a', 1);
  assert.deepEqual(itinerary([stop('c', 81), stop('b', 41), a, a, stop('early', 40)], 11, 0).map(s => s.id), ['a','b']);
});
test('skips unavailable and unpriced stops under a cap and stops at an unknown end', () => {
  const a = stop('a', 1);
  assert.deepEqual(itinerary([{ ...a, is_demo: true }, { ...a, visibility: 'private' }, { ...a, status: 'cancelled' },
    { ...a, currency: 'USD' }, { ...a, cost_max: null }, stop('past', -1), { ...stop('b', 50), ends_at: null }, stop('c', 200)],
    20, 0).map(s => s.id), ['b']);
});

test('travel legs use only adjacent public areas and omit private, virtual or ambiguous endpoints', () => {
  const start = { lat: 38.7212, lng: -9.143, directionsAvailable: true };
  const end = { ...start, lat: 39.7212 };
  const leg = travelLeg(start, end)!;
  assert.equal(leg.straightLineKm, 111);
  const url = new URL(leg.directionsUrl);
  assert.equal(url.searchParams.get('origin'), '38.72,-9.14');
  assert.equal(url.searchParams.get('destination'), '39.72,-9.14');
  assert.equal(travelLeg(undefined, end), null);
  assert.equal(travelLeg(start, { ...start, lat: 38.721 }), null);
  assert.equal(travelLeg(start, { ...end, directionsAvailable: false }), null);
  assert.equal(travelLeg({ ...start, directionsAvailable: false }, end), null);
  assert.equal(travelLeg(start, { ...end, lat: NaN }), null);
});

test('an expired mode cannot switch silently to another or disappear on confirmation', () => {
  const modes = [{ mode: 'online', status: 'scheduled' },
    { mode: 'in_person', status: 'scheduled', cutoff_at: new Date(1000).toISOString() }];
  assert.equal(canAttend(modes, 'in_person', 999), true);
  assert.equal(canAttend(modes, 'in_person', 1000), false);
  assert.equal(canAttend(modes, undefined, 1000), true);
  assert.equal(canAttend([], 'in_person', 1000), false);
});

test('a stopped search never starts inference or planning', async () => {
  const { runConcierge } = await import('../src/ai/agents.ts');
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runConcierge('Plan my weekend', { locale: 'en', signal: controller.signal }), { name: 'AbortError' });
});
