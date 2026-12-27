import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLanguage } from '../src/lib/boot.ts';

const now = async () => undefined;
const loader = (fail: Record<string, number>) => {
  const calls: string[] = [];
  return { calls, load: async (l: string) => { calls.push(l); if ((fail[l] ?? 0) > 0) { fail[l]--; throw new Error('offline'); } } };
};

test('one lost request does not change the language', async () => {
  const { calls, load } = loader({ en: 1 });
  assert.equal(await loadLanguage(load, 'en', now), true);
  assert.deepEqual(calls, ['en', 'en']);
});

test('Portuguese is used when the chosen language stays unavailable', async () => {
  const { calls, load } = loader({ en: 9 });
  assert.equal(await loadLanguage(load, 'en', now), true);
  assert.deepEqual(calls, ['en', 'en', 'pt-PT']);
});

test('reports failure when nothing loads, instead of starting without words', async () => {
  const { calls, load } = loader({ 'pt-PT': 9 });
  assert.equal(await loadLanguage(load, 'pt-PT', now), false);
  assert.deepEqual(calls, ['pt-PT', 'pt-PT']);
});
