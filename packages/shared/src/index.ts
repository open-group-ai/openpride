import { z } from 'zod';

export * from './i18n/index.ts';

export const EVENT_CATEGORIES = [
  'pride', 'party', 'culture', 'arts', 'sports', 'community', 'workshop',
  'volunteering', 'family', 'wellbeing', 'education', 'activism',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const ORG_KINDS = ['nonprofit', 'community', 'business', 'venue', 'creator'] as const;
export const RESOURCE_CATEGORIES = ['support', 'rights', 'legal', 'housing', 'education', 'wellbeing', 'youth', 'crisis'] as const;
export const NEWS_TOPICS = ['rights', 'culture', 'sports', 'community', 'health', 'politics', 'world'] as const;
export const NEWS_KINDS = ['reporting', 'opinion', 'official', 'community'] as const;
export const VISIBILITY = ['public', 'members', 'private'] as const;
export const PROFILE_FIELDS = ['chosen_name', 'pronouns', 'bio', 'interests', 'languages', 'city'] as const;
export const LOCALES = ['pt-PT', 'en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(200),
  displayName: z.string().trim().min(1).max(60),
  acceptTerms: z.literal(true),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  chosenName: z.string().trim().max(60).nullable().optional(),
  pronouns: z.string().trim().max(40).nullable().optional(),
  bio: z.string().trim().max(600).nullable().optional(),
  interests: z.array(z.string().trim().max(40)).max(20).optional(),
  languages: z.array(z.string().trim().max(20)).max(10).optional(),
  city: z.string().trim().max(80).nullable().optional(),
  locale: z.enum(LOCALES).nullable().optional(),
  visibility: z.record(z.enum(PROFILE_FIELDS), z.enum(VISIBILITY)).optional(),
  onboarding: z.object({ goals: z.array(z.string().max(40)).max(12), done: z.boolean() }).optional(),
  notificationPrefs: z.object({
    quietStart: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
    quietEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
    digest: z.enum(['off', 'daily', 'weekly']),
  }).optional(),
});

export const eventInputSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(280).default(''),
  description: z.string().trim().max(8000).default(''),
  category: z.enum(EVENT_CATEGORIES),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  timezone: z.string().min(1).max(64),
  venueName: z.string().trim().max(140).nullable().optional(),
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().length(2),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  addressPrivate: z.string().trim().max(240).nullable().optional(),
  visibility: z.enum(['public', 'unlisted', 'private']).default('public'),
  accessibility: z.array(z.string().max(40)).max(12).default([]),
  ageSuitability: z.enum(['all', '16+', '18+']).default('all'),
  isFree: z.boolean().default(true),
  costMin: z.number().min(0).nullable().optional(),
  costMax: z.number().min(0).nullable().optional(),
  currency: z.string().length(3).default('EUR'),
  alcoholFree: z.boolean().default(false),
  familyFriendly: z.boolean().default(false),
  languages: z.array(z.string().max(20)).max(8).default([]),
  capacity: z.number().int().min(1).max(1_000_000).nullable().optional(),
  ticketUrl: z.string().url().max(500).nullable().optional(),
  sourceUrl: z.string().url().max(500).nullable().optional(),
  orgId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().url().max(500).nullable().optional(),
  imageAlt: z.string().max(240).nullable().optional(),
});
export type EventInput = z.infer<typeof eventInputSchema>;

export const orgInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(ORG_KINDS),
  description: z.string().trim().max(2000).default(''),
  website: z.string().url().max(300).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  country: z.string().trim().length(2).nullable().optional(),
  contactPublic: z.string().trim().max(200).nullable().optional(),
  queerOwned: z.boolean().default(false),
});

export const groupInputSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(1000).default(''),
  visibility: z.enum(['public', 'private', 'invite']),
  city: z.string().trim().max(80).nullable().optional(),
  topic: z.string().trim().max(40).nullable().optional(),
});

export const postInputSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  groupId: z.string().uuid().nullable().optional(),
  eventId: z.string().uuid().nullable().optional(),
  kind: z.enum(['post', 'announcement', 'poll']).default('post'),
  pollOptions: z.array(z.string().trim().min(1).max(80)).min(2).max(6).optional(),
  imageUrl: z.string().url().max(500).nullable().optional(),
  altText: z.string().max(400).nullable().optional(),
});

export const reportInputSchema = z.object({
  targetKind: z.enum(['user', 'post', 'comment', 'event', 'group', 'organization', 'news']),
  targetId: z.string().min(1).max(64),
  reason: z.enum(['harassment', 'hate', 'misgendering', 'outing', 'doxxing', 'impersonation', 'scam', 'spam', 'adult', 'misinformation', 'other']),
  details: z.string().trim().max(2000).default(''),
});

export const conciergeInputSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  runId: z.string().uuid().optional(),
  locale: z.enum(LOCALES).optional(),
  city: z.string().max(80).optional(),
});

/** Proposed consequential action produced by an agent; executed only after confirmation. */
export const proposedActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('save_event'), eventId: z.string().uuid(), label: z.string() }),
  z.object({ type: z.literal('rsvp_event'), eventId: z.string().uuid(), label: z.string() }),
  z.object({ type: z.literal('create_plan'), title: z.string().max(120), notes: z.string().max(2000), eventIds: z.array(z.string().uuid()).max(10), startsOn: z.string().nullable(), label: z.string() }),
  z.object({ type: z.literal('create_event_draft'), draft: z.record(z.string(), z.unknown()), uncertain: z.array(z.string()), label: z.string() }),
]);
export type ProposedAction = z.infer<typeof proposedActionSchema>;

export const PLANS = [
  { id: 'community', priceHypothesis: null, available: true },
  { id: 'plus', priceHypothesis: '€4.99–€7.99', available: false },
  { id: 'organizer', priceHypothesis: '€19–€79', available: false },
  { id: 'business', priceHypothesis: '€29+', available: false },
] as const;
