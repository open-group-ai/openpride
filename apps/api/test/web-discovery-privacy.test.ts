import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicFilters, privateFilters, rememberedFilters, changedFilters, discoveryQuery, localMatches, loadResults, recover } from '../../web/src/lib/discoveryFilters.ts';

const params = new URLSearchParams('city=Porto&maxCost=7&family=true&alcoholFree=true&accessible=true&q=cafe');
const row: any = { id: 'a', title: 'Café', status: 'published', family_friendly: true, alcohol_free: true, accessibility: ['seating'] };
const signal = new AbortController().signal;
function assertPrivate(path: string) {
  const parsed = new URL(path, 'https://example.org');
  for (const k of ['q', 'family', 'alcoholFree', 'accessible', 'notes', 'lat', 'lng']) assert.equal(parsed.searchParams.has(k), false);
  assert.ok(!parsed.href.includes('cafe'));
  assert.equal(parsed.searchParams.get('city'), 'Porto');
  assert.equal(parsed.searchParams.get('maxCost'), '7');
}
const response = (data: unknown) => new Response(JSON.stringify(data));

test('shared and sign-in links, search and recovery use only the public allowlist', () => {
  const input = new URLSearchParams(params);
  input.set('notes', 'private'); input.set('lat', '20'); input.set('lng', '10');
  assertPrivate('/discover?' + publicFilters(input));
  assertPrivate('/events' + discoveryQuery(input));
  assert.equal(changedFilters(params, { alsoOnline: 'true' }).toString(), 'city=Porto&alsoOnline=true&maxCost=7&q=cafe&family=true&alcoholFree=true&accessible=true');
  assert.equal(params.has('alsoOnline'), false);
});

test('a history entry remembers only the filters kept out of the address', () => {
  const saved = privateFilters(params);
  assert.equal(saved, 'q=cafe&family=true&alcoholFree=true&accessible=true');
  assert.equal(rememberedFilters({ filters: saved }), saved);
  assert.equal(rememberedFilters({ filters: 'q=cafe&city=Porto&notes=x' }), 'q=cafe');
  for (const state of [null, undefined, 'q=cafe', { filters: 4 }, {}]) assert.equal(rememberedFilters(state), '');
});

test('local words, family and alcohol choices remain independent of accessibility and price', () => {
  const options = [
    { mode: 'online', status: 'scheduled', price_status: 'paid', currency: 'EUR', cost_min: 8, accessibility: ['captions'] },
    { mode: 'in_person', status: 'scheduled', price_status: 'free', accessibility: [] },
  ];
  const event = { ...row, attendance_options: options };
  assert.deepEqual(localMatches([event], params), []);
  options[0].cost_min = 7;
  const rows = localMatches([event, { ...row, family_friendly: false }, { ...row, alcohol_free: false },
    { ...row, accessibility: [] }, { ...row, title: 'Other' }], params);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].matched_mode, 'online');
  assert.equal(rows[0].cost_min, 7);
  assert.deepEqual(localMatches([event], changedFilters(params, { attend: 'in_person' })), []);
  assert.deepEqual(localMatches([event], changedFilters(params, { attend: 'hybrid' })), []);
});

test('paging uses source offsets through filtered-out pages and never repeats an event', async t => {
  const offsets: number[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    assertPrivate(url);
    const offset = Number(new URL(url, 'https://example.org').searchParams.get('offset'));
    offsets.push(offset);
    return response({ events: offset < 200 ? Array(100).fill({ ...row, family_friendly: false }) : [row, row] });
  });
  const first = await loadResults(params, signal);
  assert.deepEqual(first, { offset: 200, events: [], more: true });
  const second = await loadResults(params, signal, first);
  assert.deepEqual(second, { offset: 202, events: [row], more: false });
  assert.deepEqual(offsets, [0,100,200]);
});

test('recovery never proposes a cancelled or incompatible result and never forwards the keyword', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    assertPrivate(url);
    if (url.includes('/recovery')) return response({ kept: ['city'], resources: null, options: [{ kind: 'dates', count: 40 }] });
    return response({ events: [{ ...row, title: 'Gallery' }, { ...row, status: 'cancelled' }, { ...row, alcohol_free: false }] });
  });
  assert.deepEqual((await recover(params, signal)).options, [{ kind: 'keyword', count: 1, patch: { q: null } }]);
});

test('an obsolete page cannot append to a new search even if the transport completes', async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async () => { controller.abort(); return response({ events: [row] }); });
  await assert.rejects(loadResults(params, controller.signal), { name: 'AbortError' });
});

test('only the first privately matching date represents a series across pages', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    assertPrivate(url);
    assert.match(url, /dates=all/);
    return response({ events: [
      { ...row, id: 'a', series_public_id: 's1', family_friendly: false },
      { ...row, id: 'b', series_public_id: 's1' },
      { ...row, id: 'c', series_public_id: 's1' },
      { ...row, id: 'd', series_public_id: 's2' },
    ] });
  });
  const result = await loadResults(params, signal, { events: [{ ...row, id: 'existing', series_public_id: 's2' }], more: true, offset: 100 });
  assert.deepEqual(result.events.map(e => e.id), ['existing', 'b']);
  const all = changedFilters(params, { dates: 'all' });
  assert.equal(publicFilters(all).get('dates'), 'all');
  assert.deepEqual((await loadResults(all, signal)).events.map(e => e.id), ['b', 'c', 'd']);
});

test('online landing filters survive changes and cancellation is an explicit reversible choice', async t => {
  const start = publicFilters(new URLSearchParams('attend=online&real=true&cancelled=false'));
  const optIn = changedFilters(start, { cancelled: 'true' });
  const seen: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const query = new URL(url, 'https://example.org').searchParams;
    assert.equal(query.get('real'), 'true');
    assert.equal(query.get('attend'), 'online');
    seen.push(query.get('cancelled') + '/' + query.get('dates'));
    return response({ events: [] });
  });
  for (const filters of [start, optIn, changedFilters(optIn, { cancelled: null })]) await loadResults(filters, signal);
  assert.deepEqual(seen, ['false/first', 'true/all', 'false/first']);
});
