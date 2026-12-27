import { describeStops } from './stopDetails.ts';
import { bufferMinutes, itinerary } from './outing.ts';
import { seriesSearchSchema, workflowInputSchemas } from '@openpride/shared';
import { seriesChoices } from '../lib/seriesChoices.ts';
import { z } from 'zod';
import { EVENT_CATEGORIES, RESOURCE_CATEGORIES, publicUrl, type CapabilityStatus } from '@openpride/shared';
import { config, isProd } from '../config.ts';
import { one, q, type Q } from '../db.ts';
import { searchEvents, searchResources } from '../lib/discovery.ts';
import { capabilityStatus } from '../lib/integrations.ts';
import { cityQuality, findPublicCity, freshnessOf, listPlaces, provenanceOf } from '../lib/cityGraph.ts';
import { uniqueSlug } from '../lib/security.ts';
import { AiUnavailable } from './gateway.ts';
import { extractEventDraft } from './agents.ts';
import { addPlanItem, createInviteLink, planAccess, refIsPublic } from '../routes/plans.ts';
import { closeExpiredRounds, confirmDecision, decisionView, notifyConfirmed } from '../lib/planDecisions.ts';
import { inviteState } from '../lib/linkTokens.ts';
import { CAPTURE_CONTRACT_VERSION, CAPTURE_TTL_DAYS, CaptureError, emptyDraft, matchCanonical, missingFields, normalizeCaptureUrl, readSource, type Draft } from '../lib/capture.ts';
import { captureFetcher, eventFacts, saveCaptureToPlan } from '../routes/captures.ts';

/**
 * Typed tool registry for Concierge workflows. Every tool declares its input/output schema,
 * permission scope, owning provider, the capability it depends on and whether it needs the
 * member's explicit confirmation. Write tools always require confirmation and run inside the
 * engine's transaction so the write and its step record commit together (idempotent).
 */
export type ToolScope = 'inbox:read' | 'inbox:write' | 'public:read' | 'member:read' | 'plan:write' | 'plan:invite' | 'organizer:draft' | 'openmedia:campaign';
export type Provider = 'openpride' | 'openparty' | 'openmedia' | 'inference';
export type ToolCtx = { userId: string; locale: string; runId: string; client: Q; onAiCall?: () => void };
export type Verification = { ok: boolean; evidence: Record<string, unknown> };

export type ToolDef<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  provider: Provider;
  scope: ToolScope;
  capability: { app: string; capability: string } | null;
  write: boolean;
  requiresConfirmation: boolean;
  timeoutMs: number;
  maxAttempts: number;
  /** Output keys that are returned to the member once but never persisted (e.g. link tokens). */
  secretOutputKeys?: string[];
  input: I;
  output: O;
  run: (ctx: ToolCtx, input: z.infer<I>) => Promise<z.infer<O>>;
  /** Read-back from the authoritative store after a write. Success is claimed only when this passes. */
  verify?: (ctx: ToolCtx, input: z.infer<I>, output: z.infer<O>) => Promise<Verification>;
};
const defineTool = <I extends z.ZodType, O extends z.ZodType>(t: ToolDef<I, O>) => t;

const uuid = z.string().uuid();
const iso = z.string().max(40);
const provenance = z.object({
  sourceProvider: z.string(), sourceId: z.string().nullable(), canonicalUrl: z.string().nullable(), attribution: z.string().nullable(), license: z.string().nullable(),
  trustStatus: z.string(), verifiedAt: z.any(), lastCheckedAt: z.any(), nextReviewAt: z.any(), freshness: z.enum(['fresh', 'aging', 'stale', 'unknown']),
});
const eventOut = z.object({
  id: uuid, slug: z.string(), title: z.string(), starts_at: z.any(), ends_at: z.any(), timezone: z.string(), venue_name: z.string().nullable(), city: z.string(),
  is_free: z.boolean(), price_status: z.enum(['free', 'paid', 'unknown']).optional(), cost_min: z.number().nullable(), currency: z.string(), accessibility: z.array(z.string()), source_kind: z.string(),
  url: z.string(), handoff_url: z.string().nullable(), is_demo: z.boolean(), provenance,
});
const placeOut = z.object({
  id: uuid, slug: z.string(), name: z.string(), kind: z.string(), neighborhood: z.string().nullable(), address: z.string().nullable(),
  accessibility: z.record(z.string(), z.any()), is_demo: z.boolean(), url: z.string(), provenance,
});

/* ---------------------------- read tools ---------------------------- */

const resolveCity = defineTool({
  name: 'city.resolve', description: 'Find a public City Graph hub by name or slug.', provider: 'openpride', scope: 'public:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 3000, maxAttempts: 2,
  input: z.object({ city: z.string().min(2).max(80) }),
  output: z.object({ city: z.object({ id: uuid, slug: z.string(), name: z.string(), country: z.string(), timezone: z.string(), currency: z.string(), launch_status: z.string(), is_demo: z.boolean() }).nullable() }),
  run: async (_ctx, i) => {
    const c = await findPublicCity(i.city);
    return { city: c ? { id: c.id, slug: c.slug, name: c.name, country: c.country, timezone: c.timezone, currency: c.currency, launch_status: c.launch_status, is_demo: c.is_demo } : null };
  },
});

