import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seasonDrafts, seasonRange } from '../src/lib/season.ts';

test('march dates follow only named organizer statements on the original site', () => {
  const melbourne = seasonDrafts.find(row => row.zone === 'Australia/Melbourne')!;
  const sydney = seasonDrafts.find(row => row.zone === 'Australia/Sydney')!;
  const march = '<b>Midsumma Pride March</b> (Sunday, 31 January 2027 at Ian Johnson Oval)';
  const parade = 'Sydney Gay and Lesbian Mardi Gras Parade returns to Oxford St on Saturday 6 March 2027.';
  assert.equal(seasonRange(melbourne.source, march)?.starts_at, melbourne.first);
  assert.equal(seasonRange(sydney.source, 'Sunday 31 January 2027 ' + parade)?.starts_at, sydney.first);
  assert.equal(seasonRange(sydney.source, parade.replace('6 March', '13 March'))?.starts_at, '2027-03-13');
  assert.equal(seasonRange(melbourne.source, march.replace('January', 'February')), null);
  assert.equal(seasonRange(melbourne.source, parade), null);
  assert.equal(seasonRange(sydney.source, march), null);
});
