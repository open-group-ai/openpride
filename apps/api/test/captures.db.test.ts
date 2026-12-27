import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-07-01 §2: capture and continuation contract v1.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any; let routes: any;
const users: string[] = [];
let createdCity: string | null = null;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Capture test (QA synthetic)','real',$2, now()) RETURNING id`,
    [`capture-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, address: "192.0.2." + users.length, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, remoteAddress: u?.address ?? "127.0.0.1", headers: u?.headers, payload });
const skip = !enabled && 'no local test database';

const PAGE = `<html><head><meta property="og:title" content="Fallback"><script type="application/ld+json">
{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"MusicEvent","name":"Drag &amp; Disco <b>Night</b>","startDate":"2027-06-12T22:00",
"location":{"@type":"Place","name":"Lux Frágil","address":{"@type":"PostalAddress","streetAddress":"Av. Infante D. Henrique","addressLocality":"Lisboa"}},
"offers":{"@type":"Offer","price":"12","priceCurrency":"EUR","availability":"https://schema.org/InStock"}}]}</script></head><body>secret page body</body></html>`;
let pages: Record<string, { status: number; body: string; contentType?: string } | null> = {};
const fakeFetch = async (url: string) => { const p = pages[url]; return p === undefined ? null : p && { status: p.status, contentType: p.contentType ?? 'text/html; charset=utf-8', body: p.body }; };

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  // The draft flow resolves "Lisboa" to its zone through the city graph: seed that verified city explicitly instead of
  // depending on whatever a previous run or seed script left behind (removed again in after()).
  createdCity = (await pool.query(`INSERT INTO cities(slug, name, aliases, country, timezone, locale, currency) VALUES ('lisboa','Lisboa','{Lisbon}','PT','Europe/Lisbon','pt-PT','EUR')
    ON CONFLICT (slug) DO NOTHING RETURNING id`)).rows[0]?.id ?? null;
  assert.equal((await pool.query(`SELECT timezone FROM cities WHERE slug = 'lisboa'`)).rows[0]?.timezone, 'Europe/Lisbon');
  app = await (await import('../src/server.ts')).buildServer();
  routes = await import('../src/routes/captures.ts');
  routes.setCaptureFetcher(fakeFetch);
});
after(async () => {
  if (!enabled) return;
  routes?.setCaptureFetcher(null);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
  if (createdCity) await pool.query('DELETE FROM cities WHERE id = $1', [createdCity]);
  await app.close();
});

test('normalizeCaptureUrl: tracking stripped, private and credential links refused', async () => {
  const { normalizeCaptureUrl } = await import('../src/lib/capture.ts');
  const n = normalizeCaptureUrl(' https://Example.org./events/x?utm_source=ig&fbclid=1&id=7#top ');
  assert.equal(n.url, 'https://example.org/events/x?id=7');
  assert.deepEqual(n.removed, ['utm_source', 'fbclid']);
  assert.equal(normalizeCaptureUrl('https://lisboa.pt/a?utm_medium=x').url, 'https://lisboa.pt/a');
  const reason = (u: string) => { try { normalizeCaptureUrl(u); return 'ok'; } catch (e: any) { return e.message; } };
  assert.equal(reason('http://lisboa.pt/a'), 'not_https');
  assert.equal(reason('javascript:alert(1)'), 'not_https');
  assert.equal(reason('https://user:pw@lisboa.pt/'), 'private_url');
  assert.equal(reason('https://lisboa.pt/a?token=abc'), 'private_url');
  assert.equal(reason('https://lisboa.pt/a?X-Amz-Signature=abc'), 'private_url');
  assert.equal(reason('https://localhost/a'), 'private_url');
  assert.equal(reason('https://printer.local/a'), 'private_url');
  assert.equal(reason('https://intranet/a'), 'private_url');
  assert.equal(reason('https://10.0.0.1/a'), 'private_url');
  assert.equal(reason('https://lisboa.pt:8443/a'), 'private_url');
  assert.equal(reason('not a url'), 'invalid_url');
  // Meeting-link policy v1: room links, invitations and unprovable conference/shortener URLs get one stable reason.
  assert.equal(reason('https://meet.google.com/aaa-bbbb-ccc'), 'meeting_link');
  assert.equal(reason('https://zoom.us/j/00000000000'), 'meeting_link');
  assert.equal(reason('https://acme-synthetic.zoom.us/j/00000000000'), 'meeting_link');
  assert.equal(reason('https://teams.live.com/meet/0000000000000'), 'meeting_link');
  assert.equal(reason('https://bit.ly/synthetic000'), 'meeting_link');
  assert.equal(reason('https://www.google.com/url?q=https%3A%2F%2Fzoom.us%2Fj%2F00000000000'), 'meeting_link');
  assert.equal(reason('Join Zoom https://zoom.us/j/00000000000 Passcode: 123456'), 'meeting_link');
  assert.equal(reason('https://lisboa.pt/a#pwd=abc'), 'private_url');
  assert.equal(reason('https://zoom.us/webinar/register/WN_synthetic000'), 'ok');
  assert.equal(reason('https://' + 'a'.repeat(2050) + '.pt'), 'invalid_url');
});

test('JSON-LD Event → draft with evidence; untrusted markup is cleaned; unknowns stay unknown', async () => {
  const { findJsonLdEvent, draftFromJsonLd, missingFields } = await import('../src/lib/capture.ts');
  const ev = findJsonLdEvent(PAGE);
  const { draft, evidence } = draftFromJsonLd(ev);
  assert.equal(draft.title, 'Drag & Disco Night');
  assert.equal(draft.starts_at, '2027-06-12T22:00');
  assert.equal(draft.venue, 'Lux Frágil'); assert.equal(draft.city, 'Lisboa');
  assert.equal(draft.price, '12'); assert.equal(draft.currency, 'EUR'); assert.equal(draft.availability, 'InStock');
  assert.equal(draft.accessibility, null);
  assert.ok(evidence.some((e) => e.field === 'title' && e.source === 'jsonld'));
  assert.deepEqual(missingFields(draft), ['accessibility', 'timezone']);
  assert.equal(findJsonLdEvent('<script type="application/ld+json">{not json</script>'), null);
  const c = draftFromJsonLd({ '@type': 'Event', name: 'X', eventStatus: 'https://schema.org/EventCancelled', isAccessibleForFree: true });
  assert.equal(c.draft.cancelled, true); assert.equal(c.draft.is_free, true);
});

test('capture → draft → edit → confirm (idempotent, exactly once) → plan item; guest check never fetches', { skip }, async () => {
  const [a, b] = [await mkUser(), await mkUser()];
  const url = `https://tickets-${randomBytes(3).toString('hex')}.pt/drag-disco`;
  pages[url] = { status: 200, body: PAGE };

  // Guest preview: normalised, no match, and no outbound request.
  let fetched = 0; routes.setCaptureFetcher(async (u: string) => { fetched++; return fakeFetch(u); });
  const chk = await call('POST', '/api/v1/captures/check', null, { url: url + '?utm_source=x' });
  assert.equal(chk.statusCode, 200); assert.equal(chk.json().url, url); assert.equal(chk.json().event, null); assert.equal(fetched, 0);
  assert.equal((await call('POST', '/api/v1/captures/check', null, { url: 'https://lisboa.pt/?access_token=1' })).statusCode, 422);
  assert.equal((await call('POST', '/api/v1/captures', null, { url })).statusCode, 401);

  const r = await call('POST', '/api/v1/captures', a, { url: url + '?fbclid=zz', surface: 'android' });
  assert.equal(r.statusCode, 201, r.body);
  const cap = r.json().capture;
  assert.equal(fetched, 1);
  assert.equal(cap.state, 'draft'); assert.equal(cap.draft.title, 'Drag & Disco Night'); assert.equal(cap.draft.timezone, 'Europe/Lisbon');
  assert.ok(!JSON.stringify(cap).includes('secret page body'), 'page body is never stored');
  assert.deepEqual(r.json().removed, ['fbclid']);
  const stored = (await pool.query('SELECT url, draft::text AS d FROM captures WHERE id = $1', [cap.id])).rows[0];
  assert.equal(stored.url, url); assert.ok(!stored.d.includes('secret page body'));
  // Same link again resumes instead of duplicating.
  const again = await call('POST', '/api/v1/captures', a, { url });
  assert.equal(again.json().resumed, true); assert.equal(again.json().capture.id, cap.id);

  // Cross-account denial everywhere.
  assert.equal((await call('GET', `/api/v1/captures/${cap.id}`, b)).statusCode, 404);
  assert.equal((await call('PATCH', `/api/v1/captures/${cap.id}`, b, { revision: 1, title: 'x' })).statusCode, 404);
  assert.equal((await call('POST', `/api/v1/captures/${cap.id}/confirm`, b, { revision: 1, idempotencyKey: 'bbbbbbbbbb', newPlanTitle: 'x' })).statusCode, 404);
  assert.equal((await call('DELETE', `/api/v1/captures/${cap.id}`, b)).statusCode, 404);

  // Edit with optimistic revision; a stale revision is refused.
  const e1 = await call('PATCH', `/api/v1/captures/${cap.id}`, a, { revision: 1, venue: 'Lux', notes: 'Meet at the door' });
  assert.equal(e1.statusCode, 200); assert.equal(e1.json().capture.revision, 2);
  assert.equal((await call('PATCH', `/api/v1/captures/${cap.id}`, a, { revision: 1, venue: 'Old' })).json().error, 'stale');
  assert.equal((await call('PATCH', `/api/v1/captures/${cap.id}`, a, { revision: 2, timezone: 'Mars/Base' })).json().error, 'invalid_timezone');
  // Confirming an older revision than the reviewed one is refused.
  assert.equal((await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 1, idempotencyKey: 'k1k1k1k1k1', newPlanTitle: 'Saturday' })).json().error, 'stale');

  // Two concurrent confirms with different keys: exactly one item is written.
  const [c1, c2] = await Promise.all([
    call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 2, idempotencyKey: 'k1k1k1k1k1', newPlanTitle: 'Saturday (QA synthetic)' }),
    call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 2, idempotencyKey: 'k2k2k2k2k2', newPlanTitle: 'Saturday (QA synthetic)' }),
  ]);
  const codes = [c1.statusCode, c2.statusCode].sort();
  assert.deepEqual(codes, [201, 409]);
  const win = c1.statusCode === 201 ? c1 : c2; const lose = c1.statusCode === 201 ? c2 : c1;
  const receipt = win.json().receipt;
  assert.equal(lose.json().error, 'already_confirmed'); assert.deepEqual(lose.json().receipt, receipt);
  assert.equal(receipt.kind, 'note');
  // Replay with the winning key returns the same receipt.
  const key = win === c1 ? 'k1k1k1k1k1' : 'k2k2k2k2k2';
  const rep = await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 2, idempotencyKey: key, newPlanTitle: 'Saturday (QA synthetic)' });
  assert.equal(rep.statusCode, 200); assert.equal(rep.json().replayed, true); assert.deepEqual(rep.json().receipt, receipt);
  const items = (await pool.query('SELECT kind, note, starts_at FROM plan_items WHERE plan_id = $1', [receipt.plan_id])).rows;
  assert.equal(items.length, 1);
  assert.match(items[0].note, /Drag & Disco Night\nLux, Lisboa\nMeet at the door\nhttps:\/\/tickets-/);
  assert.equal(new Date(items[0].starts_at).toISOString(), '2027-06-12T21:00:00.000Z'); // 22:00 Lisbon summer time
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM plans WHERE owner_id = $1', [a.id])).rows[0].n, 1);
  assert.equal((await call('PATCH', `/api/v1/captures/${cap.id}`, a, { revision: 2, title: 'late' })).json().error, 'not_editable');
});