const searchCityEvents = defineTool({
  name: 'city.search_events', description: 'Search published public events in a date window. Give city (a name) or cityId (from city.resolve), or neither to search everywhere.', provider: 'openpride', scope: 'public:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: z.object({
    city: z.string().max(80).optional(), cityId: uuid.optional(), from: iso, to: iso, freeOnly: z.boolean().optional(), accessibleOnly: z.boolean().optional(),
    budgetMax: z.number().nullable().optional(), categories: z.array(z.enum(EVENT_CATEGORIES)).max(6).optional(), limit: z.number().int().min(1).max(30).default(12),
    startAfter: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), startBefore: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    exclude: z.array(z.string().uuid()).max(30).optional(),
  }),
  output: z.object({ events: z.array(eventOut) }),
  run: async (_ctx, i) => {
    const known = i.cityId ? await findPublicCity(i.cityId) : null;
    if (i.cityId && !known) return { events: [] };
    const base = { city: known?.name ?? i.city, from: i.from, to: i.to, free: i.freeOnly, accessible: i.accessibleOnly, maxCost: i.budgetMax ?? undefined, limit: i.limit + (i.exclude?.length ?? 0),
      startAfter: i.startAfter, startBefore: i.startBefore };
    let rows = i.categories?.length ? (await Promise.all(i.categories.map((category) => searchEvents({ ...base, category })))).flat() : await searchEvents(base);
    const seen = new Set<string>(i.exclude ?? []); rows = rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
    const ids = rows.map((r) => r.id);
    const prov = ids.length ? await q(`SELECT id, source_kind, source_id, source_url, source_attribution, data_license, trust_status, verified_at, last_verified_at, next_review_at FROM events WHERE id = ANY($1::uuid[])`, [ids]) : [];
    return {
      events: rows.sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)).slice(0, i.limit).map((e) => ({
        id: e.id, slug: e.slug, title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, timezone: e.timezone, venue_name: e.venue_name, city: e.city,
        is_free: e.is_free, price_status: e.price_status, cost_min: e.cost_min, currency: e.currency, accessibility: e.accessibility ?? [], source_kind: e.source_kind,
        url: `${config.publicUrl}/events/${e.slug}`, handoff_url: e.source_kind !== 'organizer' ? (e.ticket_url ?? e.source_url ?? null) : null, is_demo: e.is_demo,
        provenance: provenanceOf('event', prov.find((p) => p.id === e.id) ?? e),
      })),
    };
  },
});

const planOuting = defineTool({
  name: 'plan_outing', description: 'Draft up to four public stops. Budget covers admission per person in EUR. The buffer is not a travel estimate. Nothing is saved.',
  provider: 'openpride', scope: 'member:read', capability: null, write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: z.object({
    city: z.string().trim().min(1).max(80), from: z.string().datetime({ offset: true }), to: z.string().datetime({ offset: true }),
    budgetMax: z.number().min(0).max(100000).optional(), accessibleOnly: z.boolean().optional(), category: z.enum(EVENT_CATEGORIES).optional(),
  }).refine(i => Date.parse(i.from) < Date.parse(i.to) && Date.parse(i.to) - Date.parse(i.from) <= 31 * 86400000),
  output: z.object({ bufferMinutes: z.number(), stops: z.array(z.object({
    id: uuid, title: z.string(), starts_at: z.any(), ends_at: z.any(), timezone: z.string(), venue_name: z.string().nullable(),
    leg: z.object({ straightLineKm: z.number(), directionsUrl: z.string().url() }).nullable(),
    gapMinutes: z.number().nullable(), metro: z.object({ station: z.string(), lines: z.array(z.string()), url: z.string(), validUntil: z.string() }).nullable(),
    forecast: z.object({ temperature: z.number(), precipitation: z.number() }).nullable(),
    attribution: z.array(z.string()), accessibility: z.array(z.string()), admissionMax: z.number().nullable(), currency: z.string().nullable(), url: z.string(), source: z.string().nullable(),
  })) }),
  run: async (_ctx, i) => {
    const rows = await searchEvents({ city: i.city, from: i.from, to: i.to, accessible: i.accessibleOnly, category: i.category,
      publishedOnly: true, realOnly: true, limit: 30 });
    return { bufferMinutes, stops: (await describeStops(itinerary<any>(rows, i.budgetMax))).map(e => ({
      id: e.id, title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, timezone: e.timezone, venue_name: e.venue_name,
      leg: e.leg, gapMinutes: e.gapMinutes, metro: e.metro, forecast: e.forecast,
      attribution: [...(e.metro ? ['Metropolitano de Lisboa, EPE · GTFS · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/'] : []),
        ...(e.forecast ? ['Open-Meteo https://open-meteo.com/'] : [])],
      accessibility: e.accessibility ?? [], admissionMax: e.is_free ? 0 : e.cost_max ?? null, currency: e.currency,
      url: `${config.publicUrl}/events/${e.slug}`, source: e.source_url ?? null,
    })) };
  },
});

