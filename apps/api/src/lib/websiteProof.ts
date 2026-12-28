import { one } from '../db.ts';
import { safeGetText } from './safeFetch.ts';

/**
 * A team shows that it runs its website by putting a tag on it. Staff see the result next to the organisation;
 * it never verifies anything by itself. The tag names the organisation, so another team's tag proves nothing.
 */
const NAME = 'openpride-verification';
export const proofTag = (orgId: string) => `<meta name="${NAME}" content="${orgId}">`;

const RAW = ['script', 'style', 'noscript', 'template', 'title'];
/** Only a tag in the page's head counts: comments, scripts and anything visitors could post in the body are ignored. One pass, no backtracking. */
export function hasProof(html: string, orgId: string): boolean {
  const lower = html.toLowerCase();
  for (let i = lower.indexOf('<'); i !== -1; i = lower.indexOf('<', i)) {
    if (lower.startsWith('<!--', i)) { const end = lower.indexOf('-->', i + 4); if (end === -1) return false; i = end + 3; continue; }
    const end = lower.indexOf('>', i); if (end === -1) return false;
    const tag = /^<(\/?[a-z][a-z0-9-]{0,40})/.exec(lower.slice(i, i + 48))?.[1];
    if (tag === '/head' || tag === 'body') return false;
    if (tag === 'meta' && end - i < 2000) {
      const attrs = new Map([...lower.slice(i + 5, end).matchAll(/([a-z-]{1,40})=(?:"([^"]*)"|'([^']*)'|([^\s"']+))/g)].map((m) => [m[1], (m[2] ?? m[3] ?? m[4]).trim()]));
      if (attrs.get('name') === NAME && attrs.get('content') === orgId.toLowerCase()) return true;
    }
    i = end + 1;
    if (tag && RAW.includes(tag)) { i = lower.indexOf(`</${tag}`, i); if (i === -1) return false; }
  }
  return false;
}

const host = (url: string) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
export type ProofFetcher = typeof safeGetText;
let fetcher: ProofFetcher = safeGetText;
/** Test seam: production always uses the guarded fetcher. */
export const setProofFetcher = (f: ProofFetcher | null) => { fetcher = f ?? safeGetText; };

/** Reads the website over https and follows redirects only within the same site, so an open redirect cannot lend its name. */
export async function checkWebsite(website: string, orgId: string): Promise<'ok' | 'website_unreachable' | 'website_tag_missing'> {
  const page = await fetcher(website.replace(/^http:/i, 'https:'), { httpsOnly: true, maxBytes: 2_000_000, allowUrl: (u) => host(u) === host(website) });
  if (!page || page.status !== 200) return 'website_unreachable';
  return hasProof(page.body, orgId) ? 'ok' : 'website_tag_missing';
}

/** When the team last showed it runs the website the organisation has now. Changing the website clears it. */
export const provedAtSql = `(SELECT max(a.created_at) FROM audit_events a WHERE a.target_kind = 'organization' AND a.target_id = o.id::text
  AND a.action = 'org.website_proved' AND a.meta->>'website' = o.website)`;
export const websiteProof = (orgId: string) => one<{ website: string | null; is_demo: boolean; proved_at: string | null }>(
  `SELECT o.website, o.is_demo, ${provedAtSql} AS proved_at FROM organizations o WHERE o.id = $1 AND o.hidden_at IS NULL`, [orgId]);
