/**
 * OP-EVO-2026-12-10-01 §2 — deterministic editorial screen and syndication matching for news.
 * Pure functions only, so web, API and tests share one corpus.
 *
 * The screen looks for sexually explicit or sexualised framing. It never uses identity words
 * (gay, lesbian, trans, queer, bisexual, LGBTQ+, drag…) as a reason; legitimate rights, culture
 * and health reporting (same-sex marriage, sexual health, sex education, HIV/PrEP) passes.
 */

/** Phrases that legitimately contain "sex" and must never trigger a hold. Removed before matching. */
const ALLOW = [
  /same[- ]sex/g, /sexual (?:and reproductive )?health/g, /sex(?:ual)? education/g, /sexual orientation/g, /sex characteristics/g,
  /sex (?:workers?|work) (?:rights|decriminali[sz]ation)/g, /sexual (?:violence|assault|harassment|abuse)/g, /sex offen[cs]e/g,
  /sexo seguro/g, /sa[uú]de sexual/g, /salud sexual/g, /educa[cç][aã]o sexual/g, /educaci[oó]n sexual/g, /orienta[cç][aã]o sexual/g, /orientaci[oó]n sexual/g,
  /mesmo sexo/g, /mismo sexo/g, /cambio de sexo/g, /mudan[cç]a de sexo/g,
];

/** Explicit material — always held. */
const EXPLICIT = [
  /\bporn\w*/, /\bpornhub\b/, /\bonlyfans\b/, /\bxxx\b/, /\bnsfw\b/, /\bnudes?\b/, /\bnaked\b/, /\bnudity\b/, /\berotic\w*/, /\bsex tape\b/,
  /\bfetish\w*/, /\bkink\w*/, /\bescort(?:s|ing)?\b/, /\bhook-?ups?\b/, /\bbaring all\b/, /\bthirst traps?\b/,
  /\b(?:topping|bottoming)\b/, /\bworship your\b/, /\bpornogr\w*/, /\bdesnud\w*/, /\bnudez\b/,
];
/** Sexualised framing or ambiguous sex-related headlines — held for an editor rather than guessed. */
const AMBIGUOUS = [
  /\bsexy\b/, /\bhottest\b/, /\bhot (?:pics|photos|men|guys|hunks?)\b/, /\bhunks?\b/, /\bshirtless\b/, /\bbulging\b/, /\bsultry\b/,
  /\bsex life\b/, /\bsex scenes?\b/, /\bcenas? de sexo\b/, /\bescenas? de sexo\b/, /\bhorniest\b/, /\bsteamy\b/, /\bfull-frontal\b/, /\bsexiest\b/, /\bsensual\w*/, /\bsexy pics\b/, /\bthirst\w*\b/, /\blingerie\b/, /\bunderwear\b/, /\bcalend[aá]rio sexy\b/,
];

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'");

export type ScreenResult = { decision: 'pass' | 'hold'; reason: string | null };

/** Deterministic pre-publication screen over headline, excerpt, URL and generated text. */
export function screenNews(fields: { title: string; excerpt?: string | null; url?: string | null; summary?: string | null }): ScreenResult {
  let txt = fold([fields.title, fields.excerpt ?? '', fields.summary ?? '', (fields.url ?? '').replace(/[-_/]+/g, ' ')].join(' \n '));
  for (const a of ALLOW) txt = txt.replace(new RegExp(a.source.normalize('NFKD').replace(/[̀-ͯ]/g, ''), 'g'), ' ');
  for (const r of EXPLICIT) { const m = r.exec(txt); if (m) return { decision: 'hold', reason: `explicit:${m[0].slice(0, 40)}` }; }
  for (const r of AMBIGUOUS) { const m = r.exec(txt); if (m) return { decision: 'hold', reason: `ambiguous:${m[0].slice(0, 40)}` }; }
  return { decision: 'pass', reason: null };
}

const TRACKING = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|cmpid|ito|smid|_ga|igshid|rss|output)$/i;
/** Canonical form for duplicate detection: https, no www, no tracking params, no fragment, no trailing slash. */
export function canonicalUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.protocol = 'https:'; u.hash = ''; u.hostname = u.hostname.replace(/^www\./, '').toLowerCase();
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    const s = u.toString().replace(/\/+(\?|$)/, '$1');
    return s;
  } catch { return null; }
}

const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'his', 'her', 'its', 'you', 'our', 'about', 'para', 'com', 'que', 'por', 'los', 'las', 'del', 'una', 'uma']);
export function titleTokens(title: string): Set<string> {
  return new Set(fold(title).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
}
export function jaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let i = 0; for (const x of a) if (b.has(x)) i++;
  return i / (a.size + b.size - i);
}
/** Last path segment ("slug") — syndicated network copies (them/Out/Advocate) share it across domains. */
export function urlSlug(raw: string): string | null {
  try { const seg = new URL(raw).pathname.split('/').filter(Boolean).pop() ?? ''; return seg.length >= 12 && seg.includes('-') ? seg.toLowerCase() : null; } catch { return null; }
}

export type NewsLike = { id: string; url: string; title: string; excerpt?: string | null; published_at: Date | string };
const WINDOW_MS = 72 * 3600_000;

/**
 * Strong-evidence syndication match. Requires a date window AND one of:
 * same canonical URL; same distinctive URL slug; or near-identical headline (Jaccard ≥ 0.85, ≥ 5 tokens)
 * with either matching excerpt tokens (≥ 0.6) or publication within 2 minutes. A weak shared title key never merges.
 */
export function isSyndicatedCopy(a: NewsLike, b: NewsLike): boolean {
  const ta = new Date(a.published_at).getTime(); const tb = new Date(b.published_at).getTime();
  if (!Number.isFinite(ta) || !Number.isFinite(tb) || Math.abs(ta - tb) > WINDOW_MS) return false;
  const ca = canonicalUrl(a.url); if (ca && ca === canonicalUrl(b.url)) return true;
  const sa = urlSlug(a.url); if (sa && sa === urlSlug(b.url)) return true;
  const A = titleTokens(a.title); const B = titleTokens(b.title);
  if (Math.min(A.size, B.size) < 5 || jaccard(A, B) < 0.85) return false;
  if (Math.abs(ta - tb) <= 2 * 60_000) return true;
  return jaccard(titleTokens(a.excerpt ?? ''), titleTokens(b.excerpt ?? '')) >= 0.6;
}

/** Choose the lead for a candidate among already-published leads (earliest-published lead wins; stable). */
export function findLead<T extends NewsLike>(candidate: NewsLike, leads: T[]): T | null {
  const m = leads.filter((l) => l.id !== candidate.id && isSyndicatedCopy(candidate, l))
    .sort((x, y) => new Date(x.published_at).getTime() - new Date(y.published_at).getTime() || String(x.id).localeCompare(String(y.id)));
  return m[0] ?? null;
}