const searchCityPlaces = defineTool({
  name: 'city.search_places', description: 'List active public places in a city hub (no opening hours are inferred).', provider: 'openpride', scope: 'public:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: z.object({ cityId: uuid, accessibleOnly: z.boolean().optional(), limit: z.number().int().min(1).max(30).default(8) }),
  output: z.object({ places: z.array(placeOut) }),
  run: async (_ctx, i) => ({
    places: (await listPlaces({ cityId: i.cityId, accessible: i.accessibleOnly, limit: i.limit })).map((p: any) => ({
      id: p.id, slug: p.slug, name: p.name, kind: p.kind, neighborhood: p.neighborhood ?? null, address: p.address ?? null, accessibility: p.accessibility ?? {},
      is_demo: p.is_demo, url: `${config.publicUrl}/places/${p.slug}`, provenance: p.provenance,
    })),
  }),
});

const cityOverview = defineTool({
  name: 'city.overview', description: 'Counts, freshness and data-quality score for a city hub.', provider: 'openpride', scope: 'public:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 8000, maxAttempts: 2,
  input: z.object({ cityId: uuid }),
  output: z.object({ counts: z.record(z.string(), z.number()), freshness: z.record(z.string(), z.any()), quality: z.record(z.string(), z.any()),
    organizations: z.array(z.object({ id: uuid, slug: z.string(), name: z.string(), kind: z.string(), provenance })) }),
  run: async (_ctx, i) => {
    const city = await one('SELECT id, name, aliases, country FROM cities WHERE id = $1', [i.cityId]);
    const stats = await cityQuality(city);
    const orgs = await q(`SELECT o.id, o.slug, o.name, o.kind, o.website, o.source_provider, o.source_id, o.source_attribution, o.data_license, o.trust_status, o.verified_at, o.last_checked_at, o.next_review_at
      FROM organizations o WHERE (o.city_id = $1 OR lower(o.city) = ANY($2::text[])) AND o.hidden_at IS NULL AND ${isProd ? 'o.is_demo = false' : 'true'} ORDER BY o.name LIMIT 10`,
      [i.cityId, [city.name, ...(city.aliases ?? [])].map((s: string) => s.toLowerCase())]);
    return { counts: stats.counts, freshness: stats.freshness, quality: stats.quality,
      organizations: orgs.map((o) => ({ id: o.id, slug: o.slug, name: o.name, kind: o.kind, provenance: provenanceOf('organization', o) })) };
  },
});

const findResources = defineTool({
  name: 'resources.search', description: 'Source-backed community resources with last verification date.', provider: 'openpride', scope: 'public:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: z.object({ category: z.enum(RESOURCE_CATEGORIES).optional(), q: z.string().max(80).optional(), geography: z.string().max(20).optional(), language: z.string().max(10).optional() }),
  output: z.object({ resources: z.array(z.object({
    id: uuid, slug: z.string(), name: z.string(), provider: z.string(), category: z.string(), description: z.string(), url: z.string(), geography: z.string(),
    languages: z.array(z.string()), eligibility: z.string(), contact: z.string().nullable(), last_verified_at: z.any(), freshness: z.string(), is_demo: z.boolean(), provenance,
  })) }),
  run: async (_ctx, i) => {
    let rows = await searchResources({ category: i.category, q: i.q, geography: i.geography, limit: 20 });
    if (i.language) rows = rows.filter((r) => (r.languages ?? []).some((l: string) => l.toLowerCase().startsWith(i.language!.toLowerCase())));
    const prov = rows.length ? await q(`SELECT id, source_provider, source_id, source_url, source_attribution, data_license, trust_status, verified_at, last_verified_at, next_review_at FROM resources WHERE id = ANY($1::uuid[])`, [rows.map((r) => r.id)]) : [];
    return { resources: rows.slice(0, 10).map((r) => ({
      id: r.id, slug: r.slug, name: r.name, provider: r.provider, category: r.category, description: r.description, url: r.url, geography: r.geography,
      languages: r.languages ?? [], eligibility: r.eligibility ?? '', contact: r.contact ?? null, last_verified_at: r.last_verified_at,
      freshness: freshnessOf('resource', r.last_verified_at), is_demo: r.is_demo, provenance: provenanceOf('resource', prov.find((p) => p.id === r.id) ?? r),
    })) };
  },
});

const findDuplicates = defineTool({
  name: 'events.find_duplicates', description: 'Find existing events that look like the same event (title similarity, same day, same city).', provider: 'openpride', scope: 'public:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 4000, maxAttempts: 2,
  input: z.object({ title: z.string().min(1).max(140), startsAt: z.string().nullable().optional(), city: z.string().max(80).nullable().optional() }),
  output: z.object({ candidates: z.array(z.object({ id: uuid, slug: z.string(), title: z.string(), starts_at: z.any(), city: z.string(), similarity: z.number(), status: z.string() })) }),
  run: async (_ctx, i) => ({
    candidates: await q(`SELECT id, slug, title, starts_at, city, status, round(similarity(title, $1)::numeric, 2)::float AS similarity FROM events
      WHERE similarity(title, $1) > 0.35 AND ($2::timestamptz IS NULL OR abs(extract(epoch FROM starts_at - $2::timestamptz)) < 86400 * 2)
        AND ($3::text IS NULL OR lower(city) = lower($3)) AND visibility <> 'private' AND status <> 'draft'
      ORDER BY similarity DESC LIMIT 5`, [i.title, i.startsAt && !Number.isNaN(Date.parse(i.startsAt)) ? i.startsAt : null, i.city ?? null]),
  }),
});

