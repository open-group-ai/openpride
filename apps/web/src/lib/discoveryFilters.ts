import { listingFacts } from '@openpride/shared/src/listingFacts.ts';
import type { EventItem } from './types';
import { get, qs } from './api.ts';
import { browserTz, localInputToIso, TIMEZONES } from './format.ts';

export const ATTEND = ['in_person', 'online', 'hybrid'] as const;
export const PRIVATE_KEYS = ['q', 'family', 'alcoholFree', 'accessible'] as const;
export function publicFilters(sp: URLSearchParams) {
  const result = new URLSearchParams();
  for (const k of ['city', 'category', 'attend', 'alsoOnline', 'from', 'to', 'startAfter', 'startBefore', 'tz', 'free', 'maxCost']) {
    const value = sp.get(k);
    if (value) result.set(k, value);
  }
  for (const flag of ['cancelled', 'real']) if (sp.get(flag) === 'true') result.set(flag, 'true');
  if (sp.get('dates') === 'all') result.set('dates', 'all');
  return result;
}

/** The filters that never go in the address, for this page's own history entry on the device. */
export function privateFilters(sp: URLSearchParams) {
  const result = new URLSearchParams();
  for (const k of PRIVATE_KEYS) { const value = sp.get(k); if (value) result.set(k, value); }
  return result.toString();
}

/** What the history entry remembers; anything else in its state is ignored. */
export function rememberedFilters(state: unknown) {
  const saved = (state as { filters?: unknown } | null)?.filters;
  return privateFilters(new URLSearchParams(typeof saved === 'string' ? saved : ''));
}

const hasPrivate = (sp: URLSearchParams) => PRIVATE_KEYS.some(k => !!sp.get(k));
const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const attendance = (sp: URLSearchParams) => ATTEND.find(a => a === sp.get('attend'));

/** Filter only in memory. Never include keywords, access needs or family and alcohol choices in requests. */
export function localMatches(rows: EventItem[], sp: URLSearchParams) {
  const words = fold(sp.get('q')?.trim() ?? '');
  const accessible = sp.get('accessible') === 'true';
  return rows.flatMap(event => {
    if (words && ![event.title, event.summary, event.city].some(v => v && fold(v).includes(words))) return [];
    if (sp.get('family') === 'true' && !event.family_friendly) return [];
    if (sp.get('alcoholFree') === 'true' && !event.alcohol_free) return [];
    if (!accessible) return [event];
    const found = listingFacts(event, { attend: attendance(sp), accessible, free: sp.get('free') === 'true',
      maxCost: sp.has('maxCost') ? Number(sp.get('maxCost')) : undefined });
    return found ? [found] : [];
  });
}

export function discoveryQuery(sp: URLSearchParams) {
  const zone = sp.get('tz');
  const tz = zone && TIMEZONES.includes(zone) ? zone : browserTz();
  const attend = attendance(sp);
  const end = sp.get('to');
  return qs({
    real: sp.get('real') === 'true',
    city: sp.get('city'), category: sp.get('category'), attend,
    from: sp.get('from') ? localInputToIso(sp.get('from') + 'T00:00', tz) : null,
    to: end ? localInputToIso(end + 'T23:59', tz)?.replace('T23:59:00', 'T23:59:59.999999') : null,
    startAfter: sp.get('startAfter'), startBefore: sp.get('startBefore'),
    maxCost: sp.get('maxCost'), free: sp.get('free') === 'true',
    ...(attend === 'online' ? { basis: 'viewer', tz } : {}),
    alsoOnline: !!sp.get('city') && sp.get('alsoOnline') === 'true',
  });
}

export type Results = { events: EventItem[]; offset: number; more: boolean };
export async function loadResults(sp: URLSearchParams, signal: AbortSignal, previous?: Results): Promise<Results> {
  const key = discoveryQuery(sp);
  const limit = hasPrivate(sp) ? 100 : 24;
  // Private criteria stay on device. Group only after applying them, including across pages.
  const group = (e: EventItem) => sp.get('dates') === 'all' ? e.id : e.status === 'cancelled' ? e.id : e.series_public_id || e.id;
  const events = new Map(previous?.events.map(e => [group(e), e]));
  let offset = previous?.offset ?? 0;
  let more = false;
  // Bound the work per click. An empty filtered page is never proof that later pages have no matches.
  for (let page = 0; page < 2; page++) {
    const data = await get<{ events: EventItem[] }>(`/events${key}${key ? '&' : '?'}cancelled=${sp.get('cancelled') === 'true'}&dates=${sp.get('cancelled') === 'true' || hasPrivate(sp) || sp.get('dates') === 'all' ? 'all' : 'first'}&limit=${limit}&offset=${offset}`, signal);
    signal.throwIfAborted();
    offset += data.events.length;
    more = data.events.length === limit;
    for (const e of localMatches(data.events, sp)) if (!events.has(group(e))) events.set(group(e), e);
    if (!more || events.size > (previous?.events.length ?? 0)) break;
  }
  return { events: Array.from(events.values()), offset, more };
}

type Option = { kind: string; count: number; patch: Record<string, string | null> };
export type Recovery = { options: Option[]; kept: string[]; resources: { count: number; city: string } | null };

export function changedFilters(sp: URLSearchParams, patch: Option['patch']) {
  const next = new URLSearchParams(sp);
  for (const [key, value] of Object.entries(patch)) {
    if (value == null) next.delete(key); else next.set(key, value);
  }
  const ordered = publicFilters(next);
  for (const k of PRIVATE_KEYS) if (next.get(k)) ordered.set(k, next.get(k)!);
  return ordered;
}

export async function recover(sp: URLSearchParams, signal: AbortSignal): Promise<Recovery> {
  const query = discoveryQuery(sp);
  const result = await get<Recovery>(`/events/recovery${query}${query ? '&' : '?'}dates=${sp.get('dates') === 'all' ? 'all' : 'first'}`, signal);
  if (!hasPrivate(sp)) return result;
  // The server sees only public criteria. Recount candidate alternatives here before suggesting any change.
  const candidates: [string, boolean, Option['patch']][] = [
    ['dates', sp.has('from') || sp.has('to'), { from: null, to: null }],
    ['online', sp.has('city') && !sp.has('alsoOnline') && !sp.has('attend'), { alsoOnline: 'true' }],
    ['time', sp.has('startAfter') || sp.has('startBefore'), { startAfter: null, startBefore: null }],
    ['category', sp.has('category'), { category: null }],
    ['keyword', sp.has('q'), { q: null }],
    ['attend', ['in_person', 'hybrid'].includes(sp.get('attend') ?? ''), { attend: null }],
  ];
  const options: Option[] = [];
  for (const [kind, enabled, patch] of candidates) {
    if (!enabled) continue;
    const candidate = changedFilters(sp, patch);
    const key = discoveryQuery(candidate);
    const data = await get<{ events: EventItem[] }>(`/events${key}${key ? '&' : '?'}dates=all&limit=100`, signal);
    signal.throwIfAborted();
    // Omit unconfirmed totals on truncated previews.
    if (data.events.length === 100) continue;
    const count = new Set(localMatches(data.events, candidate).filter(e => e.status === 'published').map(e => candidate.get('dates') === 'all' ? e.id : e.series_public_id || e.id)).size;
    if (count) options.push({ kind, count, patch });
  }
  return { ...result, options: options.sort((a, b) => b.count - a.count) };
}
