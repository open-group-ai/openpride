import { resolveSaveLinkDate, type WorkflowName } from '@openpride/shared';
import { config } from '../config.ts';
import type { PlanCtx, PlanResult, WorkflowDef } from './workflows.ts';

/**
 * The six Concierge workflows as deterministic definitions over the typed tool registry.
 * Planning uses read tools only; every write is a proposal that needs explicit confirmation.
 * Times, budgets and scheduling are computed in code, never by a model.
 */

/* ---------------------------- pure helpers ---------------------------- */

/** Default window: the coming weekend (Fri–Sun, or the current one if it is already the weekend). */
export function weekendWindow(now = new Date()): { from: string; to: string } {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay();
  const offset = day === 0 ? -2 : day === 6 ? -1 : 5 - day;
  const fri = new Date(d.getTime() + offset * 86400_000);
  const from = fri < d ? d : fri;
  const sun = new Date(fri.getTime() + 2 * 86400_000);
  return { from: from.toISOString().slice(0, 10), to: sun.toISOString().slice(0, 10) };
}
export const dayStart = (date: string) => `${date}T00:00:00.000Z`;
export const dayEnd = (date: string) => `${date}T23:59:59.999Z`;

export type ItineraryEvent = { id: string; title: string; starts_at: string | Date; ends_at: string | Date | null; is_free: boolean; cost_min: number | null; currency: string; url: string; handoff_url?: string | null; accessibility?: string[] };
export type ItinerarySlot = { eventId: string; title: string; startsAt: string; endsAt: string; endEstimated: boolean; cost: number | null; currency: string; url: string; handoffUrl: string | null; accessibility: string[] };

/**
 * Timed itinerary: chronological, non-overlapping (30-minute buffer for travel), at most `perDay`
 * events per day and `max` overall. Unknown end times are estimated as 2 h and flagged.
 */
export function buildItinerary(events: ItineraryEvent[], opts: { perDay?: number; max?: number; bufferMin?: number } = {}) {
  const perDay = opts.perDay ?? 3; const max = opts.max ?? 8; const buffer = (opts.bufferMin ?? 30) * 60_000;
  const sorted = [...events].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  const slots: ItinerarySlot[] = []; const dropped: { eventId: string; reason: 'overlap' | 'day_limit' | 'total_limit' }[] = [];
  const perDayCount = new Map<string, number>();
  let lastEnd = -Infinity;
  for (const e of sorted) {
    const start = new Date(e.starts_at).getTime();
    const endEstimated = !e.ends_at;
    const end = e.ends_at ? new Date(e.ends_at).getTime() : start + 2 * 3600_000;
    const day = new Date(start).toISOString().slice(0, 10);
    if (slots.length >= max) { dropped.push({ eventId: e.id, reason: 'total_limit' }); continue; }
    if ((perDayCount.get(day) ?? 0) >= perDay) { dropped.push({ eventId: e.id, reason: 'day_limit' }); continue; }
    if (start < lastEnd + buffer) { dropped.push({ eventId: e.id, reason: 'overlap' }); continue; }
    slots.push({ eventId: e.id, title: e.title, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), endEstimated,
      cost: e.is_free ? 0 : e.cost_min, currency: e.currency, url: e.url, handoffUrl: e.handoff_url ?? null, accessibility: e.accessibility ?? [] });
    perDayCount.set(day, (perDayCount.get(day) ?? 0) + 1);
    lastEnd = end;
  }
  const known = slots.filter((s) => s.cost != null);
  const currencies = [...new Set(slots.map((s) => s.currency))];
  return {
    slots, dropped,
    // Only a lower bound from confirmed prices; unknown prices are reported, never guessed.
    estimatedMinCost: currencies.length === 1 ? known.reduce((s, x) => s + (x.cost ?? 0), 0) : null,
    currency: currencies.length === 1 ? currencies[0] : null,
    unknownPrices: slots.length - known.length,
  };
}

/* ---------------------------- shared planning ---------------------------- */

