// After `vite build`: writes dist/home.html, which the server sends for "/". It is index.html plus the home page, drawn
// from the live components, so visitors see it before the app has loaded. The app then takes it over in place. What #root
// holds in index.html moves to a <noscript>: for readers without scripts, and for show.js when the app draws the page.
//
// draw.tsx says what the page looks like and what it depends on (axes). The page is stored once, in the first language,
// plus the differences for the other languages and for every other axis. pick.js chooses in the browser. This build fails
// unless page + differences is exactly what the app draws for every combination and pick.js finds that combination.
//
// Each combination is drawn on several days (month-day), the first this year, the others in another year. Only what fill()
// returns may differ (the year, if there is no fill); show.js puts in today's values. A page with a season makes it an axis,
// and browser() names the days of each of its values.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Script } from 'node:vm';
import { build } from 'vite';
import { fillIn } from './fill-in.js';
import react from '@vitejs/plugin-react';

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
  throw new Error(`home: the stored page and the app differ for ${which}\n  stored: ${ours.slice(at, at + 200)}\n  app:    ${drawn.slice(at, at + 200)}`);
}

const combinations = (axes) => Object.entries(axes).reduce((all, [axis, values]) => all.flatMap((s) => values.map((v) => ({ ...s, [axis]: v }))), [{}]);

/** Stand in for the few things the app reads from a browser while it draws. */
const RealDate = Date;
function pretend({ storage = {}, languages = ['en-US'], userAgent = '', media = [], globals = {} }, now = RealDate.now()) {
  const set = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  set('window', globalThis);
  set('Date', class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
  });
  set('location', { pathname: '/', search: '', hash: '', hostname: 'home.invalid', host: 'home.invalid', origin: 'https://home.invalid', href: 'https://home.invalid/' });
  set('localStorage', { getItem: (k) => storage[k] ?? null, setItem() {}, removeItem() {} });
  set('sessionStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  set('navigator', { onLine: true, languages, language: languages[0], userAgent, maxTouchPoints: 0 });
  set('matchMedia', (query) => ({ matches: media.includes(query), media: query, addEventListener() {}, removeEventListener() {} }));
  set('document', { cookie: '', addEventListener() {}, removeEventListener() {} });
  set('addEventListener', () => {});
  set('removeEventListener', () => {});
  for (const [name, value] of Object.entries(globals)) set(name, value);
}

async function drawAll() {
  const [{ output }] = [await build({
    root: web, configFile: false, plugins: [react()], logLevel: 'error', ssr: { noExternal: true, external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/server'] },
    build: { ssr: join(web, 'home/draw.tsx'), write: false, copyPublicDir: false, rollupOptions: { output: { format: 'cjs', minifyInternalExports: true, inlineDynamicImports: true } } },
  })].flat();
  const { code } = output[0];
  pretend({});
  // A fresh app each time: some of it reads the browser once, when it loads. Compiled only once, because Node never frees
  // a module it has imported: a new import for each drawing took gigabytes.
  const run = new Script(`(function (exports, require, module) {${code}\n})`, { filename: 'home/draw.js' }).runInThisContext();
  const load = () => {
    const module = { exports: {} };
    run(module.exports, createRequire(import.meta.url), module);
    return module.exports;
  };
  const { axes, browser, pick, fill = () => ({ year: new Date().getFullYear() }) } = load();
  const thisYear = new RealDate().getFullYear();
  let today;
  const draw = async (state, day = daysOf(state)[0], year = thisYear) => {
    pretend(browser(state), RealDate.parse(`${year}-${day}T12:00:00Z`));
    const picked = pick();
    if (!isDeepStrictEqual(picked, state)) throw new Error(`home: pick.js chose ${JSON.stringify(picked)} for ${JSON.stringify(state)}`);
    today = fill(state);
    const html = await load().draw(state);
    if (html.includes('<!--$!-->')) throw new Error('home: a part of the page did not draw');
    return html;
  };
  const { lang: langs, ...rest } = axes;
  const usual = Object.fromEntries(Object.entries(rest).map(([axis, [value]]) => [axis, value]));
  const daysOf = (state) => browser(state).days ?? DAYS;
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
        same(write(apply(onThatDay(), more)), drawn, `${JSON.stringify({ lang, ...state })} on ${year}-${day}`);
      }
    }
  }
  return { page, changes, photos: [...photos] };
}

const index = await readFile(join(web, 'dist/index.html'), 'utf8');
if (!ROOT.test(index)) throw new Error('home: no #root in index.html');
const { page, changes, photos } = await drawAll();
const [{ output }] = [await build({
  root: web, configFile: false, logLevel: 'error', define: { CHANGES: JSON.stringify(changes) },
  build: { write: false, copyPublicDir: false, modulePreload: false, target: 'es2022', rollupOptions: { input: join(web, 'home/show.js'), output: { format: 'iife' } } },
})].flat();
const { code } = output[0];
const file = `assets/home-${createHash('sha256').update(code).digest('base64url').slice(0, 8)}.js`;
await writeFile(join(web, 'dist', file), code);
// The script that shows this page is as urgent as the styles, so it is named right after them.
  const html = index
    .replace(/ *<script type="module"/, (script) => `    <link rel="preload" as="script" href="/${file}" />\n${script}`)
    .replace('</head>', () => `${photos.map((p) => `  ${p}\n  `).join('')}</head>`)
  .replace(ROOT, (_, waiting) => `<div id="root"></div>\n    <noscript>${waiting}</noscript>\n    <template id="waiting">${waiting}</template>\n    <template id="home">${page}</template>\n    <script src="/${file}"></script>`);
await writeFile(join(web, 'dist/home.html'), html);
console.log(`home page: ${Object.keys(changes).join(', ')}, ${Math.round(html.length / 1024)} KB + ${Math.round(code.length / 1024)} KB script`);
