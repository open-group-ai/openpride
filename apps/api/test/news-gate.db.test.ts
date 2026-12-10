import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
// OP-EVO-2026-12-10-01 §2: pre-publication editorial gate, classifier failure, syndicated duplicates, retries and public enforcement.
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const skip = !enabled && 'no local test database';
process.env.OPENPRIDE_ENV ??= 'test'; process.env.AI_GATEWAY_URL = '';
let pool: any; let news: any; let app: any; let sourceA: string; let sourceB: string; let sourceC: string;
const tag = randomBytes(3).toString('hex');
const ok = async (t: string, ex: string) => ({ summary: `Summary of ${t}`, topics: ['culture'], sensitive: false, kind: 'reporting' as const });
const failing = async () => { throw new Error('http_503'); };

async function item(src: string, guid: string, title: string, url: string, at: string, status = 'pending') {
  return (await pool.query(`INSERT INTO news_items(source_id, guid, url, title, published_at, language, excerpt, content_hash, status, canonical_url)
    VALUES ($1,$2,$3,$4,$5,'en','Excerpt text','h',$6,$3) RETURNING id`, [src, `${tag}-${guid}`, url, title, at, status])).rows[0].id as string;
}
const status = async (id: string) => (await pool.query('SELECT status, duplicate_of, hold_reason FROM news_items WHERE id = $1', [id])).rows[0];

before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  news = await import('../src/lib/news.ts');
  app = await (await import('../src/server.ts')).buildServer();
  const src = async (n: string) => (await pool.query(`INSERT INTO news_sources(name, owner, homepage, feed_url, type, review_status) VALUES ($1,'o','https://x.test','https://x.test/'||$1,'rss','approved') RETURNING id`, [`${n}-${tag}`])).rows[0].id;
  sourceA = await src('them'); sourceB = await src('advocate'); sourceC = await src('out');
  await pool.query(`UPDATE news_items SET status = 'retracted' WHERE status = 'pending'`); // isolate from any leftover rows
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM news_sources WHERE id = ANY($1::uuid[])', [[sourceA, sourceB, sourceC]]);
  await app?.close();
});

test('new items stay off public surfaces until reviewed; classifier failure keeps them pending', { skip }, async () => {
  const a = await item(sourceA, 'g1', `Gate story ${tag} about a Louisiana nonprofit making hormones free`, `https://them.test/community/gate-${tag}-louisiana-nonprofit`, '2026-12-09T21:48:36Z');
  let r = await app.inject({ url: `/api/v1/news?q=${tag}` });
  assert.equal(r.json().news.length, 0);
  assert.equal((await app.inject({ url: `/api/v1/news/${a}` })).statusCode, 404);
  const out = await news.reviewNews({ classify: failing, limit: 50 });
  assert.ok(out.deferred >= 1);
  assert.equal((await status(a)).status, 'pending');
  await news.reviewNews({ classify: ok, limit: 50 });
  assert.equal((await status(a)).status, 'published');
  r = await app.inject({ url: `/api/v1/news?q=${tag}` });
  assert.equal(r.json().news.length, 1);
});

test('explicit items are held with a reason and decision history; clean controls publish', { skip }, async () => {
  const x = await item(sourceA, 'x1', `Most popular porn stars ${tag}`, `https://them.test/x-${tag}`, '2026-12-09T10:00:00Z');
  const c = await item(sourceA, 'c1', `Japan recognises same-sex marriage certificate ${tag}`, `https://them.test/c-${tag}-japan-marriage`, '2026-12-09T09:00:00Z');
  const d = await news.reviewNews({ classify: ok, limit: 50, dryRun: true });
  assert.equal((await status(x)).status, 'pending', 'dry run writes nothing');
  assert.ok(d.decisions.some((z: any) => z.id === x && z.decision === 'hold'));
  await news.reviewNews({ classify: ok, limit: 50 });
  const sx = await status(x);
  assert.equal(sx.status, 'review'); assert.match(sx.hold_reason, /^explicit:porn/);
  assert.equal((await status(c)).status, 'published');
  const h = (await pool.query('SELECT decision, reason, prior_status FROM news_decisions WHERE item_id = $1', [x])).rows;
  assert.deepEqual(h.map((z: any) => [z.decision, z.prior_status]), [['hold', 'pending']]);
  // Classifier flags explicit on an innocuous-looking headline → held too.
  const y = await item(sourceA, 'y1', `Weekend gallery ${tag}`, `https://them.test/y-${tag}`, '2026-12-09T08:00:00Z');
  await news.reviewNews({ classify: async () => ({ summary: 's', explicit: true }), limit: 50 });
  assert.equal((await status(y)).hold_reason, 'classifier:explicit');
});

