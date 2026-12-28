/**
 * Lists of fixed values the pages show. Without zod: a page that only needs a list must not download the form checks.
 */
export const EVENT_CATEGORIES = [
  'pride', 'party', 'culture', 'arts', 'sports', 'community', 'workshop',
  'volunteering', 'family', 'wellbeing', 'education', 'activism',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export const ORG_KINDS = ['nonprofit', 'community', 'business', 'venue', 'creator'] as const;
export const RESOURCE_CATEGORIES = ['support', 'rights', 'legal', 'housing', 'education', 'wellbeing', 'youth', 'crisis'] as const;
export const NEWS_TOPICS = ['rights', 'culture', 'sports', 'community', 'health', 'politics', 'world'] as const;
export const VISIBILITY = ['public', 'members', 'private'] as const;
export const PROFILE_FIELDS = ['chosen_name', 'pronouns', 'bio', 'interests', 'languages', 'city'] as const;
/** Self-described role. Purely a preference for what to show first; it never grants permissions. */
export const ONBOARDING_ROLES = ['member', 'organizer', 'organization', 'creator', 'visitor'] as const;
/** Same vocabulary organizers use for event accessibility, so a preference can be matched to listings. */
export const ACCESSIBILITY_NEEDS = ['step_free', 'accessible_toilet', 'sign_language', 'quiet_space', 'seating', 'captions'] as const;
export const PASSPORT_KINDS = ['saved', 'experience', 'note', 'checkin_self', 'milestone'] as const;
export const PLACE_KINDS = ['venue', 'bar', 'cafe', 'restaurant', 'club', 'cultural', 'bookshop', 'shop', 'community_center', 'health', 'park', 'other'] as const;
export const CITY_LAUNCH_STATUSES = ['development', 'pilot', 'live'] as const;
export const GRAPH_SOURCE_KINDS = ['official_api', 'partner_feed', 'rss', 'ics', 'csv', 'manual', 'osm', 'municipal_dataset'] as const;
export const SOURCE_REFRESH_POLICIES = ['manual', 'daily', 'weekly', 'monthly'] as const;
