import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* "Before you go" practical details (OP-EVO-2026-12-09-01 §3)          */
/* Field-level evidence per event, kept separate from venue claims.    */
/* Deterministic: no model ever decides a status or a match.           */
/* ------------------------------------------------------------------ */

/** Same vocabulary as the existing organizer accessibility tags (ACCESSIBILITY_NEEDS). */
export const PRACTICAL_FIELDS = ['step_free', 'accessible_toilet', 'seating', 'quiet_space', 'captions', 'sign_language'] as const;
export type PracticalField = (typeof PRACTICAL_FIELDS)[number];
export const PRACTICAL_VALUES = ['yes', 'no', 'partial'] as const;
export type PracticalValue = (typeof PRACTICAL_VALUES)[number];
/**
 * confirmed / partial / not_available: a current, undisputed event-specific fact.
 * venue_only: only a general venue claim exists; it cannot establish this event's setup.
 * stale: the newest event fact expired or is older than PRACTICAL_STALE_DAYS.
 * conflicting: event sources disagree, or a fact is disputed.
 * unknown: nothing on record.
 */
export const PRACTICAL_STATUSES = ['confirmed', 'partial', 'not_available', 'venue_only', 'stale', 'conflicting', 'unknown'] as const;
export type PracticalStatus = (typeof PRACTICAL_STATUSES)[number];
export const PRACTICAL_STALE_DAYS = 180;
export const PRACTICAL_COMPARE_MAX = 3;
export const PRACTICAL_SHORTLIST_MAX = 5;

/** One stored, reviewable event fact (scope is always this event). */
export type PracticalFactRow = {
  id?: string; field: string; value: string; note?: string | null; provider: string; source_label: string; source_url?: string | null;
  observed_at: string | Date; expires_at?: string | Date | null; review_state: string;
};
/** Facts in any review state may be passed; only approved/disputed are shown, but any organizer row (even withdrawn) suppresses the legacy tag. */
/** Venue-level evidence as stored on places.accessibility: {"step_free":{"value":true,"evidence":"…","checkedAt":"…"}} */
export type VenueAccessibility = Record<string, { value?: boolean; evidence?: string; checkedAt?: string; checked_at?: string } | undefined>;

export type PracticalFieldSummary = {
  field: PracticalField;
  status: PracticalStatus;
  value: PracticalValue | null;
  note: string | null;
  sourceLabel: string | null;
  sourceUrl: string | null;
  observedAt: string | null;
  /** Venue-level claim shown separately; never promoted to an event fact. */
  venue: { value: boolean; evidence: string | null; checkedAt: string | null } | null;
};
export type PracticalSummary = {
  fields: PracticalFieldSummary[];
  /** Where to confirm or ask: the event's own source, else the organizer page, else OpenPride support. */
  nextAction: { kind: 'source' | 'organizer' | 'support'; url: string };
  counts: Record<PracticalStatus, number>;
};

const iso = (d: string | Date | null | undefined) => (d == null ? null : new Date(d).toISOString());

