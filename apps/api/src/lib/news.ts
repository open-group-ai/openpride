import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { pool, q } from '../db.ts';
import { summarizeNews } from '../ai/agents.ts';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', processEntities: true });
const UA = 'OpenPrideBot/1.0 (+https://openpride.run/about/news-policy)';

const text = (v: any): string => (v == null ? '' : typeof v === 'string' ? v : typeof v === 'number' ? String(v) : v['#text'] ?? '');
export function stripHtml(s: string) {
  return s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&(amp|quot|apos|#039|lt|gt|nbsp|hellip|rsquo|lsquo|ldquo|rdquo|ndash|mdash);/g, (m) => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&#039;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&hellip;': '…', '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”', '&ndash;': '–', '&mdash;': '—' } as Record<string, string>)[m] ?? m)
    .replace(/\s+/g, ' ').trim();
}
/** Short attribution excerpt — never the article body. */
export const excerptOf = (s: string) => { const t = stripHtml(s); return t.length > 240 ? `${t.slice(0, 237).replace(/\s+\S*$/, '')}…` : t; };
export const clusterKey = (title: string) =>
  stripHtml(title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3).sort().slice(0, 8).join(' ');

export type FeedItem = { guid: string; url: string; title: string; publishedAt: Date; excerpt: string };

export function parseFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const rssItems = doc?.rss?.channel?.item ?? doc?.['rdf:RDF']?.item;
  const atomEntries = doc?.feed?.entry;
  const raw = [].concat(rssItems ?? atomEntries ?? []);
  const out: FeedItem[] = [];
  for (const it of raw as any[]) {
    const link = text(it.link) || (Array.isArray(it.link) ? it.link.find((l: any) => l['@rel'] !== 'self')?.['@href'] : it.link?.['@href']) || '';
    const title = stripHtml(text(it.title));
    const date = new Date(text(it.pubDate) || text(it['dc:date']) || text(it.published) || text(it.updated));
    if (!title || !/^https?:\/\//.test(link) || Number.isNaN(date.getTime())) continue;
    out.push({ guid: (text(it.guid) || text(it.id) || link).slice(0, 500), url: link, title: title.slice(0, 300), publishedAt: date,
      excerpt: excerptOf(text(it.description) || text(it.summary) || '') });
  }
  return out;
}

export async function ingestSource(src: { id: string; feed_url: string; language: string; geography: string; topics: string[]; default_kind: string }) {
  let inserted = 0; let updated = 0;
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
    const res = await fetch(src.feed_url, { signal: ctrl.signal, headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, text/xml' } }).finally(() => clearTimeout(t));
    if (!res.ok) throw new Error(`http_${res.status}`);
    const items = parseFeed(await res.text()).filter((i) => i.publishedAt.getTime() > Date.now() - 45 * 86400_000).slice(0, 40);
    for (const it of items) {
      const hash = createHash('sha256').update(`${it.title}\n${it.excerpt}`).digest('hex');
      const r = await pool.query(
        `INSERT INTO news_items(source_id, guid, url, title, published_at, language, region, topics, kind, excerpt, cluster_key, content_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (source_id, guid) DO UPDATE SET title = EXCLUDED.title, excerpt = EXCLUDED.excerpt, content_hash = EXCLUDED.content_hash,
           summary = NULL, updated_at = now()
         WHERE news_items.content_hash <> EXCLUDED.content_hash
         RETURNING id, (xmax = 0) AS inserted`,
        [src.id, it.guid, it.url, it.title, it.publishedAt, src.language, src.geography, src.topics, src.default_kind, it.excerpt, clusterKey(it.title), hash]);
      if (r.rows[0]?.inserted) inserted++;
      else if (r.rows[0]) {
        updated++;
        await pool.query(`INSERT INTO news_corrections(item_id, note, kind) VALUES ($1, 'Source updated the headline or description.', 'source_update')`, [r.rows[0].id]);
      }
    }
    await pool.query('UPDATE news_sources SET last_fetched_at = now(), last_error = NULL WHERE id = $1', [src.id]);
  } catch (e: any) {
    await pool.query('UPDATE news_sources SET last_fetched_at = now(), last_error = $2 WHERE id = $1', [src.id, String(e?.message ?? e).slice(0, 200)]);
  }
  return { inserted, updated };
}

export async function ingestAll() {
  const sources = await q(`SELECT id, feed_url, language, geography, topics, default_kind FROM news_sources WHERE review_status = 'approved' AND type = 'rss'`);
  const results = await Promise.all(sources.map((s) => ingestSource(s)));
  await summarizePending(20);
  return results.reduce((a, r) => ({ inserted: a.inserted + r.inserted, updated: a.updated + r.updated }), { inserted: 0, updated: 0 });
}

/** AI summaries for newest unsummarised items; sensitive items go to the editorial review queue. */
export async function summarizePending(limit: number) {
  const items = await q(`SELECT id, title, excerpt, language FROM news_items WHERE summary IS NULL AND status = 'published' ORDER BY published_at DESC LIMIT $1`, [limit]);
  for (const it of items) {
    try {
      const s = await summarizeNews(it.title, it.excerpt, it.language);
      await pool.query(
        `UPDATE news_items SET summary = $2, summary_model = 'in-apps-inference', topics = CASE WHEN $3::text[] IS NOT NULL AND array_length($3::text[],1) > 0 THEN $3 ELSE topics END,
           sensitive = $4, kind = coalesce($5, kind), status = CASE WHEN $4 THEN 'review' ELSE status END, updated_at = now() WHERE id = $1`,
        [it.id, s.summary, s.topics ?? null, !!s.sensitive, s.kind ?? null]);
    } catch { break; } // gateway unavailable: keep source excerpt; retry next run
  }
}