test('canonical match: OpenPride link and exact source URL; plan item follows the event; changes are visible', { skip }, async () => {
  const a = await mkUser();
  const src = `https://agenda-${randomBytes(3).toString('hex')}.pt/e/1`;
  const ev = (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, venue_name, source_url, last_verified_at)
    VALUES ($1,$2,'Capture canonical (QA synthetic)','community', now() + interval '3 days', now() + interval '3 days 2 hours','Europe/Lisbon','Lisboa','PT','published','public','Venue',$3, now()) RETURNING id, slug`,
    [`cap-${randomBytes(4).toString('hex')}`, a.id, src])).rows[0];
  let fetched = 0; routes.setCaptureFetcher(async () => { fetched++; return null; });
  const own = await call('POST', '/api/v1/captures/check', null, { url: `https://openpride.run/events/${ev.slug}?utm_campaign=x` });
  assert.equal(own.json().match, 'openpride_link'); assert.equal(own.json().event.id, ev.id);
  const r = await call('POST', '/api/v1/captures', a, { url: src + '/' });
  assert.equal(r.statusCode, 201); const cap = r.json().capture;
  assert.equal(cap.state, 'matched'); assert.equal(cap.event.id, ev.id); assert.equal(fetched, 0, 'no outbound fetch when matched');
  assert.equal((await call('PATCH', `/api/v1/captures/${cap.id}`, a, { revision: 1, title: 'x' })).json().error, 'not_editable');
  const plan = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Existing plan (QA synthetic)') RETURNING id`, [a.id])).rows[0].id;
  await pool.query("UPDATE events SET starts_at = starts_at + interval '15 minutes' WHERE id = $1", [ev.id]);
  const stale = await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: cap.revision, idempotencyKey: 'canon12345', planId: plan });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().error, 'stale');
  const c = await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: stale.json().capture.revision, idempotencyKey: 'canon12345', planId: plan });
  assert.equal(c.statusCode, 201, c.body); assert.equal(c.json().receipt.kind, 'event');
  const again = await call('POST', `/api/v1/plans/${plan}/items`, a, { kind: 'event', refId: ev.id });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().id, c.json().receipt.item_id);
  // Source facts change: the plan's continuity sees it, the member's own note is preserved.
  await pool.query(`UPDATE plan_items SET note = 'my note' WHERE id = $1`, [c.json().receipt.item_id]);
  await pool.query(`UPDATE events SET status = 'cancelled', revision = revision + 1 WHERE id = $1`, [ev.id]);
  const p = (await call('GET', `/api/v1/plans/${plan}`, a)).json();
  const item = p.items.find((i: any) => i.id === c.json().receipt.item_id);
  assert.equal(item.continuity.state, 'cancelled'); assert.equal(item.note, 'my note');
  const other = await mkUser();
  const gone = (await call('POST', '/api/v1/captures', other, { url: src })).json().capture;
  const refused = await call('POST', `/api/v1/captures/${gone.id}/confirm`, other, { revision: gone.revision, idempotencyKey: 'cancel12345', newPlanTitle: 'Closed' });
  assert.equal(refused.statusCode, 409);
  assert.equal((await pool.query('SELECT id FROM plans WHERE owner_id = $1', [other.id])).rowCount, 0);
});

