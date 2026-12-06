import { createHash } from 'node:crypto';
import type pg from 'pg';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { one, pool, q } from '../db.ts';
import { EVENT_IN_CITY } from './cityGraph.ts';
import { uniqueSlug } from './security.ts';
import { safeGetText } from './safeFetch.ts';
import { audit, notify } from './audit.ts';

/**
 * Source import pipeline (OP-EVO-2026-12-06-01 §2.1). Deterministic: parse → normalize → validate →
 * dedupe → preview. Nothing is written to public records until a human admin commits the preview, and
 * every committed batch can be rolled back. Only real public data from a reviewed source is imported.
 */

export const MAX_IMPORT_ROWS = 500;
export type Row = {
  sourceRecordId: string; title: string; startsAt: string; endsAt: string | null; timezone: string;
  venue: string | null; url: string | null; description: string; category: string; isFree: boolean | null; costMin: number | null; cancelled: boolean;
  /** Parser findings that make the record unusable as-is (e.g. no clear start time stated by the source). */
  issues?: string[];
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
function icsDate(value: string, params: Record<string, string>, fallbackTz: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', s = '00', z] = m;
  if (z) return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  const tz = params.TZID && validTimeZone(params.TZID) ? params.TZID : fallbackTz;
  return zonedToUtc(+y, +mo, +d, +h, +mi, +s, tz);
}
export function parseIcs(text: string, fallbackTz: string, defaultCategory: string): Row[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const rows: Row[] = [];
  let cur: Record<string, { value: string; params: Record<string, string> }> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') {
      if (cur) {
        const g = (k: string) => cur![k]?.value;
        const tz = cur.DTSTART?.params.TZID && validTimeZone(cur.DTSTART.params.TZID) ? cur.DTSTART.params.TZID : fallbackTz;
        const start = cur.DTSTART ? icsDate(cur.DTSTART.value, cur.DTSTART.params, fallbackTz) : null;
        const end = cur.DTEND ? icsDate(cur.DTEND.value, cur.DTEND.params, fallbackTz) : null;
        const cats = (g('CATEGORIES') ?? '').toLowerCase().split(',').map((x) => x.trim());
        rows.push({
          sourceRecordId: (g('UID') ?? '').slice(0, 300) || hashId(g('SUMMARY') ?? '', cur.DTSTART?.value ?? ''),
          title: unescapeIcs(g('SUMMARY') ?? '').trim(), startsAt: start ? start.toISOString() : '', endsAt: end ? end.toISOString() : null, timezone: tz,
          venue: g('LOCATION') ? unescapeIcs(g('LOCATION')!).trim() : null, url: g('URL')?.trim() ?? null,
          description: unescapeIcs(g('DESCRIPTION') ?? '').trim(), category: cats.find((c) => (EVENT_CATEGORIES as readonly string[]).includes(c)) ?? defaultCategory,
          isFree: null, costMin: null, cancelled: (g('STATUS') ?? '').toUpperCase() === 'CANCELLED',
        });
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const colon = line.indexOf(':'); if (colon < 1) continue;
    const [name, ...ps] = line.slice(0, colon).split(';');
    const params = Object.fromEntries(ps.map((p) => { const i = p.indexOf('='); return [p.slice(0, i).toUpperCase(), p.slice(i + 1).replace(/^"|"$/g, '')]; }));
    cur[name.toUpperCase()] ??= { value: line.slice(colon + 1), params };
  }
  return rows;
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
    const price = g('price').replace(',', '.').replace(/[^\d.]/g, '');
    const cat = g('category').toLowerCase();
    return {
      sourceRecordId: (g('id') || hashId(g('title'), g('start'))).slice(0, 300), title: g('title'), startsAt: start ? start.toISOString() : '', endsAt: end ? end.toISOString() : null,
      timezone: tz, venue: g('venue') || null, url: g('url') || null, description: g('description'),
      category: (EVENT_CATEGORIES as readonly string[]).includes(cat) ? cat : defaultCategory,
      isFree: g('price') ? (price === '' ? /free|grátis|gratis|gratuito/i.test(g('price')) : Number(price) === 0) : null,
      costMin: price !== '' && Number(price) > 0 ? Number(price) : null, cancelled: /cancel/i.test(g('status')),
    };
  });
  return { rows, mapping: map };
}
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
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    let dates = [...new Set((Array.isArray(e.occurences) ? e.occurences : []).filter((d: unknown) => typeof d === 'string' && iso.test(d) && d >= today && d <= until))].sort() as string[];
    if (!dates.length && iso.test(e.StartDate ?? '') && e.StartDate === e.LastDate && e.StartDate >= today) dates = [e.StartDate];
    const base: Omit<Row, 'sourceRecordId' | 'startsAt'> = { title, endsAt: null, timezone: fallbackTz, venue, url, description: '', category, isFree, costMin: null, cancelled };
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
type PageFetcher = (url: string, opts: { maxBytes: number; timeoutMs: number; accept: string }) => Promise<{ status: number; body: string } | null>;
/** Polite pagination (?page=N, 50 per page) with a delay and a hard page cap. Page 1 failing fails the fetch. */
export async function fetchAgendaLx(baseUrl: string, fetcher: PageFetcher = safeGetText, opts: { maxPages?: number; delayMs?: number } = {}) {
  const { maxPages = 80, delayMs = 400 } = opts;
  const items: unknown[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const u = new URL(baseUrl); u.searchParams.set('page', String(page));
    const res = await fetcher(u.toString(), { maxBytes: 2_000_000, timeoutMs: 15_000, accept: 'application/json' }).catch(() => null);
    if (!res || res.status !== 200) {
      if (page === 1) return { ok: false as const, error: res ? `HTTP ${res.status}` : 'fetch_failed', items, pages: 0 };
      break; // later pages past the end may 400/404 on WordPress
    }
    let arr: unknown; try { arr = JSON.parse(res.body); } catch { if (page === 1) return { ok: false as const, error: 'invalid_json', items, pages: 0 }; break; }
    if (!Array.isArray(arr) || arr.length === 0) return { ok: true as const, items, pages: page - 1 };
    items.push(...arr);
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  }
  return { ok: true as const, items, pages: maxPages };
}

