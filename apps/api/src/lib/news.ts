import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { pool, q } from '../db.ts';
import { summarizeNews } from '../ai/agents.ts';
import { canonicalUrl, findLead, screenNews } from './newsPolicy.ts';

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
      // New and changed items enter 'pending': nothing reaches a public surface until reviewNews() decides to publish.
      // A changed headline/excerpt re-enters review (a retraction is never undone by the source).
      const r = await pool.query(
        `INSERT INTO news_items(source_id, guid, url, title, published_at, language, region, topics, kind, excerpt, cluster_key, content_hash, canonical_url, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pending')
         ON CONFLICT (source_id, guid) DO UPDATE SET title = EXCLUDED.title, excerpt = EXCLUDED.excerpt, content_hash = EXCLUDED.content_hash,
           url = EXCLUDED.url, canonical_url = EXCLUDED.canonical_url, cluster_key = EXCLUDED.cluster_key,
           summary = NULL, status = CASE WHEN news_items.status = 'retracted' THEN 'retracted' ELSE 'pending' END, updated_at = now()
         WHERE news_items.content_hash <> EXCLUDED.content_hash
         RETURNING id, (xmax = 0) AS inserted, status`,
        [src.id, it.guid, it.url, it.title, it.publishedAt, src.language, src.geography, src.topics, src.default_kind, it.excerpt, clusterKey(it.title), hash, canonicalUrl(it.url)]);
      if (r.rows[0]?.inserted) inserted++;
      else if (r.rows[0]) {
        updated++;
        await pool.query(`INSERT INTO news_corrections(item_id, note, kind) VALUES ($1, 'Source updated the headline or description.', 'source_update')`, [r.rows[0].id]);
        if (r.rows[0].status === 'pending') await recordDecision(r.rows[0].id, 'pending', 'source_changed', null);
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
  await reviewNews({ limit: 40 });
  return results.reduce((a, r) => ({ inserted: a.inserted + r.inserted, updated: a.updated + r.updated }), { inserted: 0, updated: 0 });
}

export async function recordDecision(itemId: string, decision: string, reason: string, prior: string | null, actor = 'system', runId: string | null = null) {
  await pool.query('INSERT INTO news_decisions(item_id, decision, reason, actor, prior_status, run_id) VALUES ($1,$2,$3,$4,$5,$6)',
    [itemId, decision, reason.slice(0, 200), actor, prior, runId]);
}

type Classifier = typeof summarizeNews;
const MAX_ATTEMPTS = 5; const MAX_CONSECUTIVE = 3;
export type ReviewOutcome = { published: number; held: number; duplicates: number; deferred: number; examined: number };

/**
 * Pre-publication editorial pass, separate from summarisation.
 * 1. Deterministic screen (explicit / sexualised framing) → hold for an editor; no model call needed.
 * 2. Classifier summary + flags; explicit or ambiguous → hold. Classifier failure → item stays 'pending' (off public surfaces)
 *    and the pass continues with the next item; already-approved items keep being served.
 * 3. Generated summary re-screened, then syndicated copies are linked to one lead (duplicate_of) before publishing.
 * dryRun computes the same decisions without writing.
 */
