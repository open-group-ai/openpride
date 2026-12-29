import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HELPLINES, helplinesFor, holidayNote } from '../src/lib/helplines.ts';
import { resourceText } from '../src/lib/resourceText.ts';

const ids = (opts: Parameters<typeof helplinesFor>[0]) => helplinesFor(opts).map((h) => h.id);

test('Crisis starts with the 24 hour line of Portugal, and with Spain on the Spanish page', () => {
  assert.deepEqual(ids({ locale: 'pt-PT', category: 'crisis' }).slice(0, 3), ['pt-1411', 'pt-ilga', 'pt-ilga-sav']);
  assert.equal(ids({ locale: 'en', category: 'crisis' })[0], 'pt-1411');
  assert.equal(ids({ locale: 'es', category: 'crisis' })[0], 'es-024');
  assert.equal(helplinesFor({ locale: 'pt-PT', category: 'crisis' })[0]!.hours['pt-PT'], '24 horas por dia');
});

test('the page without a category shows the lines, other categories only their own', () => {
  assert.equal(ids({ locale: 'pt-PT', category: '' })[0], 'pt-1411');
  assert.deepEqual(ids({ locale: 'pt-PT', category: 'housing' }), ['pt-144']);
  assert.deepEqual(ids({ locale: 'pt-PT', category: 'youth' }), []);
});

test('search finds a line by its number or its words, with or without accents', () => {
  assert.deepEqual(ids({ locale: 'pt-PT', q: '808242424' }), ['pt-sns24']);
  assert.ok(ids({ locale: 'pt-PT', q: 'prevencao suicidio' }).includes('pt-1411'));
  assert.deepEqual(ids({ locale: 'pt-PT', q: 'futebol' }), []);
});

test('every number has a call link that matches it, a source and a check date', () => {
  for (const h of HELPLINES) {
    assert.match(h.source, /^https:\/\//);
    assert.match(h.checked, /^20\d\d-\d\d-\d\d$/);
    assert.ok(h.phones.length);
    for (const p of h.phones) assert.equal(p.tel.replace('+351', ''), p.shown.replaceAll(' ', ''));
  }
});

test('the holiday note disappears after its last day in Lisbon', () => {
  const ilga = HELPLINES.find((h) => h.id === 'pt-ilga')!;
  assert.match(holidayNote(ilga, new Date('2027-01-01T23:30:00Z'), 'pt-PT')!, /31 de dezembro/);
  assert.equal(holidayNote(ilga, new Date('2027-01-02T00:10:00Z'), 'pt-PT'), null);
});

test('every entry of the reference list has a description in each page language', () => {
  const seed = readFileSync(new URL('../../api/src/seed.ts', import.meta.url), 'utf8');
  const list = seed.slice(seed.indexOf('const RESOURCES'), seed.indexOf('const slug'));
  const names = [...list.matchAll(/^  \['([^']+)'/gm)].map((m) => m[1]!);
  assert.ok(names.length >= 17);
  for (const name of names) {
    const slug = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const words = ['pt-PT', 'en', 'es'].map((l) => resourceText({ slug, description: '' }, l));
    assert.equal(new Set(words.filter(Boolean)).size, 3, slug);
  }
  assert.equal(resourceText({ slug: 'new-entry', description: 'As stored' }, 'es'), 'As stored');
});