/* ------------------------------ field mismatches (B2) ------------------------------ */
const fold = (v: string | null | undefined) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** What a second source says differently about an event we already list. Unknown values (null) never count. */
export function fieldMismatches(r: Row, ev: { starts_at: string | Date; venue_name: string | null; is_free: boolean | null; status: string }): Mismatch[] {
  const out: Mismatch[] = [];
  const ours = new Date(ev.starts_at).toISOString();
  if (r.startsAt && Math.abs(Date.parse(r.startsAt) - Date.parse(ours)) >= 60_000) out.push({ field: 'start', source: r.startsAt, ours });
  const a = fold(r.venue), b = fold(ev.venue_name);
  if (a && b && !a.includes(b) && !b.includes(a)) out.push({ field: 'venue', source: r.venue, ours: ev.venue_name });
  if (r.isFree != null && ev.is_free != null && r.isFree !== ev.is_free) out.push({ field: 'price', source: r.isFree, ours: ev.is_free });
  if (r.cancelled !== (ev.status === 'cancelled')) out.push({ field: 'cancelled', source: r.cancelled, ours: ev.status === 'cancelled' });
  return out;
}

const hashId = (...parts: string[]) => 'h:' + createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 24);

/* ------------------------------ validation + allowed fields ------------------------------ */
const OPTIONAL_FIELDS: Record<string, keyof Row> = { description: 'description', venue: 'venue', url: 'url', price: 'costMin', end: 'endsAt' };
export function applyAllowedFields(r: Row, allowed: string[]): Row {
  if (!allowed.length) return r;
  const out = { ...r };
  for (const [f, k] of Object.entries(OPTIONAL_FIELDS)) if (!allowed.includes(f)) (out as any)[k] = k === 'description' ? '' : null;
  if (!allowed.includes('price')) out.isFree = null;
  return out;
}
export function validateRow(r: Row, now = new Date()): string[] {
  const why: string[] = [...(r.issues ?? [])];
  if (why.length) return why;
  if (r.title.length < 2 || r.title.length > 200) why.push('title');
  if (!r.startsAt || isNaN(Date.parse(r.startsAt))) why.push('start');
  if (r.endsAt && r.startsAt && Date.parse(r.endsAt) < Date.parse(r.startsAt)) why.push('end_before_start');
  if (r.url && !/^https?:\/\/[^\s]+\.[^\s]+/i.test(r.url)) why.push('url');
  if (!validTimeZone(r.timezone)) why.push('timezone');
  if (!why.length && Date.parse(r.endsAt ?? r.startsAt) < now.getTime()) why.push('past');
  return why;
}