async function searchCity(ctx: PlanCtx, input: { city?: string; from?: string; to?: string; freeOnly?: boolean; accessibleOnly?: boolean; budgetMax?: number | null; categories?: string[]; startAfter?: string; startBefore?: string; exclude?: string[] }, limit = 12) {
  const window = input.from ? { from: input.from, to: input.to ?? input.from } : weekendWindow();
  const { city } = await ctx.call('city.resolve', { city: input.city });
  const { events } = await ctx.call('city.search_events', {
    city: city?.name ?? input.city, from: dayStart(window.from), to: dayEnd(window.to < window.from ? window.from : window.to),
    freeOnly: input.freeOnly, accessibleOnly: input.accessibleOnly, budgetMax: input.budgetMax ?? null, categories: input.categories, limit,
    startAfter: input.startAfter, startBefore: input.startBefore, exclude: input.exclude?.length ? input.exclude : undefined,
  });
  const { places } = city ? await ctx.call('city.search_places', { cityId: city.id, accessibleOnly: input.accessibleOnly, limit: 6 }) : { places: [] as any[] };
  return { city, window, events: events as any[], places: places as any[] };
}

const needCity = (ctx: PlanCtx): PlanResult => ({
  outcome: 'needs_input', missing: ['city'], findings: {}, proposals: [],
  reply: ctx.t('Em que cidade?', '¿En qué ciudad?', 'Which city?'),
});

const notes = { openingHours: 'not_verified', accessibility: 'evidence_backed_only', safety: 'no_safety_claims', prices: 'confirmed_by_source_only' } as const;

/* ---------------------------- workflows ---------------------------- */

const planWeekend: WorkflowDef = {
  name: 'plan_weekend', description: 'Search the City Graph and save a timed itinerary to a private plan after confirmation.', writes: ['plans.create_private'],
  plan: async (ctx, input) => {
    if (!input.city) return needCity(ctx);
    const r = await searchCity(ctx, input);
    const it = buildItinerary(r.events, { bufferMin: input.bufferMin });
    const findings = { city: r.city, window: r.window, itinerary: it, places: r.places, alternatives: r.events.filter((e) => !it.slots.some((s) => s.eventId === e.id)).slice(0, 6), notes };
    if (!it.slots.length) {
      return { outcome: 'no_data', findings, missing: [], proposals: [],
        reply: ctx.t('Ainda não há eventos publicados que correspondam a este fim de semana. Não invento alternativas.', 'Todavía no hay eventos publicados para este fin de semana. No invento alternativas.', 'There are no published events matching this weekend yet. I will not invent alternatives.') };
    }
    const missing = input.budgetMax == null && !input.freeOnly ? ['budget'] : [];
    const title = input.title ?? `${ctx.t('Fim de semana', 'Fin de semana', 'Weekend')} · ${r.city?.name ?? input.city}`;
    return {
      outcome: 'proposed', findings, missing,
      reply: ctx.t(`Preparei um roteiro com ${it.slots.length} evento(s) e ${r.places.length} local(is) sugeridos. Confirma para o guardar num plano privado.`,
        `Preparé un itinerario con ${it.slots.length} evento(s) y ${r.places.length} lugar(es) sugeridos. Confirma para guardarlo en un plan privado.`,
        `I prepared an itinerary with ${it.slots.length} event(s) and ${r.places.length} suggested place(s). Confirm to save it as a private plan.`),
      proposals: [{ tool: 'plans.create_private', label: title, input: {
        title, startsOn: r.window.from, endsOn: r.window.to, cityId: r.city?.id ?? null, notes: '',
        items: [
          ...it.slots.map((s) => ({ kind: 'event', refId: s.eventId, note: '', startsAt: s.startsAt, endsAt: s.endsAt })),
          // Places are untimed suggestions: opening hours are not verified, so no time is invented.
          ...r.places.slice(0, 3).map((p) => ({ kind: 'place', refId: p.id, note: '', startsAt: null, endsAt: null })),
        ],
      } }],
    };
  },
};

