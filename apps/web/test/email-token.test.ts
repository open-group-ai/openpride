import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailToken } from '../src/lib/email-token.ts';

test('accepts one email token from either link format', () => {
  const read = (query: string, hash: string) => emailToken(new URLSearchParams(query), hash);
  assert.equal(read('?token=older', ''), 'older');
  assert.equal(read('', '#token=newer'), 'newer');
  assert.equal(read('?token=older', '#token=newer'), null);
  assert.equal(read('', '#token=a&token=b'), null);
  assert.equal(read('', '#join=a'), null);
  assert.equal(read('', '#token='), null);
});
