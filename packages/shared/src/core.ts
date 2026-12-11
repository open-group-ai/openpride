/**
 * Zod-free, catalogue-free shared constants. The web entry chunk imports this module (not the package barrel),
 * so the landing page does not download the zod chunk or the validation schemas. Re-exported from index.ts.
 */
export const LOCALES = ['pt-PT', 'en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];

/* Aggregate daily counters only: no user id, IP, user agent or text. */
export const ANALYTICS_ROUTE_GROUPS = ['landing', 'discover', 'event', 'cities', 'city_hub', 'place', 'community', 'news', 'resources', 'concierge', 'passport', 'plans', 'organize'] as const;
export type AnalyticsRouteGroup = (typeof ANALYTICS_ROUTE_GROUPS)[number];
export const ANALYTICS_ACTION_EVENTS = [
  'search_performed', 'event_saved', 'rsvp_submitted', 'plan_created', 'plan_invite_joined', 'workflow_started', 'workflow_completed',
  'passport_entry_saved', 'calendar_feed_enabled', 'push_enabled', 'signup_completed',
  'onboarding_completed', 'onboarding_skipped', 'topic_followed', 'alerts_unsubscribed', 'capture_created', 'capture_confirmed',
  'practical_source_opened', 'compare_opened', 'shortlist_shown', 'shortlist_saved', 'zero_result_shown', 'zero_result_recovered',
] as const;
/** Every allowlisted event name: `page_view.<route group>` plus the action events. */
export const ANALYTICS_EVENTS = [...ANALYTICS_ROUTE_GROUPS.map((g) => `page_view.${g}` as const), ...ANALYTICS_ACTION_EVENTS] as const;
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];
/** Counted by the API itself (never accepted from clients, so they cannot be double counted or inflated). */
export const ANALYTICS_SERVER_EVENTS = ['signup_completed', 'rsvp_submitted', 'plan_created', 'workflow_completed', 'passport_entry_saved',
  'onboarding_completed', 'onboarding_skipped', 'topic_followed', 'alerts_unsubscribed', 'capture_created', 'capture_confirmed'] as const satisfies readonly AnalyticsEvent[];
export const ANALYTICS_SURFACES = ['web', 'ios', 'api'] as const;
export type AnalyticsSurface = (typeof ANALYTICS_SURFACES)[number];
export const ANALYTICS_MAX_BATCH = 20;
const ANALYTICS_EVENT_SET = new Set<string>(ANALYTICS_EVENTS);
const ANALYTICS_SERVER_SET = new Set<string>(ANALYTICS_SERVER_EVENTS);
/** Keep only allowlisted client events on client surfaces; everything else is silently dropped. */
export function sanitizeAnalyticsBatch(input: unknown): { event: AnalyticsEvent; surface: AnalyticsSurface }[] {
  const items = Array.isArray(input) ? input.slice(0, ANALYTICS_MAX_BATCH) : [];
  const out: { event: AnalyticsEvent; surface: AnalyticsSurface }[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const { event, surface } = it as Record<string, unknown>;
    if (typeof event !== 'string' || !ANALYTICS_EVENT_SET.has(event) || ANALYTICS_SERVER_SET.has(event)) continue;
    if (surface !== 'web' && surface !== 'ios') continue; // 'api' is reserved for server-side counters
    out.push({ event: event as AnalyticsEvent, surface });
  }
  return out;
}