const planWithFriends: WorkflowDef = {
  name: 'plan_with_friends', description: 'Create a private shared plan with alternatives to vote on; an invite link is created only after confirmation.', writes: ['plans.create_private', 'plans.create_invite_link'],
  plan: async (ctx, input) => {
    if (!input.city) return needCity(ctx);
    const r = await searchCity(ctx, input, 10);
    if (!r.events.length && !r.places.length) {
      return { outcome: 'no_data', findings: { city: r.city, window: r.window, notes }, missing: [], proposals: [],
        reply: ctx.t('Não encontrei eventos nem locais publicados para estas datas.', 'No encontré eventos ni lugares publicados para estas fechas.', 'I found no published events or places for these dates.') };
    }
    const title = input.title ?? `${ctx.t('Plano com amigos', 'Plan con amigos', 'Plan with friends')} · ${r.city?.name ?? input.city}`;
    return {
      outcome: 'proposed', findings: { city: r.city, window: r.window, alternatives: r.events, places: r.places, notes }, missing: [],
      reply: ctx.t(`Encontrei ${r.events.length} evento(s) e ${r.places.length} local(is) para votarem. Confirma para criar o plano privado e, se quiseres, um link de convite que expira.`,
        `Encontré ${r.events.length} evento(s) y ${r.places.length} lugar(es) para votar. Confirma para crear el plan privado y, si quieres, un enlace de invitación que caduca.`,
        `I found ${r.events.length} event(s) and ${r.places.length} place(s) to vote on. Confirm to create the private plan and, if you want, an expiring invite link.`),
      proposals: [
        { tool: 'plans.create_private', label: title, input: {
          title, startsOn: r.window.from, endsOn: r.window.to, cityId: r.city?.id ?? null, notes: '',
          items: [...r.events.map((e) => ({ kind: 'event', refId: e.id, note: '', startsAt: null, endsAt: null })),
            ...r.places.slice(0, 4).map((p) => ({ kind: 'place', refId: p.id, note: '', startsAt: null, endsAt: null }))],
        } },
        { tool: 'plans.create_invite_link', label: ctx.t('Criar link de convite', 'Crear enlace de invitación', 'Create invite link'),
          input: { planId: '$proposal:0.planId', expiresInHours: input.invite?.expiresInHours ?? 72, maxUses: input.invite?.maxUses ?? 10 } },
      ],
    };
  },
};

const exploreCity: WorkflowDef = {
  name: 'explore_city', description: 'Answer from verified City Graph data and disclose missing or stale data.', writes: [],
  plan: async (ctx, input) => {
    if (!input.city) return needCity(ctx);
    const { city } = await ctx.call('city.resolve', { city: input.city });
    if (!city) {
      return { outcome: 'no_data', findings: { city: null, notes }, missing: [], proposals: [],
        reply: ctx.t('Esta cidade ainda não tem um guia verificado no OpenPride.', 'Esta ciudad aún no tiene una guía verificada en OpenPride.', 'This city does not have a verified OpenPride guide yet.') };
    }
    const now = new Date();
    const week = { from: now.toISOString(), to: new Date(now.getTime() + 7 * 86400_000).toISOString() };
    const [{ events }, { places }, overview, { resources }] = [
      await ctx.call('city.search_events', { city: city.name, ...week, freeOnly: input.freeOnly, accessibleOnly: input.accessibleOnly, limit: 10, startAfter: input.startAfter, startBefore: input.startBefore, exclude: input.exclude?.length ? input.exclude : undefined }),
      await ctx.call('city.search_places', { cityId: city.id, accessibleOnly: input.accessibleOnly, limit: 10 }),
      await ctx.call('city.overview', { cityId: city.id }),
      await ctx.call('resources.search', { geography: undefined, q: undefined }),
    ];
    const stale = [...events, ...places, ...overview.organizations].filter((x: any) => ['stale', 'unknown'].includes(x.provenance?.freshness)).length;
    return {
      outcome: 'answered', missing: [], proposals: [],
      findings: { city, thisWeek: events, places, organizations: overview.organizations, resources: resources.filter((r: any) => ['global', city.country.toLowerCase()].includes(r.geography)).slice(0, 5),
        quality: overview.quality, freshness: overview.freshness, staleOrUnknown: stale, notes },
      reply: ctx.t(`${city.name}: ${events.length} evento(s) esta semana, ${places.length} local(is), ${overview.organizations.length} organização(ões). ${stale ? `${stale} registo(s) estão desatualizados ou sem data de verificação.` : ''} Horários de abertura não são verificados.`,
        `${city.name}: ${events.length} evento(s) esta semana, ${places.length} lugar(es), ${overview.organizations.length} organización(es). ${stale ? `${stale} registro(s) están desactualizados o sin fecha de verificación.` : ''} Los horarios de apertura no están verificados.`,
        `${city.name}: ${events.length} event(s) this week, ${places.length} place(s), ${overview.organizations.length} organization(s). ${stale ? `${stale} record(s) are stale or have no verification date.` : ''} Opening hours are not verified.`).replace(/\s+/g, ' ').trim(),
    };
  },
};