const draftOut = z.object({
  title: z.string().nullable(), summary: z.string().nullable().optional(), category: z.string().nullable().optional(), starts_at: z.string().nullable().optional(),
  ends_at: z.string().nullable().optional(), timezone: z.string().nullable().optional(), venue_name: z.string().nullable().optional(), city: z.string().nullable().optional(),
  country: z.string().nullable().optional(), is_free: z.boolean().nullable().optional(), cost_min: z.number().nullable().optional(), currency: z.string().nullable().optional(),
  ticket_url: z.string().nullable().optional(), source_url: z.string().nullable().optional(),
});
const extractDraft = defineTool({
  name: 'events.extract_draft', description: 'Extract an event draft from supplied text or a public link. Uses inference when available, a deterministic parser otherwise.', provider: 'inference', scope: 'organizer:draft',
  capability: { app: 'inference', capability: 'extraction' }, write: false, requiresConfirmation: false, timeoutMs: 20000, maxAttempts: 1,
  input: z.object({ text: z.string().max(12000).optional(), url: publicUrl(500).optional() }),
  output: z.object({ draft: draftOut, uncertain: z.array(z.string()), missing: z.array(z.string()), ai: z.boolean() }),
  run: async (ctx, i) => {
    try {
      ctx.onAiCall?.();
      const r = await extractEventDraft({ text: i.text, url: i.url }, ctx.userId);
      return { draft: { ...r.draft, source_url: i.url ?? null }, uncertain: r.uncertain, missing: r.missing as string[], ai: true };
    } catch (e) {
      if (!(e instanceof AiUnavailable)) throw e;
      return { ...extractDraftFallback(i.text ?? '', i.url ?? null), ai: false };
    }
  },
});

/** Deterministic extraction used when inference is unavailable: only unambiguous patterns, everything else is marked uncertain. */
export function extractDraftFallback(text: string, url: string | null) {
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const date = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const time = text.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/);
  const known: [RegExp, string, string, string][] = [[/\b(lisboa|lisbon)\b/i, 'Lisboa', 'PT', 'Europe/Lisbon'], [/\b(porto|oporto)\b/i, 'Porto', 'PT', 'Europe/Lisbon'],
    [/\b(madrid)\b/i, 'Madrid', 'ES', 'Europe/Madrid'], [/\b(barcelona)\b/i, 'Barcelona', 'ES', 'Europe/Madrid']];
  const city = known.find(([re]) => re.test(text));
  const local = date ? `${date[1]}-${date[2]}-${date[3]} ${time ? `${time[1].padStart(2, '0')}:${time[2]}` : '00:00'}:00` : null;
  const draft = {
    title: lines[0]?.slice(0, 140) ?? null, summary: lines.slice(1).join(' ').slice(0, 280) || null, category: null,
    starts_at: local && city ? zonedIso(local, city[3]) : null, ends_at: null, timezone: city?.[3] ?? null, venue_name: null,
    city: city?.[1] ?? null, country: city?.[2] ?? null, is_free: /\b(free|grátis|gratuito|gratis|entrada livre)\b/i.test(text) ? true : null,
    cost_min: null, currency: null, ticket_url: null, source_url: url,
  };
  const required = ['title', 'starts_at', 'city', 'country', 'category'] as const;
  const missing = required.filter((k) => !draft[k]);
  const uncertain = [...new Set([...missing, 'title', ...(time ? [] : ['starts_at'])])];
  return { draft, uncertain, missing: missing as string[] };
}
function zonedIso(local: string, tz: string) {
  const asUtc = new Date(`${local.replace(' ', 'T')}Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(asUtc).map((p) => [p.type, p.value]));
  const seen = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(asUtc.getTime() - (seen - asUtc.getTime())).toISOString();
}

const campaignCapability = defineTool({
  name: 'openmedia.campaign_capability', description: 'Check whether OpenMedia campaign workflows are available to OpenPride for this member.', provider: 'openmedia', scope: 'member:read',
  capability: { app: 'openmedia', capability: 'campaigns' }, write: false, requiresConfirmation: false, timeoutMs: 3000, maxAttempts: 1,
  input: z.object({}),
  output: z.object({ campaigns: z.string(), accountLinking: z.string(), publishing: z.string() }),
  run: async () => ({
    campaigns: await capabilityStatus('openmedia', 'campaigns'), accountLinking: await capabilityStatus('openmedia', 'account_linking'),
    publishing: await capabilityStatus('openmedia', 'publishing'),
  }),
});


/* ---------------------------- capture tools (contract v1) ---------------------------- */

const draftShape = z.object({
  title: z.string().max(200).nullable(), starts_at: z.string().max(40).nullable(), ends_at: z.string().max(40).nullable(), timezone: z.string().max(64).nullable(),
  venue: z.string().max(200).nullable(), address: z.string().max(200).nullable(), city: z.string().max(200).nullable(), is_free: z.boolean().nullable(),
  price: z.string().max(200).nullable(), currency: z.string().max(10).nullable(), availability: z.string().max(200).nullable(), accessibility: z.string().max(200).nullable(),
  cancelled: z.boolean(), notes: z.string().max(1000), attendance: z.enum(['in_person', 'online', 'hybrid']).nullable().optional(),
});
const evidenceShape = z.array(z.object({ field: z.string().max(40), source: z.enum(['jsonld', 'og', 'canonical', 'member']), value: z.string().max(200) })).max(30);

const inspectCapture = defineTool({
  name: 'captures.inspect', description: 'Clean a shared link, look for the same verified OpenPride event and read public event facts from the page. Nothing is stored.', provider: 'openpride', scope: 'member:read', capability: null,
  write: false, requiresConfirmation: false, timeoutMs: 12000, maxAttempts: 1,
  input: z.object({ url: z.string().max(2048) }),
  output: z.object({
    ok: z.boolean(), error: z.string().nullable(), url: z.string().nullable(), host: z.string().nullable(), removed: z.array(z.string()),
    match: z.object({ eventId: uuid, how: z.string() }).nullable(), event: z.any(), draft: draftShape.nullable(), evidence: evidenceShape, missing: z.array(z.string()),
    existing: z.object({ id: uuid, state: z.string(), receipt: z.any() }).nullable(),
  }),
  run: async (ctx, i) => {
    let n;
    try { n = normalizeCaptureUrl(i.url); } catch (e) {
      if (e instanceof CaptureError) return { ok: false, error: e.message, url: null, host: null, removed: [], match: null, event: null, draft: null, evidence: [], missing: [], existing: null };
      throw e;
    }
    const prior = await one(`SELECT id, state, receipt FROM captures WHERE owner_id = $1 AND url = $2 AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [ctx.userId, n.url], ctx.client);
    const m = await matchCanonical(n);
    const base = { ok: true, error: null, url: n.url, host: n.host, removed: n.removed, existing: prior ? { id: prior.id, state: prior.state, receipt: prior.receipt ?? null } : null };
    if (m) return { ...base, match: { eventId: m.id, how: m.how }, event: await eventFacts(m.id), draft: null, evidence: [{ field: 'event', source: 'canonical' as const, value: m.how }], missing: [] };
    const src = config.features.captureFetch ? await readSource(n.url, captureFetcher()).catch(e => {
      if (e instanceof CaptureError) throw new ToolError(e.message, false);
      throw e;
    }) : null;
    const draft: Draft = src?.draft ?? emptyDraft();
    return { ...base, match: null, event: null, draft, evidence: src?.evidence ?? [], missing: missingFields(draft) };
  },
});

