import { z } from 'zod';
import { findPrivateAccess, isPublicLink } from '@openpride/shared';
import { q, type Q, pool } from '../db.ts';

/**
 * Ways to attend (OP-EVO-2026-12-09-03 §3). One event, up to one in-person and one online option. OpenPride only
 * describes them and links to the host's public page: it never holds a seat, a room link or how a member will attend
 * (that is the member's private choice, see `event_option_choices`).
 */
export const ATTEND_MODES = ['in_person', 'online'] as const;
export type AttendMode = (typeof ATTEND_MODES)[number];
export type EventFormat = 'unknown' | 'in_person' | 'online' | 'hybrid';
export const ACTIVE_STATUSES = ['scheduled', 'full', 'closed'] as const;

export type AttendanceOption = {
  mode: AttendMode; registration: 'required' | 'optional' | 'walk_in' | 'unknown'; action_url: string | null;
  cutoff_at: string | null; cutoff_tz: string | null; status: 'scheduled' | 'cancelled' | 'full' | 'closed';
  price_status: 'free' | 'paid' | 'unknown'; cost_min: number | null; currency: string | null; language: string | null;
  accessibility: string[]; access_note: string | null; source: string; checked_at: string | null; revision: number; updated_at: string;
};
export const OPTION_COLS = `mode, registration, action_url, cutoff_at, cutoff_tz, status, price_status, cost_min::float AS cost_min, currency, language,
  accessibility, access_note, source, checked_at, revision, updated_at`;

export const validTz = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

