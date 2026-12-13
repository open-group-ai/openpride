import { isPublicLink } from '@openpride/shared';
import { safeGetText } from './safeFetch.ts';

// Only descriptive public paths. Opaque feed tokens are bearer credentials even without a query.
export function publicFeedUrl(raw: string): boolean {
  if (!isPublicLink(raw) || /[?#\\]/.test(raw)) return false;
  try {
    const u = new URL(raw);
    const path = decodeURIComponent(u.pathname);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
      !/[%?#\\]|(?:^|[\/._-])(?:private|secret|token|invite|auth|subscribe|subscription|icalshare)(?:[\/._-]|$)|[a-z\d_-]{24,}/i.test(path);
  } catch { return false; }
}

export type FeedFetcher = (url: string, opts: NonNullable<Parameters<typeof safeGetText>[1]> & {
  maxBytes: number; timeoutMs: number; accept: string;
}) => Promise<{ status: number; body: string; contentType?: string; etag?: string; retryAfter?: string | null } | null>;

export async function fetchPublicCalendar(url: string, fetcher: FeedFetcher = safeGetText, etag?: string | null) {
  if (!publicFeedUrl(url)) return null;
  const res = await fetcher(url, { httpsOnly: true, allowUrl: publicFeedUrl, timeoutMs: 10_000,
    maxBytes: 1_000_000, accept: 'text/calendar', ifNoneMatch: etag ?? undefined }).catch(() => null);
  if (!res || res.status !== 200) return res;
  if (!/^text\/calendar(?:\s*;|$)/i.test(res.contentType ?? '') || Buffer.byteLength(res.body) > 1_000_000 ||
    !/^BEGIN:VCALENDAR\r?\n[\s\S]*\nEND:VCALENDAR$/i.test(res.body.trim())) return null;
  return res;
}

// Shared by review, preview, commit and the worker. The graph_sources alias must be s.
export const liveRights = `(s.rights_until IS NULL OR (s.withdrawn_at IS NULL AND s.rights_until > clock_timestamp()
  AND EXISTS (SELECT 1 FROM organizations o WHERE o.id=s.owner_org_id AND o.verification='verified'
    AND NOT o.is_demo AND o.hidden_at IS NULL)))`;