const searchSeriesDates = defineTool({
  name: 'plans.series_search', description: 'Find up to three other dates that fit your own plan in the series timezone. Use explicit dates and consented criteria only.',
  provider: 'openpride', scope: 'member:read', capability: null, write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: seriesSearchSchema,
  output: z.object({ narrow:z.boolean(), choices:z.array(z.object({
    selection:workflowInputSchemas.series_date, startsAt:z.string(), endsAt:z.string().nullable(), slug:z.string(),
    revision:z.number(), planRevision:z.number(), source:z.string(), verifiedAt:z.string().nullable(),
    buffer:z.number(), reason:z.literal('fits_plan'), prices:z.array(z.object({
      mode:z.string().nullable(),status:z.string(),currency:z.string().nullable(),min:z.number().nullable(),max:z.number().nullable(),
    })),
  })) }),
  run: async (ctx,i) => {
    const result = await seriesChoices(ctx.client,ctx.userId,i);
    if (!result) throw new ToolError('unavailable', false);
    return result;
  },
});

const checkSeriesDate = defineTool({
  name: 'plans.series_check', description: 'Recheck one selection from POST /api/v1/concierge/series-dates against your plan.',
  provider: 'openpride', scope: 'member:read', capability: null, write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: workflowInputSchemas.series_date,
  output: z.object({ startsAt:z.string(), revision:z.number(), planRevision:z.number() }).nullable(),
  run: async (ctx, i) => (await seriesChoices(ctx.client, ctx.userId, i))?.choices[0] ?? null,
});

const saveSeriesDate = defineTool({
  name: 'plans.series_save', description: 'Save this exact date to your own plan. No reservation or RSVP.',
  provider: 'openpride', scope: 'plan:write', capability: null, write: true, requiresConfirmation: true, timeoutMs: 8000, maxAttempts: 1,
  input: workflowInputSchemas.series_date,
  output: z.object({ planId:uuid, itemId:uuid, eventId:uuid, url:z.string(), status:z.literal('saved') }),
  run: async (ctx, i) => {
    const selected = (await seriesChoices(ctx.client, ctx.userId, i, true))?.choices[0];
    if (!selected) throw new ToolError('proposal_stale', false);
    const itemId = await addPlanItem(i.planId, ctx.userId, { kind:'event', refId:i.eventId }, ctx.client);
    // Serialize cancellation against the final commit. Rejecting here also rolls back the item.
    const active = await one(`SELECT 1 FROM agent_runs WHERE id=$1 AND user_id=$2 AND state='executing'
      AND cancel_requested_at IS NULL AND confirm_expires_at>clock_timestamp() FOR UPDATE`, [ctx.runId,ctx.userId], ctx.client);
    if (!active) throw new ToolError('confirmation_inactive', false);
    return { planId:i.planId, itemId, eventId:i.eventId, status:'saved' as const, url:`${config.publicUrl}/me/plans/${i.planId}#item-${itemId}` };
  },
  verify: async (ctx, i, o) => {
    const item = await one(`SELECT 1 FROM plan_items i JOIN plans p ON p.id=i.plan_id
      WHERE p.owner_id=$1 AND p.id=$2 AND i.id=$3 AND i.kind='event' AND i.ref_id=$4`, [ctx.userId,i.planId,o.itemId,i.eventId],ctx.client);
    return { ok:!!item, evidence:{ itemId:o.itemId, saved:!!item } };
  },
});

