export * from './calendarDates.ts';
import { PRACTICAL_FIELDS } from "./practical.ts";
import { z } from 'zod';
import { LOCALES } from './core.ts';
import { classifyLink } from './linkPolicy.ts';

/** A stored or handed-off link: public HTTPS listing/registration only (shared link policy v2). Meeting rooms, credentials and
 * invitations fail as `meeting_link`; local/private/reserved/staging hosts, plain http and shorteners fail as `url_not_public`. */
export const publicUrl = (max = 500) => z.string().trim().url().max(max).superRefine((u, ctx) => {
  const v = classifyLink(u);
  if (v.class === 'private_access') ctx.addIssue({ code: 'custom', message: 'meeting_link' });
  else if (!/^https:\/\//i.test(u) || (v.class !== 'public_listing' && v.class !== 'public_registration')) ctx.addIssue({ code: 'custom', message: 'url_not_public' });
});

export * from './i18n/index.ts';
export * from './dayPlan.ts';
export * from './practical.ts';
export * from './core.ts';
export * from './linkPolicy.ts';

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

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(200),
  displayName: z.string().trim().min(1).max(60),
  acceptTerms: z.literal(true),
});
export const emailSignupSchema = signupSchema.omit({ password: true }).extend({
  token: z.string().min(20).max(100),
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
  notificationPrefs: z.lazy(() => notificationPrefsSchema).optional(),
});

/* ---- Member activation (OP-EVO-2026-12-06-01 §2.2): optional onboarding, follows and opt-in alerts ---- */
/** Self-described role. Purely a preference for what to show first; it never grants permissions. */
export const ONBOARDING_ROLES = ['member', 'organizer', 'organization', 'creator', 'visitor'] as const;
/** Same vocabulary organizers use for event accessibility, so a preference can be matched to listings. */
export const ACCESSIBILITY_NEEDS = ['step_free', 'accessible_toilet', 'sign_language', 'quiet_space', 'seating', 'captions'] as const;
export const onboardingInputSchema = z.object({
  skipped: z.boolean().default(false),
  citySlug: z.string().trim().max(80).nullable().optional(),
  locale: z.enum(LOCALES).nullable().optional(),
  categories: z.array(z.enum(EVENT_CATEGORIES)).max(EVENT_CATEGORIES.length).default([]),
  accessibility: z.array(z.enum(ACCESSIBILITY_NEEDS)).max(ACCESSIBILITY_NEEDS.length).default([]),
  role: z.enum(ONBOARDING_ROLES).nullable().optional(),
});
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** Every alert is opt-in except changes to events the member RSVPed to, which they can turn off. */
export const notificationPrefsSchema = z.object({
  quietStart: hhmm.nullable(),
  quietEnd: hhmm.nullable(),
  digest: z.enum(['off', 'daily', 'weekly', 'weekend']),
  reminders: z.boolean().default(false),
  eventChanges: z.boolean().default(true),
});
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;
export const FOLLOW_TOPIC_KINDS = ['city', 'category'] as const;

export const eventInputSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(280).default(''),
  description: z.string().trim().max(8000).default(''),
  category: z.enum(EVENT_CATEGORIES),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  timezone: z.string().min(1).max(64),
  venueName: z.string().trim().max(140).nullable().optional(),
  /** Omit both city and country for an online-only occurrence (no placeholder, no false host city). */
  city: z.string().trim().min(1).max(80).nullable().optional(),
  country: z.string().trim().length(2).nullable().optional(),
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
  ticketUrl: publicUrl(500).nullable().optional(),
  sourceUrl: publicUrl(500).nullable().optional(),
  orgId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().url().max(500).nullable().optional(),
  outdoor: z.boolean().default(false),
  imageAlt: z.string().max(240).nullable().optional(),
}).superRefine((d, ctx) => {
  if (!d.city !== !d.country) ctx.addIssue({ code: 'custom', path: [d.city ? 'country' : 'city'], message: 'city_country_pair' });
  if (!d.city && (d.outdoor || d.venueName || d.lat != null || d.lng != null || d.addressPrivate)) ctx.addIssue({ code: 'custom', path: ['city'], message: 'place_needs_city' });
});
export type EventInput = z.infer<typeof eventInputSchema>;

