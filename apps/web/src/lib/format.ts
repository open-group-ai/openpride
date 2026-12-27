/** Locale-aware formatting. Event times render in the event's own timezone. */

const safeTz = (tz?: string | null) => {
  if (!tz) return undefined;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return undefined; }
};

export function fmtDate(iso: string | null | undefined, locale: string, tz?: string | null, opts: Intl.DateTimeFormatOptions = {}) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: safeTz(tz), ...opts }).format(d);
}

export function fmtDateTime(iso: string | null | undefined, locale: string, tz?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: safeTz(tz) }).format(d);
}

export function fmtTime(iso: string | null | undefined, locale: string, tz?: string | null) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: safeTz(tz) }).format(new Date(iso));
}

/** Joins the two ends of a range in words, so no locale shows a dash: "18:00 to 21:00", "18:00 a 21:00". */
export const rangeWord = (locale: string) => (/^(pt|es)/.test(locale) ? 'a' : 'to');

/** "Sat, Dec 7, 18:00 to 21:00" in the event's own timezone. */
export function fmtRange(start: string, end: string | null, locale: string, tz?: string | null) {
  const s = fmtDateTime(start, locale, tz);
  if (!end) return s;
  const sameDay = fmtDate(start, locale, tz) === fmtDate(end, locale, tz);
  return `${s} ${rangeWord(locale)} ${sameDay ? fmtTime(end, locale, tz) : fmtDateTime(end, locale, tz)}`;
}

export function dayParts(iso: string, locale: string, tz?: string | null) {
  const d = new Date(iso); const z = safeTz(tz);
  return {
    day: new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: z }).format(d),
    month: new Intl.DateTimeFormat(locale, { month: 'short', timeZone: z }).format(d).replace('.', ''),
  };
}

export function fmtMoney(v: number | string | null | undefined, currency: string, locale: string) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); }
  catch { return `${n} ${currency}`; }
}

export function fmtRelative(iso: string | null | undefined, locale: string) {
  if (!iso) return '';
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return fmtDate(iso, locale);
}

