import { test } from 'node:test';
import assert from 'node:assert/strict';
import feed from '../src/lib/lisbonMetro.json' with { type: 'json' };
import { metroStatus, nearbyMetro } from '../src/lib/lisbonMetro.ts';

const now = new Date('2026-12-13T11:00:00Z');
const listing = { status: 'published', visibility: 'public', country: 'PT', city: 'Lisboa', venue_name: 'Public hall',
  lat: 38.71, lng: -9.14, address_private: null, stale_unlisted: false, starts_at: '2026-12-20T10:30:00Z' };

test('licensed station snapshot has public operator links, four lines and an explicit expiry', () => {
  assert.equal(new Set(feed.stations.flatMap(s => s.lines)).size, 4);
  assert.equal(metroStatus(now).stations, 50);
  for (const station of feed.stations) assert.equal(new URL(station.url).origin, 'https://www.metrolisboa.pt');
  const result = nearbyMetro(listing, true, now)!;
  assert.ok(result.station);
  assert.equal(result.validUntil, '2026-12-31');
  assert.deepEqual(Object.keys(result).sort(), ['lines', 'station', 'url', 'validUntil']);
  assert.equal(metroStatus(new Date('2027-01-01T00:00:00Z')).active, false);
});

test('suppress suggestions when a source is withdrawn, private, expired or outside coverage', () => {
  assert.equal(nearbyMetro(listing, false, now), null);
  for (const change of [{ status: 'cancelled' }, { stale_unlisted: true }, { visibility: 'private' }, { address_private: 'hidden' },
    { lat: null }, { lat: 39.3 }, { city: 'Porto' }, { starts_at: '2027-01-01T00:00:00Z' }, { starts_at: '2026-12-10T09:00Z' }]) {
    assert.equal(nearbyMetro({ ...listing, ...change }, true, now), null);
  }
});
