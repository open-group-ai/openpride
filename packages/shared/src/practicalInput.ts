import { z } from 'zod';
import { PRACTICAL_FIELDS, PRACTICAL_VALUES } from './practical.ts';

/** Checks of what a visitor or organizer sends. Apart from practical.ts, so pages that only show details do not download zod. */
const factEntry = z.object({
  field: z.enum(PRACTICAL_FIELDS),
  /** null removes the organizer's fact for this field. */
  value: z.enum(PRACTICAL_VALUES).nullable(),
  note: z.string().trim().max(200).default(''),
  sourceUrl: z.string().trim().url().max(500).refine((u) => /^https:\/\//i.test(u), 'https only').nullable().optional(),
}).strict();
export const practicalFactsInputSchema = z.object({ facts: z.array(factEntry).min(1).max(PRACTICAL_FIELDS.length) }).strict()
  .refine((v) => new Set(v.facts.map((f) => f.field)).size === v.facts.length, { message: 'duplicate_field', path: ['facts'] });
/** One question to the organiser. Kept until the answer or the start of the event, and only as asked. */
export const accessQuestionSchema = z.object({ field: z.enum(PRACTICAL_FIELDS) }).strict();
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
