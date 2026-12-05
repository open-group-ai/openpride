/** Response shapes of the OpenPride API (see apps/api/src/routes/*). */

export type Me = {
  id: string; email: string; display_name: string; chosen_name: string | null; pronouns: string | null; bio: string | null;
  interests: string[]; languages: string[]; city: string | null; avatar_url: string | null; locale: string | null;
  visibility: Record<string, 'public' | 'members' | 'private'>; onboarding: { goals: string[]; done: boolean } | null;
  notification_prefs: { quietStart: string | null; quietEnd: string | null; digest: 'off' | 'daily' | 'weekly' } | null;
  roles: string[]; account_type: string; plan: string; email_verified_at: string | null; created_at: string;
  organizations: { id: string; slug: string; name: string; kind: string; verification: string; role: string }[];
  unreadNotifications: number;
};

export type EventItem = {
  id: string; slug: string; title: string; summary: string; category: string; starts_at: string; ends_at: string | null; timezone: string;
  venue_name: string | null; city: string; country: string; lat: number | null; lng: number | null; status: string; visibility: string;
  accessibility: string[]; age_suitability: string; is_free: boolean; cost_min: number | string | null; cost_max: number | string | null; currency: string;
  alcohol_free: boolean; family_friendly: boolean; languages: string[]; capacity: number | null; ticket_url: string | null; source_url: string | null;
  source_kind: string; image_url: string | null; image_alt: string | null; last_verified_at: string | null; is_demo: boolean;
  cancel_reason: string | null; rescheduled_from: string | null; org_name: string | null; org_slug: string | null; org_verification: string | null;
  going_count: number; rsvp?: string; saved?: boolean;
};

export type EventDetail = EventItem & { description: string; org_id: string | null; address_private: string | null; has_private_address: boolean };

export type VolunteerRole = { id: string; title: string; description: string; shift_start: string | null; shift_end: string | null; slots: number; filled: number; mine?: boolean };

export type Org = {
  id: string; slug: string; name: string; kind: string; description: string; website: string | null; city: string | null; country: string | null;
  logo_url: string | null; queer_owned: boolean; verification: string; is_demo: boolean; followers?: number; contact_public?: string | null; created_at?: string;
};

export type Group = { id: string; slug: string; name: string; description: string; visibility: 'public' | 'private' | 'invite'; city: string | null; topic: string | null; members: number | null; is_demo?: boolean; role?: string };

export type Post = {
  id: string; kind: 'post' | 'announcement' | 'poll'; body: string; poll_options: string[] | null; image_url: string | null; alt_text: string | null;
  created_at: string; group_id: string | null; event_id: string | null; is_demo: boolean; author_id: string; author_name: string; author_type: string;
  reactions: number; reacted: boolean; comments: number; poll_counts: { i: number; n: number }[] | null; my_vote: number | null;
  group?: { id: string; slug: string; name: string } | null;
};

export type Comment = { id: string; body: string; created_at: string; author_id: string; author_name: string; author_type: string };

export type NewsItem = {
  id: string; url: string; title: string; published_at: string; language: string; region: string | null; topics: string[]; kind: string;
  excerpt: string | null; summary: string | null; summary_translations: Record<string, string> | null; status: string; updated_at: string;
  source_name: string; source_homepage: string; corrections?: number; source_owner?: string; access_method?: string;
};

export type Resource = {
  id: string; slug: string; name: string; provider: string; category: string; description: string; url: string; geography: string;
  languages: string[]; eligibility: string; contact: string | null; source_url: string | null; last_verified_at: string | null; is_demo: boolean;
};

export type Notification = { id: string; kind: string; payload: Record<string, any>; read_at: string | null; created_at: string };

export type ProposedAction =
  | { type: 'save_event'; eventId: string; label: string }
  | { type: 'rsvp_event'; eventId: string; label: string }
  | { type: 'create_plan'; title: string; notes: string; eventIds: string[]; startsOn: string | null; label: string }
  | { type: 'create_event_draft'; draft: Record<string, unknown>; uncertain: string[]; label: string };

export type ConciergeResult = {
  runId: string | null; reply: string; ai: boolean; signedIn: boolean; intent: Record<string, unknown>;
  events: EventItem[]; resources: Resource[]; news: NewsItem[]; proposedActions: ProposedAction[]; missing: string[]; steps: { label: string; ok: boolean }[];
};

export type Receipt = { executedAt: string; results: { action: string; ok: boolean; detail: Record<string, any> }[] };

export type Plan = {
  id: string; title: string; notes: string; starts_on: string | null; event_ids: string[]; created_at: string; owner: boolean; by_assistant: boolean;
  events: EventItem[]; members: { plan_id: string; status: string; display_name: string }[];
};

export type Integration = { app: string; status: string; capabilities: unknown; detail: Record<string, unknown> | null; checked_at: string | null };
