// After `vite build`: writes dist/home.html, which the server sends for "/", and dist/pages/<page>.html for the other public
// pages. Each is index.html plus the page, drawn from the live components, so visitors see it before the app has loaded and
// search engines can read it. The app then takes it over in place. What #root holds in index.html moves to a <template>, for
// show.js when the app draws the page, and on the home page also to a <noscript>, for readers without scripts.
//
// draw.tsx says which pages there are, what they look like and what they depend on (axes). A page is stored once, in the first language,
// plus the differences for the other languages and for every other axis. pick.js chooses in the browser. This build fails
// unless page + differences is exactly what the app draws for every combination and pick.js finds that combination.
//
// Each combination is drawn on several days (month-day), the first this year, the others in another year. Only what fill()
// returns may differ (the year, if there is no fill); show.js puts in today's values. The other year is drawn in another time
// zone, by a browser that knows other zones. A page with a season makes it an axis,
// and browser() names the days of each of its values.
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Script } from 'node:vm';
import { build } from 'vite';
import { fillIn } from './fill-in.js';
import react from '@vitejs/plugin-react';

// Whatever the shell says: the pages are for visitors, and React writes its development drawing differently.
process.env.NODE_ENV = 'production';

const web = fileURLToPath(new URL('..', import.meta.url));
const ROOT = /<div id="root">([\s\S]*?)<\/div>/;
const PRELOAD = /<link rel="preload" as="image"[^>]*>/g;
const DAYS = ['01-03', '04-17', '08-24', '12-28'];
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const text = (s) => s.replace(/&(amp|lt|gt|quot|#x27);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" })[c]);

/** The markup React writes, as a tree. */
export function parse(html) {
  const root = { tag: '', kids: [] };
  const open = [root];
  for (const [part] of html.matchAll(/<!--[\s\S]*?-->|<(?:"[^"]*"|[^">])+>|[^<]+/g)) {
    const [, end, tag, attrs] = part.match(/^<(\/?)([a-zA-Z][^\s/>]*)([\s\S]*?)\/?>$/) ?? [];
    if (end) {
      if (open.pop().tag !== tag) throw new Error(`home: </${tag}> closes nothing`);
    } else if (tag) {
      const node = { tag, set: Object.fromEntries([...attrs.matchAll(/([^\s=]+)="([^"]*)"/g)].map(([, k, v]) => [k, v])), kids: [] };
      open.at(-1).kids.push(node);
      if (!VOID.test(tag)) open.push(node);
    } else open.at(-1).kids.push({ html: part });
  }
  if (open.length !== 1) throw new Error(`home: <${open.at(-1).tag}> is never closed`);
  return root;
}

export function write(node) {
  if (node.html !== undefined) return node.html;
  const kids = node.kids.map(write).join('');
  if (!node.tag) return kids;
  const attrs = Object.keys(node.set).sort().map((k) => ` ${k}="${node.set[k]}"`).join('');
  return `<${node.tag}${attrs}>${VOID.test(node.tag) ? '' : `${kids}</${node.tag}>`}`;
}

/** What turns a into b: attributes to set, or children to replace. `at` is the way down from the root. */
export function differences(a, b, at = [], found = []) {
  const set = {};
  for (const k of new Set([...Object.keys(a.set ?? {}), ...Object.keys(b.set ?? {})])) if (a.set[k] !== b.set[k]) set[k] = b.set[k] === undefined ? null : text(b.set[k]);
  if (Object.keys(set).length) found.push({ at, set });
  const [x, y] = [a.kids.map(write), b.kids.map(write)];
  let first = 0;
  let last = 0;
  while (first < Math.min(x.length, y.length) && x[first] === y[first]) first++;
  while (last < Math.min(x.length, y.length) - first && x.at(-1 - last) === y.at(-1 - last)) last++;
  const [mine, theirs] = [a.kids.slice(first, x.length - last), b.kids.slice(first, y.length - last)];
  // Text and comments in between may only be the same ones, such as the two React puts around a Suspense.
  if (mine.length === theirs.length && mine.every((n, i) => (n.tag ? n.tag === theirs[i].tag : n.html === theirs[i].html))) mine.forEach((n, i) => n.tag && differences(n, theirs[i], [...at, first + i], found));
  else found.push({ at, from: first, drop: mine.length, html: theirs.map(write).join('') });
  return found;
}

/** The same step with every text in it changed. */
const reword = (step, how) => ({ ...step, set: step.set && Object.fromEntries(Object.entries(step.set).map(([k, v]) => [k, v && how(v)])), html: step.html && how(step.html) });

/** The same steps as show.js, on the tree. */
export function apply(root, changes) {
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
  const steps = changes.map((c) => {
    const node = c.at.reduce((n, i) => n.kids[i], root);
    return { ...c, node, gone: node.kids.slice(c.from, c.from + c.drop), before: node.kids[c.from + c.drop] };
  });
  for (const { node, set, html, gone, before } of steps) {
    for (const [k, v] of Object.entries(set ?? {})) v === null ? delete node.set[k] : (node.set[k] = escape(v));
    if (html === undefined) continue;
    node.kids = node.kids.filter((n) => !gone.includes(n));
    node.kids.splice(before ? node.kids.indexOf(before) : node.kids.length, 0, ...parse(html).kids);
  }
  return root;
}

function same(ours, drawn, which) {
  if (ours === drawn) return;
  const at = Math.max(0, [...ours].findIndex((c, i) => c !== drawn[i]) - 80);
  throw new Error(`the stored page and the app differ for ${which}\n  stored: ${ours.slice(at, at + 200)}\n  app:    ${drawn.slice(at, at + 200)}`);
}

const combinations = (axes) => Object.entries(axes).reduce((all, [axis, values]) => all.flatMap((s) => values.map((v) => ({ ...s, [axis]: v }))), [{}]);

/** Stand in for the few things the app reads from a browser while it draws. */
const RealDate = Date;
const supportedValuesOf = Intl.supportedValuesOf;
function pretend({ storage = {}, languages = ['en-US'], userAgent = '', media = [], globals = {} }, now = RealDate.now(), path = '/') {
  const set = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  set('window', globalThis);
  // Another year is also another place and another browser.
  const away = new RealDate(now).getUTCFullYear() !== new RealDate().getUTCFullYear();
  process.env.TZ = away ? 'Pacific/Auckland' : 'UTC';
  Intl.supportedValuesOf = away ? () => ['Pacific/Auckland'] : supportedValuesOf;
  set('Date', class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
  });
  set('location', new URL(path, 'https://home.invalid'));
  set('history', { state: null });
  set('localStorage', { getItem: (k) => storage[k] ?? null, setItem() {}, removeItem() {} });
  set('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  set('navigator', { onLine: true, languages, language: languages[0], userAgent, maxTouchPoints: 0 });
  set('matchMedia', (query) => ({ matches: media.includes(query), media: query, addEventListener() {}, removeEventListener() {} }));
  set('document', { cookie: '', addEventListener() {}, removeEventListener() {} });
  set('addEventListener', () => {});
  set('removeEventListener', () => {});
  for (const [name, value] of Object.entries(globals)) set(name, value);
}

/** Builds the drawing code once. */
async function drawingCode() {
  const [{ output }] = [await build({
    root: web, configFile: false, plugins: [react()], logLevel: 'error', ssr: { noExternal: true, external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/server'] },
    build: { ssr: join(web, 'home/draw.tsx'), write: false, copyPublicDir: false, rollupOptions: { output: { format: 'cjs', minifyInternalExports: true, inlineDynamicImports: true } } },
  })].flat();
  return output[0].code;
}

/** Runs the drawing code. What it returns draws one page after the other. */
function studio(code) {
  pretend({});
  // A fresh app each time: some of it reads the browser once, when it loads. Compiled only once, because Node never frees
  // a module it has imported: a new import for each drawing took gigabytes.
  const run = new Script(`(function (exports, require, module) {${code}\n})`, { filename: 'home/draw.js' }).runInThisContext();
  const load = () => {
    const module = { exports: {} };
    run(module.exports, createRequire(import.meta.url), module);
    return module.exports;
  };
  const { pages, axes, browser, pick, fill = () => ({ year: new Date().getFullYear() }) } = load();
  const thisYear = new RealDate().getFullYear();
  let today;
  let path;
  const draw = async (state, day = daysOf(state)[0], year = thisYear) => {
    pretend(browser(state), RealDate.parse(`${year}-${day}T12:00:00Z`), path);
    const picked = pick(path);
    if (!isDeepStrictEqual(picked, state)) throw new Error(`${path}: pick.js chose ${JSON.stringify(picked)} for ${JSON.stringify(state)}`);
    today = fill(state);
    const html = await load().draw(path);
    if (html.includes('<!--$!-->')) throw new Error(`${path}: a part of the page did not draw`);
    return html;
  };
  const { lang: langs, ...rest } = axes;
  const usual = Object.fromEntries(Object.entries(rest).map(([axis, [value]]) => [axis, value]));
  const daysOf = (state) => browser(state).days ?? DAYS;
  const drawPage = async (at) => {
  path = at;
  let page;
  const changes = {};
  const photos = new Set();
  for (const lang of langs) {
    const drawn = await draw({ lang, ...usual });
    for (const [link] of drawn.matchAll(PRELOAD)) if (/fetchpriority="high"/i.test(link)) photos.add(link);
    const tree = async (...a) => parse((await draw(...a)).replace(PRELOAD, ''));
    const base = await tree({ lang, ...usual });
    const mine = write(base);
    page ??= mine;
    changes[lang] = { words: differences(parse(page), base) };
    same(write(apply(parse(page), changes[lang].words)), mine, lang);
    const later = thisYear + 9;
    const another = await tree({ lang, ...usual }, daysOf({ lang, ...usual })[1], later);
    const names = Object.entries(today).sort((a, b) => String(b[1]).length - String(a[1]).length);
    const daily = differences(base, another).map((c) => reword(c, (s) => names.reduce((all, [name, value]) => all.replace(new RegExp(`(?<!\\w)${value}(?!\\w)`, 'g'), `{${name}}`), s)));
    if (daily.length) changes[lang].daily = daily;
    const onThatDay = () => apply(parse(mine), daily.map((c) => reword(c, (s) => fillIn(s, today))));
    for (const [axis, [, ...others]] of Object.entries(rest))
      for (const value of others) {
        const drawn = await tree({ lang, ...usual, [axis]: value });
        changes[lang][`${axis}=${value}`] = differences(onThatDay(), drawn);
      }
    for (const state of combinations(rest)) {
      const more = Object.entries(state).flatMap(([axis, value]) => changes[lang][`${axis}=${value}`] ?? []);
      for (const [i, day] of daysOf(state).entries()) {
        const year = i ? later : thisYear;
        const drawn = write(await tree({ lang, ...state }, day, year));
        same(write(apply(onThatDay(), more)), drawn, `${path} ${JSON.stringify({ lang, ...state })} on ${year}-${day}`);
      }
    }
  }
  return { page, changes, photos: [...photos] };
  };
  return { pages, drawPage };
}

// Drawing keeps a processor busy, and pretend() changes the whole process: so helper processes, one page at a time each.
if (process.argv[2] === 'draw') {
  let drawPage;
  process.on('disconnect', () => process.exit());
  process.on('message', async ({ code, path }) => {
    try {
      drawPage ??= studio(code).drawPage;
      process.send({ page: await drawPage(path) });
    } catch (error) {
      process.send({ error: error.stack });
    }
  });
  await new Promise(() => {});
}

/** Draws all pages, several at the same time. The first one that fails stops the build. */
async function drawAll(code, paths) {
  const drawn = {};
  const left = [...paths];
  const helpers = Array.from({ length: Math.min(8, availableParallelism(), paths.length) }, () => fork(fileURLToPath(import.meta.url), ['draw']));
  try {
    await Promise.all(helpers.map(async (helper) => {
      for (let path; (path = left.shift()); ) {
        const { page, error } = await new Promise((resolve, reject) => {
          helper.once('message', resolve).once('error', reject).once('exit', (status, signal) => reject(new Error(`${path}: the drawing process ended (${signal ?? status})`)));
          helper.send({ code, path });
        });
        for (const event of ['message', 'error', 'exit']) helper.removeAllListeners(event);
        if (error) throw new Error(error);
        drawn[path] = page;
      }
    }));
  } finally {
    for (const helper of helpers) helper.kill();
  }
  return drawn;
}

const index = await readFile(join(web, 'dist/index.html'), 'utf8');
if (!ROOT.test(index)) throw new Error('home: no #root in index.html');
const manifestFile = join(web, 'dist/.vite/manifest.json');
const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
/** The code and styles a page needs on top of those in index.html. */
const needs = (file, found = { scripts: new Set(), styles: new Set() }) => {
  const chunk = manifest[file];
  if (!chunk) throw new Error(`${file} has no code of its own`);
  if (index.includes(`"/${chunk.file}"`) || found.scripts.has(chunk.file)) return found;
  found.scripts.add(chunk.file);
  for (const style of chunk.css ?? []) if (!index.includes(`"/${style}"`)) found.styles.add(style);
  for (const other of chunk.imports ?? []) needs(other, found);
  return found;
};
// Built once. Each page gets a copy with its own words.
const [{ output }] = [await build({
  root: web, configFile: false, logLevel: 'error', define: { CHANGES: '__CHANGES__', PAGE: '__PAGE__' },
  build: { write: false, copyPublicDir: false, modulePreload: false, target: 'es2022', rollupOptions: { input: join(web, 'home/show.js'), output: { format: 'iife' } } },
})].flat();
const script = output[0].code;
for (const place of ['__CHANGES__', '__PAGE__']) if (script.split(place).length !== 2) throw new Error(`expected ${place} once in show.js`);

const drawing = await drawingCode();
const { pages } = studio(drawing);
const drawn = await drawAll(drawing, Object.keys(pages));
await mkdir(join(web, 'dist/pages'), { recursive: true });
for (const [path, source] of Object.entries(pages)) {
  const home = path === '/';
  const name = home ? 'home' : path.slice(1);
  const { page, changes, photos } = drawn[path];
  const code = script.replace('__CHANGES__', () => JSON.stringify(changes)).replace('__PAGE__', () => JSON.stringify(path));
  const file = `assets/${home ? '' : 'page-'}${name}-${createHash('sha256').update(code).digest('base64url').slice(0, 8)}.js`;
  await writeFile(join(web, 'dist', file), code);
  const { scripts, styles } = needs(source);
  // The script that shows this page is as urgent as the styles, so it is named right after them.
  const first = [...[...styles].map((style) => `<link rel="stylesheet" crossorigin href="/${style}">`), `<link rel="preload" as="script" href="/${file}" />`];
  // src/start.ts asks for the code of the home page.
  const head = [...(home ? [] : [...scripts].map((other) => `<link rel="modulepreload" crossorigin href="/${other}">`)), ...photos];
  const html = index
    .replace(/ *<script type="module"/, (tag) => `${first.map((line) => `    ${line}\n`).join('')}${tag}`)
    .replace('</head>', () => `${head.map((line) => `  ${line}\n  `).join('')}</head>`)
    .replace(ROOT, (_, waiting) => [
      ...(home ? ['<div id="root"></div>', `<noscript>${waiting}</noscript>`] : [`<div id="root">${page}</div>`]),
      `<template id="waiting">${waiting}</template>`,
      ...(home ? [`<template id="home">${page}</template>`] : []),
      `<script src="/${file}"></script>`,
    ].join('\n    '));
  await writeFile(join(web, 'dist', home ? 'home.html' : `pages/${name}.html`), html);
  console.log(`${path}: ${Object.keys(changes).join(', ')}, ${Math.round(html.length / 1024)} KB + ${Math.round(code.length / 1024)} KB script`);
}
await rm(join(web, 'dist/.vite'), { recursive: true });