/** Organizer input for one option. Only meaningful combinations are accepted; values are checked by the link policy. */
export const optionInputSchema = z.object({
  mode: z.enum(ATTEND_MODES),
  registration: z.enum(['required', 'optional', 'walk_in', 'unknown']).default('unknown'),
  actionUrl: z.string().max(2048).nullable().optional(),
  cutoffAt: z.string().datetime({ offset: true }).nullable().optional(),
  cutoffTz: z.string().max(64).nullable().optional(),
  status: z.enum(['scheduled', 'cancelled', 'full', 'closed']).default('scheduled'),
  priceStatus: z.enum(['free', 'paid', 'unknown']).default('unknown'),
  costMin: z.number().min(0).max(100000).nullable().optional(),
  currency: z.string().length(3).nullable().optional(),
  language: z.string().min(2).max(12).nullable().optional(),
  accessibility: z.array(z.string().max(40)).max(20).default([]),
  accessNote: z.string().trim().max(280).nullable().optional(),
}).strict()
  .refine((o) => o.registration !== 'walk_in' || o.mode === 'in_person', { message: 'walk_in_needs_in_person', path: ['registration'] })
  .refine((o) => !o.cutoffAt || o.registration === 'required' || o.registration === 'optional', { message: 'cutoff_needs_registration', path: ['cutoffAt'] })
  .refine((o) => !o.cutoffTz || (!!o.cutoffAt && validTz(o.cutoffTz)), { message: 'invalid_cutoff_zone', path: ['cutoffTz'] })
  .refine((o) => o.priceStatus === 'paid' || o.costMin == null, { message: 'cost_needs_paid', path: ['costMin'] })
  .refine((o) => !o.actionUrl || isPublicLink(o.actionUrl) && /^https:\/\//i.test(o.actionUrl), { message: 'meeting_link', path: ['actionUrl'] })
  .refine((o) => !o.accessNote || !findPrivateAccess(o.accessNote), { message: 'meeting_link', path: ['accessNote'] });
export type OptionInput = z.infer<typeof optionInputSchema>;

/** Format from the active options; with none recorded, a venue means in person and nothing means unknown. */
export function deriveFormat(options: Pick<AttendanceOption, 'mode' | 'status'>[], venue: string | null | undefined): EventFormat {
  if (!options.length) return venue ? 'in_person' : 'unknown';
  const active = options.filter((o) => o.status !== 'cancelled');
  const set = new Set((active.length ? active : options).map((o) => o.mode));
  return set.has('in_person') && set.has('online') ? 'hybrid' : set.has('online') ? 'online' : 'in_person';
}

/** An online-only occurrence always carries its online option; facts stay unknown until the host states them. */
export async function ensureOnlineOption(eventId: string, c: Q = pool) {
  await c.query(`INSERT INTO event_attendance_options(event_id, mode, source) VALUES ($1, 'online', 'organizer') ON CONFLICT (event_id, mode) DO NOTHING`, [eventId]);
  await withdrawOptions(eventId, ['online'], c);
}

/**
 * Remove every option of an event whose mode is not in `keep`, recording each in the withdrawal history (public facts
 * only). Returns the withdrawn modes.
 */
export async function withdrawOptions(eventId: string, keep: AttendMode[], c: Q = pool): Promise<string[]> {
  const r = await c.query(`WITH gone AS (DELETE FROM event_attendance_options WHERE event_id = $1 AND NOT (mode = ANY($2::text[])) RETURNING *)
    INSERT INTO event_option_withdrawals(event_id, mode, prior, prior_revision, source)
    SELECT event_id, mode, jsonb_build_object(${SEEN_FIELDS.map((k) => `'${k}', ${k}`).join(', ')}), revision, source FROM gone RETURNING mode`, [eventId, keep]);
  return r.rows.map((x: any) => x.mode);
}

/** SQL for the revision a (re-)added option starts at: one past its last withdrawn revision, else 1. */
export const NEXT_REVISION_SQL = (ev: string, mode: string) => `coalesce((SELECT max(prior_revision) + 1 FROM event_option_withdrawals w WHERE w.event_id = ${ev} AND w.mode = ${mode}), 1)`;

/** Latest withdrawal per mode that is not currently offered again ("withdrawn", as distinct from "not supplied"). */
export async function withdrawnFor(eventIds: string[], c: Q = pool): Promise<Map<string, { mode: AttendMode; withdrawn_at: string }[]>> {
  const out = new Map<string, { mode: AttendMode; withdrawn_at: string }[]>();
  if (!eventIds.length) return out;
  for (const r of await q<{ event_id: string; mode: AttendMode; withdrawn_at: string }>(`SELECT DISTINCT ON (w.event_id, w.mode) w.event_id, w.mode, w.withdrawn_at
      FROM event_option_withdrawals w WHERE w.event_id = ANY($1::uuid[])
        AND NOT EXISTS (SELECT 1 FROM event_attendance_options o WHERE o.event_id = w.event_id AND o.mode = w.mode)
      ORDER BY w.event_id, w.mode, w.withdrawn_at DESC`, [eventIds], c)) {
    const l = out.get(r.event_id) ?? []; l.push({ mode: r.mode, withdrawn_at: r.withdrawn_at }); out.set(r.event_id, l);
  }
  return out;
}

/** Clients that understand events without a physical place send `x-op-geo: optional`. Older clients assume a venue city,
 * so online-only rows (city IS NULL) are withheld from them until they upgrade (§3 Geography). */
export function geoOptional(headers: Record<string, unknown> | undefined) {
  return headers?.['x-op-geo'] === 'optional';
}

export async function optionsFor(eventIds: string[], c: Q = pool): Promise<Map<string, AttendanceOption[]>> {
  const out = new Map<string, AttendanceOption[]>();
  if (!eventIds.length) return out;
  for (const r of await q<AttendanceOption & { event_id: string }>(`SELECT event_id, ${OPTION_COLS} FROM event_attendance_options WHERE event_id = ANY($1::uuid[]) ORDER BY mode`, [eventIds], c)) {
    const { event_id, ...o } = r;
    (out.get(event_id) ?? out.set(event_id, []).get(event_id)!).push(o);
  }
  return out;
}

/** The facts a member's choice remembers, so a later change can be described exactly. */
export const SEEN_FIELDS = ['status', 'registration', 'cutoff_at', 'action_url', 'price_status', 'cost_min', 'currency', 'language'] as const;
export const seenOf = (o: AttendanceOption | null) => (o ? Object.fromEntries(SEEN_FIELDS.map((k) => [k, o[k] ?? null])) : { status: 'removed' });
export function changesSince(seen: Record<string, unknown>, now: AttendanceOption | null) {
  const cur = seenOf(now) as Record<string, unknown>;
  const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v).toISOString() : v);
  const keys = now ? SEEN_FIELDS : (['status'] as const);
  return keys.filter((k) => k in seen || k === 'status').map((k) => ({ field: k, from: norm(seen[k]) ?? null, to: norm(cur[k]) ?? null })).filter((d) => JSON.stringify(d.from) !== JSON.stringify(d.to));
}