/** Decision round summary for a participant. Aggregates only: the privacy threshold applies, and the viewer's own answers
 *  and requirements are left out so they are never persisted in workflow step records. */
const decisionSummary = defineTool({
  name: 'plans.decision_summary', description: 'Summarize a plan decision round: response count, availability, unknown venue facts, source and freshness. Counts, requirement fit and affected requirement types only when 3 people other than the viewer responded and nobody left the round. Never who answered what.',
  provider: 'openpride', scope: 'member:read', capability: null, write: false, requiresConfirmation: false, timeoutMs: 5000, maxAttempts: 2,
  input: z.object({ planId: uuid }),
  output: z.object({ found: z.boolean(), planTitle: z.string().nullable(), view: z.any() }),
  run: async (ctx, i) => {
    const acc = await planAccess(i.planId, ctx.userId, ctx.client);
    if (!acc || acc.role === 'invited') return { found: false, planTitle: null, view: null };
    await closeExpiredRounds(acc.plan.id).catch(() => {}); // the worker sweep retries; a summary must still work
    const v: any = await decisionView(acc.plan, ctx.userId, undefined, ctx.client);
    return { found: true, planTitle: acc.plan.title, view: { ...v, me: v.me ? { responded: v.me.responded } : null } };
  },
});

/* ---------------------------- write tools ---------------------------- */

const planItemIn = z.object({ kind: z.enum(['event', 'place', 'note']), refId: uuid.nullable().optional(), note: z.string().max(1000).default(''),
  startsAt: z.string().datetime({ offset: true }).nullable().optional(), endsAt: z.string().datetime({ offset: true }).nullable().optional() });

