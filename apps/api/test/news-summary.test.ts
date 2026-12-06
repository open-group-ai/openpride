import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.AI_GATEWAY_URL = '';
const { summarySchema } = await import('../src/ai/agents.ts');

// Regression: prod news.summarize failed 103/125 in 7 days with schema_mismatch:kind (model returned null or an unlisted kind).
test('news summary schema tolerates unknown or null labels but still requires a summary', () => {
  const ok = (v: unknown) => summarySchema.safeParse(v);
  assert.deepEqual(ok({ summary: 'A march took place.', kind: null, topics: null, sensitive: null }).data, { summary: 'A march took place.', topics: undefined, sensitive: undefined, kind: undefined });
  assert.equal(ok({ summary: 'x', kind: 'news' }).data?.kind, undefined);
  assert.equal(ok({ summary: 'x', kind: ' Opinion ' }).data?.kind, 'opinion');
  assert.equal(ok({ summary: 'x', topics: ['rights', 'culture', 'world', 'health', 'sports'] }).data?.topics?.length, 4);
  assert.equal(ok({ summary: 'x', sensitive: true }).data?.sensitive, true);
  assert.equal(ok({ kind: 'reporting' }).success, false);
  assert.equal(ok({ summary: '' }).success, false);
});