export const orgInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(ORG_KINDS),
  description: z.string().trim().max(2000).default(''),
  website: publicUrl(300).nullable().optional(),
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

/** Localized search names used by the Portuguese launch cities. Keep other place names intact. */
export function discoveryCity(value: string): string {
  const city = value.trim();
  if (/^lisbon$/i.test(city)) return 'Lisboa';
  if (/^oporto$/i.test(city)) return 'Porto';
  return city;
}

export const conciergeInputSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  runId: z.string().uuid().optional(),
  locale: z.enum(LOCALES).optional(),
  city: z.string().max(80).optional(),
  /** Viewer's IANA zone, used only to resolve "my time" for this request; never stored or logged. */
  tz: z.string().max(64).optional(),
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

/* ------------------------------------------------------------------ */
/* Pride City Graph, provenance and corrections (OP-EVO-2026-12-05-01) */
/* ------------------------------------------------------------------ */
export const CITY_LAUNCH_STATUSES = ['development', 'pilot', 'live'] as const;
export const TRUST_STATUSES = ['source_verified', 'org_claimed', 'community_reported', 'unverified'] as const;
export type TrustStatus = (typeof TRUST_STATUSES)[number];
export const FRESHNESS = ['fresh', 'aging', 'stale', 'unknown'] as const;
export type Freshness = (typeof FRESHNESS)[number];
export const PLACE_KINDS = ['venue', 'bar', 'cafe', 'restaurant', 'club', 'cultural', 'bookshop', 'shop', 'community_center', 'health', 'park', 'other'] as const;
export const GRAPH_ENTITY_KINDS = ['city', 'neighborhood', 'place', 'event', 'organization', 'resource', 'news'] as const;
export const GRAPH_RELS = ['located_in', 'hosted_by', 'organized_by', 'part_of', 'curated_by', 'relevant_to', 'supports', 'partner_of', 'public_nearby'] as const;
export const CAPABILITY_STATUSES = ['available', 'partial', 'unavailable', 'not_configured', 'degraded'] as const;
export type CapabilityStatus = (typeof CAPABILITY_STATUSES)[number];

export type Provenance = {
  sourceProvider: string; sourceId: string | null; canonicalUrl: string | null; attribution: string | null; license: string | null;
  trustStatus: TrustStatus; verifiedAt: string | null; lastCheckedAt: string | null; nextReviewAt: string | null; freshness: Freshness;
};
export type CityQuality = {
  score: number; completeness: number; freshness: number; sourceConfidence: number;
  listings: number; minimumListings: number; meetsMinimumDensity: boolean; basis: 'data_completeness_freshness_source_confidence';
};

/** Accessibility attribute with its evidence; only evidence-backed attributes are stored. */
export const accessibilityAttrSchema = z.object({ value: z.boolean(), evidence: z.string().trim().min(3).max(300), checkedAt: z.string().max(40).optional() });

export const correctionInputSchema = z.object({
  entityKind: z.enum(['city', 'place', 'event', 'organization', 'resource']),
  entityId: z.string().uuid(),
  kind: z.enum(['correction', 'duplicate', 'stale']),
  body: z.string().trim().min(5).max(2000),
  duplicateOf: z.string().uuid().nullable().optional(),
});
export const correctionResolveSchema = z.object({
  status: z.enum(['accepted', 'rejected', 'duplicate']),
  resolution: z.string().trim().min(3).max(1000),
});

