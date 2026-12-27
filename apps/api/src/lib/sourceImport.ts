import { reviewPublicPreview } from '../ai/sourceReview.ts';
import { draftFromJsonLd, jsonLdEvents } from './capture.ts';
import { config } from '../config.ts';
import { type FeedFetcher, fetchPublicCalendar, liveRights } from './publicCalendar.ts';
import { createHash } from 'node:crypto';
import type pg from 'pg';
import { EVENT_CATEGORIES, classifyLink, findPrivateAccess, isPublicLink } from '@openpride/shared';
import { one, pool, q } from '../db.ts';
import { EVENT_IN_CITY } from './cityGraph.ts';
import { uniqueSlug } from './security.ts';
import { safeGetText } from './safeFetch.ts';
import { fetchIlgaProgramme, parseIlgaProgramme } from './ilgaProgramme.ts';
import { audit, notify } from './audit.ts';
import { readComponents, IcsOverflow, ICS_LIMITS, parseTime, instant, wallToUtc, toLocal, slotKey, parseRule, expandRule, dateList, type IcsComponent } from './icsRecurrence.ts';
import { SEEN_FIELDS } from './attendance.ts';

/**
 * Source import pipeline (OP-EVO-2026-12-06-01 §2.1). Deterministic: parse → normalize → validate →
 * dedupe → preview. Nothing is written to public records until a human admin commits the preview, and
 * every committed batch can be rolled back. Only real public data from a reviewed source is imported.
 */

export const MAX_IMPORT_ROWS = 500;
export type PriceStatus = 'free' | 'paid' | 'unknown';
export type Row = {
  sourceRecordId: string; title: string; startsAt: string; endsAt: string | null; timezone: string;
  venue: string | null; url: string | null; description: string; category: string; isFree: boolean | null; costMin: number | null; cancelled: boolean;
  /** Explicit price state (§2 P1): only affirmative evidence makes a record free. Absent = derive from isFree/costMin. */
  priceStatus?: PriceStatus; currency?: string | null;
  /** Recurring series (§2 P0): provider series key (UID), the ORIGINAL slot instant, whether the slot was moved, all-day. */
  seriesKey?: string; originalStart?: string; moved?: boolean; allDay?: boolean; sequence?: number;
  /** Non-blocking notes for reviewers (e.g. a price that could not be parsed safely). */
  warnings?: string[];
  /** Parser findings that make the record unusable as-is (e.g. no clear start time stated by the source). */
  issues?: string[];
  /** Explicit attendance evidence from the provider (never inferred from a missing venue). */
  attendance?: 'online' | 'in_person';
  /** Modes the provider explicitly says are NOT offered (e.g. Eventbrite `online_event: false`). An imported option of
   * such a mode is withdrawn (with history); organizer-entered options are never touched. */
  deniedModes?: ('online' | 'in_person')[];
};
export type Mismatch = { field: 'start' | 'venue' | 'price' | 'cancelled'; source: string | boolean | null; ours: string | boolean | null };
export type PlannedRow = Row & { action: 'create' | 'update' | 'unchanged' | 'duplicate' | 'expired' | 'invalid'; reasons: string[]; matchId?: string; matchTitle?: string; mismatch?: Mismatch[] };

/* ------------------------------ time zones ------------------------------ */
export function validTimeZone(tz: string) { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } }
function tzOffsetMs(utcMs: number, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(utcMs)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utcMs;
}
/** Wall-clock time in `tz` → UTC instant (handles DST by re-evaluating the offset once). */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let t = guess - tzOffsetMs(guess, tz);
  t = guess - tzOffsetMs(t, tz);
  return new Date(t);
}

/* ------------------------------ ICS ------------------------------ */
const unescapeIcs = (v: string) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
export const ICS_HORIZON_DAYS = 90;
type Comp = IcsComponent;
const first = (c: Comp, k: string) => c[k]?.[0];
const val = (c: Comp, k: string) => first(c, k)?.value;
/** Revision order for duplicate deliveries: SEQUENCE, then DTSTAMP / LAST-MODIFIED. Order-independent. */
const revKey = (c: Comp) => [Number(val(c, 'SEQUENCE') ?? 0) || 0, val(c, 'LAST-MODIFIED') ?? '', val(c, 'DTSTAMP') ?? ''] as const;
const newer = (a: Comp, b: Comp) => { const x = revKey(a), y = revKey(b); return x[0] !== y[0] ? x[0] > y[0] : x[1] !== y[1] ? x[1] > y[1] : x[2] > y[2]; };
function durationMs(c: Comp, startMs: number, fallbackTz: string, zone: string): number | null {
  const end = first(c, 'DTEND');
  if (end) { const t = parseTime(end.value, end.params, fallbackTz); return t ? (t.allDay ? Date.UTC(t.local.y, t.local.mo - 1, t.local.d) : instant(t, zone)) - startMs : null; }
  const d = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(val(c, 'DURATION') ?? '');
  return d ? ((+(d[1] ?? 0) * 7 + +(d[2] ?? 0)) * 86400 + +(d[3] ?? 0) * 3600 + +(d[4] ?? 0) * 60 + +(d[5] ?? 0)) * 1000 : null;
}
const isPrivate = (c: Comp) => ['PRIVATE', 'CONFIDENTIAL'].includes((val(c, 'CLASS') ?? 'PUBLIC').toUpperCase()) || /^x-.*(invit|private)/i.test(val(c, 'CLASS') ?? '');
/** Fields of one VEVENT (allow-listed); overrides fall back to their master for anything they omit (sparse overrides). */
function fields(c: Comp, master: Comp | null, defaultCategory: string) {
  const g = (k: string) => val(c, k) ?? (master ? val(master, k) : undefined);
  const cats = (g('CATEGORIES') ?? '').toLowerCase().split(',').map((x) => x.trim());
  return {
    title: unescapeIcs(g('SUMMARY') ?? '').trim(), venue: g('LOCATION') ? unescapeIcs(g('LOCATION')!).trim() : null,
    url: g('URL')?.trim() ? stripTracking(g('URL')!.trim()) : null, description: unescapeIcs(g('DESCRIPTION') ?? '').trim(),
    category: cats.find((x) => (EVENT_CATEGORIES as readonly string[]).includes(x)) ?? defaultCategory,
  };
}
/** Tracking parameters and secret-looking query values never leave the parser. */
export function stripTracking(u: string): string | null {
  try {
    const url = new URL(u);
    if (!/^https?:$/.test(url.protocol)) return null;
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_|_hs|token|key|secret|sig|auth|pwd|pass)/i.test(k)) url.searchParams.delete(k);
    url.hash = ''; url.username = ''; url.password = '';
    return url.toString();
  } catch { return null; }
}

/**
 * ICS → rows. A non-recurring VEVENT keeps its UID as the record id (existing identities are preserved). A recurring
 * one becomes one row per dated slot keyed `UID#<original slot>` with its series key, so moved and cancelled instances
 * keep their identity. Private/confidential components are withheld entirely (no title, venue or text reaches the
 * preview). Unsupported constructs and overflow are review issues, never guesses.
 */
