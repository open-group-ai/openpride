import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedDayValid, dayItinerary, directionsUrl, nightOf, offlineExpiry, offlineViewUsable, OFFLINE_GRACE_MS } from '@openpride/shared';
import { icsForPlan } from '../src/lib/ics.ts';

const T = (s: string) => Date.parse(s);
const LX = 'Europe/Lisbon';

test('nightOf keeps late-night stops on the same night, with 05:00 local rollover', () => {
  assert.equal(nightOf(T('2026-12-12T22:00:00Z'), LX), '2026-12-12');
  assert.equal(nightOf(T('2026-12-13T01:30:00Z'), LX), '2026-12-12'); // 01:30 Lisbon
  assert.equal(nightOf(T('2026-12-13T05:00:00Z'), LX), '2026-12-13');
  // Bangkok is UTC+7: 20:00Z is 03:00 next day local, so the previous local night.
  assert.equal(nightOf(T('2026-12-12T20:00:00Z'), 'Asia/Bangkok'), '2026-12-12');
  // Unknown timezone falls back to UTC instead of throwing.
  assert.equal(nightOf(T('2026-12-12T03:00:00Z'), 'Not/AZone'), '2026-12-11');
});

test('nightOf is stable across the DST changes in Lisbon', () => {
  // Spring forward 2027-03-28 01:00Z (01:00 -> 02:00 local). 04:30 local (03:30Z) is still the 27th night.
  assert.equal(nightOf(T('2027-03-28T03:30:00Z'), LX), '2027-03-27');
  assert.equal(nightOf(T('2027-03-28T04:30:00Z'), LX), '2027-03-28'); // 05:30 local
  // Fall back 2026-10-25 01:00Z (02:00 -> 01:00 local). 04:30 local (04:30Z) still the 24th night.
  assert.equal(nightOf(T('2026-10-25T04:30:00Z'), LX), '2026-10-24');
  assert.equal(nightOf(T('2026-10-25T05:00:00Z'), LX), '2026-10-25');
});

test('dayItinerary orders stops and picks current, next and previous', () => {
  const items = [
    { id: 'late', starts_at: '2026-12-13T00:30:00Z', ends_at: null, timezone: LX, state: 'ok' },
    { id: 'dinner', starts_at: '2026-12-12T19:00:00Z', ends_at: '2026-12-12T21:00:00Z', timezone: LX, state: 'ok' },
    { id: 'gone', starts_at: '2026-12-12T21:30:00Z', ends_at: null, timezone: LX, state: 'cancelled' },
    { id: 'show', starts_at: '2026-12-12T22:00:00Z', ends_at: '2026-12-12T23:30:00Z', timezone: LX, state: 'changed' },
    { id: 'idea', starts_at: null, timezone: LX, state: 'ok' },
  ];
  const d = dayItinerary(items, T('2026-12-12T22:15:00Z'));
  assert.deepEqual(d.stops.map((s) => s.id), ['dinner', 'gone', 'show', 'late', 'idea']);
  assert.deepEqual(d.stops.map((s) => s.status), ['past', 'cancelled', 'now', 'next', 'untimed']);
  assert.equal(d.current?.id, 'show');
  assert.equal(d.next?.id, 'late');
  assert.equal(d.previous?.id, 'dinner');
  assert.equal(d.focusDay, '2026-12-12');
  assert.equal(d.stops.find((s) => s.id === 'late')!.day, '2026-12-12');
});

test('dayItinerary: everything elapsed or cancelled has no next stop; bad end times use the default length', () => {
  const d = dayItinerary([
    { id: 'a', starts_at: '2026-12-12T19:00:00Z', ends_at: '2026-12-12T18:00:00Z', timezone: LX, state: 'ok' },
    { id: 'b', starts_at: '2026-12-12T23:00:00Z', timezone: LX, state: 'unavailable' },
  ], T('2026-12-12T20:30:00Z'));
  assert.equal(d.current?.id, 'a'); // end before start -> start + 2 h
  assert.equal(d.next, null);
  const later = dayItinerary([{ id: 'a', starts_at: '2026-12-12T19:00:00Z', timezone: LX }], T('2026-12-13T09:00:00Z'));
  assert.equal(later.next, null); assert.equal(later.previous?.id, 'a'); assert.equal(later.focusDay, '2026-12-12');
  assert.deepEqual(dayItinerary([], 0), { stops: [], current: null, next: null, previous: null, focusDay: null });
});

