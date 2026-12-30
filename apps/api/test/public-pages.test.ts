import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dist = mkdtempSync(join(tmpdir(), 'openpride-pages-'));
after(() => rmSync(dist, { recursive: true, force: true }));
const page = (text: string) => `<!doctype html><html lang="pt-PT"><head><title>x</title><meta name="description" content="x" /></head><body><div id="root">${text}</div></body></html>`;
mkdirSync(join(dist, 'pages'));
writeFileSync(join(dist, 'index.html'), page('SHELL'));
writeFileSync(join(dist, 'home.html'), page('HOME'));
writeFileSync(join(dist, 'pages/about.html'), page('ABOUT'));
process.env.WEB_DIST = dist;
process.env.OPENPRIDE_ENV = 'test';

test('a public page is sent with its own text, title and address', async () => {
  const { config } = await import('../src/config.ts');
  const { buildServer } = await import('../src/server.ts');
  const app = await buildServer();
  const open = async (url: string, language = 'en') => {
    const res = await app.inject({ method: 'GET', url, headers: { 'accept-language': language } });
    const all = (pattern: RegExp) => [...res.body.matchAll(pattern)].map((m) => m[1]);
    return { status: res.statusCode, text: all(/<div id="root">([^<]*)/g), title: all(/<title>([^<]*)/g), canonical: all(/<link rel="canonical" href="([^"]*)"/g), descriptions: all(/<meta name="description" content="([^"]*)"/g), lang: all(/<html lang="([^"]*)"/g) };
  };
  try {
    const about = await open('/about?utm_source=x');
    assert.equal(about.status, 200);
    assert.deepEqual([about.text, about.title, about.canonical, about.lang], [['ABOUT'], ['Our mission · OpenPride'], [`${config.publicUrl}/about`], ['en']]);
    assert.equal(about.descriptions.length, 1);
    assert.deepEqual((await open('/about', 'pt-PT')).title, ['A nossa missão · OpenPride']);
    assert.deepEqual([(await open('/')).text, (await open('/')).canonical], [['HOME'], [`${config.publicUrl}/`]]);
    // Not drawn, or an older web build: the app draws it, and it still has one address.
    const terms = await open('/terms/');
    assert.deepEqual([terms.text, terms.canonical], [['SHELL'], [`${config.publicUrl}/terms`]]);
    assert.deepEqual((await open('/capture')).title, ['Save an event you found · OpenPride']);
    // Pages of one visitor and pages that do not exist name no address.
    for (const url of ['/me/plans', '/signin', '/capture/r/secret', '/nope']) assert.deepEqual((await open(url)).canonical, [], url);
    assert.equal((await open('/nope')).status, 404);
  } finally {
    await app.close();
  }
});