export function parseIcs(text: string, fallbackTz: string, defaultCategory: string, opts: { now?: Date; horizonDays?: number } = {}): Row[] {
  const now = (opts.now ?? new Date()).getTime();
  const windowStart = now - 6 * 3600_000, windowEnd = now + (opts.horizonDays ?? ICS_HORIZON_DAYS) * 86400_000;
  let comps: Comp[];
  try { comps = readComponents(text); }
  catch (e) { if (e instanceof IcsOverflow) return [withheld('ics:input', fallbackTz, [`partial_input_${e.reason}`])]; throw e; }
  const rows: Row[] = [];
  const byUid = new Map<string, Comp[]>();
  for (const c of comps) {
    const uid = (val(c, 'UID') ?? '').trim().slice(0, 200);
    if (!uid) {
      if (c.RRULE || c.RDATE || c['RECURRENCE-ID']) { rows.push(withheld(hashId(val(c, 'SUMMARY') ?? '', val(c, 'DTSTART') ?? ''), fallbackTz, ['missing_uid'])); continue; }
      rows.push(...single(c, hashId(val(c, 'SUMMARY') ?? '', val(c, 'DTSTART') ?? ''), fallbackTz, defaultCategory));
      continue;
    }
    (byUid.get(uid) ?? byUid.set(uid, []).get(uid)!).push(c);
  }
  for (const [uid, group] of byUid) {
    try { rows.push(...series(uid, group, fallbackTz, defaultCategory, windowStart, windowEnd)); }
    catch (e) { if (e instanceof IcsOverflow) rows.push(withheld(uid, fallbackTz, [e.reason], uid)); else throw e; }
  }
  return rows;
}
function withheld(id: string, tz: string, issues: string[], seriesKey?: string): Row {
  return { sourceRecordId: id, title: '', startsAt: '', endsAt: null, timezone: tz, venue: null, url: null, description: '', category: 'community',
    isFree: null, costMin: null, priceStatus: 'unknown', cancelled: false, issues, ...(seriesKey ? { seriesKey } : {}) };
}
function single(c: Comp, id: string, fallbackTz: string, defaultCategory: string): Row[] {
  if (isPrivate(c)) return [withheld(id, fallbackTz, ['private_source'])];
  const ds = first(c, 'DTSTART');
  const st = ds ? parseTime(ds.value, ds.params, fallbackTz) : null;
  const zone = st?.tz ?? fallbackTz;
  const startMs = st ? (st.allDay ? wallToUtc({ ...st.local, h: 0, mi: 0, s: 0 }, zone) : instant(st, zone)) : null;
  const dur = startMs != null ? durationMs(c, st!.allDay ? Date.UTC(st!.local.y, st!.local.mo - 1, st!.local.d) : startMs, fallbackTz, zone) : null;
  const issues = ds && st && !st.utc && !st.tz ? ['uncertain_zone'] : [];
  return [{ sourceRecordId: id, ...fields(c, null, defaultCategory), startsAt: startMs != null ? new Date(startMs).toISOString() : '',
    endsAt: startMs != null && dur != null && dur > 0 ? new Date(startMs + dur).toISOString() : null, timezone: zone, isFree: null, costMin: null, priceStatus: 'unknown',
    cancelled: (val(c, 'STATUS') ?? '').toUpperCase() === 'CANCELLED', ...(st?.allDay ? { allDay: true } : {}), ...(issues.length ? { issues } : {}),
    sequence: revKey(c)[0] }];
}
function series(uid: string, group: Comp[], fallbackTz: string, defaultCategory: string, windowStart: number, windowEnd: number): Row[] {
  let master: Comp | null = null;
  const overrides = new Map<string, { c: Comp; ms: number; allDay: boolean }>();
  const seriesIssues: string[] = [];
  for (const c of group) {
    const rid = first(c, 'RECURRENCE-ID');
    if (!rid) { if (!master || newer(c, master)) master = c; continue; }
    if (rid.params.RANGE) seriesIssues.push('unsupported_range');
    const t = parseTime(rid.value, rid.params, fallbackTz);
    if (!t || (!t.utc && !t.tz)) { seriesIssues.push('uncertain_zone'); continue; }
    const ms = t.allDay ? Date.UTC(t.local.y, t.local.mo - 1, t.local.d) : instant(t, fallbackTz);
    const k = slotKey(ms, t.allDay);
    const prev = overrides.get(k);
    if (!prev || newer(c, prev.c)) overrides.set(k, { c, ms, allDay: t.allDay });
  }
  if (group.some(isPrivate)) return [withheld(uid, fallbackTz, ['private_source'], uid)];
  // A plain one-off event: keep the legacy UID identity.
  if (master && !master.RRULE && !master.RDATE && !overrides.size) return single(master, uid.slice(0, 300), fallbackTz, defaultCategory).map((r) => ({ ...r, sourceRecordId: uid.slice(0, 300) }));
  const ds = master ? first(master, 'DTSTART') : undefined;
  const st = ds ? parseTime(ds.value, ds.params, fallbackTz) : null;
  if (master && !st) seriesIssues.push('start');
  if (st && !st.utc && !st.tz) seriesIssues.push('uncertain_zone');
  const zone = st?.tz && st.tz !== 'UTC' ? st.tz : fallbackTz;
  if ((master?.RRULE?.length ?? 0) > 1) seriesIssues.push('unsupported_multiple_rrule');
  // Original slots generated by the rule and RDATEs, minus EXDATEs.
  const slots = new Map<string, { ms: number; allDay: boolean }>();
  let excluded = new Set<string>();
  if (master && st) {
    const masterMs = st.allDay ? Date.UTC(st.local.y, st.local.mo - 1, st.local.d) : instant(st, zone);
    const rr = val(master, 'RRULE');
    if (rr) {
      const rule = parseRule(rr, zone);
      if ('unsupported' in rule) seriesIssues.push(`unsupported_rule_${rule.unsupported}`);
      else for (const l of expandRule(rule, st, windowEnd + 400 * 86400_000, zone)) {
        const ms = st.allDay ? Date.UTC(l.y, l.mo - 1, l.d) : wallToUtc(l, zone);
        if (ms > windowEnd) break;
        slots.set(slotKey(ms, st.allDay), { ms, allDay: st.allDay });
      }
    } else slots.set(slotKey(masterMs, st.allDay), { ms: masterMs, allDay: st.allDay });
    const rd = dateList(master.RDATE, zone), ex = dateList(master.EXDATE, zone);
    if (rd.bad || ex.bad) seriesIssues.push('unsupported_date_list');
    for (const ms of rd.ms) slots.set(slotKey(ms, st.allDay), { ms, allDay: st.allDay });
    excluded = new Set(ex.ms.map((ms) => slotKey(ms, st.allDay)));
    for (const k of excluded) slots.delete(k);
  }
  const out: Row[] = [];
  const base = master ?? null;
  const masterDur = master && st ? durationMs(master, st.allDay ? Date.UTC(st.local.y, st.local.mo - 1, st.local.d) : instant(st, zone), fallbackTz, zone) : null;
  const keys = new Set([...slots.keys(), ...overrides.keys()]);
  for (const k of keys) {
    const slot = slots.get(k), ov = overrides.get(k);
    const origMs = slot?.ms ?? ov!.ms, allDay = slot?.allDay ?? ov!.allDay;
    const issues: string[] = [];
    if (ov && excluded.has(k) && (val(ov.c, 'STATUS') ?? '').toUpperCase() !== 'CANCELLED') issues.push('contradictory_exception');
    if (ov && !slot && !excluded.has(k) && master) issues.push('orphan_override');
    let startMs = origMs, dur = masterDur;
    const ovStart = ov ? first(ov.c, 'DTSTART') : undefined;
    if (ovStart) {
      const t = parseTime(ovStart.value, ovStart.params, zone);
      if (!t || (!t.utc && !t.tz)) issues.push('uncertain_zone');
      else { startMs = t.allDay ? Date.UTC(t.local.y, t.local.mo - 1, t.local.d) : instant(t, zone); const d = durationMs(ov!.c, startMs, zone, zone); if (d != null) dur = d; }
    }
    // Window: slots by their original instant; overrides also by their new start, so updates crossing either edge apply.
    const inWindow = (ms: number) => ms >= windowStart && ms <= windowEnd;
    if (!(inWindow(origMs) || (ov && startMs >= windowStart))) continue;
    const realStart = allDay ? wallToUtc({ ...toLocal(startMs, 'UTC'), h: 0, mi: 0, s: 0 }, zone) : startMs;
    const f = fields(ov?.c ?? base!, ov ? base : null, defaultCategory);
    out.push({
      sourceRecordId: `${uid}#${slotKey(origMs, allDay)}`.slice(0, 300), ...f, startsAt: new Date(realStart).toISOString(),
      endsAt: dur != null && dur > 0 ? new Date(realStart + dur).toISOString() : null, timezone: zone, isFree: null, costMin: null, priceStatus: 'unknown',
      cancelled: (val(ov?.c ?? base ?? {}, 'STATUS') ?? (base ? val(base, 'STATUS') : '') ?? '').toUpperCase() === 'CANCELLED',
      seriesKey: uid, originalStart: new Date(origMs).toISOString(), moved: startMs !== origMs, sequence: revKey(ov?.c ?? base!)[0],
      ...(allDay ? { allDay: true } : {}), ...(issues.length || seriesIssues.length ? { issues: [...new Set([...seriesIssues, ...issues])] } : {}),
    });
    if (out.length > ICS_LIMITS.maxSlotsPerSeries) throw new IcsOverflow('excessive_expansion');
  }
  if (!out.length && seriesIssues.length) return [withheld(uid, fallbackTz, [...new Set(seriesIssues)], uid)];
  return out.sort((a, b) => (a.originalStart! < b.originalStart! ? -1 : 1));
}