const createPrivatePlan = defineTool({
  name: 'plans.create_private', description: 'Save an itinerary as a private plan visible only to the member (and people they later invite).', provider: 'openpride', scope: 'plan:write', capability: null,
  write: true, requiresConfirmation: true, timeoutMs: 8000, maxAttempts: 3,
  input: z.object({ title: z.string().min(1).max(120), startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    cityId: uuid.nullable(), notes: z.string().max(2000).default(''), items: z.array(planItemIn).max(40) }),
  output: z.object({ planId: uuid, items: z.number().int(), skipped: z.number().int(), calendarUrl: z.string(), url: z.string() }),
  run: async (ctx, i) => {
    const c = ctx.client;
    const plan = await one<{ id: string }>(`INSERT INTO plans(owner_id, title, notes, starts_on, ends_on, city_id, created_by_agent_run) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [ctx.userId, i.title, i.notes, i.startsOn, i.endsOn, i.cityId, ctx.runId], c);
    let added = 0; let skipped = 0;
    for (const it of i.items) {
      // Never trust ids from a plan blindly: only public, existing items enter the plan.
      if (!(await refIsPublic(it.kind, it.refId, c))) { skipped++; continue; }
      await addPlanItem(plan!.id, ctx.userId, it, c); added++;
    }
    return { planId: plan!.id, items: added, skipped, calendarUrl: `${config.publicUrl}/api/v1/plans/${plan!.id}/calendar.ics`, url: `${config.publicUrl}/me/plans/${plan!.id}` };
  },
  verify: async (ctx, _i, o) => {
    const r = await one(`SELECT p.id, p.owner_id = $2 AS owned, (SELECT count(*)::int FROM plan_items WHERE plan_id = p.id) AS items,
        (SELECT count(*)::int FROM plan_members WHERE plan_id = p.id) AS members FROM plans p WHERE p.id = $1`, [o.planId, ctx.userId]);
    return { ok: !!r && r.owned && r.items === o.items && r.members === 0, evidence: { planId: o.planId, owned: !!r?.owned, itemsStored: r?.items ?? 0, sharedWith: r?.members ?? 0 } };
  },
});

const createInvite = defineTool({
  name: 'plans.create_invite_link', description: 'Create an expiring, revocable invite link for a plan the member owns. Nobody is contacted automatically.', provider: 'openpride', scope: 'plan:invite', capability: null,
  write: true, requiresConfirmation: true, timeoutMs: 5000, maxAttempts: 3, secretOutputKeys: ['url', 'token'],
  input: z.object({ planId: uuid, expiresInHours: z.number().int().min(1).max(720).default(72), maxUses: z.number().int().min(1).max(50).default(10) }),
  output: z.object({ inviteId: uuid, expiresAt: z.string(), maxUses: z.number().int(), url: z.string().optional(), token: z.string().optional() }),
  run: async (ctx, i) => {
    const owns = await one('SELECT 1 FROM plans WHERE id = $1 AND owner_id = $2', [i.planId, ctx.userId], ctx.client);
    if (!owns) throw new ToolError('plan_not_owned', false);
    const r = await createInviteLink(i.planId, ctx.userId, i.expiresInHours, i.maxUses, ctx.client);
    return { inviteId: r.id, expiresAt: r.expiresAt, maxUses: r.maxUses, url: r.url, token: r.token };
  },
  verify: async (_ctx, i, o) => {
    const r = await one('SELECT expires_at, revoked_at, max_uses, uses FROM plan_invites WHERE id = $1 AND plan_id = $2', [o.inviteId, i.planId]);
    return { ok: !!r && inviteState(r) === 'ok', evidence: { inviteId: o.inviteId, state: r ? inviteState(r) : 'missing', expiresAt: r?.expires_at ?? null } };
  },
});

const saveEventDraft = defineTool({
  name: 'events.save_draft', description: 'Save a reviewable organizer draft. Drafts are never published or sent to any provider.', provider: 'openpride', scope: 'organizer:draft', capability: null,
  write: true, requiresConfirmation: true, timeoutMs: 5000, maxAttempts: 3,
  input: z.object({ title: z.string().min(3).max(140), summary: z.string().max(280).default(''), category: z.enum(EVENT_CATEGORIES), startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }).nullable().optional(), timezone: z.string().min(1).max(64), venueName: z.string().max(140).nullable().optional(),
    city: z.string().min(1).max(80), country: z.string().length(2), isFree: z.boolean().nullable().optional(), sourceUrl: z.string().url().max(500).nullable().optional(),
    orgId: uuid.nullable().optional() }),
  output: z.object({ eventId: uuid, slug: z.string(), status: z.literal('draft'), editUrl: z.string() }),
  run: async (ctx, i) => {
    if (i.orgId && !(await one(`SELECT 1 FROM org_members WHERE org_id = $1 AND user_id = $2 AND role IN ('owner','admin','editor')`, [i.orgId, ctx.userId], ctx.client))) throw new ToolError('not_org_editor', false);
    const e = await one<{ id: string; slug: string }>(`INSERT INTO events(slug, org_id, created_by, title, summary, category, starts_at, ends_at, timezone, venue_name, city, country, is_free, source_url, status, visibility)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'draft','public') RETURNING id, slug`,
      [uniqueSlug(i.title), i.orgId ?? null, ctx.userId, i.title, i.summary, i.category, i.startsAt, i.endsAt ?? null, i.timezone, i.venueName ?? null, i.city, i.country.toUpperCase(), i.isFree ?? true, i.sourceUrl ?? null], ctx.client);
    return { eventId: e!.id, slug: e!.slug, status: 'draft' as const, editUrl: `${config.publicUrl}/organize/events/${e!.id}` };
  },
  verify: async (ctx, _i, o) => {
    const r = await one('SELECT status, created_by = $2 AS mine FROM events WHERE id = $1', [o.eventId, ctx.userId]);
    return { ok: r?.status === 'draft' && !!r.mine, evidence: { eventId: o.eventId, status: r?.status ?? 'missing', published: r?.status === 'published' } };
  },
});


const saveLinkToPlan = defineTool({
  name: 'captures.save_to_plan', description: 'Save a shared link to a private plan (new or one the member can edit) through capture contract v1. Only the event or draft facts the member reviewed are saved.', provider: 'openpride', scope: 'plan:write', capability: null,
  write: true, requiresConfirmation: true, timeoutMs: 8000, maxAttempts: 3,
  input: z.object({
    url: z.string().max(2048), planId: uuid.nullable(), newPlanTitle: z.string().min(1).max(120).nullable(), startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    eventId: uuid.nullable(), draft: draftShape.nullable(), evidence: evidenceShape,
  }).refine((v) => !!v.planId !== !!v.newPlanTitle, { message: 'plan_target' }),
  output: z.object({ captureId: uuid, planId: uuid, itemId: uuid, kind: z.enum(['event', 'note']), url: z.string() }),
  run: async (ctx, i) => {
    const c = ctx.client;
    let n;
    try { n = normalizeCaptureUrl(i.url); } catch (e) { if (e instanceof CaptureError) throw new ToolError(e.message, false); throw e; }
    let row = (await c.query(`SELECT * FROM captures WHERE owner_id = $1 AND url = $2 AND expires_at > now() ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [ctx.userId, n.url])).rows[0];
    if (row?.state === 'confirmed') throw new ToolError('already_saved', false);
    if (!row) {
      const state = i.eventId ? 'matched' : i.draft?.title ? 'draft' : 'manual';
      const draft = i.eventId ? emptyDraft() : { ...emptyDraft(), ...(i.draft ?? {}) };
      row = (await c.query(`INSERT INTO captures(owner_id, contract_version, url, url_host, state, event_id, draft, missing, evidence, source_surface, expires_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'concierge', now() + make_interval(days => $10)) RETURNING *`,
        [ctx.userId, CAPTURE_CONTRACT_VERSION, n.url, n.host, state, i.eventId, draft, state === 'matched' ? [] : missingFields(draft), JSON.stringify(i.evidence), CAPTURE_TTL_DAYS])).rows[0];
    }
    const r = await saveCaptureToPlan(c, ctx.userId, row, { planId: i.planId, newPlanTitle: i.newPlanTitle, startsOn: i.startsOn }, `wf:${ctx.runId}`.slice(0, 64));
    if (r.code !== 201) throw new ToolError(String((r.body as any).error ?? 'save_failed'), false);
    const rc = (r.body as any).receipt;
    return { captureId: row.id, planId: rc.plan_id, itemId: rc.item_id, kind: rc.kind, url: `${config.publicUrl}/me/plans/${rc.plan_id}` };
  },
  verify: async (ctx, _i, o) => {
    const r = await one(`SELECT c.state, c.receipt->>'plan_id' AS plan_id, (SELECT count(*)::int FROM plan_items pi WHERE pi.id = $3 AND pi.plan_id = $4) AS item
      FROM captures c WHERE c.id = $1 AND c.owner_id = $2`, [o.captureId, ctx.userId, o.itemId, o.planId]);
    return { ok: r?.state === 'confirmed' && r.plan_id === o.planId && r.item === 1, evidence: { captureId: o.captureId, state: r?.state ?? 'missing', planId: o.planId, itemStored: r?.item === 1, kind: o.kind } };
  },
});

