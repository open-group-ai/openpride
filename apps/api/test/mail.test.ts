import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.OPENPRIDE_ENV ??= 'test';
const { template, envelope } = await import('../src/lib/mail.ts');
const { digestMail } = await import('../src/lib/activation.ts');

const event = (o = {}) => ({ slug: 'picnic', title: 'Picnic', starts_at: '2027-06-18T20:30:00Z', timezone: 'Europe/Lisbon', venue_name: 'Jardim', city: 'Lisboa', ...o });
const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)));

test('sign-in emails: one link, in both forms, in three languages', () => {
  const url = 'https://openpride.run/auth/magic#token=abc_-123';
  for (const locale of ['pt-PT', 'en', 'es']) for (const kind of ['join', 'magic', 'reset'] as const) {
    const m = template(kind, locale, url);
    assert.deepEqual(links(m.html!), [url]);
    // The address ends its line, so mail apps never add the next word to it.
    assert.ok(m.text.split('\n').includes(url));
    for (const s of [m.subject, m.text, m.html!]) assert.doesNotMatch(s, /\bmail\.[a-z]|\{n|undefined|[–—]/);
    assert.match(m.text, kind === 'reset' ? /30/ : /20/);
    assert.equal(envelope({ to: 'a@b.pt', ...m }).headers, undefined);
  }
});

test('digest: event time where it happens, safe titles, no pictures from other sites', () => {
  const m = digestMail('en', 'Europe/Lisbon', [
    event({ title: '<img src=x onerror=alert(1)> & "friends"', image_url: 'https://tracker.example/a.png' }),
    event({ slug: 'madrid', timezone: 'Europe/Madrid', city: 'Madrid', venue_name: null }), event({ slug: 'all', all_day: true })], 'tok en-1234567890123');
  assert.equal(m.subject, '3 events from what you follow');
  assert.match(m.text, /Fri 18 Jun · 21:30 · Jardim · Lisboa/); assert.match(m.text, /Fri 18 Jun · 22:30 · Madrid/); assert.match(m.text, /Fri 18 Jun · Jardim · Lisboa/);
  assert.doesNotMatch(m.html!, /<img src=x|tracker\.example|digest\./);
  assert.equal(m.html!.match(/<img /g)!.length, 1);
  assert.ok(links(m.html!).some((l) => l.endsWith('/unsubscribe?token=tok%20en-1234567890123')));
  // What an inbox shows on a locked phone names no event and no place.
  assert.doesNotMatch(m.html!.match(/<div style="display:none[^>]*>([^&]*)/)![1], /Lisboa|Jardim|friends/);
  const sent = envelope({ to: 'a@b.pt', ...m });
  assert.match(sent.headers!['List-Unsubscribe'], /^<https?:\/\/[^ >]+\/api\/v1\/unsubscribe\/mail\?token=tok%20en-1234567890123>$/);
});

test('an email queued before the design still goes out as text', () => {
  const sent = envelope({ to: 'a@b.pt', subject: 's', text: 'words' });
  assert.equal(sent.text, 'words'); assert.ok(!('html' in sent));
});
