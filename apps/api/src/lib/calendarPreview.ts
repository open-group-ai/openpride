import { fetchPublicCalendar, publicFeedUrl, type FeedFetcher } from './publicCalendar.ts';
import { safeGetText } from './safeFetch.ts';
import { applyAllowedFields, holdRows, parseIcs, parseWebsite, validateRow } from './sourceImport.ts';

let fetcher: FeedFetcher = safeGetText;
/** Test seam: production always uses the guarded fetcher. */
export const setPreviewFetcher = (f: FeedFetcher | null) => { fetcher = f ?? safeGetText; };
export const PREVIEW_EVENTS = 10;

/** What the daily import would read from a public calendar, so a team can fix it before submitting. Nothing is stored. */
export async function previewCalendar(url: string, format: 'ics' | 'jsonld', city: { name: string; timezone: string }) {
  const res = format === 'ics' ? await fetchPublicCalendar(url, fetcher)
    : await fetcher(url, { httpsOnly: true, allowUrl: publicFeedUrl, maxBytes: 1_000_000, timeoutMs: 10_000, accept: 'text/html' }).catch(() => null);
  if (!res || res.status !== 200 || !res.body.trim()) return null;
  let rows;
  try {
    rows = holdRows(format === 'jsonld' ? parseWebsite(res.body, url, city.name, city.timezone, 'community') : parseIcs(res.body, city.timezone, 'community'))
      .map((r) => ({ r: applyAllowedFields(r, ['title', 'start', 'end', 'venue', 'url']), why: validateRow(r) }));
  } catch { return null; }
  const upcoming = rows.filter((x) => !x.why.length && !x.r.cancelled).map((x) => x.r).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = rows.filter((x) => x.why.length === 1 && x.why[0] === 'past').length;
  const held = rows.filter((x) => x.why.includes('private_access_held')).length;
  return {
    upcoming: upcoming.length, past, held,
    unclear: rows.filter((x) => x.why.length && !x.why.includes('private_access_held') && !(x.why.length === 1 && x.why[0] === 'past')).length,
    events: upcoming.slice(0, PREVIEW_EVENTS).map(({ title, startsAt, timezone, venue, allDay }) => ({ title, startsAt, timezone, venue, allDay: !!allDay })),
  };
}