export function summarizePractical(input: {
  facts: PracticalFactRow[];
  legacyTags?: string[];
  legacyObservedAt?: string | Date | null;
  legacyLabel?: string;
  venue?: VenueAccessibility | null;
  sourceUrl?: string | null;
  ticketUrl?: string | null;
  orgSlug?: string | null;
  now?: Date;
}): PracticalSummary {
  const now = input.now ?? new Date();
  const staleBefore = now.getTime() - PRACTICAL_STALE_DAYS * 86400_000;
  const visible = input.facts.filter((f) => f.review_state === 'approved' || f.review_state === 'disputed');
  const fields = PRACTICAL_FIELDS.map((field): PracticalFieldSummary => {
    let rows = visible.filter((f) => f.field === field);
    // Existing organizer tags count as an organizer statement of "yes" only while no field-level organizer fact exists in any state.
    if (!input.facts.some((r) => r.field === field && r.provider === 'organizer') && input.legacyTags?.includes(field) && input.legacyObservedAt) {
      rows = [...rows, { field, value: 'yes', provider: 'organizer', source_label: input.legacyLabel ?? 'Organizer', observed_at: input.legacyObservedAt, review_state: 'approved', note: null }];
    }
    const v = input.venue?.[field];
    const venue = v && typeof v.value === 'boolean' ? { value: v.value, evidence: v.evidence ?? null, checkedAt: v.checkedAt ?? v.checked_at ?? null } : null;
    const base = { field, venue, note: null, sourceLabel: null, sourceUrl: null, observedAt: null, value: null } as PracticalFieldSummary;
    if (!rows.length) return { ...base, status: venue ? 'venue_only' : 'unknown' };
    const newest = [...rows].sort((a, b) => new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime())[0];
    const pick = { value: (PRACTICAL_VALUES as readonly string[]).includes(newest.value) ? (newest.value as PracticalValue) : null, note: newest.note ?? null,
      sourceLabel: newest.source_label, sourceUrl: newest.source_url ?? null, observedAt: iso(newest.observed_at) };
    const current = rows.filter((r) => r.review_state === 'approved');
    const disagree = new Set(current.map((r) => r.value)).size > 1;
    if (disagree || rows.some((r) => r.review_state === 'disputed')) return { ...base, ...pick, status: 'conflicting' };
    const expired = newest.expires_at != null && new Date(newest.expires_at).getTime() < now.getTime();
    if (expired || new Date(newest.observed_at).getTime() < staleBefore) return { ...base, ...pick, status: 'stale' };
    return { ...base, ...pick, status: newest.value === 'yes' ? 'confirmed' : newest.value === 'no' ? 'not_available' : 'partial' };
  });
  const counts = Object.fromEntries(PRACTICAL_STATUSES.map((s) => [s, 0])) as Record<PracticalStatus, number>;
  for (const f of fields) counts[f.status]++;
  const ext = input.sourceUrl || input.ticketUrl;
  const nextAction = ext && /^https?:\/\//i.test(ext) ? { kind: 'source' as const, url: ext }
    : input.orgSlug ? { kind: 'organizer' as const, url: `/organizations/${input.orgSlug}` } : { kind: 'support' as const, url: '/support' };
  return { fields, nextAction, counts };
}

export type PracticalMatch = 'match' | 'uncertain' | 'excluded';
/** How one field status meets a selected need. Only a current event-specific "yes" counts as a match. */
export function matchFor(status: PracticalStatus): PracticalMatch {
  if (status === 'confirmed') return 'match';
  if (status === 'not_available') return 'excluded';
  return 'uncertain';
}

/** Deterministic rank for a shortlist: drop explicit "no", then most confirmed needs, then soonest. */
export function rankByNeeds<T extends { starts_at: string | Date; practical: PracticalSummary }>(events: T[], needs: PracticalField[]) {
  const scored = events.map((e) => {
    const per = needs.map((n) => {
      const f = e.practical.fields.find((x) => x.field === n)!;
      return { field: n, status: f.status, match: matchFor(f.status) };
    });
    return { e, per, matched: per.filter((p) => p.match === 'match').length, excluded: per.some((p) => p.match === 'excluded') };
  });
  return scored.filter((s) => !s.excluded)
    .sort((a, b) => b.matched - a.matched || new Date(a.e.starts_at).getTime() - new Date(b.e.starts_at).getTime())
    .map((s) => ({ event: s.e, criteria: s.per, matched: s.matched, uncertain: s.per.length - s.matched }));
}

const factEntry = z.object({
  field: z.enum(PRACTICAL_FIELDS),
  /** null removes the organizer's fact for this field. */
  value: z.enum(PRACTICAL_VALUES).nullable(),
  note: z.string().trim().max(200).default(''),
  sourceUrl: z.string().trim().url().max(500).refine((u) => /^https:\/\//i.test(u), 'https only').nullable().optional(),
}).strict();
export const practicalFactsInputSchema = z.object({ facts: z.array(factEntry).min(1).max(PRACTICAL_FIELDS.length) }).strict()
  .refine((v) => new Set(v.facts.map((f) => f.field)).size === v.facts.length, { message: 'duplicate_field', path: ['facts'] });
export const practicalReviewSchema = z.object({ reviewState: z.enum(['approved', 'disputed', 'withdrawn']), reason: z.string().trim().min(3).max(300) }).strict();
const isoDay = z.iso.date().refine((day) => !day.startsWith('0000-'));
/** Needs live only in this request body: never in URLs, logs, analytics, notifications or model prompts. */
export const shortlistInputSchema = z.object({
  needs: z.array(z.enum(PRACTICAL_FIELDS)).min(1).max(PRACTICAL_FIELDS.length),
  city: z.string().trim().min(2).max(80).optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  exclude: z.array(z.string().uuid()).max(30).default([]),
}).strict();
