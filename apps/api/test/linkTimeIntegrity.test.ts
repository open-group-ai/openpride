import { test } from 'node:test';
import assert from 'node:assert/strict';
// OP-EVO-2026-12-09-03 §2 (batch A): time integrity, mixed attendance and calendar holds — no database, no network.
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';
const { settleTimezone } = await import('../src/ai/agents.ts');
const { draftFromJsonLd, missingFields, readSource } = await import('../src/lib/capture.ts');
const { parseIcs, holdRows, validateRow } = await import('../src/lib/sourceImport.ts');
const { safeGetText } = await import('../src/lib/safeFetch.ts');

const fmt = (iso: string, tz: string) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const lisbon = async () => ['Europe/Lisbon'];

test('structured instant keeps offset, seconds and the instant (seeded Lisbon city)', async () => {
  const d = { starts_at: '2027-03-28T19:30:00+01:00', ends_at: '2027-03-28T21:00:15+01:00', city: 'Lisboa', timezone: null as string | null };
  const u: string[] = [];
  await settleTimezone(d, u, { structured: true, lookup: lisbon });
  assert.equal(d.starts_at, '2027-03-28T19:30:00+01:00');
  assert.equal(d.ends_at, '2027-03-28T21:00:15+01:00');
  assert.equal(new Date(d.starts_at).toISOString(), '2027-03-28T18:30:00.000Z');
  assert.equal(d.timezone, 'Europe/Lisbon');
  assert.deepEqual(u, []);
  assert.equal(fmt(d.starts_at, 'Europe/Lisbon'), '28 Mar, 19:30');
  assert.equal(fmt(d.starts_at, 'Asia/Bangkok'), '29 Mar, 01:30');
});
test('structured instant, absent city: instant kept, no zone invented, not flagged', async () => {
  const d = { starts_at: '2027-03-28T19:30:00+01:00', city: 'Nowhere', timezone: null as string | null };
  const u: string[] = [];
  await settleTimezone(d, u, { structured: true, lookup: async () => [] });
  assert.equal(new Date(d.starts_at).toISOString(), '2027-03-28T18:30:00.000Z');
  assert.equal(d.timezone, null); assert.deepEqual(u, []);
});
test('structured instant whose offset contradicts the city zone keeps the instant and adds no zone', async () => {
  const d = { starts_at: '2027-03-28T19:30:00+05:00', city: 'Lisboa', timezone: null as string | null };
  await settleTimezone(d, [], { structured: true, lookup: lisbon });
  assert.equal(d.starts_at, '2027-03-28T19:30:00+05:00'); assert.equal(d.timezone, null);
});
test('ambiguous city never picks a zone; wall time is flagged', async () => {
  const d = { starts_at: '2027-06-12T22:00', city: 'Springfield', timezone: null as string | null };
  const u: string[] = [];
  await settleTimezone(d, u, { structured: true, lookup: async () => ['America/Chicago', 'America/New_York'] });
  assert.equal(d.timezone, null); assert.deepEqual(u, ['timezone']); assert.equal(d.starts_at, '2027-06-12T22:00');
});
test('database error is treated as unresolved, never as a guess', async () => {
  const d = { starts_at: '2027-06-12T22:00', city: 'Lisboa', timezone: null as string | null };
  const u: string[] = [];
  await settleTimezone(d, u, { structured: true, lookup: async () => { throw new Error('db down'); } });
  assert.equal(d.timezone, null); assert.deepEqual(u, ['timezone']);
});
test('free-text extraction keeps wall time and takes the verified city zone (model offsets are guesses)', async () => {
  const d = { starts_at: '2027-06-12T22:00:00+00:00', city: 'Lisboa', timezone: null as string | null };
  const u: string[] = [];
  await settleTimezone(d, u, { lookup: lisbon });
  assert.equal(d.starts_at, '2027-06-12T22:00'); assert.equal(d.timezone, 'Europe/Lisbon'); assert.deepEqual(u, []);
});

