import test from 'node:test';
import assert from 'node:assert/strict';
import { candidate, reviewedMarket, ticketmaster } from '../src/lib/ticketmaster.ts';

const city = { city_country: 'PT', city_name: 'Lisboa', city_tz: 'Europe/Lisbon' };
const item = { id: 'fixture', name: 'Fixture', url: 'https://www.ticketmaster.es/event/123?ref=drop',
  _embedded: { venues: [{ country: { countryCode: 'PT' }, city: { name: 'Lisbon' } }] },
  dates: { start: { dateTime: '2030-01-10T19:30:00Z' }, status: { code: 'onsale' } } };

test('only approved markets and exact provider hosts', () => {
  assert.ok(reviewedMarket({ ...city, canonical_url:'https://ticketmaster.com' }));
  assert.ok(!reviewedMarket({ ...city, canonical_url:'https://ticketmaster.com.example.org' }));
  assert.ok(!reviewedMarket({ ...city, city_country:'US', canonical_url:'https://ticketmaster.com' }));
});
test('skip uncertain time, foreign city and missing public provenance', () => {
  assert.equal(candidate(item, { ...city, city_name:'Porto' }, 'community'), null);
  assert.equal(candidate({ ...item, dates: {} }, city, 'community'), null);
  assert.equal(candidate({ ...item, url:'https://example.org' }, city, 'community'), null);
});
test('retry transient error, combine bounded queries, remove tracking, dedupe by provider ID and throttle', async () => {
  const queries: string[] = [];
  const get = async (url: string) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('countryCode'), 'PT');
    queries.push(params.get('keyword')!);
    return { status: queries.length === 1 ? 503 : 200, contentType:'application/json', body: JSON.stringify({ _embedded:{ events:[item] } }) };
  };
  const rows = await ticketmaster(city, 'community', 'fixture', get);
  assert.deepEqual(queries,['LGBTQ','LGBTQ','Pride']);
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,'https://www.ticketmaster.es/event/123');
  assert.equal(rows[0].priceStatus,'unknown');
  await assert.rejects(ticketmaster(city,'community','fixture',get), /rate/);
});
