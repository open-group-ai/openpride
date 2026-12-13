import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToText, isPublicAddress, safeGetText } from '../src/lib/safeFetch.ts';

test('isPublicAddress blocks private, loopback, link-local and mapped addresses', () => {
  for (const a of ['198.51.100.2', '203.0.113.8', '2001:db8::1', '::ffff:7f00:1', '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])
    assert.equal(isPublicAddress(a), false, a);
  for (const a of ['8.8.8.8', '51.77.85.58', '2606:4700::1111']) assert.equal(isPublicAddress(a), true, a);
});

test('safeGetText refuses private targets and non-http schemes', async () => {
  assert.equal(await safeGetText('http://127.0.0.1:1/'), null);
  assert.equal(await safeGetText('http://169.254.169.254/latest/meta-data'), null);
  assert.equal(await safeGetText('http://localhost:1/'), null);
  assert.equal(await safeGetText('file:///etc/passwd'), null);
  assert.equal(await safeGetText('http://user:pw@example.com/'), null);
});

test('htmlToText strips scripts, styles and tags', () => {
  const t = htmlToText('<p>Hi <b>there</b></p><script>alert(1)</script ><style>.a{}</style><SCRIPT type="x">bad()</SCRIPT>end');
  assert.equal(t, 'Hi there end');
});
