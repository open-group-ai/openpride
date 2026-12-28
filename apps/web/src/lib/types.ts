/** Response shapes of the OpenPride API (see apps/api/src/routes/*). */

export type Me = {
  id: string; email: string; display_name: string; chosen_name: string | null; pronouns: string | null; bio: string | null;
  interests: string[]; languages: string[]; city: string | null; avatar_url: string | null; locale: string | null;
  visibility: Record<string, 'public' | 'members' | 'private'>; onboarding: { goals?: string[]; done: boolean; skipped?: boolean; role?: string | null; accessibility?: string[] } | null;
  notification_prefs: { quietStart: string | null; quietEnd: string | null; digest: 'off' | 'daily' | 'weekly' | 'weekend'; reminders?: boolean; eventChanges?: boolean } | null;
  roles: string[]; account_type: string; plan: string; email_verified_at: string | null; created_at: string;
  organizations: { id: string; slug: string; name: string; kind: string; verification: string; role: string }[];
  unreadNotifications: number;
};

export type AttendOption = {
  mode: 'in_person' | 'online'; registration: 'required' | 'optional' | 'walk_in' | 'unknown'; action_url: string | null;
  cutoff_at: string | null; cutoff_tz: string | null; status: 'scheduled' | 'cancelled' | 'full' | 'closed';
  price_status: 'free' | 'paid' | 'unknown'; cost_min: number | null; currency: string | null; language: string | null; accessibility: string[]; access_note: string | null;
};

export type EventItem = {
  /** Ways to attend (§3): derived format and the public option facts. */
  matched_mode?: 'online' | 'in_person';
  format?: 'unknown' | 'in_person' | 'online' | 'hybrid'; attendance_options?: AttendOption[]; remote?: boolean; withdrawn_options?: { mode: 'in_person' | 'online'; withdrawn_at: string }[];
  id: string; slug: string; title: string; summary: string; category: string; starts_at: string; ends_at: string | null; timezone: string;
  venue_name: string | null; city: string | null; country: string | null; lat: number | null; lng: number | null; status: string; visibility: string;
  accessibility: string[]; age_suitability: string; is_free: boolean; price_status?: 'free' | 'paid' | 'unknown'; all_day?: boolean; series_public_id?: string | null; cost_min: number | string | null; cost_max: number | string | null; currency: string;
  alcohol_free: boolean; family_friendly: boolean; languages: string[]; capacity: number | null; ticket_url: string | null; source_url: string | null;
  source_kind: string; image_url: string | null; image_alt: string | null; last_verified_at: string | null; is_demo: boolean;
  cancel_reason: string | null; rescheduled_from: string | null; org_name: string | null; org_slug: string | null; org_verification: string | null;
  going_count: number; rsvp?: string; saved?: boolean;
};

export type EventDetail = EventItem & {
  forecast?: { temperature: number; precipitation: number } | null;
  metro?: { station: string; lines: string[]; url: string; validUntil: string } | null;
  description: string; org_id: string | null; address_private: string | null; has_private_address: boolean;
  volunteer_shift_cap?: number | null; stale_unlisted?: boolean; also_listed_by?: { name: string; url: string | null; last_seen_at: string }[]; practical?: import('@openpride/shared/src/practical.ts').PracticalSummary | null };

export type SeriesDate = { id: string; slug: string; starts_at: string; ends_at: string | null; timezone: string; all_day?: boolean; venue_name: string | null;
  price_status?: 'free' | 'paid' | 'unknown'; is_free: boolean; cost_min: number | string | null; currency: string | null; rescheduled_from: string | null };
