// Read-only production smoke check: no sign-ups, no writes, so no synthetic activity reaches production.
// Usage: node smoke-prod.mjs https://openpride.run [expectedRevisionPrefix]
const B = process.argv[2] || 'https://openpride.run';
const want = process.argv[3] || '';
let failed = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const get = async (p, accept) => { const r = await fetch(B + p, { headers: accept ? { accept } : {}, redirect: 'manual' }); return { s: r.status, t: await r.text(), h: r.headers }; };
const rz = await get('/readyz'); let j = {}; try { j = JSON.parse(rz.t); } catch {}
ok(rz.s === 200 && j.ok && j.db === 'ok', `readyz ${rz.s} rev=${j.revision} env=${j.env}`);
ok(j.env === 'production', 'environment is production');
if (want) ok(String(j.revision || '').startsWith(want), `revision matches ${want}`);
for (const p of ['/', '/discover', '/cities', '/news', '/community', '/resources', '/signin', '/concierge']) { const r = await get(p, 'text/html'); ok(r.s === 200 && /<div id="root"/.test(r.t), `page ${p} ${r.s}`); }
const robots = await get('/robots.txt'); ok(robots.s === 200 && /Allow: \//.test(robots.t), 'robots allows indexing');
ok((await get('/sitemap.xml')).s === 200, 'sitemap');
const aasa = await get('/.well-known/apple-app-site-association'); ok(aasa.s === 200 && /run\.openpride\.app/.test(aasa.t), 'AASA');
const ev = await get('/api/v1/events'); let evs = []; try { evs = JSON.parse(ev.t).events || []; } catch {}
ok(ev.s === 200, `events api ${ev.s} count=${evs.length}`);
ok(!evs.some((e) => e.is_demo), 'no demo events in production');
for (const p of ['/api/v1/cities', '/api/v1/resources', '/api/v1/news']) ok((await get(p)).s === 200, `api ${p}`);
const me = await get('/api/v1/me'); ok(me.s === 200 || me.s === 401, `anonymous /me ${me.s}`);
const adm = await get('/api/v1/admin/corrections'); ok(adm.s === 401 || adm.s === 403, `admin api protected ${adm.s}`);
console.log(JSON.stringify({ check: 'smoke-prod', base: B, failed, at: new Date().toISOString() }));
process.exit(failed ? 1 : 0);