const place = { '@type': 'Place', name: 'Biblioteca Synthetic', address: { '@type': 'PostalAddress', streetAddress: 'Rua Exemplo 1', addressLocality: 'Lisboa' } };
const virt = { '@type': 'VirtualLocation', url: 'https://meet.google.com/aaa-bbbb-ccc' };
test('schema.org mixed attendance parses identically in either location order; virtual URL discarded', () => {
  const base = { name: 'Book club (QA synthetic)', startDate: '2027-03-28T19:30:00+01:00', eventAttendanceMode: 'https://schema.org/MixedEventAttendanceMode' };
  const a = draftFromJsonLd({ ...base, location: [place, virt] }).draft;
  const b = draftFromJsonLd({ ...base, location: [virt, place] }).draft;
  assert.deepEqual(a, b);
  assert.equal(a.venue, 'Biblioteca Synthetic'); assert.equal(a.city, 'Lisboa'); assert.equal(a.attendance, 'hybrid');
  assert.ok(!JSON.stringify(a).includes('meet.google'));
  const { draft: o, evidence } = draftFromJsonLd({ ...base, eventAttendanceMode: 'OnlineEventAttendanceMode', location: virt });
  assert.equal(o.venue, null); assert.equal(o.city, null); assert.equal(o.attendance, 'online');
  assert.ok(!missingFields(o).includes('venue'));
  assert.ok(!JSON.stringify(evidence).includes('meet.google'));
  assert.equal(draftFromJsonLd({ ...base, location: 'Online' }).draft.venue, null);
});

const ics = (extra: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:synthetic-1@example-pride.org\r\nDTSTART:20270328T183000Z\r\nDTEND:20270328T200000Z\r\nSUMMARY:Book club (QA synthetic)\r\n${extra}END:VEVENT\r\nEND:VCALENDAR\r\n`;
test('ICS: room URL in LOCATION / DESCRIPTION / URL, or a passcode marker, holds the record without echoing values', () => {
  const now = new Date('2027-03-01T00:00:00Z');
  for (const extra of ['LOCATION:https://zoom.us/j/00000000000\r\n', 'DESCRIPTION:Join https://meet.google.com/aaa-bbbb-ccc\r\n',
    'URL:https://teams.live.com/meet/0000000000000\r\n', 'DESCRIPTION:Meeting ID: 000 0000 0000\\nPasscode: 123456\r\n', 'URL:https://zoom.us/j/1?pwd=synthetic\r\n']) {
    const [r] = holdRows(parseIcs(ics(extra), 'Europe/Lisbon', 'community', { now }));
    assert.deepEqual(validateRow(r, now), ['private_access_held'], extra);
    const blob = JSON.stringify(r);
    assert.ok(!/zoom|meet\.google|teams|123456|pwd/i.test(blob), blob);
  }
  const [ok] = holdRows(parseIcs(ics('LOCATION:Biblioteca Synthetic\\, Lisboa\r\nURL:https://lisboa-pride-example.pt/book-club\r\n'), 'Europe/Lisbon', 'community', { now }));
  assert.deepEqual(validateRow(ok, now), []);
  assert.equal(ok.startsAt, '2027-03-28T18:30:00.000Z');
});

test('safeFetch re-checks the policy before the first request and refuses plain http when HTTPS is required', async () => {
  let asked = 0;
  assert.equal(await safeGetText('https://zoom.us/j/00000000000', { allowUrl: () => { asked++; return false; } }), null);
  assert.equal(asked, 1);
  assert.equal(await safeGetText('http://lisboa-pride-example.pt/', { httpsOnly: true }), null);
});
test('readSource never fetches a meeting link', async () => {
  let fetched = 0;
  assert.equal(await readSource('https://meet.google.com/aaa-bbbb-ccc', (async () => { fetched++; return null; }) as any), null);
  assert.equal(fetched, 0);
});
test('readSource passes a redirect policy that refuses meeting targets', async () => {
  let policy: ((u: string) => boolean) | undefined;
  await readSource('https://lisboa-pride-example.pt/e', (async (_u: string, o: any) => { policy = o.allowUrl; assert.equal(o.httpsOnly, true); return null; }) as any);
  assert.equal(policy!('https://lisboa-pride-example.pt/e2'), true);
  assert.equal(policy!('https://zoom.us/j/00000000000'), false);
  assert.equal(policy!('https://bit.ly/x'), false);
  assert.equal(policy!('https://hidden.onion/events'), false);
  assert.equal(policy!('https://localhost.localdomain/events'), false);
});
