import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyLink, findPrivateAccess, scrubPrivateAccess, LINK_POLICY_VERSION } from '../../../packages/shared/src/linkPolicy.ts';
// OP-EVO-2026-12-09-03 §2.1: shared synthetic vectors (also consumed by Swift, Kotlin and MV3 ports).
const V = JSON.parse(readFileSync(new URL('../../../packages/shared/src/linkPolicy.vectors.json', import.meta.url), 'utf8'));

test('vector file version matches the policy', () => { assert.equal(V.version, LINK_POLICY_VERSION); });
test('every URL vector classifies as expected', () => {
  for (const v of V.urls) assert.equal(classifyLink(v.url).class, v.class, v.url);
});
test('free-text vectors: private-access material is found without echoing it', () => {
  for (const v of V.text) assert.equal(!!findPrivateAccess(v.text), v.private, v.text);
});
test('scrub removes room links and passcode lines but keeps the public text', () => {
  const s = scrubPrivateAccess('Book club at the library.\nJoin online: https://zoom.us/j/00000000000?pwd=x\nPasscode: 123456\nRegister: https://lisboa-pride-example.pt/register');
  assert.equal(s.removed, true);
  assert.ok(!/zoom|123456|pwd/i.test(s.text), s.text);
  assert.ok(s.text.split('\n').includes('Register: https://lisboa-pride-example.pt/register'));
  assert.ok(s.text.includes('Book club at the library.'));
});