test('unsupported source → manual path; handoff is short-lived, account-bound and revocable; delete discards', { skip }, async () => {
  const [a, b] = [await mkUser(), await mkUser()];
  routes.setCaptureFetcher(async () => ({ status: 200, contentType: 'text/html', body: '<html>no data</html>' }));
  const url = `https://slow-${randomBytes(3).toString('hex')}.pt/x`;
  const cap = (await call('POST', '/api/v1/captures', a, { url })).json().capture;
  assert.equal(cap.state, 'manual'); assert.ok(cap.missing.includes('title'));
  assert.equal((await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 1, idempotencyKey: 'manual1234', newPlanTitle: 'x' })).json().error, 'title_required');
  const ed = await call('PATCH', `/api/v1/captures/${cap.id}`, a, { revision: 1, title: 'Picnic (QA synthetic)', starts_at: '2027-07-01T15:00', timezone: 'Europe/Lisbon' });
  assert.equal(ed.json().capture.state, 'draft');

  const h = (await call('POST', `/api/v1/captures/${cap.id}/handoff`, a)).json();
  assert.match(h.url, /\/capture\/r\//);
  assert.equal((await call('GET', `/api/v1/captures/resume/${h.token}`, a)).json().capture.id, cap.id);
  assert.equal((await call('GET', `/api/v1/captures/resume/${h.token}`, b)).statusCode, 404, 'other account');
  assert.equal((await call('GET', `/api/v1/captures/resume/${h.token}`, null)).statusCode, 401, 'signed out must sign in first');
  assert.equal((await call('GET', '/api/v1/captures/resume/bad', a)).statusCode, 404);
  // A new handoff revokes the old reference.
  const h2 = (await call('POST', `/api/v1/captures/${cap.id}/handoff`, a)).json();
  assert.equal((await call('GET', `/api/v1/captures/resume/${h.token}`, a)).statusCode, 404);
  // Expiry.
  await pool.query(`UPDATE captures SET resume_expires_at = now() - interval '1 minute' WHERE id = $1`, [cap.id]);
  assert.equal((await call('GET', `/api/v1/captures/resume/${h2.token}`, a)).statusCode, 410);
  const h3 = (await call('POST', `/api/v1/captures/${cap.id}/handoff`, a)).json();
  assert.equal((await call('DELETE', `/api/v1/captures/${cap.id}/handoff`, a)).statusCode, 204);
  assert.equal((await call('GET', `/api/v1/captures/resume/${h3.token}`, a)).statusCode, 404, 'revoked');
  // Capture expiry.
  await pool.query(`UPDATE captures SET expires_at = now() - interval '1 minute' WHERE id = $1`, [cap.id]);
  assert.equal((await call('GET', `/api/v1/captures/${cap.id}`, a)).statusCode, 410);
  assert.equal((await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 2, idempotencyKey: 'expired123', newPlanTitle: 'x' })).statusCode, 410);
  // Discard deletes the row.
  assert.equal((await call('DELETE', `/api/v1/captures/${cap.id}`, a)).statusCode, 204);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM captures WHERE id = $1', [cap.id])).rows[0].n, 0);
  // Provider outage (fetch throws/null) still gives a manual capture, never a 500.
  routes.setCaptureFetcher(async () => { throw new Error('down'); });
  const out = await call('POST', '/api/v1/captures', a, { url: `https://down-${randomBytes(3).toString('hex')}.pt/` });
  assert.equal(out.statusCode, 201); assert.equal(out.json().capture.state, 'manual');
  // Account deletion removes captures (cascade).
  await pool.query('DELETE FROM users WHERE id = $1', [a.id]);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM captures WHERE owner_id = $1', [a.id])).rows[0].n, 0);
});

