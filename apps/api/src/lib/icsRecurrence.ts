/**
 * Bounded RFC 5545 subset for public organizer calendars (OP-EVO-2026-12-09-02 §2 P0).
 *
 * Deterministic and pure: content lines → components → logical series → dated slots. Every slot keeps the identity of
 * its ORIGINAL recurrence instant (RECURRENCE-ID semantics) independently of its mutable start, so a moved, cancelled or
 * re-sent instance always maps to the same stored row. Anything outside the supported subset is surfaced as a review
 * issue instead of being guessed. Only a fixed allow-list of public properties is ever read: attendees, organizer
 * e-mail, alarms, attachments and conference data are never copied out of the parser.
 *
 * Supported: FREQ=DAILY|WEEKLY|MONTHLY, INTERVAL, COUNT | UNTIL, BYDAY (incl. ordinal weekdays for MONTHLY), BYMONTHDAY,
 * WKST (ignored safely for the supported rules), repeated RDATE / EXDATE (comma lists, TZID, UTC, VALUE=DATE),
 * RECURRENCE-ID overrides (moved or STATUS:CANCELLED, sparse or full), SEQUENCE + DTSTAMP ordering, CLASS.
 */

export type IcsProp = { value: string; params: Record<string, string> };
export type IcsComponent = Record<string, IcsProp[]>;

/** Hard bounds: input bytes are bounded by the fetcher (1 MB); these bound the work done on them. */
export const ICS_LIMITS = { maxComponents: 2000, maxIterations: 5000, maxSlotsPerSeries: 200, maxLineLength: 75_000, maxNesting: 8 };

/** Properties that may leave the parser. Everything else (ATTENDEE, ORGANIZER, ATTACH, X-*-CONFERENCE, VALARM…) is dropped. */
const ALLOWED = new Set(['UID', 'SUMMARY', 'DTSTART', 'DTEND', 'DURATION', 'LOCATION', 'URL', 'DESCRIPTION', 'CATEGORIES', 'STATUS', 'CLASS',
  'RRULE', 'RDATE', 'EXDATE', 'RECURRENCE-ID', 'SEQUENCE', 'DTSTAMP', 'LAST-MODIFIED']);

export class IcsOverflow extends Error { reason: string; constructor(reason: string) { super(reason); this.reason = reason; } }

/** Unfold, split, and collect VEVENT components (allowed properties only). VALARM and other nested blocks are skipped. */
export function readComponents(text: string): IcsComponent[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: IcsComponent[] = [];
  const stack: string[] = [];
  let cur: IcsComponent | null = null;
  for (const line of lines) {
    if (line.length > ICS_LIMITS.maxLineLength) throw new IcsOverflow('line_too_long');
    const up = line.toUpperCase();
    if (up.startsWith('BEGIN:')) {
      stack.push(up.slice(6));
      if (stack.length > ICS_LIMITS.maxNesting) throw new IcsOverflow('nesting');
      if (up === 'BEGIN:VEVENT' && stack.length <= 2) { cur = {}; if (out.length >= ICS_LIMITS.maxComponents) throw new IcsOverflow('too_many_components'); }
      continue;
    }
    if (up.startsWith('END:')) {
      const name = stack.pop();
      if (name === 'VEVENT' && cur) { out.push(cur); cur = null; }
      continue;
    }
    if (!cur || stack[stack.length - 1] !== 'VEVENT') continue; // properties of VALARM etc. are never read
    const colon = line.indexOf(':'); if (colon < 1) continue;
    const [rawName, ...ps] = line.slice(0, colon).split(';');
    const name = rawName.toUpperCase();
    if (!ALLOWED.has(name)) continue;
    const params = Object.fromEntries(ps.map((p) => { const i = p.indexOf('='); return [p.slice(0, i).toUpperCase(), p.slice(i + 1).replace(/^"|"$/g, '')]; }));
    (cur[name] ??= []).push({ value: line.slice(colon + 1), params });
  }
  return out;
}

/* ------------------------------ local wall time ------------------------------ */
export type Local = { y: number; mo: number; d: number; h: number; mi: number; s: number };
export type IcsTime = { local: Local; tz: string | null; utc: boolean; allDay: boolean };

