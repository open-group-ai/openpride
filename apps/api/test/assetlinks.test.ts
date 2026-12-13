import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assetLinksDocument } from '../src/lib/assetlinks.ts';

test('asset links require the exact flavor, certificate format and relation', () => {
  const doc = [{ relation: ['delegate_permission/common.handle_all_urls'], target: {
    namespace: 'android_app', package_name: 'run.openpride.app', sha256_cert_fingerprints: ['AB:'.repeat(31) + 'AB'],
  } }];
  const raw = JSON.stringify(doc);
  assert.deepEqual(assetLinksDocument(raw, true), doc);
  assert.equal(assetLinksDocument(raw, false), null);
  const staging = raw.replace('openpride.app', 'openpride.app.staging');
  assert.deepEqual(assetLinksDocument(staging, false), JSON.parse(staging));
  for (const invalid of [undefined, '[', '[]', staging, raw.replace('AB:', ''), raw.replace('handle_all_urls', 'other')]) {
    assert.equal(assetLinksDocument(invalid, true), null);
  }
});
