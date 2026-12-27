import { describeStops } from './stopDetails.ts';
import { itinerary } from './outing.ts';
import { htmlToText, safeGetText } from '../lib/safeFetch.ts';
import { z } from 'zod';
import { discoveryCity, ACCESSIBILITY_NEEDS, EVENT_CATEGORIES, RESOURCE_CATEGORIES, classifyLink, isPublicLink, type ProposedAction } from '@openpride/shared';
import { IntakeError } from '../lib/intake.ts';
import { AiUnavailable, inferJson, infer, UNTRUSTED_NOTE, wrapUntrusted, type GatewayImage } from './gateway.ts';
import { searchEvents, searchResources, searchNews } from '../lib/discovery.ts';
import { validTz } from '../lib/attendance.ts';
import { one, q } from '../db.ts';

/* ------------------------------------------------------------------ */
/* Pride Concierge                                                     */
/* ------------------------------------------------------------------ */

// The prompt asks for null when unknown, so every optional field accepts null; prod/dev ai_usage showed
// concierge.intent failing with schema_mismatch:free_only/family/alcohol_free/categories/keywords, which forced Basic mode.
const nbool = z.boolean().nullish().transform((v) => v ?? undefined).optional();
export const intentSchema = z.object({
  intent: z.enum(['plan', 'discover_events', 'find_resources', 'news', 'create_event', 'other']),
  city: z.string().max(80).nullable().optional(),
  date_from: z.string().max(40).nullable().optional(),
  date_to: z.string().max(40).nullable().optional(),
  categories: z.array(z.string()).nullish().transform((c) => c?.filter((x) => (EVENT_CATEGORIES as readonly string[]).includes(x)).slice(0, 6) ?? undefined).optional(),
  budget_max: z.number().nullable().optional(),
  group_size: z.number().int().nullable().optional(),
  free_only: nbool,
  family: nbool,
  accessible: nbool,
  alcohol_free: nbool,
  keywords: z.union([z.string(), z.array(z.string())]).nullish().transform((k) => (Array.isArray(k) ? k.join(' ') : k)?.slice(0, 80) || null).optional(),
  resource_category: z.string().nullable().optional(),
});
export type Intent = z.infer<typeof intentSchema>;

const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  uma: 1, duas: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  una: 1, dos: 2, cuatro: 4, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };

export type AttendHints = { attend: 'online' | 'in_person' | 'hybrid' | null; startAfter: string | null; viewerBasis: boolean };
/**
 * Deterministic reading of how and when someone wants to take part (§3 Concierge step 1). Applied whether or not a model
 * is available, so filters never depend on inference. A bare hour 1–11 ("after seven") means the evening (19:00) and is
 * always shown back to the member before results.
 */