/* ------------------------------ CSV ------------------------------ */
export function parseCsvRecords(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let field = ''; let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(field); field = ''; if (row.some((x) => x.trim())) out.push(row); row = []; }
    else field += c;
  }
  row.push(field); if (row.some((x) => x.trim())) out.push(row);
  return out;
}
const ALIASES: Record<string, string[]> = {
  id: ['id', 'uid', 'external_id', 'source_id'], title: ['title', 'name', 'summary', 'event', 'titulo', 'título', 'nombre'],
  start: ['start', 'starts_at', 'start_time', 'start_date', 'date', 'inicio', 'início', 'data'], end: ['end', 'ends_at', 'end_time', 'end_date', 'fim', 'fin'],
  timezone: ['timezone', 'tz', 'time_zone'], venue: ['venue', 'location', 'place', 'local', 'lugar'], url: ['url', 'link', 'website', 'source_url'],
  description: ['description', 'details', 'descricao', 'descrição', 'descripcion', 'descripción'], category: ['category', 'type', 'categoria', 'categoría'],
  price: ['price', 'cost', 'preco', 'preço', 'precio'], status: ['status', 'estado'],
};
export function detectCsvMapping(header: string[]): Record<string, number> {
  const norm = header.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const m: Record<string, number> = {};
  for (const [k, names] of Object.entries(ALIASES)) { const i = norm.findIndex((h) => names.includes(h)); if (i >= 0) m[k] = i; }
  return m;
}
function csvDate(v: string, tz: string): Date | null {
  const t = v.trim(); if (!t) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(t)) { const d = new Date(t); return isNaN(+d) ? null : d; }
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(t);
  return m ? zonedToUtc(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), tz) : null;
}
export function parseCsv(text: string, fallbackTz: string, defaultCategory: string, mapping?: Record<string, number>): { rows: Row[]; mapping: Record<string, number> } {
  const recs = parseCsvRecords(text);
  if (!recs.length) return { rows: [], mapping: {} };
  const map = mapping ?? detectCsvMapping(recs[0]);
  const rows = recs.slice(1).map((r) => {
    const g = (k: string) => (map[k] !== undefined ? (r[map[k]] ?? '').trim() : '');
    const tz = g('timezone') && validTimeZone(g('timezone')) ? g('timezone') : fallbackTz;
    const start = csvDate(g('start'), tz); const end = csvDate(g('end'), tz);
    const pr = parsePrice(g('price'));
    const cat = g('category').toLowerCase();
    return {
      sourceRecordId: (g('id') || hashId(g('title'), g('start'))).slice(0, 300), title: g('title'), startsAt: start ? start.toISOString() : '', endsAt: end ? end.toISOString() : null,
      timezone: tz, venue: g('venue') || null, url: g('url') || null, description: g('description'),
      category: (EVENT_CATEGORIES as readonly string[]).includes(cat) ? cat : defaultCategory,
      isFree: pr.status === 'free' ? true : pr.status === 'paid' ? false : null, costMin: pr.amount, priceStatus: pr.status, currency: pr.currency,
      cancelled: /cancel/i.test(g('status')), ...(pr.warning ? { warnings: [pr.warning] } : {}),
    };
  });
  return { rows, mapping: map };
}
/* ------------------------------ prices (§2 P1) ------------------------------ */
const CURRENCY: [RegExp, string][] = [[/€|\beur\b|euros?\b/i, 'EUR'], [/£|\bgbp\b/i, 'GBP'], [/us\$|\busd\b|(?<![r])\$/i, 'USD'], [/\bbrl\b|r\$/i, 'BRL'], [/\bchf\b/i, 'CHF']];
/**
 * A source price → explicit status. Free needs affirmative evidence ("free", "grátis", "0", "0,00 €"). Negative,
 * malformed, ranges with mixed currencies and ambiguous thousand/decimal separators are not guessed: unknown + warning.
 * A known minimum ("from 5 €", "5–10 €") is stored as cost_min; it is never presented as a guaranteed total.
 */
export function parsePrice(raw: string): { status: PriceStatus; amount: number | null; currency: string | null; warning?: string } {
  const t = String(raw ?? '').trim();
  if (!t) return { status: 'unknown', amount: null, currency: null };
  if (/^(free|grátis|gratis|gratuito|gratuita|entrada (livre|gratuita|libre)|livre)$/i.test(t)) return { status: 'free', amount: 0, currency: null };
  const curs = new Set(CURRENCY.filter(([re]) => re.test(t)).map(([, c]) => c));
  if (curs.size > 1) return { status: 'unknown', amount: null, currency: null, warning: 'price_mixed_currency' };
  const currency = [...curs][0] ?? null;
  const body = t.replace(/[€£$]|[a-z]{3}\b|r\$|us\$|euros?|from|desde|a partir de/gi, '').trim();
  if (/^-/.test(body) || /\(-?\d/.test(body)) return { status: 'unknown', amount: null, currency, warning: 'price_negative' };
  const nums = body.split(/\s*(?:[-–—]|to|a|até)\s*/i).filter(Boolean);
  if (!nums.length || nums.length > 2) return { status: 'unknown', amount: null, currency, warning: 'price_malformed' };
  const vals: number[] = [];
  for (const n of nums) {
    let x = n.replace(/\s/g, '');
    if (!/^\d{1,3}([.,]\d{3})*([.,]\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(x)) return { status: 'unknown', amount: null, currency, warning: 'price_malformed' };
    // "1.234" / "1,234" is ambiguous (thousands or decimals with 3 places) unless followed by 2-digit decimals.
    if (/^\d{1,3}[.,]\d{3}$/.test(x)) return { status: 'unknown', amount: null, currency, warning: 'price_ambiguous' };
    x = x.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
    vals.push(Number(x));
  }
  const min = Math.min(...vals);
  if (!Number.isFinite(min) || min < 0) return { status: 'unknown', amount: null, currency, warning: 'price_malformed' };
  if (min === 0 && vals.length === 1) return { status: 'free', amount: 0, currency };
  return { status: 'paid', amount: min > 0 ? min : Math.max(...vals), currency };
}
/** Explicit status of a parsed row (older parsers set only isFree/costMin). */
export const rowPriceStatus = (r: Row): PriceStatus => r.priceStatus ?? (r.costMin != null && r.costMin > 0 ? 'paid' : r.isFree === true ? 'free' : 'unknown');

/* ------------------------------ AgendaLX (Agenda Cultural de Lisboa, CC BY 4.0) ------------------------------ */
/**
 * OP-EVO-2026-12-06-02 C. The Município de Lisboa publishes its cultural agenda as open data (dados.gov.pt, CC BY 4.0)
 * through a paginated JSON API. Only LGBTQ+ relevant records are kept, and only factual fields (title, date and time,
 * venue, free or paid, link): no images, no long descriptions. A record becomes an event only when the source states
 * one clear start time; otherwise it is reported as invalid ("time not stated") rather than guessed.
 */
export const AGENDALX_LGBTQ = /lgbt|queer|\bpride\b|orgulho|\bdrag\b|transg|transex|pessoas trans|\bgay|l[ée]sbic|bissex|arco[- ][íi]ris|homossex|homofob|não[- ]bin[áa]ri|intersex/i;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»' };
export const decodeHtml = (v: string) => String(v ?? '').replace(/<[^>]*>/g, ' ')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();
const names = (o: unknown) => (o && typeof o === 'object' ? Object.values(o as Record<string, any>).map((x) => String(x?.name ?? '')).filter(Boolean) : []);
/** "21h00", "21h", "às 21h30", "21:30" → [h, m]; anything else (several times, weekday lists, blank) → null. */
export function agendaLxTime(v: string): [number, number] | null {
  const m = /^(?:às\s*)?(\d{1,2})\s*[h:]\s*(\d{2})?$/i.exec(String(v ?? '').trim());
  if (!m) return null;
  const h = +m[1], mi = m[2] ? +m[2] : 0;
  return h < 24 && mi < 60 ? [h, mi] : null;
}
const CATEGORY_BY_SLUG: [RegExp, string][] = [[/orgulho|pride|marcha/, 'pride'], [/oficina|workshop/, 'workshop'], [/conferencia|debate|palestra|visitas-guiadas|curso/, 'education'],
  [/infantil|famil/, 'family'], [/exposic|artes|pintura|fotografia/, 'arts'], [/teatro|danca|musica|cinema|stand-up|literatura|festival|concerto/, 'culture'], [/desporto/, 'sports']];
export function parseAgendaLx(items: unknown, fallbackTz: string, defaultCategory: string, now = new Date(), horizonDays = 120): Row[] {
  const list = Array.isArray(items) ? items : items && typeof items === 'object' ? [items] : [];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: fallbackTz }).format(now);
  const until = new Intl.DateTimeFormat('en-CA', { timeZone: fallbackTz }).format(new Date(now.getTime() + horizonDays * 86400_000));
  const out: Row[] = [];
  for (const e of list as any[]) {
    if (!e || typeof e !== 'object' || e.id == null) continue;
    const title = decodeHtml(e.title?.rendered ?? e.title ?? '').slice(0, 200);
    const subtitle = decodeHtml(e.subtitle ?? '');
    const cats = names(e.categories_name_list), tags = names(e.tags_name_list);
    const blob = [title, subtitle, ...(Array.isArray(e.description) ? e.description : [e.description ?? '']).map(decodeHtml), ...cats, ...tags].join(' ');
    if (!AGENDALX_LGBTQ.test(blob)) continue;
    const slugs = Object.keys(e.categories_name_list ?? {}).join(' ');
    const category = CATEGORY_BY_SLUG.find(([re]) => re.test(slugs))?.[1] ?? defaultCategory;
    const venue = names(e.venue)[0]?.slice(0, 200) ?? null;
    const url = typeof e.link === 'string' && /^https:\/\/www\.agendalx\.pt\//.test(e.link) ? e.link : null;
    const isFree = e.price_cat === 'free' || tags.some((t) => /^gratuito$/i.test(t)) ? true : e.price_cat === 'value' ? false : null;
    const cancelled = /\b(cancelad|anulad)/i.test(`${title} ${subtitle}`);
    const inWindow = (date: unknown): date is string => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
      && date >= today && date <= until && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
    const occurrences: unknown[] = Array.isArray(e.occurences) ? e.occurences : [];
    const dates = [...new Set(occurrences.filter(inWindow))].sort();
    if (!dates.length && e.StartDate === e.LastDate && inWindow(e.StartDate)) dates.push(e.StartDate);
    const base: Omit<Row, 'sourceRecordId' | 'startsAt'> = { title, endsAt: null, timezone: fallbackTz, venue, url, description: '', category, isFree, costMin: null, cancelled,
      priceStatus: isFree === true ? 'free' : isFree === false ? 'paid' : 'unknown' };
    const time = agendaLxTime(e.string_times);
    if (!dates.length) continue; // nothing upcoming in the horizon
    if (!time) { out.push({ ...base, sourceRecordId: `agendalx:${e.id}`, startsAt: '', issues: ['time_not_stated'] }); continue; }
    for (const d of dates.slice(0, 12)) {
      const [y, mo, da] = d.split('-').map(Number);
      out.push({ ...base, sourceRecordId: `agendalx:${e.id}:${d}`, startsAt: zonedToUtc(y, mo, da, time[0], time[1], 0, fallbackTz).toISOString() });
    }
  }
  return out;
}
export type PageFetcher = (url: string, opts: { maxBytes: number; timeoutMs: number; accept: string }) => Promise<{ status: number; body: string; retryAfter?: string | null } | null>;
/**
 * Only the empty terminal array proves the feed is complete. A partial import must
 * never confirm freshness, clear mismatches or become a committable preview.
 */
