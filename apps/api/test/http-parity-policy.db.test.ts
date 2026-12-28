import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// QA-20261209-OP-WEB-009: HEAD matches GET for app pages; Permissions-Policy and CSP match the features the web app actually uses
// (dictation needs the microphone on our origin; nothing uses geolocation; no external fonts are loaded).
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
const dist = mkdtempSync(join(tmpdir(), 'op-web-'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>OpenPride</title></head><body><div id="root"></div></body></html>');
writeFileSync(join(dist, 'home.html'), '<!doctype html><html><head><title>OpenPride</title></head><body><div id="root"></div><template id="home"></template></body></html>');
process.env.WEB_DIST = dist;
let app: any;

before(async () => {
  if (!enabled) return;
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
});
after(async () => { await app?.close(); rmSync(dist, { recursive: true, force: true }); });

test('HEAD answers like GET for app pages, and stays 404 for API and asset misses', { skip }, async () => {
  for (const url of ['/', '/discover', '/resources?category=legal', '/me/plans']) {
    const g = await app.inject({ method: 'GET', url });
    const h = await app.inject({ method: 'HEAD', url });
    assert.equal(g.statusCode, 200, `GET ${url}`);
    assert.equal(h.statusCode, g.statusCode, `HEAD ${url}`);
    assert.match(String(h.headers['content-type']), /text\/html/);
    assert.equal(h.body, '');
  }
  const missing = await app.inject({ method: 'GET', url: '/no-such-page?x=1' });
  assert.equal(missing.statusCode, 404); assert.match(String(missing.headers['content-type']), /text\/html/);
  for (const url of ['/api/v1/nope', '/assets/missing.js']) {
    assert.equal((await app.inject({ method: 'HEAD', url })).statusCode, 404, url);
  }
});

test('Permissions-Policy and CSP reflect actual features', { skip }, async () => {
  const r = await app.inject({ method: 'GET', url: '/' });
  const pp = String(r.headers['permissions-policy']);
  assert.match(pp, /microphone=\(self\)/);
  assert.match(pp, /geolocation=\(\)/);
  assert.match(pp, /camera=\(\)/);
  const csp = String(r.headers['content-security-policy']);
  const dir = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(dir['font-src'], ["'self'"]);
  assert.deepEqual(dir['style-src'], ["'self'", "'unsafe-inline'"]);
});

test('first HTML carries the reader language: saved cookie wins, then Accept-Language, default pt-PT', { skip }, async () => {
  const get = (headers: Record<string, string>) => app.inject({ method: 'GET', url: '/', headers });
  let r = await get({ 'accept-language': 'es-ES,es;q=0.9,en;q=0.5' });
  assert.match(r.body, /<html lang="es">/); assert.match(r.body, /<title>Comunidad, eventos y Pride Concierge · OpenPride<\/title>/);
  r = await get({ 'accept-language': 'fr-FR,en;q=0.8' }); assert.match(r.body, /<html lang="en">/);
  r = await get({ 'accept-language': 'es', cookie: 'op_locale=pt-PT' }); assert.match(r.body, /<html lang="pt-PT">/);
  r = await get({}); assert.match(r.body, /<html lang="pt-PT">/);
  assert.match(String(r.headers.vary), /Accept-Language/);
  r = await app.inject({ method: 'GET', url: '/discover', headers: { 'accept-language': 'en' } });
  assert.match(r.body, /<html lang="en">/);
});

test('only "/" gets the ready-made home page, with the same headers as the others', { skip }, async () => {
  const home = await app.inject({ method: 'GET', url: '/?utm_source=x', headers: { 'accept-language': 'en' } });
  assert.match(home.body, /<template id="home">/); assert.match(home.body, /<html lang="en">/);
  const other = await app.inject({ method: 'GET', url: '/discover' });
  assert.doesNotMatch(other.body, /<template/);
  for (const name of ['cache-control', 'vary', 'content-type']) assert.equal(home.headers[name], other.headers[name], name);
});

test('static metadata matches the requested language and route without duplicate tags', { skip }, async () => {
  const { t } = await import('@openpride/shared');
  for (const locale of ['en', 'pt-PT', 'es']) {
    for (const route of ['about', 'support', 'safety', 'pricing', 'privacy', 'terms', 'news/sources']) {
      const res = await app.inject({ method: 'GET', url: '/' + route, headers: { 'accept-language': locale } });
      const title = t(locale, route === 'news/sources' ? 'news.sourcesTitle' : route + '.title');
      assert.ok(res.body.includes('<title>' + title + ' · OpenPride</title>'), route);
      assert.equal(res.body.match(/<meta name="description"/g)?.length, 1);
      assert.ok(!res.body.includes('undefined'));
    }
    assert.doesNotMatch(t(locale, 'categories.social'), /categories\./);
    assert.equal(t(locale, 'categories.unrecognized'), t(locale, 'categories.other'));
  }
});