/** Formatters are kept, one per zone: building one costs far more than using it. Zone names come from people, so the number is bounded. */
const clocks = new Map<string, Intl.DateTimeFormat>();
export function clockIn(zone: string): Intl.DateTimeFormat {
  let f = clocks.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (clocks.size >= 100) clocks.clear();
    clocks.set(zone, f);
  }
  return f;
}
export function validTz(tz: string) { try { clockIn(tz); return true; } catch { return false; } }
function offsetMs(utcMs: number, tz: string) {
  const p = Object.fromEntries(clockIn(tz)
    .formatToParts(new Date(utcMs)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utcMs;
}
/**
 * Wall-clock time in `tz` → UTC. A time inside a spring-forward gap resolves forward by the gap (RFC 5545 §3.3.5);
 * an ambiguous fall-back time resolves to the first (earlier) instant.
 */
export function wallToUtc(l: Local, tz: string): number {
  const guess = Date.UTC(l.y, l.mo - 1, l.d, l.h, l.mi, l.s);
  const before = offsetMs(guess - 43_200_000, tz), after = offsetMs(guess + 43_200_000, tz);
  const valid = [...new Set([before, after])].map((o) => guess - o).filter((t) => offsetMs(t, tz) === guess - t);
  if (valid.length) return Math.min(...valid); // ambiguous fall-back time → earlier instant
  return guess - before; // spring-forward gap → shifted forward by the gap
}
function toLocal(utcMs: number, tz: string): Local {
  const t = utcMs + offsetMs(utcMs, tz); const d = new Date(t);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
}

/** Parse one DATE or DATE-TIME value. Floating times use the fallback zone. Returns null on malformed input. */
export function parseTime(value: string, params: Record<string, string>, fallbackTz: string): IcsTime | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const local = { y: +y, mo: +mo, d: +d, h: +(h ?? 0), mi: +(mi ?? 0), s: +(s ?? 0) };
  if (local.mo < 1 || local.mo > 12 || local.d < 1 || local.d > daysIn(local.y, local.mo) || local.h > 23 || local.mi > 59 || local.s > 60) return null;
  const allDay = h === undefined || params.VALUE === 'DATE';
  if (z) return { local, tz: 'UTC', utc: true, allDay: false };
  const tz = params.TZID ? (validTz(params.TZID) ? params.TZID : null) : fallbackTz;
  return { local, tz, utc: false, allDay };
}
export const instant = (t: IcsTime, zone: string) => (t.utc ? Date.UTC(t.local.y, t.local.mo - 1, t.local.d, t.local.h, t.local.mi, t.local.s) : wallToUtc(t.local, t.tz ?? zone));
const daysIn = (y: number, mo: number) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
const dow = (y: number, mo: number, d: number) => new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); // 0 = Sunday
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const addDays = (l: Local, n: number): Local => { const t = new Date(Date.UTC(l.y, l.mo - 1, l.d + n)); return { ...l, y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; };

/** Slot key: the original instant in UTC (or the date for all-day), stable across moves, renames and re-sends. */
export const slotKey = (ms: number, allDay: boolean) => (allDay ? new Date(ms).toISOString().slice(0, 10).replace(/-/g, '') : new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''));

