import { setTimeout as pause } from 'node:timers/promises';
import { isPublicLink } from '@openpride/shared';
import { safeGetText } from './safeFetch.ts';
import type { Row } from './sourceImport.ts';

type City = { city_country: string; city_name: string; city_tz: string };
const endpoint = 'https://app.ticketmaster.com/discovery/v2/events.json';
export function reviewedMarket(src: City & { canonical_url: string }) {
  try {
    const u = new URL(src.canonical_url);
    return ['PT','ES'].includes(src.city_country) && u.protocol === 'https:' &&
      /^(www\.)?ticketmaster\.(es|pt|com)$/.test(u.host) && !u.username && !u.password;
  } catch { return false; }
}

function cityKey(name: string) {
  const k = name.trim().toLowerCase();
  return k === 'lisbon' ? 'lisboa' : k;
}

// A keyword hit is a candidate only. Never infer withdrawal from search results.
export function candidate(e: any, city: City, category: string): Row | null {
  const venues = e?._embedded?.venues, start = e?.dates?.start, status = e?.dates?.status?.code;
  const v = venues?.[0];
  if (!Array.isArray(venues) || venues.length !== 1 || v?.country?.countryCode !== city.city_country ||
      typeof v.city?.name !== 'string' || cityKey(v.city.name) !== cityKey(city.city_name) ||
      typeof e.id !== 'string' || !/^[\w.-]{1,100}$/.test(e.id) || typeof e.name !== 'string' || !e.name.trim() ||
      typeof start?.dateTime !== 'string' || !/Z$/.test(start.dateTime) || !Number.isFinite(Date.parse(start.dateTime)) ||
      start.timeTBA || start.dateTBA || start.dateTBD || !['onsale','offsale','cancelled','canceled'].includes(status) ||
      typeof e.url !== 'string' || !/^https:\/\/(www\.)?ticketmaster\.(es|pt|com)\//i.test(e.url)) return null;
  const url = e.url.split(/[?#]/)[0];
  if (!isPublicLink(url)) return null;
  return { sourceRecordId: 'ticketmaster:' + e.id, title: e.name.trim(), startsAt: new Date(start.dateTime).toISOString(),
    endsAt: null, timezone: city.city_tz, venue: typeof v.name === 'string' ? v.name : null, url, description: '',
    category, isFree: null, costMin: null, priceStatus: 'unknown', cancelled: ['cancelled','canceled'].includes(status) };
}

const request = (url: string) => safeGetText(url, { maxRedirects: 0, maxBytes: 2_000_000, timeoutMs: 8000,
  httpsOnly: true, accept: 'application/json', allowUrl: u => u.startsWith(endpoint + '?') });
let next = 0;
export async function ticketmaster(city: City, category: string, key: string, get = request) {
  if (!key || !['PT','ES'].includes(city.city_country)) throw new Error('configuration');
  if (Date.now() < next) throw new Error('rate');
  next = Date.now() + 60000;
  const rows = new Map<string, Row>();
  for (const keyword of ['LGBTQ','Pride']) {
    const params = new URLSearchParams({ keyword, city: city.city_name, countryCode: city.city_country,
      size: '50', sort: 'date,asc', apikey: key });
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt || keyword === 'Pride') await pause(500);
      const res = await get(endpoint + '?' + params);
      if (res?.status === 429) {
        const delay = Number(res.retryAfter);
        next = Date.now() + 1000 * Math.max(60, Number.isFinite(delay) ? delay : 60);
        throw new Error('rate');
      }
      if (!attempt && (!res || res.status >= 500)) continue;
      if (res?.status !== 200) throw new Error('unavailable');
      const data = JSON.parse(res.body);
      const events = data?._embedded?.events ?? (data?.page?.totalElements === 0 ? [] : null);
      if (!Array.isArray(events) || events.length > 50) throw new Error('invalid');
      for (const e of events) {
        const row = candidate(e, city, category);
        if (row) rows.set(row.sourceRecordId, row);
      }
      break;
    }
  }
  return [...rows.values()];
}
