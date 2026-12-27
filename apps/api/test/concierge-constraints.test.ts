import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.AI_GATEWAY_URL = '';
const { citiesNamed, parseIntentFallback, mentionsFreePrice, mentionsAlcoholFree, mentionsFamily } = await import('../src/ai/agents.ts');

// OP-EVO-2026-12-10-01 §2 / QA-20261209-OP-WEB-002: "Alcohol-free, family-friendly events in Porto" set free_only and returned 0.
const CASES: [string, { free: boolean; alcohol: boolean; family: boolean; city: string | null }][] = [
  ['Family-friendly alcohol-free events in Porto', { free: false, alcohol: true, family: true, city: 'Porto' }],
  ['Alcohol-free, family-friendly events in Porto', { free: false, alcohol: true, family: true, city: 'Porto' }],
  ['Free alcohol-free family events in Porto', { free: true, alcohol: true, family: true, city: 'Porto' }],
  ['Eventos sem álcool para famílias no Porto', { free: false, alcohol: true, family: true, city: 'Porto' }],
  ['Eventos grátis e sem álcool para famílias no Porto', { free: true, alcohol: true, family: true, city: 'Porto' }],
  ['Eventos sin alcohol para familias en Porto', { free: false, alcohol: true, family: true, city: 'Porto' }],
  ['Eventos gratis sin alcohol en Porto', { free: true, alcohol: true, family: false, city: 'Porto' }],
  ['Alcohol‑free, family‑friendly events in Porto', { free: false, alcohol: true, family: true, city: 'Porto' }],
  ['Free entry to alcohol–free events in Porto', { free: true, alcohol: true, family: false, city: 'Porto' }],
  ['Gluten‑free, smoke–free, step‑free in Porto', { free: false, alcohol: false, family: false, city: 'Porto' }],
  ['Smoke-free, step-free venues in Lisboa', { free: false, alcohol: false, family: false, city: 'Lisboa' }],
  ['Events with free entry in Lisboa', { free: true, alcohol: false, family: false, city: 'Lisboa' }],
  ['Paid concerts in Porto under 20', { free: false, alcohol: false, family: false, city: 'Porto' }],
  ['Sober queer meetup', { free: false, alcohol: true, family: false, city: null }],
];

test('price and alcohol constraints are parsed independently in EN, PT-PT and ES', () => {
  for (const [msg, want] of CASES) {
    const i = parseIntentFallback(msg);
    assert.deepEqual({ free: i.free_only, alcohol: i.alcohol_free, family: i.family, city: i.city }, want, msg);
    assert.equal(mentionsFreePrice(msg), want.free, msg);
    assert.equal(mentionsAlcoholFree(msg), want.alcohol, msg);
    assert.equal(mentionsFamily(msg), want.family, msg);
  }
  assert.equal(parseIntentFallback('Paid concerts in Porto under 20').budget_max, 20);
});

test('intent schema accepts nulls the prompt asks for (prod schema_mismatch:free_only,categories,keywords)', async () => {
  const { intentSchema } = await import('../src/ai/agents.ts');
  const r = intentSchema.safeParse({ intent: 'discover_events', city: 'Porto', date_from: null, date_to: null, categories: null, budget_max: null, group_size: null,
    free_only: null, family: true, alcohol_free: null, keywords: ['family', 'sober'], resource_category: null });
  assert.ok(r.success);
  assert.equal(r.data!.free_only, undefined); assert.equal(r.data!.keywords, 'family sober'); assert.equal(r.data!.categories, undefined);
  assert.deepEqual(intentSchema.parse({ intent: 'plan', categories: ['party', 'not-a-category'] }).categories?.includes('not-a-category'), false);
});

test('explicit constraints survive conflicting inference and a different profile city', async () => {
  const { constrainIntent } = await import('../src/ai/agents.ts');
  for (const [message, facts] of CASES.slice(0, 6)) {
    const actual = constrainIntent(message + ' 2027-02-15', { intent: 'discover_events', city: 'Lisboa', free_only: true }, 'Lisboa');
    assert.equal(actual.city, 'Porto');
    assert.equal(actual.date_from, '2027-02-15');
    assert.equal(actual.date_to, actual.date_from);
    assert.equal(actual.free_only, facts.free);
    assert.equal(!!actual.family, facts.family);
    assert.equal(actual.alcohol_free, true);
  }
});