test('staff: failed and stale captures are listed redacted; scoped retry fills only empty untouched fields; audited', { skip }, async () => {
  routes.setCaptureFetcher(fakeFetch); // an earlier test leaves a throwing fetcher installed
  const member = await mkUser(); const mod = await mkUser('{member,moderator}');
  const host = `staff-${randomBytes(3).toString('hex')}.pt`;
  const url = `https://${host}/agenda/evento-privado-123`;
  // Source down at intake → manual capture (a "failed" one).
  pages[url] = null;
  const cap = (await call('POST', '/api/v1/captures', member, { url })).json().capture;
  assert.equal(cap.state, 'manual');
  // Members cannot use staff tools.
  assert.equal((await call('GET', '/api/v1/admin/captures', member)).statusCode, 403);
  const list = (await call('GET', '/api/v1/admin/captures', mod)).json();
  const row = list.captures.find((c: any) => c.id === cap.id);
  assert.ok(row, 'failed capture listed'); assert.equal(row.failed, true); assert.equal(row.host, host);
  assert.ok(list.counts.failed >= 1);
  // Redaction: no owner, no URL path, no draft values.
  const raw = JSON.stringify(row);
  assert.ok(!raw.includes('evento-privado') && !raw.includes(member.id) && !('url' in row) && !('draft' in row) && !('owner_id' in row));
  assert.match(row.path_hash, /^[0-9a-f]{10}$/);
  // The member fills in the venue; the source then comes back.
  const ed = (await call('PATCH', `/api/v1/captures/${cap.id}`, member, { revision: 1, venue: 'Member venue' })).json().capture;
  assert.equal(ed.revision, 2);
  pages[url] = { status: 200, body: PAGE };
  const r = await call('POST', `/api/v1/admin/captures/${cap.id}/retry`, mod);
  assert.equal(r.statusCode, 200);
  const body = r.json();
  assert.equal(body.result, 'filled');
  assert.ok(body.fields.includes('title') && body.fields.includes('starts_at'));
  assert.ok(!body.fields.includes('venue'), 'member-edited field never overwritten');
  const after = (await call('GET', `/api/v1/captures/${cap.id}`, member)).json().capture;
  assert.equal(after.draft.venue, 'Member venue'); assert.equal(after.draft.title, 'Drag & Disco Night');
  assert.equal(after.revision, 3, 'revision bumps so open clients see the change');
  // Rate limited per capture.
  assert.equal((await call('POST', `/api/v1/admin/captures/${cap.id}/retry`, mod)).statusCode, 429);
  // Audit trail, without URL or draft values.
  const hist = (await call('GET', `/api/v1/admin/captures/${cap.id}/history`, mod)).json().events;
  assert.equal(hist[0].action, 'admin.capture_retry'); assert.equal(hist[0].meta.result, 'filled'); assert.equal(hist[0].meta.host, host);
  assert.ok(!JSON.stringify(hist).includes('evento-privado'));
  // Stale filter and non-retryable states.
  await pool.query(`UPDATE captures SET updated_at = now() - interval '4 days' WHERE id = $1`, [cap.id]);
  assert.ok((await call('GET', '/api/v1/admin/captures?filter=stale', mod)).json().captures.some((c: any) => c.id === cap.id));
  await pool.query(`UPDATE captures SET state = 'confirmed' WHERE id = $1`, [cap.id]);
  await pool.query(`DELETE FROM rate_limits WHERE bucket = $1`, [`admin-capture-retry:${cap.id}`]);
  const nr = await call('POST', `/api/v1/admin/captures/${cap.id}/retry`, mod);
  assert.equal(nr.statusCode, 409);
  assert.equal((await call('POST', '/api/v1/admin/captures/not-a-uuid/retry', mod)).statusCode, 404);
});

test('Concierge save_link: link in chat → deterministic suggestion; exact confirmation saves once; dates never moved', { skip }, async () => {
  routes.setCaptureFetcher(fakeFetch);
  const { startWorkflow, confirmWorkflow } = await import('../src/ai/workflows.ts');
  const a = await mkUser();
  // Chat: a link is detected in code (no model call) and pointed at save_link with the link and the day word.
  const chat = await call('POST', '/api/v1/concierge', a, { message: 'guarda isto para sábado https://example.org/x?utm_source=ig', locale: 'pt-PT' });
  assert.equal(chat.statusCode, 200, chat.body);
  assert.equal(chat.json().suggestedWorkflow, 'save_link'); assert.equal(chat.json().ai, false);
  assert.deepEqual(chat.json().suggestedInput, { url: 'https://example.org/x?utm_source=ig', when: 'sat' });

  // Verified event: proposal carries the event id; a different requested day is flagged, never applied to the event.
  const src = `https://agenda-${randomBytes(3).toString('hex')}.pt/e/2`;
  const ev = (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, ends_at, timezone, city, country, status, visibility, source_url, last_verified_at)
    VALUES ($1,$2,'Save link event (QA synthetic)','community', '2030-06-14 20:00+01', '2030-06-14 23:00+01','Europe/Lisbon','Lisboa','PT','published','public',$3, now()) RETURNING id`,
    [`sl-${randomBytes(4).toString('hex')}`, a.id, src])).rows[0];
  const s: any = await startWorkflow('save_link', a.id, { url: src + '?fbclid=1', date: '2030-06-15' }, { locale: 'en' });
  const run = s.run;
  assert.equal(run.state, 'awaiting_confirmation', JSON.stringify(run.output ?? run.error));
  assert.equal(run.output.findings.eventDate, '2030-06-14'); assert.equal(run.output.findings.dateMismatch, true);
  assert.match(run.output.reply, /not 2030-06-15/);
  const prop = run.output.proposals[0];
  assert.equal(prop.tool, 'captures.save_to_plan'); assert.equal(prop.input.eventId, ev.id); assert.equal(prop.input.startsOn, '2030-06-15');
  assert.equal((await pool.query(`SELECT count(*)::int AS n FROM captures WHERE owner_id = $1`, [a.id])).rows[0].n, 0, 'nothing stored before confirmation');
  assert.equal((await confirmWorkflow(run.id, a.id, undefined, 'f'.repeat(64)) as any).error, 'confirmation_mismatch');
  const done: any = await confirmWorkflow(run.id, a.id, undefined, run.confirm_digest);
  assert.equal(done.run.state, 'completed', JSON.stringify(done.run.error));
  const res = done.run.receipt.actions[0];
  assert.equal(res.verification.ok, true); assert.equal(res.result.kind, 'event');
  const cap = (await pool.query(`SELECT state, source_surface, receipt FROM captures WHERE owner_id = $1`, [a.id])).rows;
  assert.equal(cap.length, 1); assert.equal(cap[0].state, 'confirmed'); assert.equal(cap[0].source_surface, 'concierge');
  const plan = (await pool.query(`SELECT starts_on::text AS d, owner_id FROM plans WHERE id = $1`, [cap[0].receipt.plan_id])).rows[0];
  assert.equal(plan.d, '2030-06-15'); assert.equal(plan.owner_id, a.id);
  assert.equal((await pool.query(`SELECT starts_at FROM events WHERE id = $1`, [ev.id])).rows[0].starts_at.toISOString(), '2030-06-14T19:00:00.000Z', 'event date unchanged');
  // Same link again: already saved, no second proposal.
  const again: any = await startWorkflow('save_link', a.id, { url: src }, { locale: 'en' });
  assert.equal(again.run.output.outcome, 'answered'); assert.equal(again.run.output.proposals.length, 0);

  // Unmatched page with event data → draft facts with evidence → saved as a plan note into an existing plan.
  const page = `https://example-${randomBytes(3).toString('hex')}.org/agenda/1`; pages[page] = { status: 200, body: PAGE };
  const existing = (await pool.query(`INSERT INTO plans(owner_id, title) VALUES ($1,'Existing (QA synthetic)') RETURNING id`, [a.id])).rows[0].id;
  const d: any = await startWorkflow('save_link', a.id, { url: page, planId: existing }, { locale: 'en' });
  assert.equal(d.run.state, 'awaiting_confirmation', JSON.stringify(d.run.output));
  assert.equal(d.run.output.proposals[0].input.draft.title, 'Drag & Disco Night'); assert.equal(d.run.output.proposals[0].input.newPlanTitle, null);
  const dd: any = await confirmWorkflow(d.run.id, a.id, undefined, d.run.confirm_digest);
  assert.equal(dd.run.state, 'completed', JSON.stringify(dd.run.error)); assert.equal(dd.run.receipt.actions[0].result.kind, 'note');
  assert.equal(dd.run.receipt.actions[0].result.planId, existing);

  // Unreadable page: no proposal, the member is sent to the capture screen; private/credential links are refused.
  const none = `https://example-${randomBytes(3).toString('hex')}.org/nothing`; pages[none] = { status: 200, body: '<html>nothing</html>' };
  const m: any = await startWorkflow('save_link', a.id, { url: none }, { locale: 'en' });
  assert.equal(m.run.output.outcome, 'needs_input'); assert.deepEqual(m.run.output.missing, ['title']); assert.match(m.run.output.findings.captureUrl, /^\/capture\?url=/);
  const bad: any = await startWorkflow('save_link', a.id, { url: 'http://127.0.0.1/admin' }, { locale: 'en' });
  assert.equal(bad.error, 'invalid_input'); // rejected before persisting the run or any step
  // Another account cannot confirm someone else's run.
  const b = await mkUser();
  const s2: any = await startWorkflow('save_link', a.id, { url: page + '?again=1' }, { locale: 'en' });
  assert.equal((await confirmWorkflow(s2.run.id, b.id, undefined, s2.run.confirm_digest) as any).error, 'not_found');
});