export async function reviewNews(opts: { limit?: number; dryRun?: boolean; classify?: Classifier; runId?: string; statuses?: string[]; unreviewedOnly?: boolean } = {}): Promise<ReviewOutcome & { decisions: { id: string; title: string; decision: string; reason: string }[] }> {
  const classify = opts.classify ?? summarizeNews;
  const statuses = opts.statuses ?? ['pending'];
  // Oldest first so the earliest-published copy of a syndicated story becomes the lead.
  const items = await q(`SELECT id, url, title, excerpt, language, published_at, status, summary FROM news_items WHERE status = ANY($1::text[])
                          ${opts.unreviewedOnly ? 'AND reviewed_at IS NULL' : ''} ORDER BY published_at ASC, id LIMIT $2`, [statuses, Math.min(opts.limit ?? 40, 500)]);
  const dryDuplicates = new Set<string>();
  const out = { published: 0, held: 0, duplicates: 0, deferred: 0, examined: items.length, decisions: [] as { id: string; title: string; decision: string; reason: string }[] };
  let gatewayDown = false; let failures = 0;
  for (const it of items) {
    const note = (decision: string, reason: string) => out.decisions.push({ id: it.id, title: it.title, decision, reason });
    const pre = screenNews({ title: it.title, excerpt: it.excerpt, url: it.url });
    if (pre.decision === 'hold') {
      out.held++; note('hold', pre.reason!);
      if (!opts.dryRun) await hold(it, pre.reason!, opts.runId);
      continue;
    }
    let summary: string | null = it.status === 'published' ? it.summary : null; let flags: any = {};
    // Already-published items are re-screened and deduplicated without the classifier (they keep serving if it is down);
    // only new or changed ('pending') items need a classifier pass before first publication.
    if (!summary && it.status !== 'published') {
      if (gatewayDown) { out.deferred++; note('pending', 'classifier_unavailable'); continue; }
      try { const s = await classify(it.title, it.excerpt, it.language); summary = s.summary; flags = s; }
      catch (e: any) {
        // Gateway errors (including the intermittent 422 seen in prod) are transient: the item stays pending and retries.
        // After MAX_ATTEMPTS failures it goes to the editor queue; after MAX_CONSECUTIVE failures in a pass we stop calling.
        const msg = String(e?.message ?? 'error').slice(0, 60);
        // The gateway refusing the item itself for a general audience is a content verdict, not an outage: hold for editors.
        if (/adult_content_refused/.test(msg)) {
          out.held++; note('hold', 'classifier:adult_content_refused');
          if (!opts.dryRun) await hold(it, 'classifier:adult_content_refused', opts.runId);
          continue;
        }
        failures++;
        if (opts.dryRun) { out.deferred++; note('pending', `classifier_error:${msg}`); }
        else {
          const r = await pool.query(`UPDATE news_items SET review_attempts = review_attempts + 1 WHERE id = $1 AND status = $2 RETURNING review_attempts`, [it.id, it.status]);
          if ((r.rows[0]?.review_attempts ?? 0) >= MAX_ATTEMPTS) { out.held++; note('hold', `classifier_failed:${msg}`); await hold(it, `classifier_failed:${msg}`, opts.runId); }
          else { out.deferred++; note('pending', `classifier_error:${msg}`); }
        }
        if (failures >= MAX_CONSECUTIVE || /^(not_configured|disabled|user_budget)$/.test(msg)) gatewayDown = true;
        continue;
      }
      failures = 0;
    }
    if (flags.explicit || flags.ambiguous) {
      const reason = flags.explicit ? 'classifier:explicit' : 'classifier:ambiguous';
      out.held++; note('hold', reason);
      if (!opts.dryRun) await hold(it, reason, opts.runId, summary);
      continue;
    }
    const post = screenNews({ title: it.title, summary });
    if (post.decision === 'hold') {
      out.held++; note('hold', `summary_${post.reason}`);
      if (!opts.dryRun) await hold(it, `summary_${post.reason}`, opts.runId, summary);
      continue;
    }
    const leads = await q(`SELECT id, url, title, excerpt, published_at FROM news_items
      WHERE status = 'published' AND duplicate_of IS NULL AND id <> $1 AND published_at BETWEEN $2::timestamptz - interval '72 hours' AND $2::timestamptz + interval '72 hours'`,
      [it.id, it.published_at]);
    const lead = findLead(it, leads.filter((l: any) => !dryDuplicates.has(l.id)));
    if (lead && opts.dryRun) dryDuplicates.add(it.id);
    if (lead) { out.duplicates++; note('duplicate', `lead:${lead.id}`); } else { out.published++; note('publish', 'screen_and_classifier_pass'); }
    if (opts.dryRun) continue;
    await pool.query(
      `UPDATE news_items SET status = 'published', duplicate_of = $2, hold_reason = NULL, reviewed_at = now(), updated_at = now(),
         summary = COALESCE($3, summary), summary_model = CASE WHEN $3::text IS NULL THEN summary_model ELSE 'in-apps-inference' END,
         topics = CASE WHEN $4::text[] IS NOT NULL AND array_length($4::text[],1) > 0 THEN $4 ELSE topics END,
         sensitive = COALESCE($5, sensitive), kind = COALESCE($6, kind)
       WHERE id = $1 AND status = $7`,
      [it.id, lead?.id ?? null, flags.summary ?? null, flags.topics ?? null, flags.sensitive ?? null, flags.kind ?? null, it.status]);
    await recordDecision(it.id, lead ? 'duplicate' : 'publish', lead ? `lead:${lead.id}` : 'screen_and_classifier_pass', it.status, 'system', opts.runId ?? null);
  }
  return out;
}

async function hold(it: { id: string; status: string }, reason: string, runId?: string, summary?: string | null) {
  await pool.query(`UPDATE news_items SET status = 'review', hold_reason = $2, reviewed_at = now(), updated_at = now(), summary = COALESCE($3, summary) WHERE id = $1 AND status = $4`,
    [it.id, reason.slice(0, 200), summary ?? null, it.status]);
  // Copies linked to a held lead stay hidden with it: they carry the same story, and restoring the lead restores them.
  await recordDecision(it.id, 'hold', reason, it.status, 'system', runId ?? null);
}

/** @deprecated kept for callers; editorial review now owns summarisation. */
export const summarizePending = (limit: number) => reviewNews({ limit });
