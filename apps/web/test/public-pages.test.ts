import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { formatMessage, isWebPage, pageMeta, PUBLIC_PAGES, publicPath } from '@openpride/shared/src/i18n/core.ts';
import { en } from '@openpride/shared/src/i18n/en.ts';
import { es } from '@openpride/shared/src/i18n/es.ts';
import { pt } from '@openpride/shared/src/i18n/pt-PT.ts';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('the web build draws every page of the sitemap, from the code the router opens there', () => {
  const list = read('../home/draw.tsx').match(/pages: Record<string, string> = \{([\s\S]*?)\n\};/)![1]!;
  const drawn = Object.fromEntries([...list.matchAll(/'(\/[^']*)': '([^']+)'/g)].map((m) => [m[1]!, m[2]!]));
  assert.deepEqual(Object.keys(drawn), PUBLIC_PAGES);
  const router = read('../src/router.tsx');
  for (const [path, file] of Object.entries(drawn)) {
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
    const code = `...page(() => import('${file.replace('src/', './').replace('.tsx', '')}')) }`;
    assert.ok(router.includes(path === '/' ? `{ index: true, ${code}` : `{ path: '${path.slice(1)}', ${code}`), path);
  }
});

test('every page of the sitemap has a title and a description of its own in each language', () => {
  for (const [locale, words] of [['pt-PT', pt], ['en', en], ['es', es]] as const) {
    const metas = PUBLIC_PAGES.map((path) => pageMeta(path, (key) => formatMessage(words, undefined, locale, key)));
    assert.equal(new Set(metas.map((m) => m?.title)).size, PUBLIC_PAGES.length, locale);
    assert.equal(new Set(metas.map((m) => m?.description)).size, PUBLIC_PAGES.length, locale);
    for (const m of metas) assert.doesNotMatch(`${m!.title} ${m!.description}`, /undefined|\b[a-z]+\.[a-z]+[A-Z]?\w*\b(?= ·)/);
  }
});

test('a page has one address, however it is written', () => {
  for (const path of PUBLIC_PAGES) assert.ok(isWebPage(path) && publicPath(path) === path, path);
  assert.equal(publicPath('/About/'), '/about');
  for (const path of ['/me', '/signin', '/capture/r/secret', '/events/some-show', '/nope']) assert.equal(publicPath(path), null, path);
});

test('the app tells the ready-made page that it is here, whatever the page', () => {
  // Inside the Suspense: React takes its content over later than the rest, and typed text would get lost before that.
  assert.match(read('../src/components/Layout.tsx'), /<Outlet \/>\s*<AppReady \/>\s*<\/Suspense>/);
  assert.match(read('../home/show.js'), /'app-ready'/);
});