test('meeting-link policy: refused before fetch/AI/storage; Concierge keeps nothing; legacy rows cannot reach a plan', { skip }, async () => {
  const a = await mkUser();
  let fetched = 0; routes.setCaptureFetcher(async () => { fetched++; return null; });
  const before = Number((await pool.query('SELECT count(*) FROM captures WHERE owner_id = $1', [a.id])).rows[0].count);
  for (const url of ['https://meet.google.com/aaa-bbbb-ccc', 'https://us06web.zoom.us/j/00000000000', 'Join Zoom https://zoom.us/j/00000000000 Passcode: 123456']) {
    for (const [path, who] of [['/api/v1/captures/check', null], ['/api/v1/captures', a]] as const) {
      const r = await call('POST', path, who, { url });
      assert.equal(r.statusCode, 422, path); assert.deepEqual(r.json(), { error: 'meeting_link', hint: 'Use the public event page' });
      assert.ok(!r.body.includes('zoom.us/j') && !r.body.includes('aaa-bbbb'));
    }
  }
  assert.equal(fetched, 0);
  assert.equal(Number((await pool.query('SELECT count(*) FROM captures WHERE owner_id = $1', [a.id])).rows[0].count), before);

  const c = await call('POST', '/api/v1/concierge', a, { message: 'save this for Saturday https://zoom.us/j/00000000000?pwd=synthetic', locale: 'en' });
  assert.equal(c.statusCode, 200); assert.equal(c.json().error, 'meeting_link'); assert.equal(c.json().runId, null); assert.equal(c.json().suggestedWorkflow, null);
  assert.ok(!c.body.includes('zoom.us'));
  assert.equal(Number((await pool.query(`SELECT count(*) FROM agent_runs WHERE user_id = $1 AND messages::text ILIKE '%zoom%'`, [a.id])).rows[0].count), 0);

  // A row stored before the policy existed is re-validated at confirmation and never becomes a plan note.
  const legacy = (await pool.query(`INSERT INTO captures(owner_id, contract_version, url, url_host, state, draft, missing, evidence, source_surface, expires_at)
    VALUES ($1, 1, 'https://zoom.us/j/00000000000', 'zoom.us', 'draft', $2, '{}', '[]', 'web', now() + interval '1 day') RETURNING id`,
    [a.id, JSON.stringify({ title: 'Legacy (QA synthetic)', notes: '' })])).rows[0].id;
  const r = await call('POST', `/api/v1/captures/${legacy}/confirm`, a, { revision: 1, idempotencyKey: 'legacy0001', newPlanTitle: 'Legacy (QA synthetic)' });
  assert.equal(r.statusCode, 422, r.body); assert.equal(r.json().error, 'meeting_link');
  assert.equal(Number((await pool.query(`SELECT count(*) FROM plan_items pi JOIN plans p ON p.id = pi.plan_id WHERE p.owner_id = $1`, [a.id])).rows[0].count), 0);
  await pool.query('DELETE FROM captures WHERE id = $1', [legacy]);
  routes.setCaptureFetcher(fakeFetch);
});

test('Link policy v2 refuses non-public captures before fetch, persistence and chat history', { skip }, async (t) => {
  let fetched = 0;
  routes.setCaptureFetcher(async () => { fetched++; return null; });
  t.after(() => routes.setCaptureFetcher(fakeFetch));
  const a = await mkUser();
  for (const url of ['https://service.onion/event', 'https://localhost.localdomain/event', 'https://router.home.arpa/', 'https://dev.openpride.run/e']) {
    for (const [path, viewer] of [['/captures/check', null], ['/captures/check', a], ['/captures', a]] as const) {
      const response = await call('POST', '/api/v1' + path, viewer, { url });
      assert.equal(fetched, 0, path + ' fetched ' + url);
      assert.equal(response.statusCode, 422);
      assert.equal(response.json().error, 'private_url');
    }
    assert.equal((await call('POST', '/api/v1/concierge', a, { message: 'Save ' + url })).statusCode, 422);
  }
  assert.equal((await pool.query('SELECT 1 FROM captures WHERE owner_id=$1', [a.id])).rowCount, 0);
  assert.equal((await pool.query('SELECT 1 FROM agent_runs WHERE user_id=$1', [a.id])).rowCount, 0);
});