export const placeInputSchema = z.object({
  name: z.string().trim().min(2).max(140),
  kind: z.enum(PLACE_KINDS),
  description: z.string().trim().max(2000).default(''),
  citySlug: z.string().trim().min(2).max(80),
  neighborhoodSlug: z.string().trim().max(80).nullable().optional(),
  orgId: z.string().uuid().nullable().optional(),
  address: z.string().trim().max(240).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  website: publicUrl(300).nullable().optional(),
  languages: z.array(z.string().max(20)).max(8).default([]),
  accessibility: z.record(z.string().max(40), accessibilityAttrSchema).default({}),
  queerOwned: z.boolean().default(false),
  ownerConsentAt: z.string().datetime({ offset: true }).nullable().optional(),
  sourceProvider: z.string().trim().max(60).default('openpride'),
  sourceId: z.string().trim().max(120).nullable().optional(),
  canonicalUrl: z.string().url().max(500).nullable().optional(),
  sourceAttribution: z.string().trim().max(240).nullable().optional(),
  dataLicense: z.string().trim().max(120).nullable().optional(),
});
export const placeVerifySchema = z.object({
  trustStatus: z.enum(['source_verified', 'org_claimed', 'community_reported']),
  evidence: z.string().trim().min(10).max(1000),
  nextReviewDays: z.number().int().min(7).max(730).default(180),
});
export const graphEdgeInputSchema = z.object({
  fromKind: z.enum(GRAPH_ENTITY_KINDS), fromId: z.string().uuid(), rel: z.enum(GRAPH_RELS),
  toKind: z.enum(GRAPH_ENTITY_KINDS), toId: z.string().uuid(),
});
export const cityLaunchSchema = z.object({ launchStatus: z.enum(CITY_LAUNCH_STATUSES), evidence: z.string().trim().min(10).max(1000) });

/* City Launch Studio — source registry and accountable stewards (OP-EVO-2026-12-06-01 §2.1) */
export const GRAPH_SOURCE_KINDS = ['official_api', 'partner_feed', 'rss', 'ics', 'csv', 'manual', 'osm', 'municipal_dataset'] as const;
export const SOURCE_REFRESH_POLICIES = ['manual', 'daily', 'weekly', 'monthly'] as const;
const httpUrl = z.string().trim().url().max(500).refine((u) => /^https?:\/\//i.test(u), 'http(s) only');
const graphSourceFields = {
  citySlug: z.string().trim().max(80).nullable(),
  name: z.string().trim().min(2).max(120),
  kind: z.enum(GRAPH_SOURCE_KINDS),
  owner: z.string().trim().min(2).max(160),
  canonicalUrl: httpUrl,
  geography: z.string().trim().max(120),
  language: z.string().trim().max(20),
  allowedFields: z.array(z.string().trim().min(1).max(40)).max(40),
  license: z.string().trim().max(120),
  licenseUrl: httpUrl.nullable(),
  refreshPolicy: z.enum(SOURCE_REFRESH_POLICIES),
  retentionDays: z.number().int().min(1).max(3650),
  attribution: z.string().trim().max(300),
};
export const graphSourceInputSchema = z.object({
  ...graphSourceFields,
  citySlug: graphSourceFields.citySlug.optional(),
  geography: graphSourceFields.geography.default(''),
  language: graphSourceFields.language.default(''),
  allowedFields: graphSourceFields.allowedFields.default([]),
  license: graphSourceFields.license.default(''),
  licenseUrl: graphSourceFields.licenseUrl.optional(),
  refreshPolicy: graphSourceFields.refreshPolicy.default('manual'),
  retentionDays: graphSourceFields.retentionDays.default(365),
  attribution: graphSourceFields.attribution.default(''),
});
// No defaults here: an omitted field must stay untouched (defaults would silently wipe licence/fields).
export const graphSourcePatchSchema = z.object(graphSourceFields).partial().extend({
  enabled: z.boolean().optional(),
  disabledReason: z.string().trim().max(300).optional(),
});
export const STEWARD_ROLES = ['partner', 'moderator'] as const;
export const stewardInputSchema = z.object({
  email: z.string().trim().email().max(200),
  role: z.enum(STEWARD_ROLES),
  orgSlug: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().min(10).max(500),
});

/* ------------------------------------------------------------------ */
/* Pride Passport — private by default                                 */
/* ------------------------------------------------------------------ */
export const PASSPORT_KINDS = ['saved', 'experience', 'note', 'checkin_self', 'milestone'] as const;
export const PASSPORT_REF_KINDS = ['event', 'place', 'organization', 'resource', 'group', 'plan', 'news'] as const;
export const passportEntryInputSchema = z.object({
  kind: z.enum(PASSPORT_KINDS),
  refKind: z.enum(PASSPORT_REF_KINDS).nullable().optional(),
  refId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(140),
  body: z.string().trim().max(4000).default(''),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
}).refine((v) => !v.refKind === !v.refId, { message: 'refKind and refId go together', path: ['refId'] });
export const passportEntryPatchSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  body: z.string().trim().max(4000).optional(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
export const passportSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  paused: z.boolean().optional(),
  retentionDays: z.number().int().min(30).max(3650).nullable().optional(),
});

