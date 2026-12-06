import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
// OP-EVO-2026-12-07-01 §2: capture and continuation contract v1.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
process.env.AI_GATEWAY_URL = '';

let app: any; let pool: any; let routes: any;
const users: string[] = [];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
async function mkUser(roles = '{member}') {
  const id = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles, email_verified_at) VALUES ($1,'Capture test (QA synthetic)','real',$2, now()) RETURNING id`,
    [`capture-${randomBytes(4).toString('hex')}@mail.pt`, roles])).rows[0].id;
  users.push(id);
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [sha(raw), id, csrf]);
  return { id, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf } };
}
const call = (method: string, url: string, u: any, payload?: unknown) => app.inject({ method, url, headers: u?.headers, payload });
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
  app = await (await import('../src/server.ts')).buildServer();
  routes = await import('../src/routes/captures.ts');
  routes.setCaptureFetcher(fakeFetch);
});
after(async () => {
  if (!enabled) return;
  routes?.setCaptureFetcher(null);
  await pool.query('DELETE FROM events WHERE created_by = ANY($1)', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [users]);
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
  const c = await call('POST', `/api/v1/captures/${cap.id}/confirm`, a, { revision: 1, idempotencyKey: 'canon12345', planId: plan });
  assert.equal(c.statusCode, 201, c.body); assert.equal(c.json().receipt.kind, 'event');
  // Source facts change: the plan's continuity sees it, the member's own note is preserved.
  await pool.query(`UPDATE plan_items SET note = 'my note' WHERE id = $1`, [c.json().receipt.item_id]);
  await pool.query(`UPDATE events SET status = 'cancelled', revision = revision + 1 WHERE id = $1`, [ev.id]);
  const p = (await call('GET', `/api/v1/plans/${plan}`, a)).json();
  const item = p.items.find((i: any) => i.id === c.json().receipt.item_id);
  assert.equal(item.continuity.state, 'cancelled'); assert.equal(item.note, 'my note');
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