export function attendHints(msg: string): AttendHints {
  const m = msg.toLowerCase();
  const attend = /h[ií]brid/.test(m) ? 'hybrid'
    : /\bonline\b|\bvirtual|en l[ií]nea|\bremot[oa]s?\b|\bremote(ly)?\b|à distância|a distancia/.test(m) ? 'online'
    : /in[ -]person|presencial/.test(m) ? 'in_person' : null;
  const viewerBasis = /\bmy time\b|my time ?zone|minha hora|meu fuso|mi hora|mi zona horaria/.test(m);
  const at = m.match(/\b(?:after|from|depois das?|a partir das?|despu[eé]s de las?|desde las?)\s+(\d{1,2}|[a-zçêíé]{3,7})(?:[:h.](\d{2}))?\s*(am|pm|h)?(?![\p{L}\d])/u);
  let startAfter: string | null = null;
  if (at) {
    let h = /^\d+$/.test(at[1]) ? Number(at[1]) : NUM_WORDS[at[1]] ?? NaN;
    const min = at[2] ? Number(at[2]) : 0;
    if (at[3] === 'pm' && h < 12) h += 12; else if (at[3] === 'am' && h === 12) h = 0; else if (!at[3] && h >= 1 && h <= 11) h += 12;
    if (Number.isInteger(h) && h >= 0 && h <= 23 && min <= 59) startAfter = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return { attend, startAfter, viewerBasis };
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Deterministic fallback parser so the concierge still works when AI is unavailable. */
/** "create/organise … event" without a backtracking-prone regex. */
function createsEvent(m: string): boolean {
  const verb = m.search(/create|organi[sz]e|criar|crear/);
  return verb !== -1 && /event/.test(m.slice(verb));
}
// OP-EVO-2026-12-10-01 §2: "alcohol-free" describes the event, "free admission" describes the price. Parsed independently in code,
// so the model path and the rule-based path agree, and a "-free" compound (alcohol-, smoke-, sugar-, gluten-, step-free) never means price.
// Mobile keyboards can substitute non-breaking hyphens and typographic dashes.
const normalizeCompounds = (text: string) => text.toLowerCase().replace(/[‐‑‒–—−]/g, '-');
const NOT_PRICE = /\b[\p{L}]+-free\b|\b(?:alcohol|smoke|gluten|sugar|step|barrier|drug|scent|nut|dairy|meat|cruelty|carbon) free\b|\bfree (?:of|from) [\p{L}]+|\bsem [\p{L}]+|\bsin [\p{L}]+|\blibres? de [\p{L}]+|\blivres? de [\p{L}]+/gu;
const PRICE_WORDS = /\b(?:free|gr[aá]tis|gratuit[oa]s?|entrada livre|entrada libre|no cost|sem custo|sin coste|sin costo)\b/u;
export function mentionsFreePrice(msg: string): boolean {
  const m = normalizeCompounds(msg).replace(/\b(?:sem custo|sin coste|sin costo)\b/gu, ' free ');
  return PRICE_WORDS.test(m.replace(NOT_PRICE, ' '));
}
export function mentionsAlcoholFree(msg: string): boolean {
  return /\b(?:sober|alcohol[- ]free|no alcohol|without alcohol|non-alcoholic|sem [aá]lcool|sin alcohol|libre de alcohol|livre de [aá]lcool)\b/u.test(normalizeCompounds(msg));
}
export function mentionsFamily(msg: string): boolean {
  return /\b(?:family|families|kid|kids|child|children|famíli\w*|famili\w*|crianças|niños|niñas|infantil)\b/u.test(msg.toLowerCase());
}
/** Cities named anywhere in a message, first mention first: "sober events Lisbon", "Lisboa or Porto". Other names need their capital letter, so "nice" is not a city. */
export function citiesNamed(msg: string, known: string[] = []): { first: string | null; joined: string[] } {
  const found: { city: string; at: number; end: number }[] = [];
  const add = (name: string, flags: string) => {
    const at = msg.search(new RegExp(`(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, flags));
    if (at >= 0) found.push({ city: discoveryCity(name), at, end: at + name.length });
  };
  for (const name of ['Lisboa', 'Lisbon', 'Oporto']) add(name, 'iu');
  for (const name of new Set(['Porto', ...known])) if (name.length > 2) add(name, 'u');
  found.sort((a, b) => a.at - b.at || b.end - a.end);
  // Several cities count only when the member lists them ("A or B", "A, B"), never for "from A to B".
  const joined: string[] = []; let end = -1;
  for (const f of found) {
    if (f.at < end) continue;
    if (joined.length && !/^\s*(?:,|\/|&|(?:,\s*)?\b(?:or|and|ou|e|o|y|u)\b)\s*(?:(?:in|em|en|no)\s+)?$/iu.test(msg.slice(end, f.at))) break;
    if (!joined.includes(f.city)) joined.push(f.city);
    end = f.end;
  }
  return { first: found[0]?.city ?? null, joined: joined.slice(0, 3) };
}
async function knownCities(): Promise<string[]> {
  const rows = await q<{ name: string }>(`SELECT name FROM cities UNION SELECT unnest(aliases) FROM cities
    UNION (SELECT DISTINCT city FROM events WHERE status = 'published' AND city IS NOT NULL AND starts_at > now() LIMIT 200)`);
  return rows.map((r) => r.name);
}
export function parseIntentFallback(msg: string, defaultCity?: string): Intent {
  const m = msg.toLowerCase();
  const intent: Intent['intent'] =
    /(plan|weekend|fim de semana|fin de semana|itinerar)/.test(m) ? 'plan'
    : /(help|support|ajuda|ayuda|legal|housing|crisis|apoio|apoyo|resource|recurso)/.test(m) ? 'find_resources'
    : /(news|notícias|noticias)/.test(m) ? 'news'
    : createsEvent(m) ? 'create_event'
    : 'discover_events';
  const words = m.replace(/\bcultura\b/g, 'culture').replace(/\b(?:deporte|desporto)\b/g, 'sports')
    .replace(/\b(?:fiesta|festa)\b/g, 'party').split(/[^a-z]+/);
  const cats = EVENT_CATEGORIES.filter(c => c !== 'family' && words.includes(c));
  const cityM = msg.match(/\b(?:[Ii]n|[Ee]m|[Ee]n|[Nn]o|[Nn]a|[Nn]ear|[Pp]erto de|[Cc]erca de)\s+([A-ZÀ-Ý][\p{L}'-]+(?:\s(?:(?:de|do|da|del)\s)?[A-ZÀ-Ý][\p{L}'-]+){0,3})/u);
  const dates = msg.match(/\b\d{4}-\d{2}-\d{2}\b/g)?.filter(d => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d));
  const priceText = m.replace(/\s+/g, ' ');
  const budget = priceText.match(/(?:€ ?|\beur ?|\b(?:under|up to|até|hasta) (?:€ ?)?)(\d{1,4}(?:[.,]\d{1,2})?)(?!\d)/)
    ?? priceText.match(/\b(\d{1,4}(?:[.,]\d{1,2})?) ?(?:€|eur\b)/);
  const stated = cityM?.[1] ?? msg.match(/\b(?:in|em|en|no|na|near|perto de|cerca de)\s+(porto|lisboa|lisbon|oporto)\b/i)?.[1]
    ?? msg.match(/^(porto|oporto|lisboa|lisbon)\b/i)?.[1];
  const city = stated ?? citiesNamed(msg).first ?? defaultCity;
  return {
    intent, city: city ? discoveryCity(city) : null, categories: cats, budget_max: budget ? Number(budget[1].replace(',', '.')) : null,
    free_only: mentionsFreePrice(msg), family: mentionsFamily(msg), alcohol_free: mentionsAlcoholFree(msg),
    accessible: /\b(?:accessible|accessibility|acessível|acessibilidade|accesible|accesibilidad|wheelchair|step-free|cadeira de rodas|silla de ruedas)\b/i.test(normalizeCompounds(m)),
    date_from: dates?.[0] ?? null, date_to: dates?.[1] ?? dates?.[0] ?? null, keywords: null, group_size: null, resource_category: null,
  };
}

function resolveDates(intent: Intent, now = new Date()): { from: string; to: string } {
  const valid = (s?: string | null) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s) : null);
  let from = valid(intent.date_from); let to = valid(intent.date_to);
  if (from && !to && intent.date_from?.length === 10) { to = new Date(from); to.setUTCHours(23, 59, 59, 999); }
  if (to && intent.date_to?.length === 10) to.setUTCHours(23, 59, 59, 999);
  if (!from && intent.intent === 'plan') {
    // Default "weekend": next Friday 17:00 → Sunday 23:59 (server-side deterministic calculation).
    const d = new Date(now); const day = d.getUTCDay();
    const toFri = (5 - day + 7) % 7; from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + toFri, 15));
    to = new Date(from.getTime() + 2.4 * 86400_000);
  }
  if (!from) from = now;
  if (!to) to = new Date(from.getTime() + 60 * 86400_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export type ConciergeResult = {
  reply: string; intent: Intent; ai: boolean;
  events: any[]; resources: any[]; news: any[];
  proposedActions: ProposedAction[]; missing: string[]; steps: { label: string; ok: boolean }[];
  /** What was applied, shown back to the member (never the zone itself). */
  resolved?: { attend: AttendHints['attend']; start_after: string | null; time_basis: 'viewer' | 'event_local' };
  /** One named relaxation for an empty result, with its previewed effect. */
  relaxation?: { kind: 'any_time' | 'any_price' | 'any_access' | 'any_alcohol'; count: number } | null;
};

// A stated city outranks both a profile default and an inferred location.
export function constrainIntent(message: string, model: Intent, defaultCity?: string): Intent {
  const stated = parseIntentFallback(message);
  // The three choices specify the whole query, including the exact category.
  if (/^(?:Plan in|Plano em|Plan en) (?:Lisboa|Porto) · (?:Tonight|This weekend|Esta noite|Este fim de semana|Esta noche|Este fin de semana) · (?:Culture|Cultura|Sports|Deporte|Desporto|Party|Fiesta|Festa)$/i.test(message)) return stated;
  const city = stated.city ?? model.city ?? defaultCity;
  return { ...model, city: city ? discoveryCity(city) : null,
    date_from: stated.date_from ?? model.date_from, date_to: stated.date_to ?? model.date_to,
    budget_max: stated.budget_max ?? (model.budget_max === 0 && stated.alcohol_free && !stated.free_only ? null : model.budget_max), free_only: stated.free_only,
    categories: model.categories?.filter(c => c !== 'family' || !stated.family),
    family: stated.family || model.family, alcohol_free: stated.alcohol_free || model.alcohol_free,
    accessible: stated.accessible || model.accessible };
}

export async function runConcierge(message: string, ctx: { locale: string; city?: string; userId?: string | null; tz?: string; signal?: AbortSignal }): Promise<ConciergeResult> {
  ctx.signal?.throwIfAborted();
  const steps: { label: string; ok: boolean }[] = [];
  let intent: Intent; let ai = true;
  const today = new Date().toISOString().slice(0, 10);
  try {
    intent = await inferJson('concierge.intent', intentSchema,
      `You classify requests for OpenPride, a public LGBTQ+ community and events platform. Today is ${today}. ${UNTRUSTED_NOTE}
Fields: intent (plan|discover_events|find_resources|news|create_event|other), city, date_from, date_to (ISO dates), categories (subset of ${EVENT_CATEGORIES.join(',')}), budget_max (number per person, EUR), group_size, free_only (price: free admission only; \"alcohol-free\" or \"sober\" is alcohol_free, never free_only), family, alcohol_free, keywords, resource_category (one of ${RESOURCE_CATEGORIES.join(',')}). Use null when unknown. Never infer anyone's identity.`,
      wrapUntrusted(message), { maxTokens: 200, userId: ctx.userId });
    intent = constrainIntent(message, intent, ctx.city);
    steps.push({ label: 'understood_request', ok: true });
  } catch {
    ai = false; intent = parseIntentFallback(message, ctx.city);
    steps.push({ label: 'understood_request_basic', ok: true });
  }

  ctx.signal?.throwIfAborted();
  // Cities the member wrote win over a saved or guessed one, wherever they stand in the sentence.
  const named = citiesNamed(message, await knownCities());
  if (named.first && !parseIntentFallback(message).city) intent.city = named.first;
  const cities = named.joined.length > 1 && named.joined.includes(intent.city ?? '') ? named.joined : intent.city ? [intent.city] : [];
  // Use the same local Saturday/Sunday as Discover for a plain weekend request.
  // A gateway can omit the range or interpret midnight on Sunday as its endpoint.
  if (/^(?:Lisboa|Porto)$/i.test(intent.city ?? '') && /\b(?:(?:my|this) weekend|(?:meu|este) fim de semana|(?:mi|este) fin de semana)\b/i.test(message)
      && !/\d{4}-\d{2}-\d{2}/.test(message) && ['plan', 'discover_events', 'other'].includes(intent.intent)) {
    const zone = 'Europe/Lisbon';
    const local = new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
    const day = new Date(local);
    day.setUTCDate(day.getUTCDate() + (7 - day.getUTCDay()) % 7);
    intent.date_to = day.toISOString().slice(0, 10);
    if (local !== intent.date_to) day.setUTCDate(day.getUTCDate() - 1);
    intent.date_from = day.toISOString().slice(0, 10);
    intent.intent = 'plan';
  }
  if (intent.intent === 'plan' && /^(?:Lisboa|Porto)$/i.test(intent.city ?? '') &&
      /\b(?:tonight|esta noite|esta noche)\b/i.test(message) && !/\d{4}-\d{2}-\d{2}/.test(message)) {
    intent.date_from = intent.date_to = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon' }).format(new Date());
  }
  const { from, to } = resolveDates(intent);
  const hints = attendHints(message);
  const tz = ctx.tz && validTz(ctx.tz) ? ctx.tz : undefined;
  // Online searches read times in the member's zone when it is known; "my time" without a zone asks for it.
  const viewer = !!tz && (hints.viewerBasis || hints.attend === 'online');
  let relaxation: ConciergeResult['relaxation'] = null;
  let events: any[] = []; let resources: any[] = []; let news: any[] = [];
  if (['plan', 'discover_events', 'other'].includes(intent.intent)) {
    const cats = (intent.categories ?? []).filter((c) => (EVENT_CATEGORIES as readonly string[]).includes(c));
    // Calendar-day requests follow each event's wall clock, or the explicitly selected viewer basis.
    const calendar = intent.date_from?.length === 10 && (!intent.date_to || intent.date_to.length === 10)
      ? { first: from.slice(0, 10), last: to.slice(0, 10) } : undefined;
    const planning = intent.intent === 'plan';
    const base = { realOnly: planning, city: intent.city ?? undefined, accessible: intent.accessible, publishedOnly: true,
      from: calendar ? undefined : from, to: calendar ? undefined : to, calendar, free: intent.free_only, maxCost: intent.budget_max ?? undefined,
      family: intent.family, alcoholFree: intent.alcohol_free, limit: planning ? 30 : 6, geoOptional: true, attend: hints.attend ?? undefined,
      startAfter: hints.startAfter ?? (planning && /\b(?:tonight|esta noite|esta noche)\b/i.test(message) ? '18:00' : undefined), viewerTz: viewer ? tz : undefined };
    // An itinerary stays in one city; a plain search covers every city the member listed.
    const places = planning || cities.length < 2 ? [base.city] : cities;
    const run = async (b: typeof base) => (await Promise.all(places.flatMap((city) => (cats.length ? cats.slice(0, 3) : [undefined])
      .map((category) => searchEvents({ ...b, city, category }))))).flat();
    ctx.signal?.throwIfAborted();
    events = await run(base);
    if (!events.length && hints.attend) {
      // Preview exactly one relaxation; the requested mode stays a hard limit.
      if (base.startAfter) relaxation = { kind: 'any_time', count: (await run({ ...base, startAfter: undefined })).length };
      else if (base.free) relaxation = { kind: 'any_price', count: (await run({ ...base, free: undefined })).length };
    } else if (!events.length) {
      // Say which single wish leaves nothing, only when dropping it would show something.
      for (const [kind, on, without] of [['any_access', base.accessible, { accessible: undefined }], ['any_alcohol', base.alcoholFree, { alcoholFree: undefined }], ['any_price', base.free, { free: undefined }]] as const) {
        const count = on ? dedupeById(await run({ ...base, ...without })).length : 0;
        if (count) { relaxation = { kind, count }; break; }
      }
    }
    events = planning
      ? (intent.city || hints.attend === 'online' ? itinerary(events, intent.budget_max) : [])
      : dedupeById(events).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at) || String(a.id).localeCompare(String(b.id))).slice(0, 6);
    steps.push({ label: 'searched_events', ok: true });
    if (planning && events.length) {
      ctx.signal?.throwIfAborted();
      events = await describeStops(events);
      steps.push({ label: 'scheduled_stops', ok: true });
    }
  }
  if (intent.intent === 'find_resources' || /crisis|suic|danger|emergên|emergenc/.test(message.toLowerCase())) {
    resources = await searchResources({ category: intent.resource_category ?? undefined, q: intent.keywords ?? undefined, limit: 6 });
    if (!resources.length) resources = await searchResources({ limit: 6 });
    steps.push({ label: 'searched_resources', ok: true });
  }
  if (intent.intent === 'news') {
    news = await searchNews({ q: intent.keywords ?? undefined, limit: 6 });
    steps.push({ label: 'searched_news', ok: true });
  }

  const missing: string[] = [];
  if (['plan', 'discover_events'].includes(intent.intent) && !intent.city && hints.attend !== 'online') missing.push('city');
  if (hints.viewerBasis && !tz) missing.push('timezone');
  if (intent.intent === 'plan' && intent.budget_max == null && !intent.free_only) missing.push('budget');

  const proposedActions: ProposedAction[] = [];
  if (ctx.userId) {
    for (const e of events.slice(0, 3)) proposedActions.push({ type: 'save_event', eventId: e.id, label: e.title });
    if (intent.intent === 'plan' && events.length) {
      proposedActions.push({
        type: 'create_plan', title: planTitle(ctx.locale, intent.city), notes: '', eventIds: events.slice(0, 4).map((e) => e.id),
        startsOn: new Date(events[0].starts_at).toLocaleDateString('sv-SE', { timeZone: events[0].timezone }), label: planTitle(ctx.locale, intent.city),
      });
    }
  }

  // Explanation: AI may only reference items we retrieved; deterministic fallback otherwise.
  let reply = deterministicReply(ctx.locale, intent, events, resources, news, missing, { hints, viewer, relaxation, cities: intent.intent === 'plan' ? undefined : cities });
  // Event claims come from structured evidence. Do not let free-form prose contradict badges or relax filters.
  ctx.signal?.throwIfAborted();
  if (ai && !events.length && (resources.length || news.length)) {
    try {
      const listing = [
        ...events.map((e) => `EVENT ${e.title} | ${e.category} | ${e.city ?? 'online'} | ${e.starts_at} | ${e.is_free ? 'free' : `from ${e.cost_min ?? '?'} ${e.currency}`}${e.is_demo ? ' | DEMO' : ''}`),
        ...resources.map((r) => `RESOURCE ${r.name} | ${r.category} | ${r.geography}`),
        ...news.map((n) => `NEWS ${n.title} | ${n.source_name}`),
      ].join('\n');
      const text = await infer('concierge.explain',
        `You are Pride Concierge, OpenPride's assistant. Write in ${langName(ctx.locale)}. In at most 90 words, explain briefly why the listed items match the request. Mention only listed items; never invent events, venues, prices, availability or bookings. Do not claim anything was booked or saved. If items are marked DEMO, say they are demo examples. If the user may be in danger, point them to the listed support resources and local emergency services. ${UNTRUSTED_NOTE}`,
        `Request: ${wrapUntrusted(message)}\nItems:\n${listing}${missing.length ? `\nMissing info to ask for: ${missing.join(', ')}` : ''}`, { maxTokens: 220, userId: ctx.userId });
      // The applied mode and time basis stay visible even when a model explains the matches.
      if (text.trim()) reply = hints.attend || hints.startAfter ? `${reply.split('. ')[0].replace(/\.$/, '')}. ${text.trim()}` : text.trim();
      steps.push({ label: 'explained_matches', ok: true });
    } catch { steps.push({ label: 'explained_matches', ok: false }); }
  }
  return { reply, intent, ai, events, resources, news, proposedActions, missing, steps, relaxation,
    resolved: { attend: hints.attend, start_after: hints.startAfter, time_basis: viewer ? 'viewer' : 'event_local' } };
}

function dedupeById<T extends { id: string }>(a: T[]) { const s = new Set<string>(); return a.filter((x) => (s.has(x.id) ? false : (s.add(x.id), true))); }
const langName = (l: string) => (l.startsWith('pt') ? 'European Portuguese' : l.startsWith('es') ? 'Spanish' : 'English');
const planTitle = (l: string, city?: string | null) =>
  (l.startsWith('pt') ? 'Plano de fim de semana' : l.startsWith('es') ? 'Plan de fin de semana' : 'Weekend plan') + (city ? ` · ${city}` : '');

export function deterministicReply(locale: string, intent: Intent, events: any[], resources: any[], news: any[], missing: string[],
  x: { hints?: AttendHints; viewer?: boolean; relaxation?: ConciergeResult['relaxation']; cities?: string[] } = {}) {
  const L = locale.startsWith('pt') ? 0 : locale.startsWith('es') ? 1 : 2;
  const t = (pt: string, es: string, en: string) => [pt, es, en][L];
  const parts: string[] = [];
  const h = x.hints;
  if (h?.attend || h?.startAfter) {
    // State the applied mode and time basis before results (§3 step 1).
    const mode = h.attend === 'online' ? t(' online', ' en línea', ' online') : h.attend === 'hybrid' ? t(' híbridos', ' híbridos', ' hybrid') : h.attend === 'in_person' ? t(' presenciais', ' presenciales', ' in-person') : '';
    const when = !h.startAfter ? '' : x.viewer ? t(` a começar depois das ${h.startAfter} na tua hora`, ` que empiezan después de las ${h.startAfter} en tu hora`, ` starting after ${h.startAfter} your time`)
      : t(` a começar depois das ${h.startAfter} (hora local do evento)`, ` que empiezan después de las ${h.startAfter} (hora local del evento)`, ` starting after ${h.startAfter} (event local time)`);
    parts.push(L === 2 ? `Looking for${mode} events${when}.` : t(`A procurar eventos${mode}${when}.`, `Buscando eventos${mode}${when}.`, ''));
  }
  // One plain sentence: how many, where and when, in the reader's own date format.
  const looking = ['plan', 'discover_events', 'other'].includes(intent.intent);
  const tag = ['pt-PT', 'es-ES', 'en-GB'][L];
  const list = (names: string[]) => new Intl.ListFormat(tag, { type: 'conjunction' }).format(names);
  const day = (iso?: string | null) => iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Intl.DateTimeFormat(tag, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z')) : null;
  const cities = looking && intent.city ? (x.cities && x.cities.length > 1 ? x.cities : [intent.city]) : [];
  const from = day(intent.date_from), to = day(intent.date_to);
  const where = cities.length ? t(` em ${list(cities)}`, ` en ${list(cities)}`, ` in ${list(cities)}`) : '';
  const range = !from ? '' : to && to !== from ? t(`, de ${from} a ${to}`, `, del ${from} al ${to}`, `, ${from} to ${to}`) : t(`, ${from}`, `, ${from}`, ` on ${from}`);
  if (events.length === 1) parts.push(t(`Encontrei 1 evento${where}${range}.`, `Encontré 1 evento${where}${range}.`, `I found 1 event${where}${range}.`));
  else if (events.length) parts.push(t(`Encontrei ${events.length} eventos${where}${range}.`, `Encontré ${events.length} eventos${where}${range}.`, `I found ${events.length} events${where}${range}.`));
  else if (looking) parts.push(t(`Não encontrei eventos que correspondam${where}${range}.`, `No encontré eventos que coincidan${where}${range}.`, `I found no matching events${where}${range}.`));
  if (events.length) {
    const facts = [
      intent.family && events.every(e => e.family_friendly === true) && t('para famílias', 'para familias', 'family-friendly'),
      intent.alcohol_free && events.every(e => e.alcohol_free === true) && t('sem álcool', 'sin alcohol', 'alcohol-free'),
      intent.free_only && events.every(e => e.price_status === 'free') && t('entrada livre', 'entrada gratuita', 'free admission'),
    ].filter(Boolean);
    if (facts.length) parts.push(t('Dados confirmados', 'Datos confirmados', 'Confirmed details') + ' · ' + facts.join(', ') + '.');
  }
  if (resources.length) parts.push(t(`Encontrei ${resources.length} recursos verificados.`, `Encontré ${resources.length} recursos verificados.`, `I found ${resources.length} verified resources.`));
  if (news.length) parts.push(t(`Aqui estão ${news.length} notícias recentes com fonte.`, `Aquí tienes ${news.length} noticias recientes con fuente.`, `Here are ${news.length} recent sourced stories.`));
  if (missing.includes('city')) parts.push(t('Em que cidade?', '¿En qué ciudad?', 'Which city?'));
  if (x.relaxation?.kind === 'any_access') parts.push(t(`Sem acessibilidade confirmada: ${x.relaxation.count}.`, `Sin accesibilidad confirmada: ${x.relaxation.count}.`, `Without confirmed accessibility: ${x.relaxation.count}.`));
  else if (x.relaxation?.kind === 'any_alcohol') parts.push(t(`Sem confirmação de que não há álcool: ${x.relaxation.count}.`, `Sin confirmar que no hay alcohol: ${x.relaxation.count}.`, `Not confirmed as alcohol-free: ${x.relaxation.count}.`));
  else if (x.relaxation) parts.push(x.relaxation.kind === 'any_time'
    ? t(`Sem limite de hora: ${x.relaxation.count} resultado(s).`, `Sin límite de hora: ${x.relaxation.count} resultado(s).`, `Without the time limit: ${x.relaxation.count} result(s).`)
    : t(`Incluindo eventos pagos: ${x.relaxation.count} resultado(s).`, `Incluyendo eventos de pago: ${x.relaxation.count} resultado(s).`, `Including paid events: ${x.relaxation.count} result(s).`));
  if (missing.includes('timezone')) parts.push(t('Em que fuso horário estás?', '¿En qué zona horaria estás?', 'Which time zone are you in?'));
  if (missing.includes('budget') && events.length) parts.push(t('Qual é o orçamento por pessoa?', '¿Cuál es el presupuesto por persona?', 'What is the budget per person?'));
  return parts.join(' ');
}

/* ------------------------------------------------------------------ */
/* Event Creation Agent — text/poster/link → draft with uncertain fields */
/* ------------------------------------------------------------------ */
const draftSchema = z.object({
  title: z.string().transform((s) => s.slice(0, 140)).nullable().optional(),
  summary: z.string().transform((s) => s.slice(0, 280)).nullable().optional(),
  category: z.string().nullable().optional(),
  starts_at: z.string().nullable().optional(),
  ends_at: z.string().nullable().optional(),
  timezone: z.string().nullable().optional(),
  venue_name: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  is_free: z.boolean().nullable().optional(),
  cost_min: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  ticket_url: z.string().nullable().optional(),
  // Models sometimes answer with a sentence or objects; keep only known codes.
  accessibility: z.preprocess((v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v : []),
    z.array(z.unknown()).transform((a) => a.filter((x): x is string => typeof x === 'string' && (ACCESSIBILITY_NEEDS as readonly string[]).includes(x)))).optional(),
  age_suitability: z.string().nullable().optional(),
  uncertain: z.array(z.string()).nullable().optional(),
  /** Short verbatim snippet from the material supporting each filled field, so organizers can check it. */
  evidence: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function extractEventDraft(input: { text?: string; url?: string; images?: GatewayImage[] }, userId?: string | null) {
  let source = input.text ?? '';
  if (input.url) assertFetchableLink(input.url); // before any model call or outbound request
  if (input.url) source += `\n${await fetchPublicText(input.url)}`;
  const d = await inferJson('event.extract', draftSchema,
    `Extract a single event from the provided material for an LGBTQ+ community events platform. ${UNTRUSTED_NOTE}
Only use facts present in the material. Use null for anything not stated. List every field you are unsure about in "uncertain". category must be one of ${EVENT_CATEGORIES.join(',')}. starts_at/ends_at as ISO 8601 with offset when known. country as ISO 3166-1 alpha-2. accessibility is an array of codes from ${ACCESSIBILITY_NEEDS.join(',')} (only those stated). In "evidence", map each field you filled to a short verbatim quote string (max 80 chars) from the material that supports it; omit fields you inferred without a quote and list them in "uncertain".${input.images?.length ? ' The material includes an image (e.g. a poster); read its text carefully.' : ''}`,
    wrapUntrusted(source.slice(0, 12000) || '(see image)'), { document: true, maxTokens: 1024, images: input.images, userId });
  const required = ['title', 'starts_at', 'city', 'country', 'category'] as const;
  const missing = required.filter((k) => !d[k]);
  const uncertain = Array.from(new Set([...(d.uncertain ?? []), ...missing]));
  if (d.category && !(EVENT_CATEGORIES as readonly string[]).includes(d.category)) { uncertain.push('category'); d.category = null; }
  // Evidence only for fields that were actually filled; a filled field without a quote is treated as uncertain.
  const evidence: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.evidence ?? {})) if ((d as any)[k] != null && typeof v === 'string' && v.trim()) evidence[k] = v.trim().slice(0, 200);
  for (const k of ['title', 'starts_at', 'ends_at', 'venue_name', 'city', 'cost_min', 'ticket_url'] as const) if (d[k] != null && !evidence[k] && !uncertain.includes(k)) uncertain.push(k);
  delete d.evidence;
  await settleTimezone(d, uncertain);
  return { draft: { ...d, title: d.title ?? null }, uncertain, missing, evidence };
}

/**
 * Time integrity (OP-EVO-2026-12-09-03 §2). Four shapes are kept apart:
 *  - an offset-bearing instant from STRUCTURED data (schema.org, ICS): authoritative; the instant, seconds and the
 *    supplied offset are preserved exactly (`2027-03-28T19:30:00+01:00` stays that string = 18:30Z);
 *  - a wall-clock time with a verified IANA zone;
 *  - unresolved wall time (no zone yet): kept and flagged `timezone`;
 *  - date-only: kept as is.
 * Free-text extraction (posters, pasted text) states local wall-clock times; there an offset the model attached is a
 * guess, so the literal wall time is kept and the zone comes from a verified unique city, else it is flagged.
 * A zone is never inferred from the viewer, an abbreviation or an ambiguous city.
 */
const WALL = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
export type CityZoneLookup = (city: string) => Promise<string[]>;
/** Distinct zones of cities matching the name, slug or an alias (at most 2: one = verified, two = ambiguous). */
export const dbCityZones: CityZoneLookup = async (city) =>
  (await q<{ timezone: string }>(`SELECT DISTINCT timezone FROM cities WHERE lower(name) = lower($1) OR lower(slug) = lower($1)
     OR lower($1) = ANY(SELECT lower(a) FROM unnest(aliases) a) LIMIT 2`, [city])).map((r) => r.timezone);
const zoneOffsetMin = (tz: string, at: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(at).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at.getTime()) / 60000);
};
const offsetMin = (o: string) => (o === 'Z' ? 0 : (o[0] === '-' ? -1 : 1) * (Number(o.slice(1, 3)) * 60 + Number(o.replace(':', '').slice(3, 5))));
export async function settleTimezone(d: { timezone?: string | null; starts_at?: string | null; ends_at?: string | null; city?: string | null }, uncertain: string[],
  opts: { structured?: boolean; lookup?: CityZoneLookup } = {}) {
  const flag = () => { if (!uncertain.includes('timezone')) uncertain.push('timezone'); };
  const validTz = (tz: string) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
  if (d.timezone && validTz(d.timezone)) return;
  d.timezone = null;
  const keys = ['starts_at', 'ends_at'] as const;
  const parsed = keys.map((k) => (d[k] ? WALL.exec(d[k]!.trim()) : null));
  const hasInstant = parsed.some((m) => m?.[4]);
  if (!opts.structured) for (const [i, k] of keys.entries()) { const m = parsed[i]; if (m) d[k] = m[1]; }
  let zones: string[] | null = null;
  if (d.city?.trim()) { try { zones = await (opts.lookup ?? dbCityZones)(d.city.trim()); } catch { zones = null; } }
  const zone = zones && zones.length === 1 && validTz(zones[0]) ? zones[0] : null;
  if (opts.structured && hasInstant) {
    // The instant is already fixed. A verified zone only adds the display zone, and only when it agrees with the offset.
    const m = parsed[0]?.[4] ? parsed[0] : parsed[1];
    if (zone && m && zoneOffsetMin(zone, new Date(d[m === parsed[0] ? 'starts_at' : 'ends_at']!)) === offsetMin(m[4]!)) d.timezone = zone;
    return;
  }
  if (zone) d.timezone = zone;
  else flag();
}

/** Fetch only public http(s) pages (SSRF-guarded at DNS/connect time) and return plain text. */
/** Link policy gate for anything we fetch or hand to the model: refused links make no request and produce no draft. */
export function assertFetchableLink(raw: string) {
  const v = classifyLink(raw);
  if (v.class === 'private_access') throw new IntakeError('meeting_link');
  if (!/^https:\/\//i.test(raw) || !isPublicLink(raw)) throw new IntakeError('url_not_public');
}

export async function fetchPublicText(raw: string): Promise<string> {
  assertFetchableLink(raw);
  // The same policy is re-checked on every redirect target before it is requested.
  const r = await safeGetText(raw, { httpsOnly: true, allowUrl: (u) => /^https:\/\//i.test(u) && isPublicLink(u) });
  if (!r || r.status < 200 || r.status >= 300 || !r.contentType.includes('text')) return '';
  return htmlToText(r.body).slice(0, 10000);
}

/* ------------------------------------------------------------------ */
/* News Agent                                                          */
/* ------------------------------------------------------------------ */
// Optional labels never sink a valid summary: unknown or null kind/topics are dropped (they caused most news.summarize failures).
const NEWS_KINDS = ['reporting', 'opinion', 'official', 'community'] as const;
export const summarySchema = z.object({
  summary: z.string().min(1).max(600),
  topics: z.array(z.string()).nullish().transform((t) => t?.slice(0, 4) ?? undefined),
  sensitive: z.boolean().nullish().transform((v) => v ?? undefined),
  explicit: z.boolean().nullish().transform((v) => v ?? undefined),
  ambiguous: z.boolean().nullish().transform((v) => v ?? undefined),
  kind: z.unknown().optional().transform((k) => { const v = typeof k === 'string' ? k.trim().toLowerCase() : ''; return (NEWS_KINDS as readonly string[]).includes(v) ? (v as (typeof NEWS_KINDS)[number]) : undefined; }),
});
export async function summarizeNews(title: string, excerpt: string, language: string) {
  return inferJson('news.summarize', summarySchema,
    `You write short original news summaries for an LGBTQ+ newsroom. ${UNTRUSTED_NOTE}
Write 1–2 neutral sentences in ${language === 'en' ? 'English' : language} using ONLY facts in the title and excerpt; do not add facts, quotes, numbers or names not present. topics: subset of rights,culture,sports,community,health,politics,world. sensitive=true when about violence, legal threats, health crises or individuals at risk (shown with care). explicit=true only when the item is unsuitable for a general audience (adult-only material or framing that objectifies people). ambiguous=true when you cannot tell. Identity, relationships, rights, culture, health and HIV reporting are suitable for a general audience. kind: one of reporting|opinion|official|community (opinion only when it is clearly commentary).`,
    wrapUntrusted(`Title: ${title}\nExcerpt: ${excerpt}`), { maxTokens: 180 });
}

/* ------------------------------------------------------------------ */
/* Safety Triage Agent — prioritises, never enforces                   */
/* ------------------------------------------------------------------ */
const triageSchema = z.object({ priority: z.number().int().min(1).max(3), category: z.string().max(40), rationale: z.string().max(240) });
export async function triageReport(reason: string, details: string, targetText: string) {
  try {
    return await inferJson('safety.triage', triageSchema,
      `You help human moderators of an LGBTQ+ community prioritise reports. priority 1 = urgent (threats, doxxing, outing, self-harm risk, child safety), 2 = normal, 3 = low. You never decide enforcement. ${UNTRUSTED_NOTE}`,
      wrapUntrusted(`Reason: ${reason}\nReporter details: ${details}\nReported content: ${targetText.slice(0, 2000)}`), { maxTokens: 120 });
  } catch (e) {
    const urgent = ['doxxing', 'outing', 'harassment', 'hate'].includes(reason);
    return { priority: urgent ? 1 : 2, category: reason, rationale: e instanceof AiUnavailable ? 'rule_based' : 'rule_based' };
  }
}

/* ------------------------------------------------------------------ */
/* Social Content Agent — drafts only; publishing is manual export     */
/* ------------------------------------------------------------------ */
const socialSchema = z.object({ body: z.string().max(2200), hashtags: z.array(z.string().max(40)).max(8), alt_text: z.string().max(400).nullable().optional() });
const PLATFORM_LIMITS: Record<string, number> = { instagram: 2200, bluesky: 300, linkedin: 3000, facebook: 2000, threads: 500, tiktok: 2200 };
export async function draftSocial(platform: string, event: { title: string; summary: string; starts_at: string; city: string; venue_name?: string | null; url: string }, locale: string, userId?: string | null) {
  const limit = PLATFORM_LIMITS[platform] ?? 500;
  const d = await inferJson('social.draft', socialSchema,
    `Draft a ${platform} post in ${langName(locale)} announcing a community event. Max ${limit} characters. Warm, concise, inclusive; no invented details, no claims about attendance. Include the link. Provide alt_text for an event image if useful. ${UNTRUSTED_NOTE}`,
    wrapUntrusted(JSON.stringify(event)), { maxTokens: 250, userId });
  d.body = d.body.slice(0, limit);
  return d;
}