export type SeriesSummary = { has_more?: boolean; public_id: string; title: string; upcoming_count: number; next: SeriesDate | null; other_dates: SeriesDate[]; nearest_eligible?: SeriesDate | null };
export type SeriesFollow = { public_id: string; title: string; alerts: 'in_app' | 'none'; muted: boolean; created_at: string;
  next: { slug: string; starts_at: string; timezone: string; all_day: boolean; city: string } | null };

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
  events: (EventItem & Pick<EventDetail, 'practical' | 'forecast' | 'metro'> & { leg?: { straightLineKm: number; directionsUrl: string } | null; gapMinutes?: number | null; directionsAvailable?: boolean })[];
  resources: Resource[]; news: NewsItem[]; proposedActions: ProposedAction[]; missing: string[]; steps: { label: string; ok: boolean }[];
  resolved?: { attend: string | null; start_after: string | null; time_basis: string };
  suggestedWorkflow?: string | null;
  /** Prefill for the suggested workflow (save_link: the detected link and day word). */
  suggestedInput?: { url: string; when?: string } | null;
};

export type Receipt = { executedAt: string; results: { action: string; ok: boolean; detail: Record<string, any> }[] };

export type Plan = {
  id: string; title: string; notes: string; starts_on: string | null; event_ids: string[]; created_at: string; owner: boolean; by_assistant: boolean;
  events: EventItem[]; members: { plan_id: string; status: string; display_name: string }[];
};

export type Integration = { app: string; status: string; capabilities: unknown; detail: Record<string, unknown> | null; checked_at: string | null };

/* ---------------- City Graph ---------------- */
export type TrustStatus = 'source_verified' | 'org_claimed' | 'community_reported' | 'unverified';
export type Freshness = 'fresh' | 'aging' | 'stale' | 'unknown';
export type Provenance = {
  sourceProvider: string; sourceId: string | null; canonicalUrl: string | null; attribution: string | null; license: string | null;
  /** Absent when the endpoint does not report a trust status. */
  trustStatus?: TrustStatus; verifiedAt: string | null; lastCheckedAt: string | null; nextReviewAt: string | null; freshness: Freshness;
};
export type AccessAttr = { value: boolean; evidence: string; checkedAt?: string };

export type CityHubSummary = {
  id: string; slug: string; name: string; country: string; timezone: string; locale: string; currency: string; lat: number | null; lng: number | null;
  launch_status: 'development' | 'pilot' | 'live'; is_demo: boolean; places: number; upcoming_events: number;
};

export type Place = {
  id: string; slug: string; name: string; kind: string; description: string; city_id: string; neighborhood_id: string | null; neighborhood: string | null; neighborhood_slug: string | null;
  org_id: string | null; address: string | null; lat: number | null; lng: number | null; website: string | null; languages: string[]; accessibility: Record<string, AccessAttr>;
  queer_owned: boolean; status: string; is_demo: boolean; updated_at: string; provenance: Provenance;
  city_slug?: string; city_name?: string; timezone?: string; currency?: string; human_verified?: boolean;
};

export type CityQuality = {
  score: number; completeness: number; freshness: number; sourceConfidence: number; listings: number; minimumListings: number; meetsMinimumDensity: boolean; basis: string;
};

export type CityHub = {
  city: { id: string; slug: string; name: string; aliases: string[]; country: string; timezone: string; locale: string; currency: string; lat: number | null; lng: number | null; launch_status: string; is_demo: boolean };
  neighborhoods: { id: string; slug: string; name: string; lat: number | null; lng: number | null }[];
  filters: { accessible: boolean };
  thisWeek: (EventItem & { provenance?: Provenance })[]; free: (EventItem & { provenance?: Provenance })[]; places: Place[];
  organizations: (Org & { provenance: Provenance })[]; resources: (Resource & { provenance: Provenance })[]; news: NewsItem[];
  counts: { events: number; places: number; organizations: number; resources: number };
  freshness: { fresh: number; aging: number; stale: number; unknown: number; lastCheckedAt: string | null; oldestCheckedAt: string | null; policyDays: Record<string, number> };
  quality: CityQuality;
};

export type MapPoint = { kind: 'event' | 'place'; id: string; slug: string; name: string; category: string; starts_at?: string; lat: number; lng: number; is_demo: boolean };

/* ---------------- Passport ---------------- */
export type PassportKind = 'saved' | 'experience' | 'note' | 'checkin_self' | 'milestone';
export type PassportEntry = {
  id: string; kind: PassportKind; ref_kind: string | null; ref_id: string | null; title: string; body: string; occurred_on: string | null;
  attestation: string; shared: boolean; shared_at: string | null; created_at: string; updated_at: string;
};
export type PassportSettings = { enabled: boolean; paused: boolean; retention_days: number | null; updated_at: string | null };