export async function fetchAgendaLx(baseUrl: string, fetcher: PageFetcher = safeGetText, opts: { maxPages?: number; delayMs?: number } = {}) {
  const { maxPages = 80, delayMs = 400 } = opts;
  const items: unknown[] = [];
  const failed = (error: string, pages: number, retryAfter?: string | null) => ({ ok: false as const, error, ...(retryAfter ? { retryAfter } : {}), items: [] as unknown[], pages });
  for (let page = 1; page <= maxPages; page++) {
    if (page > 1 && delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const u = new URL(baseUrl); u.searchParams.set('page', String(page));
    const res = await fetcher(u.toString(), { maxBytes: 2_000_000, timeoutMs: 15_000, accept: 'application/json' }).catch(() => null);
    if (!res || res.status !== 200) return failed(res ? `HTTP ${res.status}` : 'fetch_failed', page - 1, res?.retryAfter);
    let arr: unknown;
    try { arr = JSON.parse(res.body); } catch { return failed('invalid_json', page - 1); }
    if (!Array.isArray(arr)) return failed('invalid_page', page - 1);
    if (arr.length === 0) return { ok: true as const, items, pages: page - 1 };
    items.push(...arr);
  }
  return failed('page_limit', maxPages);
}

/* ------------------------------ field mismatches (B2) ------------------------------ */
const fold = (v: string | null | undefined) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** What a second source says differently about an event we already list. Unknown values (null) never count. */
export function fieldMismatches(r: Row, ev: { starts_at: string | Date; venue_name: string | null; is_free: boolean | null; status: string; price_status?: string | null }): Mismatch[] {
  const out: Mismatch[] = [];
  const ours = new Date(ev.starts_at).toISOString();
  if (r.startsAt && Math.abs(Date.parse(r.startsAt) - Date.parse(ours)) >= 60_000) out.push({ field: 'start', source: r.startsAt, ours });
  const a = fold(r.venue), b = fold(ev.venue_name);
  if (a && b && !a.includes(b) && !b.includes(a)) out.push({ field: 'venue', source: r.venue, ours: ev.venue_name });
  // Unknown on either side never counts as a disagreement; free vs paid does.
  const rs = rowPriceStatus(r), es = ev.price_status ?? (ev.is_free == null ? 'unknown' : ev.is_free ? 'free' : 'paid');
  if (rs !== 'unknown' && es !== 'unknown' && rs !== es) out.push({ field: 'price', source: rs === 'free', ours: es === 'free' });
  if (r.cancelled !== (ev.status === 'cancelled')) out.push({ field: 'cancelled', source: r.cancelled, ours: ev.status === 'cancelled' });
  return out;
}

const hashId = (...parts: string[]) => 'h:' + createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 24);

/* ------------------------------ meeting-link policy (OP-EVO-2026-12-09-03 §2) ------------------------------ */
/**
 * Every imported field is untrusted. A record whose title, venue/LOCATION, URL or DESCRIPTION carries a private room
 * link, an invitation or a passcode is held before preview persistence: its text is blanked so the value never reaches
 * a preview, diff, summary, alert, export or rollback payload, and the stable reason names the policy, not the value.
 */
export function holdPrivateAccess<T extends Row>(r: T): T {
  if (r.issues?.length && !r.title && !r.description) return r;
  const urlBad = r.url ? classifyLink(r.url).class !== 'public_listing' && classifyLink(r.url).class !== 'public_registration' : false;
  const textBad = [r.title, r.venue, r.description].some((v) => v && findPrivateAccess(v));
  const idBad = !!findPrivateAccess(r.sourceRecordId) || !!(r.seriesKey && findPrivateAccess(r.seriesKey));
  if (!urlBad && !textBad && !idBad) return r;
  const id = idBad ? 'held:' + createHash('sha256').update(r.sourceRecordId).digest('hex').slice(0, 24) : r.sourceRecordId;
  return { ...r, sourceRecordId: id, ...(idBad && r.seriesKey ? { seriesKey: id } : {}), title: '', venue: null, url: null, description: '', warnings: [], issues: ['private_access_held'] };
}
export const holdRows = <T extends Row>(rows: T[]): T[] => rows.map(holdPrivateAccess);

/* ------------------------------ validation + allowed fields ------------------------------ */
const OPTIONAL_FIELDS: Record<string, keyof Row> = { description: 'description', venue: 'venue', url: 'url', price: 'costMin', end: 'endsAt' };
export function applyAllowedFields(r: Row, allowed: string[]): Row {
  if (!allowed.length) return r;
  const out = { ...r };
  for (const [f, k] of Object.entries(OPTIONAL_FIELDS)) if (!allowed.includes(f)) (out as any)[k] = k === 'description' ? '' : null;
  if (!allowed.includes('price')) { out.isFree = null; out.costMin = null; out.priceStatus = 'unknown'; out.currency = null; }
  return out;
}
export function validateRow(r: Row, now = new Date()): string[] {
  const why: string[] = [...(r.issues ?? [])];
  if (why.length) return why;
  if (r.title.length < 2 || r.title.length > 200) why.push('title');
  if (!r.startsAt || isNaN(Date.parse(r.startsAt))) why.push('start');
  if (r.endsAt && r.startsAt && (!Number.isFinite(Date.parse(r.endsAt)) || Date.parse(r.endsAt) < Date.parse(r.startsAt))) why.push('end_before_start');
  if (r.url && !/^https?:\/\/[^\s]+\.[^\s]+/i.test(r.url)) why.push('url');
  if (!validTimeZone(r.timezone)) why.push('timezone');
  if (!why.length && Date.parse(r.endsAt ?? r.startsAt) < now.getTime()) why.push('past');
  return why;
}

