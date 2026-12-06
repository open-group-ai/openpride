import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aasaDocument, AASA_APP_ID } from '../src/lib/aasa.ts';
// OP-EVO-2026-12-07-01: /capture/* is claimed for the iOS app only behind FEATURE_AASA_CAPTURE=on.
const paths = (d: ReturnType<typeof aasaDocument>) => d.applinks.details[0].components.map((c) => c['/']);
test('AASA: flag off keeps the published paths unchanged; flag on adds /capture/* only', () => {
  const off = aasaDocument({ capture: false });
  assert.deepEqual(off.applinks.details[0].appIDs, [AASA_APP_ID]);
  assert.deepEqual(paths(off), ['/events/*', '/cities/*', '/places/*', '/organizations/*', '/groups/*', '/news/*', '/plan-invites/*', '/plans/join/*', '/passport/shared/*', '/me/*']);
  const on = aasaDocument({ capture: true });
  assert.deepEqual(paths(on), [...paths(off), '/capture/*']);
});