const decisionConfirm = defineTool({
  name: 'plans.decision_confirm', description: 'Confirm one option of a plan decision round (plan owner only). Checks the plan revision, keeps the chosen item, removes the other shortlisted items and stores a receipt. Participants who turned on plan alerts get a generic notice.',
  provider: 'openpride', scope: 'plan:write', capability: null, write: true, requiresConfirmation: true, timeoutMs: 8000, maxAttempts: 1,
  input: z.object({ planId: uuid, roundId: uuid, optionId: uuid, expectedRevision: z.number().int().min(1) }),
  output: z.object({ planId: uuid, roundId: uuid, itemId: uuid.nullable(), planRevision: z.number().int(), replayed: z.boolean(), calendarUrl: z.string(), url: z.string() }),
  run: async (ctx, i) => {
    const acc = await planAccess(i.planId, ctx.userId, ctx.client);
    if (!acc || acc.role === 'invited') throw new ToolError('plan_not_found', false);
    const r = await confirmDecision(ctx.client, { ...i, key: `wf:${ctx.runId}`.slice(0, 80), userId: ctx.userId });
    if (r.code !== 200) throw new ToolError(String(r.body.error ?? 'confirm_failed'), false);
    if (r.notifyUsers?.length) await notifyConfirmed(i.planId, r.notifyUsers, ctx.client);
    const rc = r.body.receipt as { kept_item_id: string | null; plan_revision: number; calendar_url: string };
    return { planId: i.planId, roundId: i.roundId, itemId: rc.kept_item_id, planRevision: rc.plan_revision, replayed: !!r.body.replayed, calendarUrl: rc.calendar_url, url: `${config.publicUrl}/me/plans/${i.planId}` };
  },
  verify: async (_ctx, i, o) => {
    const r = await one(`SELECT r.state, r.chosen_option_id, (SELECT count(*)::int FROM plan_items pi WHERE pi.id = $3 AND pi.plan_id = $2) AS kept
      FROM plan_decision_rounds r WHERE r.id = $1 AND r.plan_id = $2`, [i.roundId, i.planId, o.itemId]);
    return { ok: r?.state === 'confirmed' && r.chosen_option_id === i.optionId && r.kept === 1, evidence: { roundId: i.roundId, state: r?.state ?? 'missing', itemKept: r?.kept === 1, planRevision: o.planRevision } };
  },
});

const publishCampaign = defineTool({
  name: 'openmedia.publish_campaign', description: 'Publish or send a creator campaign through OpenMedia. Disabled until OpenMedia enables and tests the capability.', provider: 'openmedia', scope: 'openmedia:campaign',
  capability: { app: 'openmedia', capability: 'publishing' }, write: true, requiresConfirmation: true, timeoutMs: 10000, maxAttempts: 1,
  input: z.object({ draft: z.record(z.string(), z.unknown()) }),
  output: z.object({ ok: z.boolean() }),
  run: async () => {
    // Deterministic guard: no send/publish/pay path exists until the upstream capability is available and independently tested.
    throw new ToolError('provider_capability_unavailable', false);
  },
});

export class ToolError extends Error {
  code: string; retryable: boolean;
  constructor(code: string, retryable = true) { super(code); this.code = code; this.retryable = retryable; }
}

export const TOOLS = [resolveCity, searchCityEvents, planOuting, searchCityPlaces, cityOverview, findResources, findDuplicates, extractDraft, campaignCapability, inspectCapture, decisionSummary, searchSeriesDates, checkSeriesDate, saveSeriesDate,
  createPrivatePlan, createInvite, saveEventDraft, saveLinkToPlan, decisionConfirm, publishCampaign] as const;
export const TOOL_REGISTRY: Record<string, ToolDef<any, any>> = Object.fromEntries(TOOLS.map((t) => [t.name, t as ToolDef<any, any>]));
export const getTool = (name: string) => TOOL_REGISTRY[name] ?? null;

/** Public registry metadata with the live capability status of each tool's provider dependency. */
export async function toolRegistryView() {
  const out = [];
  for (const t of TOOLS) {
    const status: CapabilityStatus | 'internal' = t.capability ? await capabilityStatus(t.capability.app, t.capability.capability) : 'internal';
    out.push({
      name: t.name, description: t.description, provider: t.provider, scope: t.scope, write: t.write, requiresConfirmation: t.requiresConfirmation,
      capability: t.capability, capabilityStatus: status, timeoutMs: t.timeoutMs, maxAttempts: t.maxAttempts,
      inputSchema: z.toJSONSchema(t.input, { unrepresentable: 'any', io: 'input' }), outputSchema: z.toJSONSchema(t.output, { unrepresentable: 'any' }),
    });
  }
  return out;
}