const VALID_TZ = (tz: string | null | undefined) => { if (!tz) return false; try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

const organizeEvent: WorkflowDef = {
  name: 'organize_event', description: 'Extract a reviewable organizer draft from text or a link, check duplicates and validate time/place. Never publishes.', writes: ['events.save_draft'],
  plan: async (ctx, input) => {
    const ex = await ctx.call('events.extract_draft', { text: input.text, url: input.url });
    const d = ex.draft;
    const issues: string[] = [];
    if (d.timezone && !VALID_TZ(d.timezone)) { issues.push('timezone_invalid'); d.timezone = null; }
    if (d.country && !/^[A-Za-z]{2}$/.test(d.country)) { issues.push('country_invalid'); d.country = null; }
    if (d.starts_at && Number.isNaN(Date.parse(d.starts_at))) { issues.push('start_invalid'); d.starts_at = null; }
    if (d.starts_at && Date.parse(d.starts_at) < Date.now()) issues.push('start_in_past');
    if (d.ends_at && d.starts_at && Date.parse(d.ends_at) <= Date.parse(d.starts_at)) { issues.push('ends_before_start'); d.ends_at = null; }
    const { candidates } = d.title ? await ctx.call('events.find_duplicates', { title: d.title, startsAt: d.starts_at, city: d.city }) : { candidates: [] };
    const required = ['title', 'starts_at', 'timezone', 'city', 'country', 'category'] as const;
    const missing = required.filter((k) => !d[k]);
    const findings = { draft: d, uncertain: ex.uncertain, ai: ex.ai, issues, duplicates: candidates, publish: 'never_automatic', notes };
    if (missing.length || issues.includes('start_in_past')) {
      return { outcome: 'needs_input', findings, missing: [...missing], proposals: [],
        reply: ctx.t('Preparei um rascunho, mas faltam dados ou há dúvidas. Completa-o no formulário de organizador antes de guardar.',
          'Preparé un borrador, pero faltan datos o hay dudas. Complétalo en el formulario de organizador antes de guardar.',
          'I prepared a draft, but some details are missing or uncertain. Complete it in the organizer form before saving.') };
    }
    return {
      outcome: 'proposed', findings, missing: [],
      reply: ctx.t(`Rascunho pronto${candidates.length ? ` — atenção: ${candidates.length} possível(is) duplicado(s)` : ''}. Confirmar guarda-o como rascunho privado; nada é publicado.`,
        `Borrador listo${candidates.length ? ` — atención: ${candidates.length} posible(s) duplicado(s)` : ''}. Confirmar lo guarda como borrador privado; no se publica nada.`,
        `Draft ready${candidates.length ? ` — note: ${candidates.length} possible duplicate(s)` : ''}. Confirming saves it as a private draft; nothing is published.`),
      proposals: [{ tool: 'events.save_draft', label: d.title!, input: {
        title: d.title, summary: d.summary ?? '', category: d.category, startsAt: d.starts_at, endsAt: d.ends_at ?? null, timezone: d.timezone, venueName: d.venue_name ?? null,
        city: d.city, country: String(d.country).toUpperCase(), isFree: d.is_free ?? null, sourceUrl: input.url ?? d.source_url ?? null, orgId: input.orgId ?? null,
      } }],
    };
  },
};

const findResource: WorkflowDef = {
  name: 'find_resource', description: 'Source-backed community resources with coverage, language and last verification.', writes: [],
  plan: async (ctx, input) => {
    const { resources } = await ctx.call('resources.search', { category: input.category, q: input.q, geography: input.geography, language: input.language });
    const findings = { resources, notes: { ...notes, urgentHelp: 'availability_not_verified_in_real_time', professionalAdvice: 'not_provided' } };
    if (!resources.length) {
      return { outcome: 'no_data', findings, missing: [], proposals: [],
        reply: ctx.t('Não encontrei recursos verificados para este pedido. Em perigo imediato, contacta o 112.', 'No encontré recursos verificados para esta solicitud. Si estás en peligro inmediato, llama al 112.', 'I found no verified resources for this request. If you are in immediate danger, call your local emergency number.') };
    }
    return { outcome: 'answered', findings, missing: [], proposals: [],
      reply: ctx.t(`Encontrei ${resources.length} recurso(s) com fonte e data da última verificação. A disponibilidade não é verificada em tempo real; em perigo imediato, contacta o 112.`,
        `Encontré ${resources.length} recurso(s) con fuente y fecha de la última verificación. La disponibilidad no se verifica en tiempo real; si estás en peligro inmediato, llama al 112.`,
        `I found ${resources.length} resource(s) with their source and last verification date. Availability is not checked in real time; if you are in immediate danger, call your local emergency number.`) };
  },
};

const creatorCampaign: WorkflowDef = {
  name: 'creator_campaign', description: 'Prepare a creator/community campaign draft. Sending, publishing, accepting or paying requires an enabled OpenMedia capability.', writes: [],
  plan: async (ctx, input) => {
    const cap = await ctx.call('openmedia.campaign_capability', {});
    const draft = { brief: input.brief, eventId: input.eventId ?? null, status: 'draft', label: 'sponsored_or_partnership_disclosure_required' };
    if (cap.campaigns !== 'available' || cap.accountLinking !== 'available') {
      return { outcome: 'provider_unavailable', missing: [], proposals: [], findings: { draft, capability: cap },
        reply: ctx.t('A integração de campanhas do OpenMedia ainda não está configurada. Guardei o rascunho aqui; nada foi enviado, publicado ou pago.',
          'La integración de campañas de OpenMedia aún no está configurada. Guardé el borrador aquí; no se envió, publicó ni pagó nada.',
          'OpenMedia campaign integration is not configured yet. I kept the draft here; nothing was sent, published or paid.') };
    }
    return { outcome: 'proposed', missing: [], findings: { draft, capability: cap },
      reply: ctx.t('O OpenMedia está disponível. Confirma explicitamente para enviar.', 'OpenMedia está disponible. Confirma explícitamente para enviar.', 'OpenMedia is available. Confirm explicitly to send.'),
      proposals: [{ tool: 'openmedia.publish_campaign', label: 'OpenMedia', input: { draft } }] };
  },
};

/** Calendar date (YYYY-MM-DD) of an instant in an IANA zone; null when unknown or invalid. */
function localDate(v: unknown, tz: string | null): string | null {
  if (!v) return null;
  const s = v instanceof Date ? v.toISOString() : String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) return /^\d{4}-\d{2}-\d{2}T/.test(s) ? s.slice(0, 10) : null; // wall-clock draft time
  const d = new Date(s); if (Number.isNaN(d.getTime())) return null;
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz && VALID_TZ(tz) ? tz : 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch { return null; }
}

