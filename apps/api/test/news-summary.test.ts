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

// Regression (2026-12-10): the gateway (content_rating=general) refused every call with 422 adult_content_refused because
// the classifier instructions themselves listed adult terms. The system prompt must not contain them.
test('news summary system prompt contains no adult trigger terms', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/ai/agents.ts', import.meta.url), 'utf8');
  const sys = src.slice(src.indexOf('export async function summarizeNews'), src.indexOf('/* Safety Triage Agent'));
  assert.ok(sys.length > 200);
  for (const w of ['porn', 'nudity', 'sexy', 'sexually explicit', 'adult-platform', 'sexualised']) assert.ok(!sys.toLowerCase().includes(w), w);
});
