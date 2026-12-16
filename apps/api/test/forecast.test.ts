import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecastReader } from '../src/lib/forecast.ts';
const now = Date.UTC(2026, 11, 16, 12);
const listing = { outdoor: true, country: 'PT', city: 'Porto', status: 'published', visibility: 'public', stale_unlisted: false,
  address_private: null, is_demo: false, starts_at: new Date(now + 60000) };
test('only public outdoor physical listings use the pooled city forecast', async () => {
  let calls = 0;
  const read = forecastReader('test', async url => {
    calls++;
    const params = new URL(String(url)).searchParams;
    assert.equal(params.get('latitude'), '41.15');
    assert.equal(params.get('longitude'), '-8.61');
    return Response.json({ hourly: { time: [now / 1000], temperature_2m: [13.7], precipitation_probability: [0] } });
  });
  for (const patch of [{ outdoor: false }, { is_demo: true }, { status: 'cancelled' }, { address_private: 'private' }, { visibility: 'private' },
    { city: null }, { stale_unlisted: true }, { starts_at: new Date(now - 1) }])
    assert.equal(await read({ ...listing, ...patch }, true, now), null);
  assert.equal(await read(listing, false, now), null);
  assert.equal(calls, 0);
  const results = await Promise.all([read(listing, true, now), read(listing, true, now)]);
  assert.equal(calls, 1);
  for (const value of results) assert.deepEqual(value, { temperature: 14, precipitation: 0 });
});
test('missing key, upstream failures and absent values omit weather', async () => {
  for (const read of [forecastReader(undefined), forecastReader('test', async () => { throw Error(); }),
    forecastReader('test', async () => Response.json({ hourly: { time: [now / 1000], temperature_2m: [null] } }))])
    assert.equal(await read(listing, true, now), null);
});