/* ------------------------------ planning (preview) ------------------------------ */
const CMP: [keyof Row, string][] = [['title', 'title'], ['startsAt', 'starts_at'], ['endsAt', 'ends_at'], ['venue', 'venue_name'], ['url', 'source_url'], ['description', 'description']];
export async function planRows(rows: Row[], sourceId: string, cityId: string): Promise<PlannedRow[]> {
  const seen = new Set<string>();
  const out: PlannedRow[] = [];
  for (const r of rows.slice(0, MAX_IMPORT_ROWS)) {
    const reasons = validateRow(r);
    if (seen.has(r.sourceRecordId)) { out.push({ ...r, action: 'invalid', reasons: ['duplicate_in_file'] }); continue; }
    seen.add(r.sourceRecordId);
    if (reasons.includes('past')) { out.push({ ...r, action: 'expired', reasons }); continue; }
    if (reasons.length) { out.push({ ...r, action: 'invalid', reasons }); continue; }
    const existing = await one<any>(`SELECT id, title, starts_at, ends_at, venue_name, source_url, description, status FROM events WHERE graph_source_id = $1 AND source_id = $2`, [sourceId, r.sourceRecordId]);
    if (existing) {
      // A missing URL keeps the stored one (commit uses coalesce), so it is not a change.
      const changed = CMP.filter(([k, col]) => !(k === 'url' && !r.url) && norm(r[k]) !== norm(existing[col])).map(([k]) => String(k));
      if (r.cancelled !== (existing.status === 'cancelled')) changed.push('status');
      out.push({ ...r, action: changed.length ? 'update' : 'unchanged', reasons: changed, matchId: existing.id });
      continue;
    }
    // Already merged into another source's event on an earlier import: confirm the link, never re-create.
    const linked = await one<any>(`SELECT l.event_id, e.title, e.starts_at, e.venue_name, e.is_free, e.status FROM event_source_links l JOIN events e ON e.id = l.event_id WHERE l.graph_source_id = $1 AND l.source_record_id = $2`, [sourceId, r.sourceRecordId]);
    if (linked) {
      const mismatch = fieldMismatches(r, linked);
      out.push({ ...r, action: 'unchanged', reasons: ['linked', ...mismatch.map((m) => `mismatch_${m.field}`)], matchId: linked.event_id, matchTitle: linked.title, mismatch });
      continue;
    }
    if (r.cancelled) { out.push({ ...r, action: 'invalid', reasons: ['cancelled_new'] }); continue; }
    // Cross-source duplicate: same city, start within 30 minutes and a very similar title.
    const dup = await one<any>(`SELECT e.id, e.title, e.starts_at, e.venue_name, e.is_free, e.status FROM events e WHERE ${EVENT_IN_CITY('$1')} AND e.is_demo = false AND e.status <> 'draft'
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
const norm = (v: unknown) => (v == null || v === '' ? '' : v instanceof Date ? v.toISOString() : String(v).trim());
export function summarize(rows: PlannedRow[]) {
  const s: Record<string, number> = { create: 0, update: 0, unchanged: 0, duplicate: 0, expired: 0, invalid: 0 };
  for (const r of rows) s[r.action]++;
  return s;
}

/* ------------------------------ commit + rollback ------------------------------ */
export async function commitRows(cx: pg.PoolClient, batch: { id: string; rows: PlannedRow[] }, src: any, city: any) {
  const results: any[] = [];
  for (const r of batch.rows) {
    if (r.action === 'create') {
      const e = (await cx.query(`INSERT INTO events(slug, title, description, summary, category, starts_at, ends_at, timezone, venue_name, city, country, city_id,
          status, visibility, is_free, cost_min, currency, source_url, source_kind, graph_source_id, source_id, source_attribution, data_license, trust_status,
          last_verified_at, first_seen_at, import_batch_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'published','public',$13,$14,$15,$16,'import',$17,$18,$19,$20,'source_verified', now(), now(), $21)
        RETURNING id`, [uniqueSlug(r.title), r.title, r.description, r.description.slice(0, 280), r.category, r.startsAt, r.endsAt, r.timezone, r.venue,
        city.name, city.country, city.id, r.isFree ?? (r.costMin == null), r.costMin, city.currency, r.url ?? src.canonical_url, src.id, r.sourceRecordId,
        src.attribution || src.owner, src.license, batch.id])).rows[0];
      results.push({ sourceRecordId: r.sourceRecordId, action: 'created', eventId: e.id });
    } else if (r.action === 'update') {
      const prev = (await cx.query(`SELECT id, title, description, summary, starts_at, ends_at, venue_name, source_url, status, cancel_reason, rescheduled_from, last_verified_at
        FROM events WHERE id = $1 FOR UPDATE`, [r.matchId])).rows[0];
      if (!prev) continue;
      await cx.query(`UPDATE events SET title = $2, description = $3, summary = $4, starts_at = $5, ends_at = $6, venue_name = $7, source_url = coalesce($8, source_url),
          status = CASE WHEN $9 THEN 'cancelled' WHEN status = 'cancelled' THEN 'published' ELSE status END,
          cancel_reason = CASE WHEN $9 THEN 'Cancelled by source' ELSE NULL END,
          rescheduled_from = CASE WHEN starts_at <> $5::timestamptz THEN starts_at ELSE rescheduled_from END,
          last_verified_at = now(), import_batch_id = $10, updated_at = now(),
          visibility = CASE WHEN stale_hidden_at IS NOT NULL THEN 'public' ELSE visibility END, stale_hidden_at = NULL WHERE id = $1`,
        [prev.id, r.title, r.description, r.description.slice(0, 280), r.startsAt, r.endsAt, r.venue, r.url, r.cancelled, batch.id]);
      results.push({ sourceRecordId: r.sourceRecordId, action: 'updated', eventId: prev.id, previous: prev });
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
      await cx.query(`UPDATE events SET title = $2, description = $3, summary = $4, starts_at = $5, ends_at = $6, venue_name = $7, source_url = $8, status = $9,
        cancel_reason = $10, rescheduled_from = $11, last_verified_at = $12, updated_at = now() WHERE id = $1`,
        [p.id, p.title, p.description, p.summary, p.starts_at, p.ends_at, p.venue_name, p.source_url, p.status, p.cancel_reason, p.rescheduled_from, p.last_verified_at]);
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
  return q(`SELECT b.id, b.status, b.input_kind, b.summary, b.created_at, b.committed_at, b.rolled_back_at FROM import_batches b WHERE b.source_id = $1 ORDER BY b.created_at DESC LIMIT 20`, [sourceId]);
}

/* ------------------------------ scheduled refresh ------------------------------ */
type Fetcher = (url: string, opts: { maxBytes: number; timeoutMs: number; accept: string }) => Promise<{ status: number; body: string } | null>;
const REFRESH_DUE = `coalesce(s.last_refresh_at, '-infinity'::timestamptz) < now() - make_interval(days => CASE s.refresh_policy WHEN 'daily' THEN 1 WHEN 'weekly' THEN 7 ELSE 30 END)`;

/**
 * Scheduled refresh (§2.1 refresh policy). For enabled, terms-reviewed sources with a daily/weekly/monthly policy
 * and at least one human-committed import, re-fetch the canonical URL in the same format. Records the source still
 * lists unchanged are confirmed (freshness, stale relist). New, changed and duplicate records are never published
 * automatically: they are counted and human admins are told a reviewed import is waiting.
 */
export async function scheduledRefresh(fetcher: Fetcher = safeGetText, limit = 10) {
  const due = await q<any>(`SELECT s.id, s.name, s.city_id, s.canonical_url, s.allowed_fields, s.last_refresh, c.timezone AS city_tz,
      (SELECT b.input_kind FROM import_batches b WHERE b.source_id = s.id AND b.status = 'committed' ORDER BY b.committed_at DESC LIMIT 1) AS input_kind
    FROM graph_sources s JOIN cities c ON c.id = s.city_id
    WHERE s.enabled AND NOT s.is_demo AND s.terms_reviewed_at IS NOT NULL AND s.refresh_policy <> 'manual' AND ${REFRESH_DUE}
      AND EXISTS (SELECT 1 FROM import_batches b WHERE b.source_id = s.id AND b.status = 'committed')
    ORDER BY s.last_refresh_at NULLS FIRST LIMIT $1`, [limit]);
  const out: Record<string, unknown>[] = [];
  for (const src of due) {
    let agx: Awaited<ReturnType<typeof fetchAgendaLx>> | null = null;
    const res = src.input_kind === 'agendalx' ? null : await fetcher(src.canonical_url, { maxBytes: 1_000_000, timeoutMs: 10_000, accept: src.input_kind === 'ics' ? 'text/calendar,*/*;q=0.1' : 'text/csv,text/plain,*/*;q=0.1' }).catch(() => null);
    if (src.input_kind === 'agendalx') agx = await fetchAgendaLx(src.canonical_url, fetcher);
    if (agx ? !agx.ok : (!res || res.status !== 200 || !res.body.trim())) {
      const error = agx ? (agx.ok ? '' : agx.error) : res ? (res.status !== 200 ? `HTTP ${res.status}` : 'empty') : 'fetch_failed';
      await pool.query(`UPDATE graph_sources SET health = 'failing', last_error = $2, last_refresh_at = now(), last_refresh = $3, updated_at = now() WHERE id = $1`,
        [src.id, error, JSON.stringify({ ok: false, error })]);
      await audit(null, 'import.auto_refresh_failed', { kind: 'graph_source', id: src.id }, { error }, 'system');
      out.push({ sourceId: src.id, ok: false, error }); continue;
    }
    const rows = agx ? parseAgendaLx(agx.items, src.city_tz, 'community') : src.input_kind === 'ics' ? parseIcs(res!.body, src.city_tz, 'community') : parseCsv(res!.body, src.city_tz, 'community').rows;
    const planned = await planRows(rows.map((r) => applyAllowedFields(r, src.allowed_fields)), src.id, src.city_id);
    const confirm = planned.filter((r) => r.action === 'unchanged' && r.matchId);
    const c = await pool.connect();
    try { await c.query('BEGIN'); await commitRows(c, { id: '', rows: confirm }, src, null); await c.query('COMMIT'); }
    catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    const s = summarize(planned);
    const pending = s.create + s.update + s.duplicate;
    const summary = { ok: true, confirmed: confirm.length, pending: { create: s.create, update: s.update, duplicate: s.duplicate }, expired: s.expired, invalid: s.invalid, inputKind: src.input_kind };
    await pool.query(`UPDATE graph_sources SET health = 'ok', last_error = NULL, last_success_at = now(), last_refresh_at = now(), last_refresh = $2, updated_at = now() WHERE id = $1`,
      [src.id, JSON.stringify(summary)]);
    await audit(null, 'import.auto_refreshed', { kind: 'graph_source', id: src.id }, summary, 'system');
    // Tell human admins once per change in the waiting count (not on every refresh).
    const before = src.last_refresh?.pending ? src.last_refresh.pending.create + src.last_refresh.pending.update + src.last_refresh.pending.duplicate : 0;
    if (pending > 0 && pending !== before) {
      const admins = await q<{ id: string }>(`SELECT id FROM users WHERE 'admin' = ANY(roles) AND account_type IN ('real','internal') AND suspended_at IS NULL`);
      for (const a of admins) await notify(a.id, 'source.changes_pending', { sourceId: src.id, title: src.name, count: pending });
    }
    out.push({ sourceId: src.id, ...summary });
  }
  if (out.some((r) => (r.confirmed as number) > 0)) await staleSweep();
  return { refreshed: out.length, sources: out };
}