const saveLink: WorkflowDef = {
  name: 'save_link', description: 'Turn a shared event link into a plan item through capture contract v1 ("save this for Saturday"). Nothing is saved before exact confirmation; dates are never moved.', writes: ['captures.save_to_plan'],
  plan: async (ctx, input) => {
    if (!config.features.capture) {
      return { outcome: 'provider_unavailable', findings: {}, missing: [], proposals: [],
        reply: ctx.t('Guardar links está temporariamente desligado.', 'Guardar enlaces está desactivado temporalmente.', 'Saving links is switched off for now.') };
    }
    const r = await ctx.call('captures.inspect', { url: input.url });
    if (!r.ok) {
      return { outcome: 'needs_input', findings: { error: r.error }, missing: ['url'], proposals: [],
        reply: ctx.t('Não posso usar este link (só links públicos http/https, sem dados privados). Tenta outro.', 'No puedo usar este enlace (solo enlaces públicos http/https, sin datos privados). Prueba otro.', 'I can’t use this link (only public http/https links without private data). Try another one.') };
    }
    const findings: Record<string, unknown> = { url: r.url, host: r.host, removed: r.removed, match: r.match, event: r.event, draft: r.draft, evidence: r.evidence, missing: r.missing };
    if (r.existing?.state === 'confirmed') {
      return { outcome: 'answered', findings: { ...findings, alreadySaved: r.existing.receipt }, missing: [], proposals: [],
        reply: ctx.t('Já guardaste este link num plano.', 'Ya guardaste este enlace en un plan.', 'You already saved this link to a plan.') };
    }
    const ev = r.event as any; const d = r.draft as any;
    const tz: string | null = ev?.timezone ?? d?.timezone ?? null;
    const eventDate = ev ? localDate(ev.starts_at, ev.timezone) : localDate(d?.starts_at, d?.timezone);
    const target: string | null = input.date ?? (input.when ? resolveSaveLinkDate(input.when, new Date(), tz && VALID_TZ(tz) ? tz : 'Europe/Lisbon') : eventDate);
    const dateMismatch = !!(target && eventDate && target !== eventDate);
    Object.assign(findings, { eventDate, targetDate: target, dateMismatch, notes: { dates: 'never_moved', unknown: 'stays_unknown' } });
    if (ev?.status === 'cancelled' || d?.cancelled) {
      return { outcome: 'answered', findings: { ...findings, cancelled: true }, missing: [], proposals: [],
        reply: ctx.t('A fonte indica que este evento foi cancelado, por isso não o adiciono a um plano.', 'La fuente indica que este evento fue cancelado, así que no lo añado a un plan.', 'The source says this event was cancelled, so I won’t add it to a plan.') };
    }
    const title: string | null = ev?.title ?? d?.title ?? null;
    if (!title) {
      return { outcome: 'needs_input', findings: { ...findings, captureUrl: `/capture?url=${encodeURIComponent(r.url)}` }, missing: ['title'], proposals: [],
        reply: ctx.t('Não consegui ler os detalhes desta página. Abre-a em “Guardar um evento” para escreveres o título e a data.', 'No pude leer los detalles de esta página. Ábrela en “Guardar un evento” para escribir el título y la fecha.', 'I couldn’t read details from this page. Open it in “Save an event” to add the title and date yourself.') };
    }
    const newPlanTitle = input.planId ? null : (input.title || `${title}${target ? ` · ${target}` : ''}`).slice(0, 120);
    const mismatch = dateMismatch ? ctx.t(` Atenção: o evento é a ${eventDate}, não a ${target}; não mudo a data.`, ` Atención: el evento es el ${eventDate}, no el ${target}; no cambio la fecha.`, ` Note: the event is on ${eventDate}, not ${target}; I won’t change its date.`) : '';
    const reply = ev
      ? ctx.t(`Encontrei o evento verificado “${title}”.${mismatch} Confirma para o adicionar ${input.planId ? 'ao teu plano' : 'a um plano privado novo'}.`,
          `Encontré el evento verificado “${title}”.${mismatch} Confirma para añadirlo ${input.planId ? 'a tu plan' : 'a un plan privado nuevo'}.`,
          `I found the verified event “${title}”.${mismatch} Confirm to add it to ${input.planId ? 'your plan' : 'a new private plan'}.`)
      : ctx.t(`Li da página: ${r.evidence.map((e: any) => e.field).join(', ') || 'título'}. Por saber: ${r.missing.join(', ') || '—'}.${mismatch} Confirma para guardar como nota num plano; nada é publicado.`,
          `Leí de la página: ${r.evidence.map((e: any) => e.field).join(', ') || 'título'}. Por saber: ${r.missing.join(', ') || '—'}.${mismatch} Confirma para guardarlo como nota en un plan; no se publica nada.`,
          `From the page: ${r.evidence.map((e: any) => e.field).join(', ') || 'title'}. Still unknown: ${r.missing.join(', ') || '—'}.${mismatch} Confirm to save it as a note in a plan; nothing is published.`);
    return {
      outcome: 'proposed', findings, missing: [], reply,
      proposals: [{ tool: 'captures.save_to_plan', label: newPlanTitle ?? title, input: {
        url: r.url, planId: input.planId ?? null, newPlanTitle, startsOn: input.planId ? null : target,
        eventId: r.match?.eventId ?? null, draft: r.match ? null : r.draft, evidence: r.evidence,
      } }],
    };
  },
};