test('Concierge never silently drops Porto or offers a cancelled event', { skip }, async () => {
  const a = await mkUser();
  const { runConcierge } = await import('../src/ai/agents.ts');
  const ev = (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, timezone, city, country, status, visibility, venue_name, family_friendly, alcohol_free)
    VALUES ($1,$2,'Synthetic family event','community', now() + interval '3 days','Europe/Lisbon','Lisboa','PT','published','public','Venue',true,true) RETURNING id`,
    ['porto-' + randomBytes(4).toString('hex'), a.id])).rows[0];
  const { en } = await import('../../../packages/shared/src/i18n/en.ts');
  const { pt } = await import('../../../packages/shared/src/i18n/pt-PT.ts');
  const { es } = await import('../../../packages/shared/src/i18n/es.ts');
  const prompts = [['en', en.home.conciergeEx2], ['pt-PT', pt.home.conciergeEx2], ['es', es.home.conciergeEx2]] as const;
  for (const [locale, prompt] of prompts) {
    const search = () => runConcierge(prompt, { locale, city: 'Lisboa' });
    await pool.query("UPDATE events SET city='Lisboa', status='published', alcohol_free=true WHERE id=$1", [ev.id]);
    const empty = await search();
    assert.equal(empty.events.length, 0, prompt);
    assert.equal(empty.intent.city, 'Porto');
    assert.equal(empty.intent.free_only, false);
    assert.match(empty.reply, /Porto/);
    await pool.query("UPDATE events SET city='Porto' WHERE id=$1", [ev.id]);
    const found = await search();
    assert.equal(found.events[0].id, ev.id);
    assert.match(found.reply, /family-friendly, alcohol-free|para famílias, sem álcool|para familias, sin alcohol/);
    await pool.query("UPDATE events SET alcohol_free=false WHERE id=$1", [ev.id]);
    assert.equal((await search()).events.length, 0);
    await pool.query("UPDATE events SET alcohol_free=true, status='cancelled' WHERE id=$1", [ev.id]);
    assert.equal((await search()).events.length, 0);
  }
  assert.equal((await app.inject({ method: "GET", url: `/api/v1/events/${ev.id}/calendar.ics` })).statusCode, 410);
  const ask = async (message: string, city: string, language: string) => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/concierge', headers: { 'accept-language': language },
      payload: { message, city, tz: 'Europe/Lisbon' } });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().ai, false);
    return r.json();
  };
  const weekend = 'Plan my weekend in Lisbon, alcohol-free';
  const empty = await ask(weekend, 'Porto', 'en-US');
  assert.match(empty.reply, /I found no matching events/);
  assert.equal(empty.intent.city, 'Lisboa');
  assert.equal(new Date(empty.intent.date_to).getUTCDay(), 0);
  await pool.query(`UPDATE events SET status='published', city='Lisboa', price_status='paid', cost_min=12,
    starts_at=($2::date + time '23:59') AT TIME ZONE timezone WHERE id=$1`, [ev.id, empty.intent.date_to]);
  for (const prompt of [weekend, 'Planeia o meu fim de semana em Lisboa, sem álcool', 'Planifica mi fin de semana en Lisboa, sin alcohol']) {
    assert.equal((await ask(prompt, 'Porto', 'en')).events[0]?.id, ev.id, prompt);
  }
  await pool.query("UPDATE events SET starts_at=starts_at+interval '1 minute' WHERE id=$1", [ev.id]);
  assert.equal((await ask(weekend, 'Porto', 'en')).events.length, 0);
  await pool.query("UPDATE events SET city='Porto', starts_at=now()+interval '3 days' WHERE id=$1", [ev.id]);
  assert.equal((await ask('Free family events in Porto', 'Lisboa', 'en')).events.length, 0);
  await pool.query("UPDATE events SET price_status='free', cost_min=0 WHERE id=$1", [ev.id]);
  for (const prompt of ['Free family events in Porto', 'Eventos gratuitos para famílias no Porto', 'Eventos gratuitos para familias en Oporto']) {
    assert.equal((await ask(prompt, 'Lisboa', 'en')).events[0]?.id, ev.id, prompt);
  }
  await pool.query('DELETE FROM events WHERE id=$1', [ev.id]);
});

test('shared schedule chooses first eligible date, exact choice and receipt stay bound to that slot', { skip }, async () => {
  const a = await mkUser();
  const src = `https://agenda-${randomBytes(4).toString('hex')}.pt/dates`;
  const series = (await pool.query("INSERT INTO event_series(title) VALUES ('Capture dates') RETURNING id, public_id")).rows[0];
  try {
    const rows = (await pool.query(`INSERT INTO events(slug, created_by, title, category, starts_at, timezone, city, country, status, visibility, source_url, series_id)
      SELECT 'cap-' || gen_random_uuid(), $1, 'Calendar', 'community', now()+ n * interval '1 day', 'Europe/Lisbon','Lisboa','PT','published','public',$2,$3
      FROM unnest(ARRAY[-1,1,2,3,4]) AS n RETURNING id,slug`, [a.id,src,series.id])).rows;
    await pool.query("UPDATE events SET stale_hidden_at = now() WHERE id=$1",[rows[1].id]);
    await pool.query("UPDATE events SET status='cancelled' WHERE id=$1",[rows[2].id]);
    const check = (await call('POST','/api/v1/captures/check',null,{url:src})).json();
    assert.equal(check.event.id,rows[3].id);
    assert.equal(check.event.series_public_id,series.public_id);
    const capture = async (slug:string) => (await call('POST','/api/v1/captures',a,{url:`https://openpride.run/events/${slug}`})).json().capture;
    const confirm = (c:any) => call('POST',`/api/v1/captures/${c.id}/confirm`,a,{revision:c.revision,idempotencyKey:'confirmed-slot',newPlanTitle:'Calendar'});
    for (const n of [0,2,3]) {
      const c = await capture(rows[n].slug);
      if (n === 3) await pool.query('UPDATE events SET stale_hidden_at=now() WHERE id=$1',[c.event.id]);
      assert.equal((await confirm(c)).statusCode,409);
    }
    const exact = await capture(rows[4].slug);
    const receipt = (await confirm(exact)).json().receipt;
    assert.equal(receipt.event_id,rows[4].id);
    assert.deepEqual((await confirm(exact)).json().receipt,receipt);
  } finally {
    await pool.query('DELETE FROM events WHERE series_id=$1',[series.id]);
    await pool.query('DELETE FROM event_series WHERE id=$1',[series.id]);
  }
});

