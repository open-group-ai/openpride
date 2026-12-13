import { createHash } from 'node:crypto';
import { config } from '../config.ts';
import feed from './lisbonMetro.json' with { type: 'json' };

// Derived from Metropolitano de Lisboa, EPE GTFS under CC BY 4.0. See scripts/lisbon_metro.py.
// Only public, coarse listing coordinates enter this calculation. No network request or member location.
const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' });
function covered(at: Date) {
  if (!Number.isFinite(at.getTime())) return false;
  const key = dateFmt.format(at).replaceAll('-', '');
  return key >= feed.start && key <= feed.end;
}
// Pin the reviewed derivative too. A different input (including duplicate stations)
// stays quarantined until the review metadata and digest are updated together.
export function reviewedStations(snapshot: unknown) {
  const fingerprint = createHash('sha256').update(JSON.stringify(snapshot) ?? '').digest('hex');
  return fingerprint === '2576f0526330e5fa35583e3148d46f16a8b0f47cae34798e087ae62d367f6390';
}
const reviewed = reviewedStations(feed);
export function metroStatus(now = new Date()) {
  const state = config.pauseMetro ? 'paused' : !reviewed ? 'quarantined' : !covered(now) ? 'outside_window' : 'active';
  return { active: state === 'active', state, source: 'pt-ml-gtfs', schema: 1, reviewedOn: '2026-12-13',
    version: feed.version, stations: feed.stations.length, validFrom: feed.start.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'),
    validUntil: feed.end.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') };
}
type Listing = { status: string; city: string | null; country: string; visibility: string; stale_unlisted: boolean;
  address_private: string | null; venue_name: string | null; starts_at: Date | string; lat: number | null; lng: number | null };

export function nearbyMetro(e: Listing, physical: boolean, now = new Date()) {
  const at = new Date(e.starts_at);
  if (!physical || !e.venue_name || e.address_private || e.status !== 'published' || e.visibility !== 'public' || e.stale_unlisted ||
      e.country !== 'PT' || !['lisboa', 'lisbon'].includes(e.city?.trim().toLowerCase() ?? '') ||
      !metroStatus(now).active || !covered(at) || at < now || e.lat == null || e.lng == null) return null;
  const lat = Math.round(e.lat * 100) / 100;
  const lng = Math.round(e.lng * 100) / 100;
  const candidates = feed.stations.map(s => ({
    station: s, km: Math.hypot((s.lat - lat) * 111.2, (s.lon - lng) * 86.8),
  })).filter(x => x.km <= 1).sort((a, b) => a.km - b.km);
  // The public point is rounded, so never present this as a measured walk or a guaranteed nearest station.
  const station = candidates[0]?.station;
  return station ? { station: station.name, lines: station.lines, url: station.url, validUntil: metroStatus(now).validUntil } : null;
}