/**
 * SQL for `attend=` (all other option-level filters apply to the SAME option). Legacy events without option rows count
 * as in person when they have a venue, using their event-level facts.
 */
export function attendWhere(attend: 'any' | 'online' | 'in_person' | 'hybrid', f: { free?: boolean; maxCost?: number; language?: string; accessible?: boolean }, p: (v: unknown) => string) {
  const optConds = (alias: string) => {
    const w = [`${alias}.event_id = e.id`, `${alias}.status <> 'cancelled'`];
    if (f.free) w.push(`${alias}.price_status = 'free'`);
    if (f.maxCost != null) w.push(`(${alias}.price_status = 'free' OR (${alias}.price_status = 'paid' AND upper(${alias}.currency) = 'EUR' AND ${alias}.cost_min IS NOT NULL AND ${alias}.cost_min <= ${p(f.maxCost)}))`);
    if (f.language) { const l = p(f.language); w.push(`(${alias}.language = ${l} OR (${alias}.language IS NULL AND ${l} = ANY(e.languages)))`); }
    if (f.accessible) w.push(`(array_length(${alias}.accessibility, 1) > 0)`);
    return w;
  };
  const opt = (mode: AttendMode) => { const a = `ao_${mode}`; return `EXISTS (SELECT 1 FROM event_attendance_options ${a} WHERE ${[...optConds(a), `${a}.mode = '${mode}'`].join(' AND ')})`; };
  const legacy = () => {
    const w = [`NOT EXISTS (SELECT 1 FROM event_attendance_options x WHERE x.event_id = e.id)`];
    if (attend !== 'any') w.push('e.venue_name IS NOT NULL');
    if (f.free) w.push(`e.price_status = 'free'`);
    if (f.maxCost != null) w.push(`(e.price_status = 'free' OR (e.price_status = 'paid' AND upper(e.currency) = 'EUR' AND e.cost_min IS NOT NULL AND e.cost_min <= ${p(f.maxCost)}))`);
    if (f.language) w.push(`${p(f.language)} = ANY(e.languages)`);
    if (f.accessible) w.push(`array_length(e.accessibility, 1) > 0`);
    return `(${w.join(' AND ')})`;
  };
  if (attend === 'any') return `(${opt('online')} OR ${opt('in_person')} OR ${legacy()})`;
  if (attend === 'online') return opt('online');
  if (attend === 'in_person') return `(${opt('in_person')} OR ${legacy()})`;
  return `(${opt('online')} AND ${opt('in_person')})`;
}

/**
 * Opt-in viewer-zone window: a local calendar date range in a validated IANA zone becomes a half-open UTC range
 * [start of `fromDate`, start of the day after `toDate`), correct across 23/25-hour days. Returns null when invalid.
 */
export function viewerWindow(tz: unknown, fromDate: unknown, toDate: unknown): { from: string; toExclusive: string } | null {
  const D = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof tz !== 'string' || tz.length > 64 || !validTz(tz) || typeof fromDate !== 'string' || !D.test(fromDate)) return null;
  const to = typeof toDate === 'string' && toDate ? toDate : fromDate;
  if (!D.test(to) || to < fromDate) return null;
  const startOf = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    if (new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) !== ymd) return null;
    const guess = Date.UTC(y, m - 1, d);
    const off = (t: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t; };
    let t = guess - off(guess); t = guess - off(t);
    return t;
  };
  const a = startOf(fromDate);
  const [y, m, d] = to.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const b = startOf(to) == null ? null : startOf(next);
  if (a == null || b == null || (b - a) > 31 * 86400_000 + 3600_000) return null;
  return { from: new Date(a).toISOString(), toExclusive: new Date(b).toISOString() };
}