test('offline view expiry is bounded and survives clock changes safely', () => {
  const checkedAt = T('2026-12-12T18:00:00Z');
  const d = dayItinerary([{ id: 'a', starts_at: '2026-12-12T22:00:00Z', ends_at: '2026-12-13T02:00:00Z', timezone: LX }], checkedAt);
  const exp = offlineExpiry(d.stops, checkedAt);
  assert.equal(exp, T('2026-12-13T02:00:00Z') + OFFLINE_GRACE_MS);
  assert.ok(offlineViewUsable({ checkedAt, expiresAt: exp }, checkedAt + 3600_000));
  assert.ok(!offlineViewUsable({ checkedAt, expiresAt: exp }, exp));
  assert.ok(!offlineViewUsable({ checkedAt, expiresAt: exp }, checkedAt - 3600_000), 'clock moved back');
  assert.ok(!offlineViewUsable({ checkedAt: NaN, expiresAt: exp }, checkedAt));
  // Far-future stops are capped at 48 h after the check.
  const far = dayItinerary([{ id: 'x', starts_at: '2027-06-01T20:00:00Z', timezone: LX }], checkedAt);
  assert.equal(offlineExpiry(far.stops, checkedAt), checkedAt + 48 * 3600_000);
});

test('directionsUrl is destination-only and uses public names unless precise', () => {
  assert.equal(directionsUrl({ venue: 'Lux Frágil', city: 'Lisboa', lat: 38.71, lng: -9.12 }), 'https://www.google.com/maps/dir/?api=1&destination=Lux%20Fr%C3%A1gil%2C%20Lisboa');
  assert.equal(directionsUrl({ venue: 'Place', lat: 38.7123, lng: -9.1234, precise: true }), 'https://www.google.com/maps/dir/?api=1&destination=38.7123,-9.1234');
  assert.equal(directionsUrl({ venue: ' ', city: null }), null);
});

test('plan ICS: stable UID, SEQUENCE from revision, cancelled status, no notes', () => {
  const ics = icsForPlan({ id: 'p1', title: 'Night out' }, [
    { id: 'i1', title: 'Show', starts_at: '2026-12-12T22:00:00Z', ends_at: null, location: 'Venue, Lisboa', note: null, url: 'https://openpride.run/events/show', sequence: 2, cancelled: true, updated_at: '2026-12-11T10:00:00Z' },
    { id: 'i2', title: 'Untimed', starts_at: null, ends_at: null },
  ]);
  assert.match(ics, /UID:plan-p1-i1@openpride\.run/);
  assert.match(ics, /SEQUENCE:2/);
  assert.match(ics, /STATUS:CANCELLED/);
  assert.match(ics, /LAST-MODIFIED:20261211T100000Z/);
  assert.match(ics, /DTEND:20261213T000000Z/);
  assert.ok(!ics.includes('Untimed'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 1);
});

test('saved day has independent elapsed and wall clock limits', () => {
  const day = { checked_at: '2026-12-13T10:00:00Z', expires_at: '2026-12-13T11:00:00Z', revision: 1, stops: [] };
  const now = Date.parse(day.checked_at);
  assert.ok(savedDayValid(day, 0, now));
  assert.ok(!savedDayValid(day, 3600000, now));
  assert.ok(!savedDayValid(day, -1, now));
  assert.ok(!savedDayValid(day, 200, now + 3600000));
  assert.ok(!savedDayValid({ ...day, expires_at: '2026-12-31T10:00:00Z' }, 0, now));
});