/** Deterministic wording for a decision option (no model): availability, requirement types, unknown facts. */
function optionLine(ctx: PlanCtx, o: any, showCounts: boolean): string {
  const name = o.title ?? ctx.t('Opção removida', 'Opción eliminada', 'Removed option');
  if (!o.available) {
    const why = ({ cancelled: ctx.t('cancelado', 'cancelado', 'cancelled'), removed: ctx.t('já não está no plano ou não é público', 'ya no está en el plan o no es público', 'no longer in the plan or not public'),
      replaced: ctx.t('substituído', 'sustituido', 'replaced'), past: ctx.t('já começou', 'ya empezó', 'already started') } as Record<string, string>)[o.unavailable_reason] ?? '';
    return `${name}: ${ctx.t('indisponível', 'no disponible', 'unavailable')} (${why})`;
  }
  const type = (x: string) => ({ time: ctx.t('horário', 'horario', 'time'), budget: ctx.t('orçamento', 'presupuesto', 'budget'), access: ctx.t('acesso sem degraus', 'acceso sin escalones', 'step-free access') } as Record<string, string>)[x] ?? x;
  const parts: string[] = [];
  if (showCounts && o.counts) parts.push(ctx.t(`${o.counts.yes} sim, ${o.counts.maybe} talvez, ${o.counts.no} não`, `${o.counts.yes} sí, ${o.counts.maybe} quizás, ${o.counts.no} no`, `${o.counts.yes} yes, ${o.counts.maybe} maybe, ${o.counts.no} no`));
  // Fit wording only when the API made fit visible (fits_all is null below the privacy threshold).
  if (o.fits_all === true) parts.push(ctx.t('serve a todos os requisitos', 'cumple todos los requisitos', 'fits everyone’s requirements'));
  else if (o.fits_all === false && o.affected?.length) parts.push(ctx.t(`afetado por um requisito de ${o.affected.map(type).join(', ')}`, `afectado por un requisito de ${o.affected.map(type).join(', ')}`, `affected by a ${o.affected.map(type).join(', ')} requirement`));
  else if (o.fits_all === false) parts.push(ctx.t('não serve a todos os requisitos', 'no cumple todos los requisitos', 'does not fit everyone’s requirements'));
  if (o.changed) parts.push(ctx.t('mudou desde que foi escolhido', 'cambió desde que se eligió', 'changed since it was shortlisted'));
  if (o.unknown?.length) parts.push(ctx.t(`por saber: ${o.unknown.join(', ')}`, `por saber: ${o.unknown.join(', ')}`, `unknown: ${o.unknown.join(', ')}`));
  parts.push(ctx.t(`fonte ${o.source?.provider ?? '?'}, ${o.source?.freshness}`, `fuente ${o.source?.provider ?? '?'}, ${o.source?.freshness}`, `source ${o.source?.provider ?? '?'}, ${o.source?.freshness}`));
  return `${name}: ${parts.join('; ')}`;
}

