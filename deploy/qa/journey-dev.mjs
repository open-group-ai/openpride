// Signed-in synthetic journey for the DEVELOPMENT environment only (uses demo data). Accounts use @openpride.invalid and are deleted at the end.
// Usage: node journey-dev.mjs https://dev.openpride.run
const B = process.argv[2] || 'https://dev.openpride.run';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
function client() {
  let cookie = '', csrf = '';
  const call = async (method, path, body) => {
    const h = { origin: B, cookie };
    if (body !== undefined) h['content-type'] = 'application/json';
    if (method !== 'GET') h['x-csrf-token'] = csrf;
    const r = await fetch(B + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const sc = r.headers.getSetCookie?.() ?? []; for (const c of sc) { const kv = c.split(';')[0]; if (/op_session/.test(kv)) cookie = kv; }
    const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch { j = txt; }
    if (j && j.csrf) csrf = j.csrf; if (j?.csrfToken) csrf = j.csrfToken;
    return { s: r.status, j };
  };
  return { call, me: async () => { const r = await call('GET', '/api/v1/me'); if (r.j?.csrf) csrf = r.j.csrf; return r; } };
}
const stamp = Date.now();
const a = client(), b = client();
for (const [c, n] of [[a, 'a'], [b, 'b']]) {
  const r = await c.call('POST', '/api/v1/auth/signup', { email: `qa-e2e-${n}-${stamp}@openpride.invalid`, password: 'Qa-e2e-pass-123', displayName: `QA E2E ${n.toUpperCase()}`, acceptTerms: true });
  ok(r.s < 300, `signup ${n} ${r.s}`); await c.me();
}
// Everything after signup runs in try/finally so a failed or crashed run still deletes both synthetic accounts.
let r;
try {
r = await a.call('GET', '/api/v1/cities/lisboa'); ok(r.s === 200 && r.j, `city hub ${r.s} keys=${Object.keys(r.j || {}).join(',')}`);
const place = r.j?.places?.[0]; ok(!!place, 'hub has places');
r = await a.call('GET', `/api/v1/places/${place.slug}`); ok(r.s === 200 && r.j.place?.provenance, `place detail provenance=${r.j.place?.provenance?.trustStatus}`);
r = await a.call('GET', '/api/v1/events/demo-community-picnic'); ok(!!r.j.event?.provenance, 'event provenance');
r = await a.call('POST', '/api/v1/me/passport', { kind: 'note', title: 'QA private note' }); ok(r.s === 201, `passport create ${r.s}`); const entry = r.j.entry;
r = await b.call('GET', '/api/v1/me/passport'); ok(!(r.j.entries || []).some((e) => e.id === entry.id), 'passport private from other user');
r = await a.call('POST', `/api/v1/me/passport/${entry.id}/share`); ok(r.j.token, `share ${r.s}`); const tok = r.j.token;
r = await b.call('GET', `/api/v1/passport/shared/${tok}`); ok(r.s === 200, `shared view ${r.s}`);
await a.call('DELETE', `/api/v1/me/passport/${entry.id}/share`);
r = await b.call('GET', `/api/v1/passport/shared/${tok}`); ok(r.s === 404, `revoked share 404 ${r.s}`);
r = await a.call('POST', '/api/v1/concierge/workflows/plan_weekend', { input: { city: 'Lisboa', from: '2026-12-07', to: '2026-12-13' }, idempotencyKey: `qa-${stamp}` });
ok(r.s < 300, `workflow plan_weekend ${r.s} state=${r.j.run?.state}`); const run = r.j.run;
r = await a.call('POST', '/api/v1/concierge/workflows/plan_weekend', { input: { city: 'Lisboa', from: '2026-12-07', to: '2026-12-13' }, idempotencyKey: `qa-${stamp}` });
ok(r.j.replayed === true, 'idempotent replay');
r = await a.call('POST', `/api/v1/concierge/runs/${run.id}/confirm`, {}); ok(r.s === 200 && r.j.run?.state === 'completed', `confirm ${r.s} ${r.j.run?.state}`);
const receipt = r.j.run?.receipt; ok(!!receipt, `receipt ${JSON.stringify(receipt).slice(0, 160)}`);
r = await a.call('GET', '/api/v1/me/plans'); const plan = (r.j.plans || r.j)[0]; ok(!!plan, `plan saved id=${plan?.id}`);
r = await b.call('GET', `/api/v1/plans/${plan.id}`); ok(r.s === 404 || r.s === 403, `plan private to non-member ${r.s}`);
r = await a.call('POST', `/api/v1/plans/${plan.id}/invites`, { expiresInHours: 24 }); ok(r.s === 201 && /plan-invites/.test(r.j.url), `invite ${r.s}`); const inv = r.j;
r = await b.call('POST', `/api/v1/plan-invites/${inv.token}/join`); ok(r.s < 300, `join ${r.s}`);
r = await b.call('GET', `/api/v1/plans/${plan.id}`); ok(r.s === 200, `member sees plan items=${r.j.items?.length}`);
const item = r.j.items?.[0];
if (item) { r = await b.call('PUT', `/api/v1/plans/${plan.id}/items/${item.id}/vote`, { value: 1 }); ok(r.j.up === 1, `vote up=${r.j.up}`); }
r = await a.call('DELETE', `/api/v1/plans/${plan.id}/invites/${inv.id}`);
r = await client().call('GET', `/api/v1/plan-invites/${inv.token}`); ok(r.j.state === 'revoked', `revoked invite state=${r.j.state}`);
r = await a.call('GET', `/api/v1/plans/${plan.id}/calendar.ics`); ok(r.s === 200 && String(r.j).includes('BEGIN:VCALENDAR'), `plan ics ${r.s}`);
r = await a.call('POST', '/api/v1/concierge/workflows/creator_campaign', { input: { brief: 'QA test campaign for a community picnic' } }); ok(r.s < 300 && !!r.j.run, `creator_campaign ${r.s} outcome=${r.j.run?.output?.outcome} state=${r.j.run?.state} reply=${String(r.j.run?.output?.reply).slice(0,120)}`);
r = await a.call('POST', '/api/v1/corrections', { entityKind: 'place', entityId: place.id, kind: 'stale', body: 'QA test correction — please dismiss' }); ok(r.s === 201, `correction ${r.s}`);
r = await a.call('GET', '/api/v1/admin/corrections'); ok(r.s === 403, `non-admin admin blocked ${r.s}`);
r = await a.call('GET', '/me/export'.replace('/me', '/api/v1/me')); ok(r.s === 200 && JSON.stringify(r.j).includes('passport'), 'export includes passport');
r = await a.call('GET', '/.well-known/apple-app-site-association'); ok(r.j?.applinks, 'AASA json');
// LP-002: membership-only activity reaches active members only and vanishes on leave and on removal; suggestions are public groups only.
{
  const bId = (await b.me()).j?.user?.id;
  r = await a.call('POST', '/api/v1/groups', { name: `QA LP002 ${stamp}`, visibility: 'private', description: 'Synthetic QA group (private, emptied after the run).' });
  ok(r.s < 300 && r.j.id, `lp002 private group ${r.s}`); const gid = r.j.id, gslug = r.j.slug;
  const home = async () => (await b.call('GET', '/api/v1/me/home')).j;
  const sees = (h) => (h?.groupsActivity || []).some((p) => p.group_id === gid || p.group?.id === gid || p.group_id === undefined && p.body === `lp002 ${stamp}`);
  let h = await home();
  ok((h.suggestedGroups || []).every((g) => g.id !== gid), 'lp002 private group never suggested');
  r = await b.call('GET', `/api/v1/groups/${gslug}`); ok(r.j?.canRead === false, `lp002 nonmember cannot read ${r.j?.canRead}`);
  r = await b.call('POST', `/api/v1/groups/${gid}/join`); ok(r.s < 300, `lp002 join request ${r.s} ${r.j?.status}`);
  r = await a.call('POST', `/api/v1/groups/${gid}/members/${bId}`, { action: 'approve' }); ok(r.s < 300, `lp002 approve ${r.s}`);
  r = await a.call('POST', '/api/v1/posts', { groupId: gid, body: `lp002 ${stamp}` }); ok(r.s < 300, `lp002 post ${r.s}`); const postId = r.j?.id;
  h = await home(); ok(sees(h), 'lp002 active member sees group activity');
  ok((h.suggestedGroups || []).length === 0, 'lp002 no suggestions once in a group');
  r = await b.call('POST', `/api/v1/groups/${gid}/leave`); ok(r.s < 300, `lp002 leave ${r.s}`);
  h = await home(); ok(!sees(h), 'lp002 activity gone after leave');
  r = await b.call('POST', `/api/v1/groups/${gid}/join`); await a.call('POST', `/api/v1/groups/${gid}/members/${bId}`, { action: 'approve' });
  h = await home(); ok(sees(h), 'lp002 rejoined member sees activity again');
  r = await a.call('POST', `/api/v1/groups/${gid}/members/${bId}`, { action: 'ban' }); ok(r.s < 300, `lp002 remove ${r.s}`);
  h = await home(); ok(!sees(h), 'lp002 activity gone after removal');
  r = await b.call('GET', `/api/v1/groups/${gslug}`); ok(r.j?.canRead !== true, 'lp002 removed member cannot read');
  if (postId) await a.call('DELETE', `/api/v1/posts/${postId}`);
}
} catch (e) {
  ok(false, `journey crashed: ${e?.message ?? e}`);
} finally {
  for (const [c, n] of [[a, 'a'], [b, 'b']]) { const d = await c.call('POST', '/api/v1/me/delete', { confirm: 'DELETE' }); ok(d.s < 300, `cleanup delete ${n} ${d.s}`); }
}
