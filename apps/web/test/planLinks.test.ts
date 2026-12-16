import test from 'node:test';
import assert from 'node:assert/strict';
import { planLinks } from '../src/lib/planLinks.ts';

test('receipt shortcuts stay on the confirmed private plan', () => {
  const id = 'c983435e-75aa-43b4-b53c-70ba9f720421';
  const plan = '/me/plans/' + id;
  assert.deepEqual(planLinks(id), {
    plan, decision: plan + '#decide-h', alerts: plan + '#alerts-h', calendar: '/api/v1/plans/' + id + '/calendar.ics',
  });
  for (const invalid of [undefined, null, [id], '../me', id + '?x', id + '#x']) assert.equal(planLinks(invalid), null);
});
