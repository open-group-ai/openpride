/**
 * Day-of itinerary logic (OP-EVO-2026-12-08-01). Deterministic and pure: no network, no clock reads.
 * Day boundaries and ordering use each stop's own timezone. A night runs until 05:00 local, so a
 * 01:00 stop after a 22:00 stop stays on the same night, including across DST changes.
 */

export type DayStopInput = {
  id: string;
  starts_at: string | null;
  ends_at?: string | null;
  /** IANA timezone of the event (or the plan's city for places and notes). */
  timezone?: string | null;
  /** Continuity state from the plan API, e.g. ok, changed, cancelled, unavailable, past, stale. */
  state?: string | null;
};

export type DayStopStatus = 'cancelled' | 'past' | 'now' | 'next' | 'later' | 'untimed';

export type DayStop<T extends DayStopInput = DayStopInput> = T & {
  status: DayStopStatus;
  /** Night the stop belongs to, as YYYY-MM-DD in its timezone (null when untimed). */
  day: string | null;
  start: number | null;
  end: number | null;
};

export type DayItinerary<T extends DayStopInput = DayStopInput> = {
  stops: DayStop<T>[];
  current: DayStop<T> | null;
  next: DayStop<T> | null;
  previous: DayStop<T> | null;
  /** The night to show first: the current or next stop's, else the latest past one's. */
  focusDay: string | null;
};

/** Default length of a stop with no end time; matches the calendar export. */
export const DEFAULT_STOP_MS = 2 * 3600_000;
/** Local hour before which a stop counts as the previous night. */
export const NIGHT_ROLLOVER_HOUR = 5;
/** How long a saved day view stays usable after the last stop ends. */
export const OFFLINE_GRACE_MS = 6 * 3600_000;

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(ms: number, tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    try { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }); }
    catch { f = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }); }
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour) };
}

/** The night (YYYY-MM-DD, local) an instant belongs to, with the 05:00 rollover. */
export function nightOf(ms: number, tz: string | null | undefined): string {
  const { y, m, d, h } = parts(ms, tz || 'UTC');
  // Calendar arithmetic on the local date, so DST shifts never move the boundary.
  const day = new Date(Date.UTC(y, m - 1, d - (h < NIGHT_ROLLOVER_HOUR ? 1 : 0)));
  return day.toISOString().slice(0, 10);
}

const toMs = (v: string | null | undefined) => {
  if (!v) return null;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};

/** Order stops by time, assign each a status relative to `now`, and pick the current, next and previous stop. */
export function dayItinerary<T extends DayStopInput>(items: T[], now: number): DayItinerary<T> {
  const stops: DayStop<T>[] = items.map((i) => {
    const start = toMs(i.starts_at);
    const rawEnd = toMs(i.ends_at ?? null);
    const end = start == null ? null : rawEnd != null && rawEnd > start ? rawEnd : start + DEFAULT_STOP_MS;
    const dead = i.state === 'cancelled' || i.state === 'unavailable';
    const status: DayStopStatus = dead ? 'cancelled' : start == null ? 'untimed' : end! <= now ? 'past' : start <= now ? 'now' : 'later';
    return { ...i, status, day: start == null ? null : nightOf(start, i.timezone), start, end };
  });
  stops.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || (a.end ?? 0) - (b.end ?? 0) || a.id.localeCompare(b.id));
  const live = stops.filter((s) => s.status !== 'cancelled' && s.start != null);
  const current = live.filter((s) => s.status === 'now').at(-1) ?? null;
  const next = live.find((s) => s.status === 'later') ?? null;
  if (next) next.status = 'next';
  const previous = [...live].reverse().find((s) => s.status === 'past') ?? null;
  const focusDay = (current ?? next ?? previous)?.day ?? null;
  return { stops, current, next, previous, focusDay };
}

/**
 * When a saved day view must stop being shown: the end of the last live stop plus the grace period,
 * capped by the server-issued expiry. A device clock earlier than `checkedAt` is treated as expired,
 * so moving the clock back cannot extend the view.
 */
export function offlineViewUsable(o: { checkedAt: number; expiresAt: number }, deviceNow: number): boolean {
  if (!Number.isFinite(o.checkedAt) || !Number.isFinite(o.expiresAt)) return false;
  if (deviceNow < o.checkedAt - 5 * 60_000) return false;
  return deviceNow < o.expiresAt;
}

/** Server expiry for a day view: last live stop end + grace, at least checkedAt + grace, at most 48 h ahead. */
export function offlineExpiry(stops: Pick<DayStop, 'status' | 'end'>[], checkedAt: number): number {
  const lastEnd = Math.max(checkedAt, ...stops.filter((s) => s.status !== 'cancelled' && s.end != null).map((s) => s.end!));
  return Math.min(lastEnd + OFFLINE_GRACE_MS, checkedAt + 48 * 3600_000);
}

/** Destination-only directions handoff. Uses the public venue name and city, never a private address or the user's location. */
export function directionsUrl(dest: { venue?: string | null; city?: string | null; lat?: number | null; lng?: number | null; precise?: boolean }): string | null {
  if (dest.precise && dest.lat != null && dest.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}`;
  const q = [dest.venue, dest.city].map((s) => s?.trim()).filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null;
}

export type OfflineDay = {
  revision: number;
  checked_at: string;
  expires_at: string;
  stops: Array<DayStopInput & {
    title: string; venue: string | null; verified_at: string | null;
  }>;
};

/** Wall time catches sleep, elapsed time prevents a clock rollback extending a saved view. */
export function savedDayValid(day: OfflineDay, elapsedMs: number, now: number) {
  const checkedAt = Date.parse(day.checked_at);
  const expiresAt = Date.parse(day.expires_at);
  return Number.isFinite(elapsedMs) && elapsedMs >= 0 && checkedAt + elapsedMs < expiresAt &&
    expiresAt <= checkedAt + 48 * 3600_000 && offlineViewUsable({ checkedAt, expiresAt }, now);
}