/* ------------------------------ RRULE ------------------------------ */
export type Rule = { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY'; interval: number; count?: number; until?: IcsTime; byDay: { n: number; day: number }[]; byMonthDay: number[] };
export function parseRule(v: string, fallbackTz: string): Rule | { unsupported: string } {
  const parts = Object.fromEntries(v.split(';').filter(Boolean).map((p) => { const [k, ...r] = p.split('='); return [k.toUpperCase(), r.join('=')]; }));
  const freq = parts.FREQ;
  if (!['DAILY', 'WEEKLY', 'MONTHLY'].includes(freq)) return { unsupported: `freq_${String(freq ?? 'missing').toLowerCase()}` };
  for (const k of Object.keys(parts)) if (!['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'WKST'].includes(k)) return { unsupported: k.toLowerCase() };
  if (parts.COUNT && parts.UNTIL) return { unsupported: 'count_and_until' };
  const interval = parts.INTERVAL ? Number(parts.INTERVAL) : 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 52) return { unsupported: 'interval' };
  const count = parts.COUNT ? Number(parts.COUNT) : undefined;
  if (count !== undefined && (!Number.isInteger(count) || count < 1 || count > 1000)) return { unsupported: 'count' };
  const until = parts.UNTIL ? parseTime(parts.UNTIL, {}, fallbackTz) ?? undefined : undefined;
  if (parts.UNTIL && !until) return { unsupported: 'until' };
  const byDay: Rule['byDay'] = [];
  for (const x of (parts.BYDAY ?? '').split(',').filter(Boolean)) {
    const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(x.trim());
    if (!m) return { unsupported: 'byday' };
    const n = m[1] ? Number(m[1]) : 0;
    if (n && (freq !== 'MONTHLY' || Math.abs(n) > 5)) return { unsupported: 'byday_ordinal' };
    byDay.push({ n, day: DAYS.indexOf(m[2].toUpperCase()) });
  }
  const byMonthDay = (parts.BYMONTHDAY ?? '').split(',').filter(Boolean).map(Number);
  if (byMonthDay.some((d) => !Number.isInteger(d) || d === 0 || Math.abs(d) > 31) || (byMonthDay.length && freq !== 'MONTHLY')) return { unsupported: 'bymonthday' };
  if (freq === 'DAILY' && byDay.length) return { unsupported: 'daily_byday' };
  return { freq: freq as Rule['freq'], interval, count, until, byDay, byMonthDay };
}

/**
 * Expand a rule from its DTSTART in local wall time. Returns local instants in order. COUNT counts every instance
 * from DTSTART (so an old master with a future occurrence is handled); iteration is bounded and overflow throws.
 */
export function expandRule(rule: Rule, start: IcsTime, untilMs: number, zone: string): Local[] {
  const out: Local[] = [];
  const startMs = instant(start, zone);
  const ruleUntil = rule.until ? instant(rule.until, zone) : Infinity;
  const limit = Math.min(untilMs, ruleUntil);
  let iter = 0, emitted = 0;
  const push = (l: Local) => {
    const ms = start.allDay ? Date.UTC(l.y, l.mo - 1, l.d) : instant({ ...start, local: l }, zone);
    if (ms < startMs) return true;
    if (ms > limit) return false;
    if (rule.count !== undefined && emitted >= rule.count) return false;
    emitted++; out.push(l);
    return true;
  };
  const tick = () => { if (++iter > ICS_LIMITS.maxIterations) throw new IcsOverflow('excessive_expansion'); };
  const base = start.local;
  if (rule.freq === 'DAILY') {
    for (let i = 0; ; i++) { tick(); if (!push(addDays(base, i * rule.interval))) break; }
  } else if (rule.freq === 'WEEKLY') {
    const days = rule.byDay.length ? [...new Set(rule.byDay.map((b) => b.day))] : [dow(base.y, base.mo, base.d)];
    // Week containing DTSTART, starting Monday (WKST default).
    const startDow = (dow(base.y, base.mo, base.d) + 6) % 7;
    const weekStart = addDays(base, -startDow);
    const order = days.map((d) => (d + 6) % 7).sort((a, b) => a - b);
    outer: for (let w = 0; ; w++) {
      for (const o of order) { tick(); if (!push(addDays(weekStart, w * 7 * rule.interval + o))) break outer; }
    }
  } else {
    outer: for (let k = 0; ; k++) {
      const mIdx = base.mo - 1 + k * rule.interval;
      const y = base.y + Math.floor(mIdx / 12), mo = (mIdx % 12) + 1, dim = daysIn(y, mo);
      const dates = new Set<number>();
      for (const md of rule.byMonthDay) { const d = md > 0 ? md : dim + md + 1; if (d >= 1 && d <= dim) dates.add(d); } // 31st skips short months
      for (const b of rule.byDay) {
        const all: number[] = []; for (let d = 1; d <= dim; d++) if (dow(y, mo, d) === b.day) all.push(d);
        if (!b.n) all.forEach((d) => dates.add(d)); else { const d = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (d) dates.add(d); }
      }
      if (!rule.byMonthDay.length && !rule.byDay.length && base.d <= dim) dates.add(base.d);
      for (const d of [...dates].sort((a, b) => a - b)) { tick(); if (!push({ ...base, y, mo, d })) break outer; }
      tick();
      if (k > 0 && Date.UTC(y, mo - 1, 1) > limit) break;
    }
  }
  return out;
}

/** Comma-separated date lists from repeated EXDATE / RDATE properties → original instants (ms). */
export function dateList(props: IcsProp[] | undefined, fallbackTz: string): { ms: number[]; bad: boolean } {
  const ms: number[] = []; let bad = false;
  for (const p of props ?? []) {
    if (p.params.VALUE === 'PERIOD') { bad = true; continue; }
    for (const v of p.value.split(',')) {
      const t = parseTime(v, p.params, fallbackTz);
      if (!t || (!t.utc && !t.tz)) { bad = true; continue; }
      ms.push(t.allDay ? Date.UTC(t.local.y, t.local.mo - 1, t.local.d) : instant(t, fallbackTz));
    }
  }
  return { ms, bad };
}
export { toLocal };
