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

test('UK dates come from the matching organizer heading, excluding scripts and unrelated dates', () => {
  const examples = [
    ['Birmingham', 'BIRMINGHAM PRIDE Friday 28th, Saturday 29th &amp; Sunday 30th MAY 2027'],
    ['London', 'RETURNING <strong>3RD JULY 2027</strong>'],
    ['Bristol', '2027: 26 June - 11 July Pride Day: Sat 10 July'],
    ['Leeds', 'SAVE THE DATE • SAT 17TH &amp; SUN 18TH JULY 2027'],
  ] as const;
  for (const [city, heading] of examples) {
    const row = seasonDrafts.find(entry => entry.title.includes(city))!;
    const range = seasonRange(row.source, heading);
    assert.equal(range?.city, city);
    assert.equal(range?.starts_at, row.first);
    assert.equal(range?.ends_at, row.first === row.last ? null : row.last);
    assert.equal(seasonRange(row.source, '<script>'+heading+'</script>'), null);
    assert.equal(seasonRange(row.source, heading.replace('2027', '2026')), null);
  }
  const london = 'https://prideinlondon.org/';
  assert.equal(seasonRange(london, 'Returning 10th July 2027')?.starts_at, '2027-07-10');
  assert.equal(seasonRange(london, 'Returning 32nd July 2027'), null);
  assert.equal(seasonRange(london, examples[3][1]), null);
});