const seriesDate: WorkflowDef = {
  name:'series_date', description:'Choose a result from POST /api/v1/concierge/series-dates. Confirm its digest to save to your own plan.', writes:['plans.series_save'],
  plan: async (ctx,input) => {
    const date = await ctx.call('plans.series_check',input);
    if (!date) return { outcome:'no_data', findings:{}, missing:[], proposals:[],
      reply:ctx.t('Procura de novo uma data disponível.', 'Vuelve a buscar una fecha disponible.', 'Search again for an available date.') };
    const label = `${date.startsAt} · ${input.timezone} · ${input.planId}`;
    return { outcome:'proposed', findings:date, missing:[], proposals:[{ tool:'plans.series_save',label,input }],
      reply:ctx.t('Guardar no plano sem reservar?', '¿Guardar en el plan sin reservar?', 'Save to the plan without booking?') + ' ' + label };
  },
};

const decidePlan: WorkflowDef = {
  name: 'decide_plan', description: 'Summarize a plan decision round from aggregates only and, for the plan owner, propose confirming one option. Nothing changes before exact confirmation; no inference is used.', writes: ['plans.decision_confirm'],
  plan: async (ctx, input) => {
    const s = await ctx.call('plans.decision_summary', { planId: input.planId });
    if (!s.found) return { outcome: 'no_data', findings: {}, missing: [], proposals: [], reply: ctx.t('Não encontrei este plano.', 'No encontré este plan.', 'I couldn’t find this plan.') };
    const v = s.view;
    if (!v.round) {
      return { outcome: 'no_data', findings: { planId: input.planId }, missing: [], proposals: [],
        reply: ctx.t('Este plano ainda não tem uma decisão em grupo. Abre “Decidir em grupo” no plano para escolher as opções.', 'Este plan aún no tiene una decisión en grupo. Abre “Decidir en grupo” en el plan para elegir las opciones.', 'This plan has no group decision yet. Open “Decide together” on the plan to pick the options.') };
    }
    const p = v.participation;
    const findings = {
      planId: input.planId, round: { id: v.round.id, state: v.round.state, deadline: v.round.deadline, minResponses: v.round.min_responses }, participation: p,
      options: v.options.map((o: any) => ({ id: o.id, title: o.title, available: o.available, unavailableReason: o.unavailable_reason, changed: o.changed, unknown: o.unknown,
        fitsAll: o.fits_all, counts: o.counts, affected: o.affected, source: o.source })),
      recommendedOptionId: v.recommended_option_id, receipt: v.round.receipt,
      notes: { privacy: 'aggregates_only', threshold: p.threshold, inference: 'not_used', unknown: 'stays_unknown' },
    };
    const head = ctx.t(`${p.responded} de ${p.eligible} responderam.`, `${p.responded} de ${p.eligible} respondieron.`, `${p.responded} of ${p.eligible} responded.`);
    const hidden = p.aggregates_visible ? '' : p.suppressed
      ? ctx.t(' Alguém saiu desta decisão, por isso os totais ficam ocultos até ao fim, para proteger as respostas dessa pessoa.', ' Alguien salió de esta decisión, así que los totales quedan ocultos hasta el final para proteger sus respuestas.', ' Someone left this decision, so totals stay hidden to protect their answers.')
      : ctx.t(` Os totais e os requisitos só aparecem quando ${p.threshold} outras pessoas responderem, para proteger respostas individuais.`, ` Los totales y los requisitos solo aparecen cuando respondan otras ${p.threshold} personas, para proteger las respuestas individuales.`, ` Totals and requirement fit appear once ${p.threshold} other people respond, to protect individual answers.`);
    const lines = v.options.map((o: any) => optionLine(ctx, o, p.aggregates_visible)).join(' · ');
    const summary = `${head}${hidden} ${lines}`;
    if (v.round.state === 'confirmed') return { outcome: 'answered', findings, missing: [], proposals: [], reply: ctx.t(`Este plano já foi confirmado. ${summary}`, `Este plan ya está confirmado. ${summary}`, `This plan is already confirmed. ${summary}`) };
    if (v.round.state === 'cancelled' || !v.round.can_confirm) return { outcome: 'answered', findings, missing: [], proposals: [], reply: summary };
    const pick = input.optionId ? v.options.find((o: any) => o.id === input.optionId) : v.options.find((o: any) => o.id === v.recommended_option_id);
    if (!pick) {
      return { outcome: 'needs_input', findings, missing: ['optionId'], proposals: [],
        reply: `${summary} ${ctx.t('Escolhe a opção a confirmar.', 'Elige la opción que quieres confirmar.', 'Choose the option to confirm.')}` };
    }
    if (!pick.available) return { outcome: 'answered', findings, missing: [], proposals: [], reply: `${summary} ${ctx.t('Essa opção está indisponível.', 'Esa opción no está disponible.', 'That option is unavailable.')}` };
    if (!p.enough_responses) {
      return { outcome: 'answered', findings, missing: [], proposals: [],
        reply: `${summary} ${ctx.t(`São precisas pelo menos ${v.round.min_responses} respostas para confirmar.`, `Se necesitan al menos ${v.round.min_responses} respuestas para confirmar.`, `At least ${v.round.min_responses} responses are needed to confirm.`)}` };
    }
    return {
      outcome: 'proposed', findings, missing: [],
      reply: `${summary} ${ctx.t(`Confirma para fixar “${pick.title}” no plano; as outras opções da lista saem do plano.`, `Confirma para fijar “${pick.title}” en el plan; las demás opciones de la lista salen del plan.`, `Confirm to lock in “${pick.title}”; the other shortlisted options leave the plan.`)}`,
      proposals: [{ tool: 'plans.decision_confirm', label: pick.title ?? '', input: { planId: input.planId, roundId: v.round.id, optionId: pick.id, expectedRevision: v.plan_revision } }],
    };
  },
};

export const WORKFLOWS: Record<WorkflowName, WorkflowDef> = {
  plan_weekend: planWeekend, plan_with_friends: planWithFriends, explore_city: exploreCity,
  organize_event: organizeEvent, find_resource: findResource, creator_campaign: creatorCampaign, save_link: saveLink, decide_plan: decidePlan, series_date:seriesDate,
};