test('private inbox checks source changes once per revision and never shares across members', { skip }, async () => {
  const { refreshPrivate } = await import('../src/lib/privateInbox.ts');
  routes.setCaptureFetcher(fakeFetch);
  const a = await mkUser(), b = await mkUser();
  const url = 'https://example.org/pride/private';
  pages[url] = { status:200, body:PAGE };
  const path = '/api/v1/me/inbox';
  const request = {kind:'link', value:url, idempotencyKey:crypto.randomUUID()};
  const saved = (await call('POST',path,a,request)).json();
  assert.ok(saved.id);
  assert.deepEqual((await call('GET',path,b)).json().items,[]);
  await call('DELETE',path+'/'+saved.id,b);
  assert.equal((await call('POST',path,a,{...request,value:'https://example.org/other'})).statusCode,409);
  assert.equal((await call('POST',path,a,{...request,idempotencyKey:crypto.randomUUID(),value:'https://127.0.0.1/'})).statusCode,400);
  const { deliverInboxHook } = await import('../src/lib/planHooks.ts');
  const endpoint = 'https://receiver.example.org/inbox';
  const secret = randomBytes(32).toString('hex');
  process.env.INBOX_HOOK_SECRET = secret;
  process.env.INBOX_HOOK_URL = endpoint;
  const token = (await pool.query(`INSERT INTO agent_tokens(user_id,label,token_hash,prefix,scopes,expires_at)
    VALUES ($1,'Inbox test',$2,'opat_test1','{inbox:read}', now()+interval '1 hour') RETURNING id`,[a.id,sha(secret)])).rows[0];
  const hook = '/api/v1/me/agent-tokens/'+token.id+'/inbox-hook';
  const enable = {consent:true,endpoint};
  assert.equal((await call('PUT',hook,b,enable)).statusCode,404);
  const sub = (await call('PUT',hook,a,enable)).json().subscription;
  assert.ok(sub);
  assert.equal((await call('PUT',hook,a,enable)).json().subscription,sub);
  pages[url] = { status:200, body:PAGE.replace('Lux Frágil','Changed venue').replace('"12"','"19"') };
  for (let i=0;i<2;i++) {
    await pool.query('UPDATE private_inbox SET check_after=now() WHERE id=$1',[saved.id]);
    await refreshPrivate();
  }
  const queued = await pool.query("DELETE FROM outbox WHERE topic='inbox.changed' AND payload->>'subscription'=$1 RETURNING payload",[sub]);
  assert.equal(queued.rowCount,1);
  const delivery = queued.rows[0].payload;
  const received: string[] = [];
  const send = async (url: URL, raw:string, sig:string) => {
    assert.equal(url.href,endpoint);
    assert.equal(sig,createHmac('sha256',secret).update(raw).digest('hex'));
    const data=JSON.parse(raw);
    assert.deepEqual(data,{type:'inbox.changed',subscription:sub,delivery:delivery.delivery,timestamp:data.timestamp});
    received.push(data.delivery);
  };
  await deliverInboxHook(pool,delivery,send);
  await deliverInboxHook(pool,delivery,send);
  assert.equal((await call('PUT',hook,a,{consent:false})).statusCode,200);
  await deliverInboxHook(pool,delivery,send);
  assert.deepEqual(received,[delivery.delivery,delivery.delivery]);
  delete process.env.INBOX_HOOK_SECRET;
  delete process.env.INBOX_HOOK_URL;
  const [card] = (await call('GET',path,a)).json().items;
  const actions = path+'/'+saved.id;
  assert.equal((await call('POST',actions+'/suggest',a,{})).statusCode,400);
  assert.equal((await call('POST',actions+'/suggest',b,{consent:true})).statusCode,404);
  assert.equal((await call('POST',actions+'/suggest',a,{consent:true})).json().suggested,true);
  assert.equal((await call('POST',actions+'/plan',b,{})).statusCode,404);
  const plan = await call('POST',actions+'/plan',a,{});
  assert.ok(plan.json().planId,plan.body);
  assert.deepEqual((await call('POST',actions+'/plan',a,{})).json(),plan.json());
  assert.equal((await call('POST',path+'/poster',a,{idempotencyKey:crypto.randomUUID(),mime:'image/jpeg',value:'YWJj'})).statusCode,400);
  assert.equal(card.revision,2);
  assert.equal(card.facts.venue,'Changed venue');
  const alerts = await pool.query("SELECT payload FROM notifications WHERE user_id=$1 AND kind='inbox.changed'",[a.id]);
  assert.equal(alerts.rowCount,1);
  assert.deepEqual(alerts.rows[0].payload.fields,['venue','price']);
  const history='/api/v1/me/notifications?category=events&unread=1';
  const changes=async (user:typeof a) => (await call('GET',history,user)).json().notifications
    .filter((n:{kind:string})=>n.kind==='inbox.changed');
  assert.equal((await changes(a))[0].payload.itemId,saved.id);
  assert.deepEqual(await changes(b),[]);
  await pool.query(`INSERT INTO private_inbox(user_id,request_id,digest,kind,facts)
    SELECT $1,gen_random_uuid(),i::text,'invite','{}' FROM generate_series(1,50) i`,[a.id]);
  const focus=path+'?focus='+saved.id;
  assert.equal((await call('GET',path+'?focus=bad',a)).statusCode,400);
  assert.deepEqual((await call('GET',focus,b)).json().items,[]);
  assert.equal((await call('GET',focus,a)).json().items[0].id,saved.id);
  assert.equal((await call('DELETE',actions,a)).statusCode,204);
  assert.deepEqual(await changes(a),[]);
  const ics = ['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:inbox','SUMMARY:Calendar fixture','DTSTART:20270612T190000Z','END:VEVENT','END:VCALENDAR'].join('\r\n');
  const calendar = await call('POST',path,a,{kind:'ics',value:ics,idempotencyKey:crypto.randomUUID()});
  assert.ok(calendar.json().id,calendar.body);
});

test('an unlisted public link can be suggested without the member, and staff close it or block the site', { skip }, async () => {
  const a = await mkUser(); const b = await mkUser();
  const site = `suggest-${randomBytes(4).toString('hex')}.example.org`;
  const save = async (path: string) => (await call('POST', '/api/v1/captures', a, { url: `https://${site}/${path}?utm_source=ig` })).json().capture;
  const suggest = (id: string, u: any = a, body: unknown = { consent: true }) => call('POST', `/api/v1/captures/${id}/suggest`, u, body);
  const film = await save('film-night');
  assert.equal((await suggest(film.id, a, {})).statusCode, 400, 'nothing is sent without a clear yes');
  assert.equal((await suggest(film.id, b)).statusCode, 404);
  assert.deepEqual((await suggest(film.id)).json(), { suggested: true });
  assert.equal((await suggest(film.id)).statusCode, 200, 'twice is harmless');
  const rows = async () => (await pool.query('SELECT * FROM source_suggestions WHERE host = $1 ORDER BY public_url', [site])).rows;
  const [row] = await rows();
  assert.equal(row.public_url, `https://${site}/film-night`);
  assert.equal(new Date(row.submitted_at).getTime() % 60000, 0, 'only the day is kept');
  assert.ok(!JSON.stringify(row).includes(a.id));
  const trail = await pool.query(`SELECT 1 FROM audit_events WHERE actor_id = $1 AND action LIKE '%suggest%'`, [a.id]);
  assert.equal(trail.rowCount, 0);
  const query = (await call('POST', '/api/v1/captures', a, { url: `https://${site}/party?guest=42` })).json().capture;
  assert.equal((await suggest(query.id)).statusCode, 422, 'a link with a query may be private');

  await suggest((await save('market')).id);
  const staff = await mkUser('{member,moderator}');
  const list = '/api/v1/admin/source-suggestions';
  assert.equal((await call('POST', `${list}/${row.id}`, a, { status: 'blocked' })).statusCode, 403);
  assert.equal((await call('GET', list, staff)).json().items.filter((x: any) => x.host === site).length, 2);
  assert.equal((await call('POST', `${list}/${row.id}`, staff, { status: 'blocked' })).statusCode, 200);
  assert.equal((await call('POST', `${list}/${row.id}`, staff, { status: 'listed' })).statusCode, 409);
  assert.deepEqual((await rows()).map((x: any) => x.status), ['blocked', 'dismissed']);
  assert.equal((await suggest((await save('another')).id)).statusCode, 200);
  assert.equal((await rows()).length, 2, 'a blocked site adds nothing');
});