/* ---------------- Collaborative plans ---------------- */
export type PlanItem = {
  id: string; kind: 'event' | 'place' | 'note'; ref_id: string | null; note: string; starts_at: string | null; ends_at: string | null; position: number; created_at: string;
  added_by_me: boolean; title: string | null; slug: string | null; event_starts_at: string | null; event_ends_at: string | null; venue_name: string | null; city: string | null;
  is_free: boolean | null; cost_min: number | string | null; currency: string | null; event_accessibility: string[] | null; ticket_url: string | null; source_url: string | null;
  source_kind: string | null; event_status: string | null; place_address: string | null; place_kind: string | null; place_accessibility: Record<string, AccessAttr> | null;
  score: number; up: number; down: number; my_vote: number | null;
  cancel_reason?: string | null; last_verified_at?: string | null; timezone?: string | null;
  continuity?: PlanContinuity;
};
export type PlanContinuityState = 'ok' | 'changed' | 'cancelled' | 'stale' | 'past' | 'unavailable';
export type PlanContinuity = { state: PlanContinuityState; changes: { field: string; before: unknown; after: unknown }[]; changed_at: string | null; conflicts_with: string[] };
export type PlanAlternative = { id: string; slug: string; title: string; category: string; starts_at: string; ends_at: string | null; venue_name: string | null; city: string | null;
  is_free: boolean | null; cost_min: number | string | null; currency: string | null; source_url: string | null; source_kind: string | null; accessibility: string[] | null; why: string[] };
export type PlanMember = {
  self: boolean; participant: number; display_name: string | null; account_type: string | null; status: string | null;
  show_profile?: boolean; show_attendance?: boolean; is_owner: boolean;
};
export type PlanInvite = { id: string; expires_at: string; revoked_at: string | null; max_uses: number; uses: number; joined?: number; created_at: string; state: 'ok' | 'expired' | 'revoked' | 'exhausted' };
export type PlanDetail = {
  plan: { id: string; title: string; notes?: string; starts_on: string | null; ends_on?: string | null; city_id?: string | null; event_ids?: string[]; created_at?: string; updated_at?: string; by_assistant?: boolean; travel_buffer_min?: number; revision?: number; timezone?: string };
  role: 'owner' | 'member' | 'invited';
  me?: { show_profile: boolean; show_attendance: boolean; status: string } | null;
  items: PlanItem[]; members: PlanMember[]; invites: PlanInvite[]; alerts?: boolean; checked_at?: string;
};

/* ---------------- Group decisions ("Decide together") ---------------- */
export type DecisionChoice = 'yes' | 'maybe' | 'no';
export type DecisionConstraintType = 'time' | 'budget' | 'access';
export type DecisionConstraints = { earliest_start: string | null; latest_end: string | null; max_budget: number | string | null; needs_step_free: boolean };
export type DecisionOption = {
  id: string; item_id: string | null; kind: 'event' | 'place'; ref_id: string; position: number; title: string | null; slug: string | null; venue_name: string | null; city: string | null;
  starts_at: string | null; ends_at: string | null; timezone: string | null;
  price: { is_free: boolean | null; cost_min: number | string | null; currency: string | null }; step_free: boolean | null;
  available: boolean; unavailable_reason: 'removed' | 'replaced' | 'cancelled' | 'past' | null; changed: boolean; unknown: string[];
  source: { provider: string | null; url: string | null; checked_at: string | null; freshness: Freshness };
  /** null, like counts, affected and unchecked, whenever aggregates are hidden from this viewer. */
  fits_all: boolean | null; counts: { yes: number; maybe: number; no: number } | null; affected: DecisionConstraintType[] | null; unchecked: DecisionConstraintType[] | null;
};
export type DecisionReceipt = {
  round_id: string; plan_id: string; option_id: string; kept_item_id: string | null; kind: string; ref_id: string; title: string | null; starts_at: string | null;
  removed_item_ids: string[]; plan_revision: number; confirmed_at: string; calendar_url: string;
};
export type DecisionView = {
  plan_revision: number;
  round: null | {
    id: string; state: 'open' | 'closed' | 'cancelled' | 'confirmed'; deadline: string; min_responses: number; currency: string; created_at: string;
    closed_at: string | null; confirmed_at: string | null; can_manage: boolean; can_confirm: boolean; chosen_option_id: string | null; receipt: DecisionReceipt | null;
  };
  participation?: { responded: number; eligible: number; threshold: number; aggregates_visible: boolean; suppressed: boolean; enough_responses: boolean };
  options?: DecisionOption[]; recommended_option_id?: string | null;
  me?: { responded: boolean; answers: Record<string, DecisionChoice>; constraints: DecisionConstraints | null } | null;
};

