import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtCardTime, noteParts } from '../src/lib/format.ts';

const range = (a: string, b: string) => `${a} to ${b}`;
const at = (starts_at: string | null, ends_at: string | null = null, timezone: string | null = null) => fmtCardTime({ starts_at, ends_at, timezone }, 'en-GB', range);

test('saved cards show a readable local time with its zone, never a raw timestamp', () => {
  assert.equal(at('2027-01-10T18:00:00.000Z', '2027-01-10T20:00:00.000Z', 'Europe/Berlin'), '10 Jan 2027, 19:00 to 21:00 (Europe/Berlin)');
  assert.equal(at('2027-06-12T22:00:00+01:00', '2027-06-13T02:00:00+01:00', 'Europe/Lisbon'), '12 Jun 2027, 22:00 to 13 Jun 2027, 02:00 (Europe/Lisbon)');
  // A clock time read from a poster is shown as written.
  assert.equal(at('2027-06-12T15:00', null, 'Europe/Madrid'), '12 Jun 2027, 15:00 (Europe/Madrid)');
  assert.equal(at('2027-06-12', '2027-06-13'), '12 Jun 2027 to 13 Jun 2027');
  assert.equal(at('2027-06-12', '2027-06-12'), '12 Jun 2027');
  assert.equal(at(null), null);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  assert.ok(at('2027-01-10T18:00:00.000Z', null, 'UTC')!.endsWith(`(${zone})`), 'UTC only gives the instant, so the reader zone is used');
});

test('a note stop separates its title from its details and does not repeat the venue', () => {
  assert.deepEqual(noteParts('Poetry\nCentro, Rua 40\nhttps://example.org/a', 'Centro, Rua 40'), { title: 'Poetry', details: 'https://example.org/a' });
  assert.deepEqual(noteParts('Poetry\nLux\nLisboa\nDoor at 9', 'Lux, Lisboa'), { title: 'Poetry', details: 'Door at 9' });
  assert.deepEqual(noteParts('Meet at the café'), { title: 'Meet at the café', details: '' });
});