/* ------------------------------------------------------------------ */
/* Shared group plans                                                  */
/* ------------------------------------------------------------------ */
export const planItemInputSchema = z.object({
  kind: z.enum(['event', 'place', 'note']),
  refId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(1000).default(''),
  startsAt: z.string().datetime({ offset: true }).nullable().optional(),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  position: z.number().int().min(0).max(1000).optional(),
}).refine((v) => v.kind === 'note' || !!v.refId, { message: 'refId required', path: ['refId'] })
  .refine((v) => !v.startsAt || !v.endsAt || new Date(v.endsAt) > new Date(v.startsAt), { message: 'ends_before_start', path: ['endsAt'] });
export const planItemPatchSchema = z.object({
  note: z.string().trim().max(1000).optional(),
  startsAt: z.string().datetime({ offset: true }).nullable().optional(),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  position: z.number().int().min(0).max(1000).optional(),
});
export const planVoteSchema = z.object({ value: z.union([z.literal(1), z.literal(-1), z.literal(0)]) });
export const planInviteInputSchema = z.object({
  expiresInHours: z.number().int().min(1).max(720).default(72),
  maxUses: z.number().int().min(1).max(50).default(10),
});
export const planMemberPrefsSchema = z.object({ showProfile: z.boolean().optional(), showAttendance: z.boolean().optional() });
export const planAlertsSchema = z.object({ enabled: z.boolean() });
export const planReplaceSchema = z.object({ eventId: z.string().uuid(), fromEventId: z.string().uuid() });
/* Change recovery (OP-EVO-2026-12-08-01 §2.3): organizer-chosen inputs for a deterministic revised plan. */
export const planRecoveryInputSchema = z.object({
  bufferMin: z.number().int().min(0).max(120).optional(),
  replacements: z.array(z.object({ itemId: z.string().uuid(), eventId: z.string().uuid() }).strict()).max(10).default([]),
  removeItemIds: z.array(z.string().uuid()).max(20).default([]),
}).strict();
/** Organizer-chosen priorities for a Concierge recovery suggestion; the suggestion only pre-fills the deterministic preview. */
export const RECOVERY_PRIORITIES = ['keep_time', 'same_type', 'fewest_changes'] as const;
export const planRecoverySuggestSchema = z.object({
  priority: z.enum(RECOVERY_PRIORITIES).default('keep_time'),
  bufferMin: z.number().int().min(0).max(120).optional(),
}).strict();
export const planRecoveryConfirmSchema = z.object({
  digest: z.string().regex(/^[0-9a-f]{64}$/), expectedRevision: z.number().int().min(1), idempotencyKey: z.string().trim().min(8).max(80),
}).strict();
export const planChangesSeenSchema = z.object({ itemIds: z.array(z.string().uuid()).min(1).max(100) }).strict();
export const PLAN_CONTINUITY_STATES = ['ok', 'changed', 'cancelled', 'stale', 'past', 'unavailable'] as const;