/* ------------------------------ planning (preview) ------------------------------ */
const CMP: [keyof Row, string][] = [['title', 'title'], ['startsAt', 'starts_at'], ['endsAt', 'ends_at'], ['venue', 'venue_name'], ['url', 'source_url'], ['description', 'description']];
/** Price fields compared on update (§2 P1): a price-only correction is a change. Currency only matters for a known price. */
function priceChanges(r: Row, e: any, cityCurrency: string | null): string[] {
  const out: string[] = [];
  const rs = rowPriceStatus(r);
  if (rs !== (e.price_status ?? 'unknown')) out.push('price_status');
  if (rs === 'paid' && (r.costMin == null ? null : Number(r.costMin)) !== (e.cost_min == null ? null : Number(e.cost_min))) out.push('price');
  if (rs === 'paid' && (r.currency ?? cityCurrency) && (r.currency ?? cityCurrency) !== e.currency) out.push('currency');
  return out;
}
export async function planRows(rows: Row[], sourceId: string, cityId: string): Promise<PlannedRow[]> {
  const seen = new Set<string>();
  const out: PlannedRow[] = [];
  const city = await one<{ currency: string }>('SELECT currency FROM cities WHERE id = $1', [cityId]).catch(() => null);
  // Validate each logical series as a whole: one blocking problem holds every date of that series for review.
  const blocked = new Map<string, string[]>();
  for (const r of rows) if (r.seriesKey && r.issues?.length) blocked.set(r.seriesKey, [...new Set([...(blocked.get(r.seriesKey) ?? []), ...r.issues])]);
  if (rows.length > MAX_IMPORT_ROWS) out.push({ ...rows[MAX_IMPORT_ROWS], action: 'invalid', reasons: [`partial_input_row_limit_${MAX_IMPORT_ROWS}`] });
  for (const r of rows.slice(0, MAX_IMPORT_ROWS)) {
    // Advisory only. Never infer an admission policy or safety guarantee from copy.
    const copy = r.title + ' ' + r.description;
    if (/(?:\b(?:16|18|21)\s*\+|\+\s*(?:16|18|21)\b|\b(?:adults? only|maiores de|mayores de|só adultos|solo adultos|age limit)\b)/iu.test(copy)) {
      r.warnings = [...new Set([...(r.warnings ?? []), 'age_review'])];
    }
    const reasons = validateRow(r);
    if (r.seriesKey && blocked.has(r.seriesKey) && !r.issues?.length) { out.push({ ...r, action: 'invalid', reasons: ['series_needs_review', ...blocked.get(r.seriesKey)!] }); continue; }
    if (seen.has(r.sourceRecordId)) { out.push({ ...r, action: 'invalid', reasons: ['duplicate_in_file'] }); continue; }
    seen.add(r.sourceRecordId);
    if (reasons.includes('past')) { out.push({ ...r, action: 'expired', reasons }); continue; }
    if (reasons.length) { out.push({ ...r, action: 'invalid', reasons }); continue; }
    const cols = `id, title, starts_at, ends_at, venue_name, source_url, description, status, price_status, cost_min, currency, source_id, source_sequence`;
    let existing = await one<any>(`SELECT ${cols} FROM events WHERE graph_source_id = $1 AND source_id = $2`, [sourceId, r.sourceRecordId]);
    // Legacy: before slot identities, a recurring UID was stored once under the bare UID. Adopt it only when it holds
    // exactly this original slot; any other legacy row stays put and is flagged for review (never silently merged).
    let rekey = false;
    if (!existing && r.seriesKey && r.originalStart) {
      const legacy = await one<any>(`SELECT ${cols} FROM events WHERE graph_source_id = $1 AND source_id = $2`, [sourceId, r.seriesKey]);
      if (legacy && Date.parse(legacy.starts_at) === Date.parse(r.originalStart)) { existing = legacy; rekey = true; }
      else if (legacy) r.warnings = [...(r.warnings ?? []), 'legacy_series_review'];
    }
    // An older revision (lower SEQUENCE) delivered after a newer one never overwrites it.
    if (existing && r.sequence != null && existing.source_sequence != null && r.sequence < existing.source_sequence) {
      out.push({ ...r, action: 'unchanged', reasons: ['older_revision'], matchId: existing.id }); continue;
    }
    if (existing) {
      // A missing URL keeps the stored one (commit uses coalesce), so it is not a change.
      const changed = CMP.filter(([k, col]) => !(k === 'url' && !r.url) && norm(r[k]) !== norm(existing[col])).map(([k]) => String(k));
      if (r.cancelled !== (existing.status === 'cancelled')) changed.push('status');
      changed.push(...priceChanges(r, existing, city?.currency ?? null));
      if (rekey) changed.push('series_identity');
      if (r.deniedModes?.length && (await one(`SELECT 1 FROM event_attendance_options WHERE event_id = $1 AND source = 'import' AND mode = ANY($2::text[])`, [existing.id, r.deniedModes]))) changed.push('attendance_withdrawn');
      out.push({ ...r, action: changed.length ? 'update' : 'unchanged', reasons: changed, matchId: existing.id });
      continue;
    }
    // Already merged into another source's event on an earlier import: confirm the link, never re-create.
    const linked = await one<any>(`SELECT l.event_id, e.title, e.starts_at, e.venue_name, e.is_free, e.price_status, e.status FROM event_source_links l JOIN events e ON e.id = l.event_id WHERE l.graph_source_id = $1 AND l.source_record_id = $2`, [sourceId, r.sourceRecordId]);
    if (linked) {
      const mismatch = fieldMismatches(r, linked);
      out.push({ ...r, action: 'unchanged', reasons: ['linked', ...mismatch.map((m) => `mismatch_${m.field}`)], matchId: linked.event_id, matchTitle: linked.title, mismatch });
      continue;
    }
    if (r.cancelled) { out.push({ ...r, action: 'invalid', reasons: ['cancelled_new'] }); continue; }
    // Cross-source duplicate: same city, start within 30 minutes and a very similar title.
    const dup = await one<any>(`SELECT e.id, e.title, e.starts_at, e.venue_name, e.is_free, e.price_status, e.status FROM events e WHERE ${EVENT_IN_CITY('$1')} AND e.is_demo = false AND e.status <> 'draft'
        AND abs(extract(epoch FROM e.starts_at - $2::timestamptz)) <= 1800 AND similarity(lower(e.title), lower($3)) >= 0.6
        AND (e.graph_source_id IS DISTINCT FROM $4::uuid) ORDER BY similarity(lower(e.title), lower($3)) DESC LIMIT 1`, [cityId, r.startsAt, r.title, sourceId]);
    if (dup) {
      const mismatch = fieldMismatches(r, dup);
      out.push({ ...r, action: 'duplicate', reasons: ['similar_event_exists', ...mismatch.map((m) => `mismatch_${m.field}`)], matchId: dup.id, matchTitle: dup.title, mismatch });
      continue;
    }
    out.push({ ...r, action: 'create', reasons: [] });
  }
  return out;
}
// PostgreSQL jsonb reorders keys. Bind approval to the same data after a preview round trip,
// excluding advisory warnings which can differ between manual and scheduled checks.
export function organizerSnapshot(rows: PlannedRow[]) {
  const changes = rows.filter(r => ['create', 'update', 'duplicate'].includes(r.action));
  const records = changes.map(({ warnings, ...row }) => JSON.stringify(row, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : v));
  const fingerprint = createHash('sha256').update(JSON.stringify(records.sort())).digest('hex');
  const drafts = changes.map(({ action, title, startsAt, endsAt, venue, url, cancelled, timezone, allDay, warnings }) =>
    ({ action, title, startsAt, endsAt, venue, url, cancelled, timezone, allDay,
      warnings: warnings?.filter(w => ['age_review','ai_safety','ai_age','ai_price','ai_time'].includes(w)) ?? [] }));
  return { fingerprint, drafts };
}

// Only called after checking live organizer rights and the refresh lease.
export async function scheduledDrafts(rows: PlannedRow[], snapshot: ReturnType<typeof organizerSnapshot>,
    kind: string, previous: { fingerprint?: string; drafts?: typeof snapshot.drafts } | null,
    review = reviewPublicPreview) {
  if (kind !== 'jsonld') return snapshot.drafts;
  if (previous?.fingerprint === snapshot.fingerprint && Array.isArray(previous.drafts)) return previous.drafts;
  await review(rows, null);
  return organizerSnapshot(rows).drafts;
}

/** What a reviewer approved: per row, its identity, decision, target and reasons. Re-planned at commit to detect stale previews. */
export function planDigest(rows: PlannedRow[]) {
  return createHash('sha256').update(JSON.stringify(rows.map((r) => [r.sourceRecordId, r.action, r.matchId ?? null, [...r.reasons].sort(), r.startsAt, rowPriceStatus(r), r.costMin ?? null, r.cancelled]))).digest('hex');
}
export const unplan = (rows: PlannedRow[]): Row[] => rows.map(({ action, reasons, matchId, matchTitle, mismatch, ...r }) => ({ ...r, warnings: (r.warnings ?? []).filter((w) => w !== 'legacy_series_review') }));
const norm = (v: unknown) => (v == null || v === '' ? '' : v instanceof Date ? v.toISOString() : String(v).trim());
export function summarize(rows: PlannedRow[]) {
  const s: Record<string, number> = { create: 0, update: 0, unchanged: 0, duplicate: 0, expired: 0, invalid: 0 };
  for (const r of rows) s[r.action]++;
  return s;
}

