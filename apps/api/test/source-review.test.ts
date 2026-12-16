import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewPublicPreview } from '../src/ai/sourceReview.ts';
import type { PlannedRow } from '../src/lib/sourceImport.ts';

function row(action: PlannedRow['action']): PlannedRow {
  return { action, title: 'Listing', description: 'See https://example.org test@example.org +351 111 111 111', warnings: ['age_review'], url: 'https://example.org' } as PlannedRow;
}

test('one bounded preview with redaction and advisory output only', async () => {
  const rows = [row('invalid'), row('duplicate'), ...Array.from({length: 13}, () => row('create'))];
  await reviewPublicPreview(rows, 'steward', async (prompt, user) => {
    assert.equal(user, 'steward');
    assert.equal(JSON.parse(prompt).length, 12);
    assert.doesNotMatch(prompt, /example|351/);
    return { flags: [{ index: 0, reason: 'safety' }, { index: 0, reason: 'safety' }] };
  });
  assert.deepEqual(rows[2].warnings, ['age_review', 'ai_safety']);
  assert.equal(rows[2].action, 'create');
  assert.deepEqual(rows[0].warnings, ['age_review']);
});

test('failure or arbitrary decisions leave the human review unchanged', async () => {
  const rows = [row('update')];
  await reviewPublicPreview(rows, 'steward', async () => { throw new Error('offline'); });
  await reviewPublicPreview(rows, 'steward', async () => ({ flags: [{ index: 0, reason: 'publish' }] }));
  assert.deepEqual(rows, [row('update')]);
});

test('scheduled review is website-only and unchanged drafts retain their flags without another call', async () => {
  const { organizerSnapshot, scheduledDrafts } = await import('../src/lib/sourceImport.ts');
  const rows = [row('create')];
  const snapshot = organizerSnapshot(rows);
  let calls = 0;
  const review = async (items: PlannedRow[], user: string | null) => {
    calls++;
    assert.equal(user, null);
    items[0].warnings?.push('ai_time', 'unrelated');
  };
  await scheduledDrafts(rows, snapshot, 'ics', null, review);
  assert.equal(calls, 0);
  const drafts = await scheduledDrafts(rows, snapshot, 'jsonld', null, review);
  assert.deepEqual(drafts[0].warnings, ['age_review', 'ai_time']);
  assert.equal(organizerSnapshot(rows).fingerprint, snapshot.fingerprint);
  assert.deepEqual(await scheduledDrafts([row('create')], snapshot, 'jsonld', { ...snapshot, drafts }, review), drafts);
  assert.equal(calls, 1);
});
