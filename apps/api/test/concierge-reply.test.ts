import test from 'node:test';
import assert from 'node:assert/strict';
import { deterministicReply } from '../src/ai/agents.ts';

const plan = (over = {}) => ({ intent: 'plan', city: 'Lisboa', date_from: '2026-12-30', date_to: '2026-12-30', family: false, alcohol_free: false, free_only: false, ...over }) as any;
const event = { price_status: 'free' };

test('says in one sentence how many, where and when', () => {
  assert.equal(deterministicReply('en', plan(), [event], [], [], []), 'I found 1 event in Lisboa on Wednesday 30 December.');
  assert.equal(deterministicReply('pt-PT', plan(), [event, event], [], [], []), 'Encontrei 2 eventos em Lisboa, quarta-feira, 30 de dezembro.');
  assert.equal(deterministicReply('es', plan({ date_to: '2026-12-31' }), [event, event], [], [], []), 'Encontré 2 eventos en Lisboa, del miércoles, 30 de diciembre al jueves, 31 de diciembre.');
});

test('names every city it searched', () => {
  const reply = deterministicReply('en', plan({ intent: 'discover_events', date_from: null, date_to: null }), [], [], [], [], { cities: ['Lisboa', 'Porto'] });
  assert.equal(reply, 'There are no published events in Lisboa and Porto yet.');
});

test('asks for a budget only when there is something to choose from', () => {
  assert.doesNotMatch(deterministicReply('en', plan(), [], [], [], ['budget']), /budget/);
  assert.match(deterministicReply('en', plan(), [event], [], [], ['budget']), /budget/);
});