/* ------------------------------ commit + rollback ------------------------------ */
export async function commitRows(cx: pg.PoolClient, batch: { id: string; rows: PlannedRow[] }, src: any, city: any) {
  const results: any[] = [];
  const seriesIds = new Map<string, string>();
  // Lock every series this batch touches (sorted, so competing editors, refreshes and retries cannot deadlock).
  const keys = [...new Set(batch.rows.filter((r) => r.seriesKey && (r.action === 'create' || r.action === 'update')).map((r) => r.seriesKey!))].sort();
  for (const k of keys) {
    await cx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 727002))', [`${src.id}|${k}`]);
    const first = batch.rows.find((r) => r.seriesKey === k)!;
    const s = await cx.query(`INSERT INTO event_series(graph_source_id, provider_key, title, timezone) VALUES ($1,$2,$3,$4)
      ON CONFLICT (graph_source_id, provider_key) WHERE graph_source_id IS NOT NULL AND provider_key IS NOT NULL
      DO UPDATE SET title = EXCLUDED.title, updated_at = now() RETURNING id`, [src.id, k, first.title.slice(0, 200), first.timezone]);
    seriesIds.set(k, s.rows[0].id);
  }
  const upsertOption = async (eventId: string, r: PlannedRow) => {
    if (!r.attendance) return;
    await cx.query(`INSERT INTO event_attendance_options(event_id, mode, registration, action_url, status, price_status, source, checked_at)
      VALUES ($1,$2,'required',$3,$4,$5,'import', now())
      ON CONFLICT (event_id, mode) DO UPDATE SET action_url = EXCLUDED.action_url, status = EXCLUDED.status, price_status = EXCLUDED.price_status, checked_at = now(),
        revision = event_attendance_options.revision + CASE WHEN (event_attendance_options.action_url, event_attendance_options.status, event_attendance_options.price_status)
          IS DISTINCT FROM (EXCLUDED.action_url, EXCLUDED.status, EXCLUDED.price_status) THEN 1 ELSE 0 END, updated_at = now()
      WHERE event_attendance_options.source = 'import'`,
      [eventId, r.attendance, r.url && isPublicLink(r.url) ? r.url : null, r.cancelled ? 'cancelled' : 'scheduled', rowPriceStatus(r)]);
  };
  for (const r of batch.rows) {
    const price = rowPriceStatus(r);
    // An online-only record has no physical destination: no city, country or city link (no false host city).
    const place = r.attendance === 'online' && !r.venue ? { name: null, country: null, id: null } : city;
    if (r.action === 'create') {
      const seriesId = r.seriesKey ? seriesIds.get(r.seriesKey) ?? null : null;
      const e = (await cx.query(`INSERT INTO events(slug, title, description, summary, category, starts_at, ends_at, timezone, venue_name, city, country, city_id,
          status, visibility, is_free, cost_min, currency, source_url, source_kind, graph_source_id, source_id, source_attribution, data_license, trust_status,
          last_verified_at, first_seen_at, import_batch_id, price_status, series_id, original_start, all_day, source_sequence)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'published','public',$13,$14,$15,$16,'import',$17,$18,$19,$20,'source_verified', now(), now(), $21, $22, $23, $24, $25, $26)
        ON CONFLICT DO NOTHING RETURNING id`, [uniqueSlug(r.title), r.title, r.description, r.description.slice(0, 280), r.category, r.startsAt, r.endsAt, r.timezone, r.venue,
        place.name, place.country, place.id, price === 'free', price === 'paid' ? r.costMin : null, (price === 'paid' && r.currency) || city.currency, r.url ?? src.canonical_url, src.id, r.sourceRecordId,
        src.attribution || src.owner, src.license, batch.id, price, seriesId, seriesId ? r.originalStart ?? r.startsAt : null, !!r.allDay, r.sequence ?? null])).rows[0];
      // A concurrent replay already created this slot: nothing to add, and nothing to roll back for this batch.
      if (!e) { results.push({ sourceRecordId: r.sourceRecordId, action: 'skipped_concurrent' }); continue; }
      await upsertOption(e.id, r);
      results.push({ sourceRecordId: r.sourceRecordId, action: 'created', eventId: e.id });
    } else if (r.action === 'update') {
      const prev = (await cx.query(`SELECT id, title, description, summary, starts_at, ends_at, venue_name, source_url, status, cancel_reason, rescheduled_from, last_verified_at,
          price_status, is_free, cost_min, currency, source_id, series_id, original_start, all_day, source_sequence, city, country, city_id
        FROM events WHERE id = $1 FOR UPDATE`, [r.matchId])).rows[0];
      if (!prev) continue;
      const seriesId = r.seriesKey ? seriesIds.get(r.seriesKey) ?? prev.series_id : prev.series_id;
      // An online-only event (no place) that now has a venue gets the source's city back first, so it is findable in
      // person again; without a known city the venue cannot be stored (events_online_no_place).
      let venue = r.venue;
      if (venue && prev.city == null) {
        if (city?.id) await cx.query('UPDATE events SET city = $2, country = $3, city_id = $4 WHERE id = $1 AND city IS NULL', [prev.id, city.name, city.country, city.id]);
        else venue = null;
      }
      await cx.query(`UPDATE events SET title = $2, description = $3, summary = $4, starts_at = $5, ends_at = $6, venue_name = $7, source_url = coalesce($8, source_url),
          status = CASE WHEN $9 THEN 'cancelled' WHEN status = 'cancelled' THEN 'published' ELSE status END,
          cancel_reason = CASE WHEN $9 THEN 'Cancelled by source' ELSE NULL END,
          rescheduled_from = CASE WHEN starts_at <> $5::timestamptz THEN starts_at ELSE rescheduled_from END,
          last_verified_at = now(), import_batch_id = $10, updated_at = now(),
          price_status = $11, cost_min = $12, currency = coalesce($13, currency), source_id = $14, series_id = $15,
          original_start = CASE WHEN $15::uuid IS NULL THEN original_start ELSE coalesce($16::timestamptz, original_start, starts_at) END, all_day = $17,
          source_sequence = coalesce($18, source_sequence),
          visibility = CASE WHEN stale_hidden_at IS NOT NULL THEN 'public' ELSE visibility END, stale_hidden_at = NULL WHERE id = $1`,
        [prev.id, r.title, r.description, r.description.slice(0, 280), r.startsAt, r.endsAt, venue, r.url, r.cancelled, batch.id,
          price, price === 'paid' ? r.costMin : null, price === 'paid' ? r.currency ?? null : null, r.sourceRecordId, seriesId, r.originalStart ?? null, !!r.allDay, r.sequence ?? null]);
      await upsertOption(prev.id, r);
      // The provider no longer offers a mode it used to: withdraw only OUR imported option for it, keeping history so
      // members who chose it see "withdrawn" (not "not supplied").
      let withdrew: string[] = [];
      if (r.deniedModes?.length) {
        withdrew = (await cx.query(`WITH gone AS (DELETE FROM event_attendance_options WHERE event_id = $1 AND source = 'import' AND mode = ANY($2::text[]) RETURNING *)
          INSERT INTO event_option_withdrawals(event_id, mode, prior, prior_revision, source)
          SELECT event_id, mode, jsonb_build_object(${SEEN_FIELDS.map((k) => `'${k}', ${k}`).join(', ')}), revision, source FROM gone RETURNING mode`, [prev.id, r.deniedModes])).rows.map((x: any) => x.mode);
      }
      results.push({ sourceRecordId: r.sourceRecordId, action: 'updated', eventId: prev.id, previous: prev, ...(withdrew.length ? { withdrewOptions: withdrew } : {}) });
    } else if (r.action === 'unchanged' && r.matchId) {
      // Freshness: confirmed by the source (or by a merged second source).
      await cx.query(`UPDATE events SET last_verified_at = now(), visibility = CASE WHEN stale_hidden_at IS NOT NULL THEN 'public' ELSE visibility END, stale_hidden_at = NULL WHERE id = $1`, [r.matchId]);
      if (r.reasons.includes('linked')) await cx.query(`UPDATE event_source_links SET last_seen_at = now(), source_url = coalesce($3, source_url), mismatch = $4, mismatch_checked_at = now()
        WHERE graph_source_id = $1 AND source_record_id = $2`, [src.id, r.sourceRecordId, r.url, JSON.stringify(r.mismatch ?? [])]);
      results.push({ sourceRecordId: r.sourceRecordId, action: 'confirmed', eventId: r.matchId });
    } else if (r.action === 'duplicate' && r.matchId) {
      // Merge: the existing event keeps its own provenance; this source is recorded as another listing of it.
      const ins = await cx.query(`INSERT INTO event_source_links(event_id, graph_source_id, source_record_id, source_url, import_batch_id, mismatch, mismatch_checked_at) VALUES ($1,$2,$3,$4,$5,$6, now())
        ON CONFLICT (graph_source_id, source_record_id) DO NOTHING RETURNING event_id`, [r.matchId, src.id, r.sourceRecordId, r.url ?? src.canonical_url, batch.id, JSON.stringify(r.mismatch ?? [])]);
      if (ins.rowCount) {
        await cx.query(`UPDATE events SET last_verified_at = now(), visibility = CASE WHEN stale_hidden_at IS NOT NULL THEN 'public' ELSE visibility END, stale_hidden_at = NULL WHERE id = $1`, [r.matchId]);
        results.push({ sourceRecordId: r.sourceRecordId, action: 'linked', eventId: r.matchId, sourceId: src.id });
      }
    }
  }
  return results;
}

