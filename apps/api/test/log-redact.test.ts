import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logUrl } from '../src/lib/logRedact.ts';
// OP-EVO-2026-12-07-02: shared event links and capability tokens never reach request logs.
test('logUrl: query strings omitted, path tokens redacted, ordinary paths kept', () => {
  assert.equal(logUrl('/capture?url=https%3A%2F%2Fexample.org%2Fe%3Fid%3D1'), '/capture?[omitted]');
  assert.equal(logUrl('/pt/capture/r/abcDEF123_-x'), '/pt/capture/r/[redacted]');
  assert.equal(logUrl('/plan-invites/tok123'), '/plan-invites/[redacted]');
  assert.equal(logUrl('/plans/join/tok123'), '/plans/join/[redacted]');
  assert.equal(logUrl('/api/v1/plan-invites/tok123/join'), '/api/v1/plan-invites/[redacted]/join');
  assert.equal(logUrl('/api/v1/captures/resume/tok123'), '/api/v1/captures/resume/[redacted]');
  assert.equal(logUrl('/api/v1/passport/shared/tok123'), '/api/v1/passport/shared/[redacted]');
  assert.equal(logUrl('/api/v1/calendar/tok123.ics'), '/api/v1/calendar/[redacted]');
  assert.equal(logUrl('/unsubscribe?token=secret'), '/unsubscribe?[omitted]');
  assert.equal(logUrl('/api/v1/events/lisbon-pride#x'), '/api/v1/events/lisbon-pride?[omitted]');
  assert.equal(logUrl('/api/v1/events/lisbon-pride'), '/api/v1/events/lisbon-pride');
  assert.equal(logUrl(undefined), '');
});