/* Decision rounds (OP-EVO-2026-12-07-02 §3): private group choice on an existing plan. */
export const DECISION_CHOICES = ['yes', 'maybe', 'no'] as const;
export type DecisionChoice = (typeof DECISION_CHOICES)[number];
/** Counts, fit and requirement labels are shown to a viewer only once at least this many people other than that viewer responded (small-group privacy). */
export const DECISION_AGGREGATE_MIN = 3;
export const DECISION_MAX_DAYS = 14;
export const DECISION_MIN_OPTIONS = 2;
export const DECISION_MAX_OPTIONS = 8;
export const DECISION_CONSTRAINT_TYPES = ['time', 'budget', 'access'] as const;
export type DecisionConstraintType = (typeof DECISION_CONSTRAINT_TYPES)[number];
export const decisionOpenSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(DECISION_MIN_OPTIONS).max(DECISION_MAX_OPTIONS),
  deadline: z.string().datetime({ offset: true }),
  minResponses: z.number().int().min(2).max(50).default(2),
}).strict();
/** Practical requirements only: no reasons and no free text (unknown keys are rejected). */
export const decisionConstraintsSchema = z.object({
  earliestStart: hhmm.nullable().optional(), latestEnd: hhmm.nullable().optional(),
  maxBudget: z.number().min(0).max(100000).nullable().optional(), needsStepFree: z.boolean().optional(),
}).strict();
export const decisionAnswerSchema = z.object({
  answers: z.array(z.object({ optionId: z.string().uuid(), choice: z.enum(DECISION_CHOICES) }).strict()).min(1).max(DECISION_MAX_OPTIONS),
  constraints: decisionConstraintsSchema.nullable().optional(),
}).strict();
export const decisionConfirmSchema = z.object({
  optionId: z.string().uuid(), expectedRevision: z.number().int().min(1), idempotencyKey: z.string().trim().min(8).max(80),
}).strict();