/* ---------------- Concierge workflows ---------------- */
export type WorkflowState = 'planning' | 'awaiting_confirmation' | 'executing' | 'verifying' | 'completed' | 'failed' | 'cancelled';
export type WorkflowStep = {
  seq: number; phase: 'plan' | 'execute'; tool: string; state: string; requires_confirmation: boolean; input: any; output: any; attempts: number; error: string | null;
  started_at: string | null; finished_at: string | null;
};
export type WorkflowProposal = { seq: number; tool: string; input: any; label: string; scope: string; provider: string; requiresConfirmation: boolean };
export type WorkflowReceiptAction = {
  at: string | null; seq: number; tool: string; error: string | null; state: string; result: Record<string, any> | null; attempts: number; provider: string;
  verification: { ok: boolean; evidence: Record<string, any> | null } | null;
};
export type WorkflowReceipt = {
  final: string; actions: WorkflowReceiptAction[]; workflow: string; generatedAt: string;
  authorization: { method: string; userId?: string; confirmedAt: string | null } | null;
};
export type WorkflowRun = {
  id: string; workflow: string; state: WorkflowState; status: string; input: Record<string, unknown>;
  output: { reply: string; outcome: string; missing: string[]; findings: Record<string, any>; proposals: WorkflowProposal[] } | null;
  receipt: WorkflowReceipt | null; error: string | null; attempts: number; max_attempts: number; confirmed_at: string | null; cancel_requested_at: string | null;
  created_at: string; updated_at: string; steps?: WorkflowStep[];
  confirm_digest?: string | null; confirm_expires_at?: string | null; replanned_from?: string | null;
};
/* Change recovery (OP-EVO-2026-12-08-01 §2.3). */
export type PlanSourceChange = { item_id: string; event_id: string; title: string | null; status: string | null; from_revision: number; to_revision: number;
  changed_at: string | null; changes: { field: string; before: unknown; after: unknown }[]; source_url: string | null; source_kind: string | null };
export type PlanRecoveryProposal = {
  plan_id: string; base_revision: number; buffer: { from: number; to: number } | null;
  replacements: { item_id: string; from_title: string | null; to_event_id: string; to_title: string; to_starts_at: string; to_venue_name: string | null; source_url: string | null; suggested: boolean }[];
  removals: { item_id: string; title: string | null; state: PlanContinuityState }[];
  order: { item_id: string; title: string | null; starts_at: string | null }[];
  conflicts_before: [string, string][]; conflicts_after: [string, string][];
};
export type PlanRecoveryReceipt = {
  recovery_id: string; plan_revision: number; previous_revision: number; confirmed_at: string; buffer: { from: number; to: number } | null;
  replaced: { item_id: string; from_title: string | null; to_title: string; to_starts_at: string; source_url: string | null }[]; removed_titles: (string | null)[]; conflicts_after: number;
};

/** Whether the organiser can be asked about a missing access detail, and what this member already asked. */
export type AccessQuestions = { canAsk: boolean; asked: import('@openpride/shared/src/practical.ts').PracticalField[] };
export type { PracticalSummary, PracticalFieldSummary, PracticalField, PracticalStatus } from '@openpride/shared/src/practical.ts';