export async function rollbackResults(cx: pg.PoolClient, results: any[]) {
  let removed = 0, hidden = 0, restored = 0, unlinked = 0;
  for (const r of [...results].reverse()) {
    if (r.action === 'linked') {
      unlinked += (await cx.query('DELETE FROM event_source_links WHERE graph_source_id = $1 AND source_record_id = $2', [r.sourceId, r.sourceRecordId])).rowCount ?? 0;
    } else if (r.action === 'created') {
      // Keep members' RSVPs meaningful: an event someone responded to is cancelled, not deleted.
      const used = (await cx.query('SELECT 1 FROM rsvps WHERE event_id = $1 LIMIT 1', [r.eventId])).rowCount;
      if (used) { await cx.query(`UPDATE events SET status = 'cancelled', cancel_reason = 'Import rolled back', updated_at = now() WHERE id = $1`, [r.eventId]); hidden++; }
      else { await cx.query('DELETE FROM events WHERE id = $1', [r.eventId]); removed++; }
    } else if (r.action === 'updated' && r.previous) {
      const p = r.previous;
      // Older batch results (before series/price fields) restore only what they recorded.
      await cx.query(`UPDATE events SET title = $2, description = $3, summary = $4, starts_at = $5, ends_at = $6, venue_name = $7, source_url = $8, status = $9,
        cancel_reason = $10, rescheduled_from = $11, last_verified_at = $12, updated_at = now(),
        price_status = coalesce($13, price_status), cost_min = CASE WHEN $13::text IS NULL THEN cost_min ELSE $14 END, currency = coalesce($15, currency),
        source_id = coalesce($16, source_id), series_id = CASE WHEN $13::text IS NULL THEN series_id ELSE $17 END,
        original_start = CASE WHEN $13::text IS NULL THEN original_start ELSE $18 END, all_day = coalesce($19, all_day),
        source_sequence = CASE WHEN $13::text IS NULL THEN source_sequence ELSE $20 END WHERE id = $1`,
        [p.id, p.title, p.description, p.summary, p.starts_at, p.ends_at, p.venue_name, p.source_url, p.status, p.cancel_reason, p.rescheduled_from, p.last_verified_at,
          p.price_status ?? null, p.cost_min ?? null, p.currency ?? null, p.source_id ?? null, p.series_id ?? null, p.original_start ?? null, p.all_day ?? null, p.source_sequence ?? null]);
      // Undo an option withdrawal made by this batch: restore the imported option from its recorded public facts.
      for (const mode of r.withdrewOptions ?? []) {
        await cx.query(`INSERT INTO event_attendance_options(event_id, mode, registration, action_url, cutoff_at, status, price_status, cost_min, currency, language, source, checked_at, revision)
          SELECT w.event_id, w.mode, coalesce(w.prior->>'registration', 'unknown'), w.prior->>'action_url', (w.prior->>'cutoff_at')::timestamptz, coalesce(w.prior->>'status', 'scheduled'),
            coalesce(w.prior->>'price_status', 'unknown'), (w.prior->>'cost_min')::numeric, w.prior->>'currency', w.prior->>'language', 'import', now(), w.prior_revision + 1
          FROM event_option_withdrawals w WHERE w.event_id = $1 AND w.mode = $2 ORDER BY w.withdrawn_at DESC LIMIT 1
          ON CONFLICT (event_id, mode) DO NOTHING`, [p.id, mode]);
      }
      if ('city' in p && p.city == null) await cx.query('UPDATE events SET city = NULL, country = NULL, city_id = NULL WHERE id = $1', [p.id]);
      restored++;
    }
  }
  return { removed, hidden, restored, unlinked };
}

/** Days without confirmation after which an imported event is unlisted (2× the event freshness window). */
export const STALE_HIDE_DAYS = 28;

/**
 * Stale auto-hide (§2.1): an upcoming imported event that no enabled source has confirmed recently (or whose
 * source was switched off) is unlisted — removed from discovery, search, hubs and sitemaps but still reachable by
 * link with its freshness marked. It is relisted as soon as an enabled source confirms it again. Nothing is deleted.
 */
export async function staleSweep() {
  await pool.query(`UPDATE graph_sources s SET enabled=false, calendar_etag=NULL, updated_at=now(),
    disabled_reason='Calendar rights inactive' WHERE s.enabled AND NOT ${liveRights}`);
  const confirmedElsewhere = `EXISTS (SELECT 1 FROM event_source_links l JOIN graph_sources s2 ON s2.id = l.graph_source_id
      WHERE l.event_id = e.id AND s2.enabled AND l.last_seen_at > now() - make_interval(days => ${STALE_HIDE_DAYS}))`;
  const hidden = await pool.query(`UPDATE events e SET visibility = 'unlisted', stale_hidden_at = now() FROM graph_sources s
    WHERE s.id = e.graph_source_id AND e.visibility = 'public' AND e.stale_hidden_at IS NULL AND e.status = 'published' AND e.starts_at > now()
      AND (NOT s.enabled OR coalesce(e.last_verified_at, e.first_seen_at, e.created_at) < now() - make_interval(days => ${STALE_HIDE_DAYS}))
      AND NOT ${confirmedElsewhere}`);
  const relisted = await pool.query(`UPDATE events e SET visibility = 'public', stale_hidden_at = NULL FROM graph_sources s
    WHERE s.id = e.graph_source_id AND e.stale_hidden_at IS NOT NULL AND e.visibility = 'unlisted'
      AND ((s.enabled AND coalesce(e.last_verified_at, e.first_seen_at, e.created_at) >= now() - make_interval(days => ${STALE_HIDE_DAYS})) OR ${confirmedElsewhere})`);
  return { hidden: hidden.rowCount ?? 0, relisted: relisted.rowCount ?? 0 };
}

/** Other sources that also list an event (merged duplicates), for public provenance. */
export async function alsoListedBy(eventId: string) {
  return q<{ name: string; url: string | null; last_seen_at: string }>(`SELECT s.name, l.source_url AS url, l.last_seen_at FROM event_source_links l JOIN graph_sources s ON s.id = l.graph_source_id
    WHERE l.event_id = $1 AND s.enabled ORDER BY l.first_seen_at`, [eventId]);
}

export async function recentBatches(sourceId: string) {
  return q(`SELECT b.id, b.status, b.input_kind, b.summary, b.summary->>'rejection' AS rejection, b.created_at, b.committed_at, b.rolled_back_at FROM import_batches b WHERE b.source_id = $1 ORDER BY b.created_at DESC LIMIT 20`, [sourceId]);
}

/* ------------------------------ scheduled refresh ------------------------------ */
function retryState(error: string, attempt: number, header?: string | null) {
  if (['HTTP 401', 'HTTP 403'].includes(error)) return { paused: true };
  if (attempt >= 4 || !/^(fetch_failed|HTTP (408|429|5\d\d))$/.test(error)) return { dead: true };
  const now = Date.now();
  const wait = !header ? 0 : /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now;
  if (wait > 30 * 86400000) return { dead: true };
  const delay = Math.max(wait || 0, 60000 * 2 ** (attempt - 1)) + Math.ceil(Math.random() * 30000);
  return { retryAt: new Date(now + delay).toISOString() };
}

const REFRESH_DUE = `NOT coalesce(s.last_refresh ?| array['paused','dead'],false)
  AND coalesce((s.last_refresh->>'leaseUntil')::timestamptz, '-infinity') <= now()
  AND CASE WHEN s.last_refresh ? 'retryAt' THEN (s.last_refresh->>'retryAt')::timestamptz <= now()
  ELSE coalesce(s.last_refresh_at, '-infinity'::timestamptz) < now() - make_interval(days => CASE s.refresh_policy WHEN 'daily' THEN 1 WHEN 'weekly' THEN 7 ELSE 30 END) END`;

/**
 * Scheduled refresh (§2.1 refresh policy). For enabled, terms-reviewed sources with a daily/weekly/monthly policy
 * and a reviewed organizer format or a human-committed import, re-fetch the canonical URL in the same format. Records the source still
 * lists unchanged are confirmed (freshness, stale relist). New, changed and duplicate records are never published
 * automatically: they are counted and human admins are told a reviewed import is waiting.
 */