/* ------------------------------------------------------------------ */
/* Concierge workflows                                                 */
/* ------------------------------------------------------------------ */
export const WORKFLOW_NAMES = ['plan_weekend', 'plan_with_friends', 'explore_city', 'organize_event', 'find_resource', 'creator_campaign', 'save_link', 'decide_plan', 'series_date'] as const;
export type WorkflowName = (typeof WORKFLOW_NAMES)[number];
export const WORKFLOW_STATES = ['planning', 'awaiting_confirmation', 'executing', 'verifying', 'completed', 'failed', 'cancelled'] as const;
export type WorkflowState = (typeof WORKFLOW_STATES)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Relative day words the Concierge understands for save_link (resolved in code, never by a model). */
export const SAVE_LINK_WHEN = ['today', 'tomorrow', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type SaveLinkWhen = (typeof SAVE_LINK_WHEN)[number];
const word = (alts: string) => new RegExp(`(?<![\\p{L}])(?:${alts})(?![\\p{L}])`, 'iu');
const DAY_WORDS: [SaveLinkWhen, RegExp][] = [
  ['today', word('today|tonight|hoje|hoy|esta noite|esta noche')], ['tomorrow', word('tomorrow|amanhã|amanha|mañana|manana')],
  ['mon', word('monday|segunda|segunda-feira|lunes')], ['tue', word('tuesday|terça|terca|martes')], ['wed', word('wednesday|quarta|miércoles|miercoles')],
  ['thu', word('thursday|quinta|jueves')], ['fri', word('friday|sexta|viernes')], ['sat', word('saturday|sábado|sabado')], ['sun', word('sunday|domingo')],
];
/** Deterministic save-link intent: the first http(s) link in a message plus an optional day word. No model involved. */
export function parseSaveLinkIntent(message: string): { url: string; when?: SaveLinkWhen } | null {
  const m = message.match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return null;
  let end = m[0].length; // trim trailing punctuation without a backtracking regex
  while (end > 0 && ').,;!?'.includes(m[0][end - 1])) end--;
  const url = m[0].slice(0, end);
  const rest = message.replace(m[0], ' ');
  const when = DAY_WORDS.find(([, re]) => re.test(rest))?.[0];
  return when ? { url, when } : { url };
}
/** Next calendar date (YYYY-MM-DD, in the given IANA zone) for a relative day word; today counts for its own weekday. */
export function resolveSaveLinkDate(when: SaveLinkWhen, now = new Date(), timeZone = 'Europe/Lisbon'): string {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const base = new Date(`${ymd}T12:00:00Z`);
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const add = when === 'today' ? 0 : when === 'tomorrow' ? 1 : (days.indexOf(when) - base.getUTCDay() + 7) % 7;
  return new Date(base.getTime() + add * 86400_000).toISOString().slice(0, 10);
}
/** Structured selection for replanning: start-time window (event-local) and events the member set aside. */
const replanFields = { startAfter: hhmm.optional(), startBefore: hhmm.optional(), exclude: z.array(z.string().uuid()).max(30).optional() };
const seriesContext = {
  planId: z.string().uuid(), sourceId: z.string().uuid(),
  timezone: z.string().max(80).refine(tz => {
    if (tz === 'UTC') return true;
    if (!tz.includes('/')) return false;
    try { new Intl.DateTimeFormat('en',{timeZone:tz}); return true; } catch { return false; }
  }),
};
export const seriesSearchSchema = z.object({
  ...seriesContext, from: z.iso.date(), to: z.iso.date(), after: hhmm.optional(),
  maxEUR: z.number().min(0).max(100000).multipleOf(0.01).optional(),
  needs: z.array(z.enum(PRACTICAL_FIELDS)).max(PRACTICAL_FIELDS.length).default([]),
}).strict().refine(i => i.from <= i.to && Date.parse(i.to) - Date.parse(i.from) < 90 * 86400000);
export const workflowInputSchemas = {
  plan_weekend: z.object({
    city: z.string().trim().min(2).max(80).optional(), from: isoDate.optional(), to: isoDate.optional(),
    budgetMax: z.number().min(0).max(10000).nullable().optional(), freeOnly: z.boolean().optional(), accessibleOnly: z.boolean().optional(),
    categories: z.array(z.enum(EVENT_CATEGORIES)).max(6).optional(), title: z.string().trim().max(120).optional(),
    ...replanFields, bufferMin: z.number().int().min(0).max(240).optional(),
  }),
  plan_with_friends: z.object({
    city: z.string().trim().min(2).max(80).optional(), from: isoDate.optional(), to: isoDate.optional(),
    title: z.string().trim().max(120).optional(), freeOnly: z.boolean().optional(), accessibleOnly: z.boolean().optional(), ...replanFields,
    invite: z.object({ expiresInHours: z.number().int().min(1).max(720).default(72), maxUses: z.number().int().min(1).max(50).default(10) }).optional(),
  }),
  explore_city: z.object({ city: z.string().trim().min(2).max(80).optional(), accessibleOnly: z.boolean().optional(), freeOnly: z.boolean().optional(), ...replanFields }),
  organize_event: z.object({
    text: z.string().trim().max(12000).optional(), url: publicUrl(500).optional(), orgId: z.string().uuid().nullable().optional(),
  }).refine((v) => !!(v.text || v.url), { message: 'text or url required' }),
  find_resource: z.object({
    category: z.enum(RESOURCE_CATEGORIES).optional(), q: z.string().trim().max(80).optional(),
    geography: z.string().trim().max(20).optional(), language: z.string().trim().max(10).optional(),
  }),
  creator_campaign: z.object({ brief: z.string().trim().min(5).max(2000), eventId: z.string().uuid().nullable().optional() }),
  /** "Save this for Saturday": a shared link goes through capture contract v1 into a new or existing plan. */
  save_link: z.object({
    url: publicUrl(2048), when: z.enum(SAVE_LINK_WHEN).optional(), date: isoDate.optional(),
    planId: z.string().uuid().optional(), title: z.string().trim().max(120).optional(),
  }),
  /** Summarize a plan's decision round (aggregates only) and, for its organizer, propose confirming one option. */
  series_date: z.object({ ...seriesContext, eventId: z.string().uuid(), snapshot: z.string().regex(/^[0-9a-f]{64}$/) }).strict(),
  decide_plan: z.object({ planId: z.string().uuid(), optionId: z.string().uuid().optional() }),
} as const;
export const workflowStartSchema = z.object({
  input: z.record(z.string(), z.unknown()).default({}),
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
  locale: z.enum(LOCALES).optional(),
});
/** Confirm all proposed write steps, or a subset by their seq numbers. */
export const workflowConfirmSchema = z.object({ steps: z.array(z.number().int().min(0).max(100)).max(20).optional(), digest: z.string().regex(/^[0-9a-f]{64}$/).optional() });
export const workflowReplanSchema = z.object({ input: z.record(z.string(), z.unknown()).default({}), locale: z.string().max(10).optional() });

/* ------------------------------------------------------------------ */
/* Privacy-safe product analytics (OP-EVO-017)                         */
/* Aggregate daily counters only: no user id, IP, user agent or text. */
/* ------------------------------------------------------------------ */
