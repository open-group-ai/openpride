import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, excerptOf } from '../src/lib/news.ts';
import { icsForEvents } from '../src/lib/ics.ts';
import { parseIntentFallback } from '../src/ai/agents.ts';
import { projectProfile } from '../src/routes/public.ts';
import { zonedToUtc } from '../src/lib/integrations.ts';
import { MESSAGES, flatKeys, t } from '@openpride/shared';

test('parseFeed reads RSS and Atom', () => {
  const rss = `<?xml version="1.0"?><rss><channel><item><title>A &amp; B</title><link>https://x.test/a</link><guid>g1</guid><pubDate>Fri, 04 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[<p>Hello <b>world</b></p>]]></description></item></channel></rss>`;
  const [i] = parseFeed(rss);
  assert.equal(i.title, 'A & B'); assert.equal(i.url, 'https://x.test/a'); assert.equal(i.excerpt, 'Hello world');
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>T</title><id>e1</id><link href="https://x.test/e"/><updated>2026-12-04T10:00:00Z</updated><summary>S</summary></entry></feed>`;
  assert.equal(parseFeed(atom)[0].url, 'https://x.test/e');
  assert.ok(excerptOf('w '.repeat(400)).length <= 241);
});

test('ICS never includes private address and escapes text', () => {
  const ics = icsForEvents([{ id: 'e1', slug: 's', title: 'Pride, Party; Night', summary: 'x', starts_at: '2026-12-10T20:00:00Z', ends_at: null, venue_name: 'Venue', city: 'Lisboa', status: 'cancelled', address_private: 'Rua Secreta 1' }]);
  assert.ok(ics.includes(String.raw`SUMMARY:Pride\, Party\; Night (cancelled)`));
  assert.match(ics, /STATUS:CANCELLED/);
  assert.doesNotMatch(ics, /Secreta/);
  assert.match(ics, /DTEND:20261210T220000Z/);
});

test('concierge fallback parses city, budget, free and intent', () => {
  const i = parseIntentFallback('Plan a free weekend in Lisboa under 30');
  assert.equal(i.intent, 'plan'); assert.equal(i.city, 'Lisboa'); assert.equal(i.budget_max, 30); assert.equal(i.free_only, true);
  assert.equal(parseIntentFallback('preciso de apoio legal').intent, 'find_resources');
  assert.equal(parseIntentFallback('eventos em Vila Nova de Gaia').city, 'Vila Nova de Gaia');
});

test('profile projection honours per-field visibility', () => {
  const u = { id: 'u1', display_name: 'Sam', chosen_name: 'Sam', pronouns: 'they/them', bio: 'hi', interests: ['x'], languages: ['pt'], city: 'Porto', avatar_url: null,
    visibility: { chosen_name: 'public', pronouns: 'members', bio: 'private', interests: 'members', languages: 'public', city: 'private' } };
  const anon = projectProfile(u, null, false);
  assert.equal(anon.pronouns, null); assert.equal(anon.city, null); assert.equal(anon.bio, null); assert.deepEqual(anon.languages, ['pt']);
  const member = projectProfile(u, { id: 'v' }, false);
  assert.equal(member.pronouns, 'they/them'); assert.equal(member.bio, null); assert.equal(member.city, null);
  const self = projectProfile(u, { id: 'u1' }, true);
  assert.equal(self.city, 'Porto');
});

test('zonedToUtc handles Lisbon DST', () => {
  assert.equal(zonedToUtc('2026-07-01 22:00:00', 'Europe/Lisbon'), '2026-07-01T21:00:00.000Z');
  assert.equal(zonedToUtc('2026-12-01 22:00:00', 'Europe/Lisbon'), '2026-12-01T22:00:00.000Z');
});

test('i18n catalogs have identical keys', () => {
  const base = flatKeys(MESSAGES['pt-PT']).sort();
  for (const l of ['en', 'es'] as const) assert.deepEqual(flatKeys(MESSAGES[l]).sort(), base, `${l} keys differ`);
  assert.equal(t('en', 'missing.key'), 'missing.key');
});

test('all-day exports keep local dates over DST and fold UTF-8 without breaking a character', () => {
  const ics = icsForEvents([{ id: 'ev', slug: 's', title: '🌈'.repeat(45), all_day: true,
    timezone: 'Europe/Lisbon', starts_at: '2027-03-28T00:00:00Z', ends_at: '2027-03-28T23:00:00Z' }]);
  assert.match(ics, /DTSTART;VALUE=DATE:20270328\r\nDTEND;VALUE=DATE:20270329/);
  assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert.ok(ics.replaceAll('\r\n ', '').includes('🌈'.repeat(45)));
});
