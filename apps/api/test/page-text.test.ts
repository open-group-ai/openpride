import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFromJsonLd, findJsonLdEvent, jsonLdEvents, metaContent, stripTags } from '../src/lib/capture.ts';
import { decodeHtml } from '../src/lib/sourceImport.ts';

test('a linked page is read as before: events, meta tags and plain text', () => {
  const page = `<meta charset="utf-8"><META content="A &amp; B" property='og:title'><script>"<script type='text/x'>"</script>
    <script type="application/ld+json">broken</script>
    <SCRIPT id=x type = 'application/ld+json' async>{"@type":"Event","name":"Drag &amp; <b>Dance</b> &amp;lt;3"}</SCRIPT><script type="application/ld+json">[{"@type":"Festival","name":"2"}]</script>`;
  assert.deepEqual([...jsonLdEvents(page)].map((e: any) => e['@type']), ['Event', 'Festival']);
  assert.equal(draftFromJsonLd(findJsonLdEvent(page)).draft.title, 'Drag & Dance &lt;3');
  assert.equal(metaContent(page, 'og:title'), 'A & B');
  assert.equal(metaContent(page, 'og:image'), null);
  assert.equal(stripTags('1 <b>2</b> <3'), '1  2  <3');
  assert.equal(decodeHtml('<p>Festa &amp; m&uacute;sica</p>'), 'Festa & m&uacute;sica');
});

test('a hostile page takes time that grows with its size only', () => {
  const started = performance.now();
  for (const part of ['<', '<script ', '<script type="application/ld+json">', '<meta ', '<meta name', '<meta name="og:title"']) {
    const page = part.repeat(600_000 / part.length);
    findJsonLdEvent(page); metaContent(page, 'og:title'); decodeHtml(page);
    draftFromJsonLd({ name: page });
  }
  assert.ok(performance.now() - started < 3000);
});