/** Convert an ISO instant to a <input type="datetime-local"> value in the given timezone. */
export function isoToLocalInput(iso: string | null | undefined, tz: string) {
  if (!iso) return '';
  // No offset (e.g. "2027-06-12T15:00" read from a poster): already wall-clock time in the event's zone.
  const wall = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(iso.trim());
  if (wall) return `${wall[1]}T${wall[2]}`;
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: safeTz(tz), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Offset (minutes) of a timezone at a given instant. */
function tzOffsetMinutes(tz: string, at: Date) {
  const z = safeTz(tz) ?? 'UTC';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Convert a datetime-local value interpreted in `tz` into an ISO string with explicit offset. */
export function localInputToIso(v: string, tz: string) {
  if (!v) return null;
  const [date, time] = v.split('T');
  if (!date || !time) return null;
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi));
  let off = tzOffsetMinutes(tz, guess);
  off = tzOffsetMinutes(tz, new Date(guess.getTime() - off * 60000));
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${date}T${time.slice(0, 5)}:00${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

export const TIMEZONES: string[] = (() => {
  try { return (Intl as any).supportedValuesOf('timeZone') as string[]; } catch { return ['Europe/Lisbon', 'Europe/Madrid', 'Europe/London', 'UTC']; }
})();

export const browserTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon'; } catch { return 'Europe/Lisbon'; } };

export const absUrl = (path: string) => `${window.location.origin}${path}`;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Date presets in the visitor's own calendar: today, or this weekend (Saturday to Sunday, or the rest of it if already started). */
export function presetRange(p: 'any' | 'today' | 'weekend', now = new Date()): { from?: string; to?: string } {
  if (p === 'today') return { from: ymd(now), to: ymd(now) };
  if (p === 'weekend') {
    const dow = now.getDay(); // 0 Sun … 6 Sat
    const sat = new Date(now); sat.setDate(now.getDate() + (dow === 0 ? -1 : 6 - dow));
    const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
    return { from: ymd(dow === 0 ? now : sat), to: ymd(sun) };
  }
  return {};
}

/** Stored language codes ("pt-PT", "en") → names in the reader's locale ("português europeu", "inglês"). Free text is kept as typed. */
export function fmtLanguages(codes: readonly string[] | null | undefined, locale: string): string {
  if (!codes?.length) return '';
  let dn: Intl.DisplayNames | null = null;
  try { dn = new Intl.DisplayNames([locale], { type: 'language' }); } catch { dn = null; }
  const names = codes.map((c) => {
    const code = c.trim();
    if (!dn || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(code)) return code;
    try { const n = dn.of(code); return n && n.toLowerCase() !== code.toLowerCase() ? n : code; } catch { return code; }
  });
  const uniq = [...new Set(names)];
  try { return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(uniq); } catch { return uniq.join(', '); }
}

/** ISO country code ("PT") → localized name ("Portugal" / "Portugal" / "Portugal"; "ES" → "Espanha"/"Spain"/"España"). */
export function fmtCountry(code: string | null | undefined, locale: string): string {
  const c = (code ?? '').trim();
  if (!/^[A-Za-z]{2}$/.test(c)) return c;
  try { return new Intl.DisplayNames([locale], { type: 'region' }).of(c.toUpperCase()) ?? c; } catch { return c; }
}

/** Full localized range for side-by-side comparisons: "sábado, 13 de dezembro de 2026, 18:00 a 22:00". */
export function fmtRangeLong(start: string, end: string | null, locale: string, tz?: string | null) {
  const s = new Date(start); if (Number.isNaN(s.getTime())) return '';
  const zone = safeTz(tz);
  const full = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: zone });
  if (!end) return full.format(s);
  const e = new Date(end); if (Number.isNaN(e.getTime())) return full.format(s);
  try { return full.formatRange(s, e).replace(/\s*[–—]\s*/g, ` ${rangeWord(locale)} `); } catch { return `${full.format(s)} ${rangeWord(locale)} ${full.format(e)}`; }
}

/** A stop kept as a note: its first line is the title. The venue is shown on its own, so its line is not repeated. */
export function noteParts(note: string, venue?: string | null) {
  const [title = '', ...rest] = note.split('\n').map((l) => l.trim()).filter(Boolean);
  return { title, details: rest.filter((l) => !venue || (l !== venue && !venue.startsWith(`${l}, `) && !venue.endsWith(`, ${l}`))).join('\n') };
}

/** Localised time of a saved card, always naming the zone used. Dates stay dates, and "UTC" or a bare offset shows in the reader's zone. */
export function fmtCardTime(d: { starts_at: string | null; ends_at: string | null; timezone: string | null }, locale: string, range: (from: string, to: string) => string) {
  const start = d.starts_at;
  if (!start || Number.isNaN(Date.parse(start))) return start;
  const end = d.ends_at && Date.parse(d.ends_at) > Date.parse(start) ? d.ends_at : null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const day = (v: string) => fmtDate(v, locale, 'UTC');
    return end && day(end) !== day(start) ? range(day(start), day(end)) : day(start);
  }
  const absolute = /(Z|[+-]\d{2}:?\d{2})$/.test(start);
  const named = d.timezone?.includes('/') ? safeTz(d.timezone) : undefined;
  // Without an offset the value is already the clock time at the venue: format it as written.
  const tz = absolute ? named ?? browserTz() : 'UTC';
  const iso = (v: string) => (/(Z|[+-]\d{2}:?\d{2})$/.test(v) || !/T/.test(v) ? v : `${v}Z`);
  const at = (v: string) => `${fmtDate(iso(v), locale, tz)}, ${fmtTime(iso(v), locale, tz)}`;
  const zone = absolute ? tz : d.timezone;
  const text = !end ? at(start) : range(at(start), fmtDate(iso(end), locale, tz) === fmtDate(iso(start), locale, tz) ? fmtTime(iso(end), locale, tz) : at(end));
  return zone ? `${text} (${zone})` : text;
}
