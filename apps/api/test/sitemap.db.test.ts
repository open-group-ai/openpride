import { test } from 'node:test';
import assert from 'node:assert/strict';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');

test('sitemap lists public hubs once without private links or handoff parameters', { skip: !enabled }, async () => {
  const { buildServer } = await import('../src/server.ts');
  const { config } = await import('../src/config.ts');
  const app = await buildServer();
  try {
    const res = await app.inject({ method: 'GET', url: '/sitemap.xml' });
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'] ?? '', /^application\/xml/);
    const urls = [...res.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]!));
    for (const path of ['/cities', '/places', '/organizations', '/support', '/concierge', '/capture']) {
      assert.equal(urls.filter(u => u.href === config.publicUrl + path).length, 1, path);
    }
    for (const url of urls) {
      assert.equal(url.search + url.hash, '');
      assert.doesNotMatch(url.pathname, /^\/(?:capture|concierge)\//);
      assert.doesNotMatch(url.pathname, /^\/(?:admin|me|organize|plans|plan-invites|passport)(?:\/|$)/);
    }
  } finally {
    await app.close();
  }
});