test('editable city and price refinements keep the original constraints', () => {
  for (const suffix of ['In Braga. Up to €12.50 per person', 'Em Braga. Até 12,50 € por pessoa', 'En Braga. Hasta 12,50 € por persona']) {
    const result = parseIntentFallback('Family-friendly alcohol-free events 2027-01-31. ' + suffix, 'Lisboa');
    assert.equal(result.city, 'Braga');
    assert.equal(result.family, true);
    assert.equal(result.alcohol_free, true);
    assert.equal(result.date_from, '2027-01-31');
    assert.equal(result.budget_max, 12.5);
  }
  assert.equal(parseIntentFallback('Events under  €   10.50').budget_max, 10.5);
  assert.equal(parseIntentFallback('Porto family events', 'Lisboa').city, 'Porto');
});

test('a homepage question is single-use, private to the originating member and absent from route state', async () => {
  const { prepareQuestion, takeQuestion } = await import('../../web/src/lib/conciergeHandoff.ts');
  const q = 'Alcohol-free, family-friendly events in Porto';
  const state = prepareQuestion(q, 'one');
  assert.deepEqual(Object.keys(state), ['conciergeRef']);
  assert.ok(!JSON.stringify(state).includes('Porto'));
  assert.equal(takeQuestion('other', 'one'), null);
  assert.equal(takeQuestion(state.conciergeRef, 'one'), q);
  assert.equal(takeQuestion(state.conciergeRef, 'one'), null);
  const switched = prepareQuestion(q, 'one');
  assert.equal(takeQuestion(switched.conciergeRef, 'two'), null);
  assert.equal(takeQuestion(switched.conciergeRef, 'one'), null);
  const guest = prepareQuestion(q, null);
  assert.equal(takeQuestion(guest.conciergeRef, null), q);
});

test('a model cannot turn alcohol-free into a zero budget, but an explicit zero is retained', async () => {
  const { constrainIntent } = await import('../src/ai/agents.ts');
  const model = { intent: 'plan' as const, city: 'Porto', budget_max: 0, free_only: true };
  const text = 'Plan my weekend in Lisbon, alcohol-free';
  assert.equal(constrainIntent(text, model).budget_max, null);
  assert.equal(constrainIntent(text + ' under €0', model).budget_max, 0);
  assert.equal(parseIntentFallback('Events in Lisbon Falls').city, 'Lisbon Falls');
});

test('quick plan choices survive unavailable or inconsistent inference', async () => {
  const { constrainIntent } = await import('../src/ai/agents.ts');
  for (const [message, city, category] of [
    ['Plan in Lisboa · Tonight · Party', 'Lisboa', 'party'],
    ['Plano em Porto · Este fim de semana · Desporto', 'Porto', 'sports'],
    ['Plan en Lisboa · Esta noche · Cultura', 'Lisboa', 'culture'],
  ]) {
    const parsed = parseIntentFallback(message);
    assert.equal(parsed.intent, 'plan');
    assert.equal(parsed.city, city);
    assert.deepEqual(parsed.categories, [category]);
    assert.deepEqual(constrainIntent(message, parseIntentFallback('news')), parsed);
  }
});

test('cities are found wherever they stand, and several only when they are listed', () => {
  assert.equal(parseIntentFallback('sober events lisbon').city, 'Lisboa');
  assert.equal(parseIntentFallback('Wheelchair access, drag shows, Porto').city, 'Porto');
  assert.equal(parseIntentFallback('Wheelchair friendly drag shows').accessible, true);
  assert.equal(parseIntentFallback('events in Berlin, I live in Lisboa', 'Porto').city, 'Berlin');
  assert.equal(parseIntentFallback('something nice', 'Porto').city, 'Porto');
  assert.deepEqual(citiesNamed('events in Lisboa or Porto?').joined, ['Lisboa', 'Porto']);
  assert.deepEqual(citiesNamed('eventos em Lisboa, no Porto e em Faro', ['Faro']).joined, ['Lisboa', 'Porto', 'Faro']);
  assert.deepEqual(citiesNamed('travel from Porto to Lisbon').joined, ['Porto']);
  assert.deepEqual(citiesNamed('a nice evening', ['Nice']), { first: null, joined: [] });
  assert.deepEqual(citiesNamed('Lisbon, Lisboa').joined, ['Lisboa']);
});
