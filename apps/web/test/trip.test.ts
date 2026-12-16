import test from 'node:test';
import assert from 'node:assert/strict';
import { travelLeg } from '../src/lib/trip.ts';

test('overnight travel in the selected time zone keeps both instants', () => {
  assert.deepEqual(travelLeg(' Turin ', ' Milan', '2027-06-18T23:45','2027-06-19T01:00','Europe/Rome'), {
    kind:'note', note:'Turin → Milan', startsAt:'2027-06-18T23:45:00+02:00', endsAt:'2027-06-19T01:00:00+02:00',
  });
});

test('rejects missing endpoints, reversed legs, and nonexistent local departure times', () => {
  for (const [from,start,end] of [[' ','01:00','05:00'],['A','05:00','04:00'],['A','02:30','05:00']]) {
    assert.equal(travelLeg(from,'B','2027-03-28T'+start,'2027-03-28T'+end,'Europe/Rome'), null);
  }
});