test('syndicated copies collapse to one lead card with alternative sources; retries are idempotent', { skip }, async () => {
  const t = `Attendees say the Dolly Parton musical ${tag} includes a drag show and an entire gay bar`;
  const a = await item(sourceA, 'd1', t, `https://them.test/entertainment/dolly-${tag}-musical-gay`, '2026-12-09T17:57:31Z');
  const b = await item(sourceB, 'd2', t, `https://advocate.test/news/culture/dolly-${tag}-musical-gay`, '2026-12-09T17:57:31Z');
  await news.reviewNews({ classify: ok, limit: 50 });
  await news.reviewNews({ classify: ok, limit: 50 }); // retry: nothing pending, no new decisions
  const [sa, sb] = [await status(a), await status(b)];
  assert.equal([sa.duplicate_of, sb.duplicate_of].filter(Boolean).length, 1, 'exactly one copy points at a lead');
  const lead = sa.duplicate_of ? b : a; const copy = lead === a ? b : a;
  const list = (await app.inject({ url: `/api/v1/news?q=${encodeURIComponent('Dolly Parton musical ' + tag)}` })).json().news;
  assert.equal(list.length, 1); assert.equal(list[0].id, lead); assert.equal(list[0].alternative_sources, 1);
  const det = (await app.inject({ url: `/api/v1/news/${copy}` })).json();
  assert.equal(det.news.lead_id, lead); assert.deepEqual(det.alternatives.map((z: any) => z.id), [lead]); assert.ok(det.related.some((z: any) => z.id === lead), 'legacy clients see the alternative');
  const n = (await pool.query('SELECT count(*)::int AS n FROM news_decisions WHERE item_id = ANY($1::uuid[])', [[a, b]])).rows[0].n;
  assert.equal(n, 2);
  // Search also returns one card.
  const s = (await app.inject({ url: `/api/v1/search?q=${encodeURIComponent('Dolly Parton musical ' + tag)}` })).json();
  assert.equal(s.news.length, 1);
});

test('a source update re-enters review; moderation hold/restore is recorded and reversible', { skip }, async () => {
  const a = await item(sourceC, 'm1', `City council majority story ${tag}`, `https://out.test/m-${tag}-council`, '2026-12-09T05:00:00Z');
  await news.reviewNews({ classify: ok, limit: 50 });
  assert.equal((await status(a)).status, 'published');
  await pool.query(`UPDATE news_items SET status = 'pending', content_hash = 'h2' WHERE id = $1`, [a]); // as ingestSource does on change
  assert.equal((await app.inject({ url: `/api/v1/news/${a}` })).statusCode, 404);
  await news.reviewNews({ classify: ok, limit: 50 });
  assert.equal((await status(a)).status, 'published');
  const { applyHide } = await import('../src/lib/moderation.ts');
  await applyHide('news', a, true);
  assert.equal((await status(a)).status, 'review');
  assert.equal((await app.inject({ url: `/api/v1/news/${a}` })).statusCode, 404);
  await applyHide('news', a, false);
  assert.equal((await status(a)).status, 'published');
  const h = (await pool.query('SELECT decision FROM news_decisions WHERE item_id = $1 ORDER BY id', [a])).rows.map((z: any) => z.decision);
  assert.deepEqual(h, ['publish', 'publish', 'hold', 'restore']);
});