export async function scheduledRefresh(fetcher: FeedFetcher = safeGetText, limit = 10) {
  if (config.pauseImports) return { refreshed: 0, sources: [] };
  const due = await q<any>(`SELECT s.id, s.name, s.city_id, s.canonical_url, s.allowed_fields, s.rights_until, s.last_refresh, s.calendar_etag, s.updated_at::text AS version, c.timezone AS city_tz, c.name AS city_name,
      latest.input_kind
    FROM graph_sources s JOIN cities c ON c.id = s.city_id
    CROSS JOIN LATERAL (
      SELECT CASE WHEN s.rights_until IS NOT NULL THEN
        CASE WHEN s.kind='partner_feed' THEN 'jsonld' ELSE 'ics' END
        ELSE (SELECT b.input_kind FROM import_batches b WHERE b.source_id=s.id AND b.status='committed'
          ORDER BY b.committed_at DESC LIMIT 1) END AS input_kind
    ) latest
    WHERE s.enabled AND NOT s.is_demo AND s.terms_reviewed_at IS NOT NULL AND s.refresh_policy <> 'manual' AND ${REFRESH_DUE} AND ${liveRights}
      AND (latest.input_kind IN ('csv','agendalx','ilga','jsonld') OR (NOT $2::boolean AND latest.input_kind='ics'))
    ORDER BY s.last_refresh_at NULLS FIRST LIMIT $1`, [limit, config.pauseExpansion]);
  const out: Record<string, unknown>[] = [];
  for (const src of due) {
    // Reserve just before fetching. Version guards fence late writes after edits or takeover.
    const claim = await one<{ version: string }>(`UPDATE graph_sources s SET updated_at=clock_timestamp(),
      last_refresh=coalesce(last_refresh,'{}'::jsonb) || jsonb_build_object('leaseUntil',now()+interval '30 minutes')
      WHERE id=$1 AND updated_at=$2 AND enabled AND ${liveRights} AND ${REFRESH_DUE}
      RETURNING updated_at::text AS version`, [src.id, src.version]);
    if (!claim) continue;
    src.version = claim.version;
    const fail = async (error: string, header?: string | null) => {
      const attempt = (src.last_refresh?.attempt ?? 0) + 1;
      const state = { ok: false, error, attempt, ...retryState(error, attempt, header) };
      const failure = await pool.query(`UPDATE graph_sources s SET health='failing', calendar_etag=NULL, last_error=$2,
        last_refresh_at=now(), last_refresh=(last_refresh - 'leaseUntil' - 'retryAt') || $3::jsonb, updated_at=now()
        WHERE id=$1 AND updated_at=$4 AND enabled AND ${liveRights}`, [src.id,error,JSON.stringify(state),src.version]);
      if (!failure.rowCount) return;
      await audit(null, 'import.auto_refresh_failed', { kind: 'graph_source', id: src.id }, state, 'system');
      out.push({ sourceId: src.id, ...state });
    };
    let agx: Awaited<ReturnType<typeof fetchAgendaLx>> | null = null;
    const paged = src.input_kind === 'agendalx' || src.input_kind === 'ilga';
    const res = paged ? null
      : src.input_kind === 'ics' ? await fetchPublicCalendar(src.canonical_url, fetcher, src.calendar_etag)
      : await fetcher(src.canonical_url, { maxBytes: 1_000_000, timeoutMs: 10_000, accept: src.input_kind === 'jsonld' ? 'text/html' : 'text/csv,text/plain,*/*;q=0.1' }).catch(() => null);
    if (paged) agx = await (src.input_kind === 'ilga' ? fetchIlgaProgramme(fetcher) : fetchAgendaLx(src.canonical_url, fetcher))
      .catch(() => ({ ok: false as const, error: 'invalid_feed', pages: 0, items: [] }));
    // Force a complete check on the next cycle. A 304 never renews individual records.
    if (src.input_kind === 'ics' && src.calendar_etag && res?.status === 304) {
      const r = await pool.query(`UPDATE graph_sources s SET calendar_etag=NULL, last_refresh=last_refresh - 'leaseUntil' - 'retryAt', last_refresh_at=now(), updated_at=now()
        WHERE id=$1 AND updated_at=$2 AND enabled AND ${liveRights}`, [src.id, src.version]);
      if (r.rowCount) out.push({ sourceId: src.id, ok: true, notModified: true });
      continue;
    }
    if (agx ? !agx.ok : (!res || res.status !== 200 || !res.body.trim())) {
      const error = agx ? (agx.ok ? '' : agx.error) : res ? (res.status !== 200 ? `HTTP ${res.status}` : 'empty') : 'fetch_failed';
      await fail(error, agx && !agx.ok ? agx.retryAfter : res?.retryAfter);
      continue;
    }
    let planned: PlannedRow[];
    try {
      const rows = holdRows(src.input_kind === 'jsonld'
        ? parseWebsite(res!.body, src.canonical_url, src.city_name, src.city_tz, 'community')
        : agx ? (src.input_kind === 'ilga' ? parseIlgaProgramme : parseAgendaLx)(agx.items, src.city_tz, 'community') : src.input_kind === 'ics'
        ? parseIcs(res!.body, src.city_tz, 'community') : parseCsv(res!.body, src.city_tz, 'community').rows);
      planned = await planRows(rows.map((r) => applyAllowedFields(r, src.allowed_fields)), src.id, src.city_id);
    } catch { await fail('fetch_failed'); continue; }
    // An undated municipal listing is intentionally held for review even in a complete snapshot.
    const malformed = planned.some(r => r.action === 'invalid' &&
      // An unseen cancellation has no listing to modify. Keep it invalid without blocking unrelated drafts.
      !(src.rights_until && r.reasons.length === 1 && r.reasons[0] === 'cancelled_new') &&
      !(agx && r.reasons.length === 1 && r.reasons[0] === 'time_not_stated'));
    if (!planned.length || malformed) { await fail('invalid_snapshot'); continue; }
    const confirm = planned.filter((r) => r.action === 'unchanged' && r.matchId);
    const s = summarize(planned);
    const pending = s.create + s.update + s.duplicate;
    const summary = { ok: true, confirmed: confirm.length, pending: { create: s.create, update: s.update, duplicate: s.duplicate }, expired: s.expired, invalid: s.invalid, inputKind: src.input_kind };
    // Fingerprint the waiting changes so a different change with the same count still reaches review.
    const snapshot = src.rights_until && pending ? organizerSnapshot(planned) : null;
    const fingerprint = snapshot?.fingerprint ?? createHash('sha256').update(JSON.stringify(planned.filter((r) => ['create', 'update', 'duplicate'].includes(r.action))
      .map((r) => JSON.stringify(r)).sort())).digest('hex').slice(0, 16);
    const before = src.last_refresh?.pending ? src.last_refresh.pending.create + src.last_refresh.pending.update + src.last_refresh.pending.duplicate : 0;
    const beforeFp = src.last_refresh?.fingerprint ?? null;
    Object.assign(summary, { fingerprint, oldestPendingAt: pending ? src.last_refresh?.oldestPendingAt ?? new Date().toISOString() : null });
    const stored = snapshot ? { ...summary, drafts: await scheduledDrafts(planned, snapshot, src.input_kind, src.last_refresh),
      decision: beforeFp === fingerprint ? src.last_refresh?.decision : null } : summary;
    const etag = src.input_kind === 'ics' && res?.etag && /^(?:W\/)?"[!#-~]{1,200}"$/.test(res.etag) ? res.etag : null;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const lock = await c.query(`UPDATE graph_sources s SET health='ok', last_error=NULL, last_success_at=now(),
        last_refresh_at=now(), last_refresh=$2, calendar_etag=$3, updated_at=now()
        WHERE id=$1 AND updated_at=$4 AND enabled AND ${liveRights}`, [src.id, JSON.stringify(stored), etag, src.version]);
      if (!lock.rowCount) { await c.query('ROLLBACK'); continue; }
      await commitRows(c, { id: '', rows: confirm }, src, null);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    await audit(null, 'import.auto_refreshed', { kind: 'graph_source', id: src.id }, summary, 'system');
    if (pending > 0 && (pending !== before || (beforeFp && beforeFp !== fingerprint))) {
      const admins = await q<{ id: string }>(`SELECT id FROM users WHERE 'admin' = ANY(roles) AND account_type IN ('real','internal') AND suspended_at IS NULL`);
      for (const a of admins) await notify(a.id, 'source.changes_pending', { sourceId: src.id, title: src.name, count: pending });
    }
    out.push({ sourceId: src.id, ...summary });
  }
  if (out.some((r) => (r.confirmed as number) > 0)) await staleSweep();
  return { refreshed: out.length, sources: out };
}

// Reviewed websites supply public occurrence metadata only. Never persist the raw graph or join URLs.
export function parseWebsite(html: string, page: string, city: string, timezone: string, category: string): Row[] {
  const rows: Row[] = [];
  const seen = new Map<string, Row>();
  const instant = (s: string | null) => {
    if (!s || !/T.*(Z|[+-]\d\d:?\d\d)$/.test(s) || !Number.isFinite(Date.parse(s))) return null;
    const day = s.slice(0, 10);
    return new Date(day).toISOString().startsWith(day) ? new Date(s).toISOString() : null;
  };
  for (const ev of jsonLdEvents(html)) {
    if (rows.length >= 500) break;
    const { draft: d } = draftFromJsonLd(ev);
    const issues: string[] = [];
    if (d.city && d.city.localeCompare(city, undefined, { sensitivity: 'base' })) issues.push('city_mismatch');
    if (d.attendance === 'online' || d.attendance === 'hybrid') issues.push('attendance_review');
    const endsAt = instant(d.ends_at);
    if (ev.endDate != null && !endsAt) issues.push('invalid_end');
    let url = page;
    if (typeof ev.url === 'string' && ev.url.trim()) {
      try { url = new URL(ev.url, page).href; } catch { issues.push('url'); }
    }
    const key = typeof ev['@id'] === 'string' && ev['@id'].trim() || (url !== page ? url : null);
    const sourceRecordId = 'jsonld:' + (key ? hashId(key) : hashId(d.title ?? '', d.starts_at ?? ''));
    const prior = seen.get(sourceRecordId);
    if (prior) { prior.issues = ['ambiguous_identifier']; continue; }
    const row = holdPrivateAccess({ sourceRecordId, title: d.title ?? '', startsAt: instant(d.starts_at) ?? '',
      endsAt, timezone, venue: d.venue, url, description: '', category, isFree: null, costMin: null,
      priceStatus: 'unknown', cancelled: d.cancelled, issues });
    seen.set(sourceRecordId, row);
    rows.push(row);
  }
  return rows;
}