test('untrusted source times cannot crash a private plan',async()=>{
  const {toInstant}=await import('../src/routes/captures.ts');
  assert.equal(toInstant('invalidZ',null),null);
  assert.equal(toInstant('2027-07-01T20:00','Bad/Zone'),null);
  assert.equal(toInstant('2027-07-01T20:00:30','Europe/Lisbon'),'2027-07-01T19:00:30.000Z');
});

test('EuroPride follows deduplicate across clients, isolate members and alert once per date change', {skip}, async()=>{
  const {refreshPrivate} = await import('../src/lib/privateInbox.ts');
  const {turin,seasonRange} = await import('../src/lib/season.ts');
  routes.setCaptureFetcher(fakeFetch);
  const a = await mkUser(), b = await mkUser();
  const heading = (day:number) => '<span class="elementor-heading-title elementor-size-default">June 18 - '+day+', 2027</span>';
  assert.equal(seasonRange(turin,heading(31)),null);
  assert.equal(seasonRange('https://example.org/',heading(26)),null);
  pages[turin] = {status:200,body:heading(26)};
  const path = '/api/v1/me/inbox';
  const follow = async () => (await call('POST',path,a,{kind:'link',value:turin,idempotencyKey:crypto.randomUUID()})).json().id;
  const id = await follow();
  assert.ok(id);
  assert.equal(await follow(),id);
  assert.deepEqual((await call('GET',path,b)).json().items,[]);
  const card = (await call('GET',path,a)).json().items[0];
  assert.equal(card.facts.ends_at,'2027-06-26');
  const created=await call('POST',path+'/'+id+'/plan',a,{});
  const planId=created.json().planId;
  assert.ok(planId,created.body);
  const trip='/api/v1/plans/'+planId;
  const leg={kind:'note',note:'Torino → Milano',startsAt:'2027-06-18T23:45:00+02:00',endsAt:'2027-06-19T01:00:00+02:00'};
  assert.equal((await call('POST',trip+'/items',b,leg)).statusCode,404);
  const added=await call('POST',trip+'/items',a,leg);
  assert.ok(added.json().id,added.body);
  const saved=(await call('GET',trip,a)).json().items.find((i:{id:string})=>i.id===added.json().id);
  assert.equal(saved.note,leg.note);
  assert.equal(Date.parse(saved.starts_at),Date.parse(leg.startsAt));
  assert.equal(Date.parse(saved.ends_at),Date.parse(leg.endsAt));
  assert.doesNotMatch((await call('GET',trip+'/calendar.ics',a)).body,/Milano/);
  // A correction to the zone alone can move a trip by hours.
  await pool.query("UPDATE private_inbox SET facts=facts || jsonb_build_object('timezone','Europe/Lisbon'), check_after=now() WHERE id=$1",[id]);
  await refreshPrivate();
  const correction=await pool.query("SELECT payload FROM notifications WHERE user_id=$1 AND kind='inbox.changed'",[a.id]);
  assert.equal(correction.rowCount,1);
  assert.deepEqual(correction.rows[0].payload.fields,['timezone']);
  pages[turin].body=heading(27);
  for(let i=0;i<2;i++) {
    await pool.query('UPDATE private_inbox SET check_after=now() WHERE id=$1',[id]);
    await refreshPrivate();
  }
  const alerts=await pool.query("SELECT payload FROM notifications WHERE user_id=$1 AND kind='inbox.changed'",[a.id]);
  assert.equal(alerts.rowCount,2);
  assert.deepEqual(alerts.rows.find((r:{payload:{revision:number}})=>r.payload.revision===3)?.payload.fields,['ends_at']);
});

test('inbox calendar file: plan keeps its date, venue and zone; all-day events stay dates', { skip }, async () => {
  const a = await mkUser();
  const path = '/api/v1/me/inbox';
  const ics = (...lines: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:' + crypto.randomUUID(), ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const save = async (value: string) => {
    const r = await call('POST', path, a, { kind: 'ics', value, idempotencyKey: crypto.randomUUID() });
    assert.equal(r.statusCode, 200, r.body);
    return (await call('GET', path, a)).json().items.find((x: any) => x.id === r.json().id);
  };
  const toPlan = async (id: string, body: object = {}) => {
    const { planId } = (await call('POST', `${path}/${id}/plan`, a, body)).json();
    const d = (await call('GET', `/api/v1/plans/${planId}`, a)).json();
    return { ...d, days: [d.plan.starts_on, d.plan.ends_on] };
  };
  const venue = 'Centro LGBTI+, Rua dos Fanqueiros 40, Lisboa';
  const evening = await save(ics('SUMMARY:Queer Poetry Evening', 'DTSTART:20270110T233000Z', 'DTEND:20270111T013000Z', `LOCATION:${venue.replaceAll(',', '\\,')}`));
  assert.equal(evening.facts.starts_at, '2027-01-10T23:30:00.000Z');
  const p = await toPlan(evening.id);
  assert.deepEqual(p.days.map((x: string) => x.slice(0, 10)), ['2027-01-10', '2027-01-10'], 'a late night stays on the evening it began');
  assert.equal(p.items[0].venue_name, venue); assert.equal(p.items[0].note.split('\n')[0], 'Queer Poetry Evening');
  // The member's own zone decides the calendar date when the file only gives UTC.
  const madrid = await toPlan((await save(ics('SUMMARY:Late UTC', 'DTSTART:20270110T233000Z'))).id, { timezone: 'Europe/Madrid' });
  assert.equal(madrid.days[0].slice(0, 10), '2027-01-11'); assert.equal(madrid.items[0].timezone, 'Europe/Madrid'); assert.equal(madrid.plan.timezone, 'Europe/Madrid');
  // A named zone in the file wins.
  const named = await toPlan((await save(ics('SUMMARY:Berlin night', 'DTSTART;TZID=Europe/Berlin:20270110T200000', 'DTEND;TZID=Europe/Berlin:20270110T220000'))).id, { timezone: 'Europe/Lisbon' });
  assert.equal(named.items[0].timezone, 'Europe/Berlin'); assert.equal(new Date(named.items[0].starts_at).toISOString(), '2027-01-10T19:00:00.000Z');
  const days = await save(ics('SUMMARY:Pride weekend', 'DTSTART;VALUE=DATE:20270612', 'DTEND;VALUE=DATE:20270614'));
  assert.deepEqual([days.facts.starts_at, days.facts.ends_at, days.facts.timezone], ['2027-06-12', '2027-06-13', null]);
  const weekend = await toPlan(days.id);
  assert.deepEqual(weekend.days.map((x: string) => x.slice(0, 10)), ['2027-06-12', '2027-06-13']);
  assert.equal(weekend.items[0].starts_at, null, 'no invented time');
});