test('backfill re-reviews legacy published items: dry run writes nothing, apply holds explicit and collapses copies once', { skip }, async () => {
  const leg = async (src: string, g: string, title: string, url: string) => {
    const id = await item(src, g, title, url, '2026-12-08T18:31:09Z', 'published');
    await pool.query(`UPDATE news_items SET summary = 'Legacy summary', reviewed_at = NULL WHERE id = $1`, [id]); return id;
  };
  await pool.query(`UPDATE news_items SET reviewed_at = now() WHERE reviewed_at IS NULL`); // scope this test to its own legacy rows
  const nosum = await item(sourceA, 'b0', `Legacy item without summary ${tag}`, `https://them.test/b0-${tag}-legacy`, '2026-12-08T10:00:00Z', 'published');
  await pool.query('UPDATE news_items SET reviewed_at = NULL WHERE id = $1', [nosum]);
  const x = await leg(sourceC, 'b1', `Ranking 17 sexy pics ${tag}`, `https://out.test/b-${tag}-sexy-pics`);
  const a = await leg(sourceA, 'b2', `9 celebrities ${tag} you might not know are pansexual`, `https://them.test/celebrity/pansexual-${tag}-celebrities`);
  const b = await leg(sourceC, 'b3', `9 celebrities ${tag} you might not know are pansexual`, `https://out.test/celebs/pansexual-${tag}-celebrities`);
  const never = async () => { throw new Error('must not call classifier'); };
  const dry = await news.reviewNews({ statuses: ['published'], unreviewedOnly: true, dryRun: true, classify: never, limit: 50 });
  assert.deepEqual([dry.examined, dry.held, dry.duplicates, dry.published, dry.deferred], [4, 1, 1, 2, 0]);
  assert.equal((await status(x)).status, 'published', 'dry run leaves exposure unchanged');
  const run1 = await news.reviewNews({ statuses: ['published'], unreviewedOnly: true, classify: never, limit: 2, runId: 'bf-test' });
  const run2 = await news.reviewNews({ statuses: ['published'], unreviewedOnly: true, classify: never, limit: 50, runId: 'bf-test' });
  assert.equal(run1.examined + run2.examined, 4, 'restartable batches cover each item once');
  assert.equal((await status(nosum)).status, 'published');
  assert.equal((await news.reviewNews({ statuses: ['published'], unreviewedOnly: true, classify: never, limit: 50 })).examined, 0);
  assert.equal((await status(x)).status, 'review');
  assert.equal([(await status(a)).duplicate_of, (await status(b)).duplicate_of].filter(Boolean).length, 1);
  const runs = (await pool.query(`SELECT count(*)::int AS n FROM news_decisions WHERE run_id = 'bf-test'`)).rows[0].n;
  assert.equal(runs, 4);
});

test('transient classifier errors retry; the pass continues past isolated failures; repeated failure goes to editors', { skip }, async () => {
  const r1 = await item(sourceA, 'r1', `Flaky gateway story ${tag}`, `https://them.test/r1-${tag}`, '2026-12-07T01:00:00Z');
  const r2 = await item(sourceA, 'r2', `Ordinary council report ${tag}`, `https://them.test/r2-${tag}`, '2026-12-07T02:00:00Z');
  const flaky = async (t: string) => { if (t.startsWith('Flaky')) throw new Error('http_422'); return ok(t, ''); };
  await news.reviewNews({ limit: 50, classify: flaky });
  assert.equal((await status(r1)).status, 'pending', 'one failure keeps it pending');
  assert.equal((await status(r2)).status, 'published', 'later items are still reviewed');
  for (let i = 0; i < 4; i++) await news.reviewNews({ limit: 50, classify: flaky });
  assert.deepEqual([(await status(r1)).status, (await status(r1)).hold_reason], ['review', 'classifier_failed:http_422']);
});

test('gateway adult_content_refused holds the item without counting as an outage', { skip }, async () => {
  const a = await item(sourceA, 'ac1', `Refused item ${tag}`, `https://them.test/ac1-${tag}`, '2026-12-06T01:00:00Z');
  const b = await item(sourceA, 'ac2', `Fine item ${tag}`, `https://them.test/ac2-${tag}`, '2026-12-06T02:00:00Z');
  await news.reviewNews({ limit: 50, classify: async (t: string) => { if (t.startsWith('Refused')) throw new Error('http_422:adult_content_refused'); return ok(t, ''); } });
  assert.deepEqual([(await status(a)).status, (await status(a)).hold_reason], ['review', 'classifier:adult_content_refused']);
  assert.equal((await status(b)).status, 'published');
});
