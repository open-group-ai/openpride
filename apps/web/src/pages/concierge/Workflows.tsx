import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, Circle, Clapperboard, ExternalLink, LifeBuoy, Link2, Loader2, MapPin, Megaphone, PlayCircle, RotateCcw, ShieldCheck, Users, XCircle, type LucideIcon } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '@openpride/shared';
import { ApiError, get, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { fmtDateTime, fmtMoney, fmtRelative, fmtTime, rangeWord } from '../../lib/format';
import type { Place, Provenance, WorkflowProposal, WorkflowRun, WorkflowState } from '../../lib/types';
import { TrustBadge } from '../../components/Provenance';
import { CopyButton, DemoBadge, Field, SignInPrompt, Spinner } from '../../components/ui';
import { PlaceCard } from '../cities/shared';
import { track } from '../../lib/analytics';

export const WORKFLOWS = ['save_link', 'plan_weekend', 'plan_with_friends', 'explore_city', 'find_resource', 'organize_event', 'creator_campaign'] as const;
const WHEN = ['today', 'tomorrow', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WorkflowName = (typeof WORKFLOWS)[number];
const ICONS: Record<WorkflowName, LucideIcon> = { save_link: Link2, plan_weekend: CalendarDays, plan_with_friends: Users, explore_city: MapPin, find_resource: LifeBuoy, organize_event: Megaphone, creator_campaign: Clapperboard };

/** One tappable card per guide: icon, name, one-line blurb. Signed-out visitors go to sign-up and come back to the guide. */
function GuideGrid({ onSelect, caps }: { onSelect?: (w: WorkflowName) => void; caps: ReturnType<typeof useCapabilities> }) {
  const { t } = useApp();
  const inner = (w: WorkflowName) => {
    const Icon = ICONS[w];
    return <>
      <span className="w-11 h-11 shrink-0 rounded-[14px] bg-accent-soft text-accent flex items-center justify-center transition-transform duration-200 group-hover:scale-105" aria-hidden><Icon size={21} /></span>
      <span className="min-w-0 flex-1">
        <span className="font-bold text-[16px] flex flex-wrap items-center gap-x-2 gap-y-1">{t(`workflows.name.${w}`)}<CapBadge name={w} caps={caps} /></span>
        <span className="block text-sub text-[14px] leading-snug">{t(`workflows.blurb.${w}`)}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="text-sub shrink-0 transition-transform group-hover:translate-x-0.5" />
    </>;
  };
  const cls = 'card group w-full h-full p-4 flex items-center gap-3.5 text-left hover:border-sub/40 hover:bg-bg2 transition-colors';
  return (
    <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 mt-4">
      {WORKFLOWS.filter((w) => capState(w, caps).state !== 'unavailable').map((w) => (
        <li key={w} className="min-w-0">
          {onSelect
            ? <button type="button" className={cls} onClick={() => onSelect(w)}>{inner(w)}</button>
            : <Link className={cls} to={`/signup?next=${encodeURIComponent(`/concierge?workflow=${w}`)}`}>{inner(w)}</Link>}
        </li>
      ))}
    </ul>
  );
}

export const isWorkflow = (s: string | null | undefined): s is WorkflowName => !!s && (WORKFLOWS as readonly string[]).includes(s);

/** External capabilities each workflow depends on (as registered in /concierge/tools). */
const DEPENDS: Partial<Record<WorkflowName, { tool: string; required: boolean }[]>> = {
  organize_event: [{ tool: 'events.extract_draft', required: false }],
  creator_campaign: [{ tool: 'openmedia.campaign_capability', required: true }, { tool: 'openmedia.publish_campaign', required: true }],
};
type Tool = { name: string; provider: string; capabilityStatus: string };
const BUSY: WorkflowState[] = ['planning', 'executing', 'verifying'];
const REPLANNABLE = ['plan_weekend', 'plan_with_friends', 'explore_city'];

/** Structured replanning: set events aside, change the start-time window, budget or travel buffer. Deterministic; nothing is written. */
function Replan({ run, onReplanned }: { run: WorkflowRun; onReplanned: (r: WorkflowRun) => void }) {
  const { t, locale, errorText } = useApp();
  const f = run.output!.findings;
  const inp = run.input as Record<string, any>;
  const shown: { id: string; title: string; starts_at: string }[] = [
    ...(f.itinerary?.slots ?? []).map((s: any) => ({ id: s.eventId, title: s.title, starts_at: s.startsAt })),
    ...(f.thisWeek ?? []), ...(run.workflow === 'plan_with_friends' ? f.alternatives ?? [] : []),
  ].filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i);
  const [aside, setAside] = useState<string[]>([]);
  const [after, setAfter] = useState<string>(inp.startAfter ?? '');
  const [before, setBefore] = useState<string>(inp.startBefore ?? '');
  const [budget, setBudget] = useState<string>(inp.budgetMax != null ? String(inp.budgetMax) : '');
  const [buffer, setBuffer] = useState<string>(inp.bufferMin != null ? String(inp.bufferMin) : '30');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    const patch: Record<string, unknown> = { exclude: [...new Set([...(inp.exclude ?? []), ...aside])], startAfter: after || null, startBefore: before || null };
    if (run.workflow === 'plan_weekend') { patch.budgetMax = budget === '' ? null : Number(budget); patch.bufferMin = Number(buffer || 30); }
    try { const r = await post<{ run: WorkflowRun }>(`/concierge/runs/${run.id}/replan`, { input: patch, locale }); setAside([]); onReplanned(r.run); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <details className="card p-4 text-[14px]">
      <summary className="cursor-pointer font-semibold min-h-[32px] inline-flex items-center gap-2"><RotateCcw size={16} aria-hidden />{t('workflows.replan.open')}</summary>
      <div className="flex flex-col gap-3 mt-3">
        <p className="hint">{t('workflows.replan.hint')}</p>
        {shown.length > 0 && <fieldset className="flex flex-col gap-1">
          <legend className="label mb-1">{t('workflows.replan.setAside')}</legend>
          {shown.map((e) => <label key={e.id} className="check items-start"><input type="checkbox" checked={aside.includes(e.id)} onChange={(x) => setAside((s) => x.target.checked ? [...s, e.id] : s.filter((y) => y !== e.id))} />
            <span className="break-words min-w-0">{e.title} <span className="text-sub">· {fmtDateTime(e.starts_at, locale)}</span></span></label>)}
        </fieldset>}
        {(inp.exclude?.length ?? 0) > 0 && <p className="hint">{t('workflows.replan.alreadyAside', { n: inp.exclude.length })}</p>}
        <div className="grid grid-cols-2 gap-3 items-end">
          <Field label={t('discover.startAfter')}>{(p) => <input {...p} type="time" step={900} className="input" value={after} onChange={(e) => setAfter(e.target.value)} />}</Field>
          <Field label={t('discover.startBefore')}>{(p) => <input {...p} type="time" step={900} className="input" value={before} onChange={(e) => setBefore(e.target.value)} />}</Field>
          {run.workflow === 'plan_weekend' && <>
            <Field label={t('workflows.f.budget')}>{(p) => <input {...p} type="number" min={0} inputMode="numeric" className="input" value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
            <Field label={t('workflows.replan.buffer')}>{(p) => <input {...p} type="number" min={0} max={240} step={5} inputMode="numeric" className="input" value={buffer} onChange={(e) => setBuffer(e.target.value)} />}</Field>
          </>}
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="btn btn-primary self-start" disabled={busy} onClick={go}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <RotateCcw size={18} aria-hidden />}{t('workflows.replan.go')}</button>
      </div>
    </details>
  );
}

function useCapabilities() {
  const q = useQuery<{ tools: Tool[] }>('/concierge/tools');
  return useMemo(() => {
    const m = new Map<string, Tool>();
    for (const tl of q.data?.tools ?? []) m.set(tl.name, tl);
    return { loaded: !!q.data, get: (n: string) => m.get(n) };
  }, [q.data]);
}

/** Truthful capability state for a workflow: 'ok' | 'degraded' (optional provider missing) | 'unavailable'. */
function capState(name: WorkflowName, caps: ReturnType<typeof useCapabilities>) {
  const deps = DEPENDS[name] ?? [];
  const missing = deps.filter((d) => { const tl = caps.get(d.tool); return tl && tl.capabilityStatus !== 'internal' && tl.capabilityStatus !== 'available'; });
  if (!caps.loaded || !missing.length) return { state: 'ok' as const, providers: [] as string[] };
  const providers = [...new Set(missing.map((d) => caps.get(d.tool)!.provider))];
  return { state: missing.some((d) => d.required) ? ('unavailable' as const) : ('degraded' as const), providers };
}

function CapBadge({ name, caps }: { name: WorkflowName; caps: ReturnType<typeof useCapabilities> }) {
  const { t } = useApp();
  const c = capState(name, caps);
  if (c.state === 'ok') return null;
  return c.state === 'unavailable'
    ? <span className="badge badge-warn">{t('workflows.cap.unavailable', { provider: c.providers.join(', ') })}</span>
    : <span className="badge">{t('workflows.cap.degraded', { provider: c.providers.join(', ') })}</span>;
}

/* ------------------------------ forms ------------------------------ */

type Prefill = { city?: string; url?: string; when?: string };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function nextWeekend() {
  const now = new Date(); const dow = now.getDay();
  const fri = addDays(now, dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow);
  return { from: ymd(fri), to: ymd(addDays(fri, 2)) };
}

function WorkflowForm({ name, prefill, onStarted }: { name: WorkflowName; prefill: Prefill; onStarted: (r: WorkflowRun) => void }) {
  const { t, locale, errorText } = useApp();
  const wk = useMemo(nextWeekend, []);
  const [f, setF] = useState<Record<string, string | boolean>>({ city: prefill.city ?? '', from: wk.from, to: wk.to, budgetMax: '', freeOnly: false, accessibleOnly: false, title: '', text: '', url: prefill.url ?? '', when: prefill.when ?? '', category: '', q: '', language: '', brief: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const str = (k: string) => String(f[k] ?? '').trim();

  function input(): Record<string, unknown> | string {
    const city = str('city') || undefined;
    const flags = { freeOnly: f.freeOnly || undefined, accessibleOnly: f.accessibleOnly || undefined };
    switch (name) {
      case 'plan_weekend': {
        if (str('from') && str('to') && str('to') < str('from')) return t('workflows.err.dates');
        const b = str('budgetMax');
        return { city, from: str('from') || undefined, to: str('to') || undefined, budgetMax: b === '' ? undefined : Number(b), title: str('title') || undefined, ...flags };
      }
      case 'plan_with_friends':
        if (str('from') && str('to') && str('to') < str('from')) return t('workflows.err.dates');
        return { city, from: str('from') || undefined, to: str('to') || undefined, title: str('title') || undefined, ...flags };
      case 'explore_city': return { city, ...flags };
      case 'find_resource': return { category: str('category') || undefined, q: str('q') || undefined, language: str('language') || undefined };
      case 'organize_event':
        if (!str('text') && !str('url')) return t('workflows.err.textOrUrl');
        if (str('url') && !/^https?:\/\/\S+$/.test(str('url'))) return t('workflows.err.url');
        return { text: str('text') || undefined, url: str('url') || undefined };
      case 'creator_campaign':
        if (str('brief').length < 5) return t('workflows.err.brief');
        return { brief: str('brief') };
      case 'save_link':
        if (!/^https?:\/\/\S+$/.test(str('url'))) return t('workflows.err.url');
        return { url: str('url'), when: str('when') || undefined };
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const i = input();
    if (typeof i === 'string') { setErr(i); return; }
    setErr(null); setBusy(true);
    try {
      const r = await post<{ run: WorkflowRun }>(`/concierge/workflows/${name}`, { input: i, locale, idempotencyKey: crypto.randomUUID() });
      track('workflow_started');
      onStarted(r.run);
    } catch (x) {
      setErr(x instanceof ApiError && x.code === 'invalid_input' ? t('workflows.err.invalid') : errorText(x));
    } finally { setBusy(false); }
  }

  const cityField = <Field label={t('workflows.f.city')} hint={t('workflows.f.cityHint')}>{(p) => <input {...p} className="input" value={String(f.city)} maxLength={80} onChange={(e) => set('city', e.target.value)} />}</Field>;
  const dates = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label={t('workflows.f.from')}>{(p) => <input {...p} type="date" className="input" value={String(f.from)} onChange={(e) => set('from', e.target.value)} />}</Field>
      <Field label={t('workflows.f.to')}>{(p) => <input {...p} type="date" className="input" value={String(f.to)} onChange={(e) => set('to', e.target.value)} />}</Field>
    </div>
  );
  const flags = (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      <label className="check"><input type="checkbox" checked={!!f.freeOnly} onChange={(e) => set('freeOnly', e.target.checked)} />{t('workflows.f.freeOnly')}</label>
      <label className="check"><input type="checkbox" checked={!!f.accessibleOnly} onChange={(e) => set('accessibleOnly', e.target.checked)} />{t('workflows.f.accessibleOnly')}</label>
    </div>
  );
  const title = <Field label={t('workflows.f.title')}>{(p) => <input {...p} className="input" value={String(f.title)} maxLength={120} onChange={(e) => set('title', e.target.value)} />}</Field>;

  return (
    <form className="card p-5 flex flex-col gap-4" onSubmit={submit} noValidate>
      {name === 'plan_weekend' && <>{cityField}{dates}
        <Field label={t('workflows.f.budget')} hint={t('workflows.f.budgetHint')}>{(p) => <input {...p} type="number" min={0} max={10000} inputMode="decimal" className="input" value={String(f.budgetMax)} onChange={(e) => set('budgetMax', e.target.value)} />}</Field>
        {flags}{title}</>}
      {name === 'plan_with_friends' && <>{cityField}{dates}{flags}{title}<p className="hint">{t('workflows.f.friendsHint')}</p></>}
      {name === 'explore_city' && <>{cityField}{flags}</>}
      {name === 'find_resource' && <>
        <Field label={t('resources.category')}>{(p) => (
          <select {...p} className="input" value={String(f.category)} onChange={(e) => set('category', e.target.value)}>
            <option value="">{t('workflows.f.anyCategory')}</option>
            {RESOURCE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`resources.cat.${c}`)}</option>)}
          </select>)}</Field>
        <Field label={t('workflows.f.q')}>{(p) => <input {...p} className="input" value={String(f.q)} maxLength={80} onChange={(e) => set('q', e.target.value)} />}</Field>
        <Field label={t('workflows.f.language')} hint={t('workflows.f.languageHint')}>{(p) => <input {...p} className="input" value={String(f.language)} maxLength={10} onChange={(e) => set('language', e.target.value)} />}</Field>
      </>}
      {name === 'organize_event' && <>
        <Field label={t('workflows.f.text')} hint={t('workflows.f.textHint')}>{(p) => <textarea {...p} rows={6} className="input" value={String(f.text)} maxLength={12000} onChange={(e) => set('text', e.target.value)} />}</Field>
        <Field label={t('workflows.f.url')}>{(p) => <input {...p} type="url" className="input" value={String(f.url)} maxLength={500} placeholder="https://" onChange={(e) => set('url', e.target.value)} />}</Field>
      </>}
      {name === 'save_link' && <>
        <Field label={t('workflows.f.link')} hint={t('workflows.f.linkHint')} required>{(p) => <input {...p} type="url" className="input" value={String(f.url)} maxLength={2048} placeholder="https://" onChange={(e) => set('url', e.target.value)} />}</Field>
        <Field label={t('workflows.f.when')} hint={t('workflows.f.whenHint')}>{(p) => (
          <select {...p} className="input" value={String(f.when)} onChange={(e) => set('when', e.target.value)}>
            <option value="">{t('workflows.when.event')}</option>
            {WHEN.map((w) => <option key={w} value={w}>{t(`workflows.when.${w}`)}</option>)}
          </select>)}</Field>
      </>}
      {name === 'creator_campaign' && (
        <Field label={t('workflows.f.brief')} hint={t('workflows.f.briefHint')} required>{(p) => <textarea {...p} rows={5} className="input" value={String(f.brief)} maxLength={2000} onChange={(e) => set('brief', e.target.value)} />}</Field>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <PlayCircle size={18} aria-hidden />}{t('workflows.run')}</button>
        <span className="hint">{t('workflows.readOnlyFirst')}</span>
      </div>
    </form>
  );
}

/* ------------------------------ run view ------------------------------ */

const STATE_STYLE: Record<WorkflowState, string> = {
  planning: '', awaiting_confirmation: 'badge-accent', executing: '', verifying: '', completed: 'badge-ok', failed: 'badge-danger', cancelled: '',
};
export function StateBadge({ s }: { s: WorkflowState }) {
  const { t } = useApp();
  return <span className={`badge ${STATE_STYLE[s] ?? ''}`}>{BUSY.includes(s) && <Loader2 size={12} className="animate-spin" aria-hidden />}{t(`workflows.state.${s}`)}</span>;
}

const STEP_STYLE: Record<string, string> = { succeeded: 'badge-ok', failed: 'badge-danger', running: '', pending: '', skipped: '' };
function StepBadge({ s }: { s: string }) {
  const { t } = useApp();
  const k = `workflows.step.${s}`;
  return <span className={`badge ${STEP_STYLE[s] ?? ''}`}>{t(k) === k ? s : t(k)}</span>;
}

const PIPELINE: WorkflowState[] = ['planning', 'awaiting_confirmation', 'executing', 'verifying', 'completed'];
function Progress({ run }: { run: WorkflowRun }) {
  const { t } = useApp();
  const noWrites = !run.output?.proposals?.length && run.state === 'completed';
  const steps = noWrites ? (['planning', 'completed'] as WorkflowState[]) : PIPELINE;
  const idx = run.state === 'failed' || run.state === 'cancelled' ? -1 : steps.indexOf(run.state);
  return (
    <ol className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]" aria-label={t('workflows.progress')}>
      {steps.map((s, i) => {
        const done = idx > i || run.state === 'completed';
        const cur = idx === i && run.state !== 'completed';
        return (
          <li key={s} className={`inline-flex items-center gap-1.5 ${cur ? 'font-bold text-ink' : done ? 'text-ok' : 'text-sub'}`} aria-current={cur ? 'step' : undefined}>
            {done ? <CheckCircle2 size={14} aria-hidden /> : cur ? <Loader2 size={14} className={BUSY.includes(s) ? 'animate-spin' : ''} aria-hidden /> : <Circle size={14} aria-hidden />}
            {t(`workflows.state.${s}`)}
          </li>
        );
      })}
    </ol>
  );
}

type WfEvent = { id: string; slug: string; title: string; starts_at: string; venue_name: string | null; city: string; is_free: boolean; cost_min: number | null; currency: string; is_demo: boolean; provenance?: Provenance };
function EventList({ events }: { events: WfEvent[] }) {
  const { t, locale } = useApp();
  return (
    <ul className="flex flex-col gap-2">
      {events.map((e) => (
        <li key={e.id} className="card px-4 py-3 flex flex-col gap-1 min-w-0">
          <span className="flex flex-wrap items-center gap-2"><Link to={`/events/${e.slug}`} className="font-semibold hover:underline break-words">{e.title}</Link><DemoBadge show={e.is_demo} /></span>
          <span className="text-sub text-[13px]">{fmtDateTime(e.starts_at, locale)}{e.venue_name ? ` · ${e.venue_name}` : ''} · {e.is_free ? t('event.free') : e.cost_min != null ? fmtMoney(e.cost_min, e.currency, locale) : t('event.checkPrice')}</span>
          {e.provenance && <TrustBadge p={e.provenance} />}
        </li>
      ))}
    </ul>
  );
}

function Itinerary({ it, events }: { it: any; events: WfEvent[] }) {
  const { t, locale } = useApp();
  const byId = new Map(events.map((e) => [e.id, e]));
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {it.slots.map((s: any) => (
          <li key={s.eventId} className="card px-4 py-3 text-[14px] flex flex-col gap-0.5 min-w-0">
            <span className="font-semibold break-words">{byId.get(s.eventId) ? <Link to={`/events/${byId.get(s.eventId)!.slug}`} className="hover:underline">{s.title}</Link> : s.title}</span>
            <span className="text-sub text-[13px]">{fmtDateTime(s.startsAt, locale)} {rangeWord(locale)} {fmtDateTime(s.endsAt, locale)}{s.endEstimated ? ` (${t('workflows.endEstimated')})` : ''}
              {' · '}{s.cost === 0 ? t('event.free') : s.cost != null ? fmtMoney(s.cost, s.currency, locale) : t('event.checkPrice')}</span>
          </li>
        ))}
      </ol>
      <p className="hint">
        {it.estimatedMinCost != null && it.currency ? t('workflows.minCost', { cost: fmtMoney(it.estimatedMinCost, it.currency, locale) }) : ''}
        {it.unknownPrices > 0 ? ` ${t('workflows.unknownPrices', { n: it.unknownPrices })}` : ''}
        {it.dropped?.length > 0 ? ` ${t('workflows.dropped', { n: it.dropped.length })}` : ''}
      </p>
    </div>
  );
}

function Findings({ name, f }: { name: string; f: Record<string, any> }) {
  const { t } = useApp();
  const events: WfEvent[] = [...(f.thisWeek ?? []), ...(f.alternatives ?? [])];
  const h = (k: string) => <h4 className="font-bold text-[15px] mt-2">{t(k)}</h4>;
  return (
    <div className="flex flex-col gap-2 min-w-0">
      {f.city && <p className="text-[14px]">{t('workflows.cityFound')} <Link to={`/cities/${f.city.slug}`} className="link font-semibold">{f.city.name}</Link>{f.city.is_demo && <> <DemoBadge show /></>}</p>}
      {f.quality && <p className="hint">{t('workflows.quality', { score: f.quality.score })}</p>}
      {f.itinerary?.slots?.length > 0 && <>{h('workflows.itinerary')}<Itinerary it={f.itinerary} events={events} /></>}
      {f.thisWeek?.length > 0 && <>{h('cities.sec.week')}<EventList events={f.thisWeek} /></>}
      {f.alternatives?.length > 0 && <>{h(name === 'plan_with_friends' ? 'workflows.candidates' : 'workflows.alternatives')}<EventList events={f.alternatives} /></>}
      {f.places?.length > 0 && <>{h('cities.sec.places')}<ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{(f.places as Place[]).map((p) => <PlaceCard key={p.id} p={p} />)}</ul></>}
      {f.resources?.length > 0 && <>{h('cities.sec.resources')}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{f.resources.map((r: any) => (
          <li key={r.id} className="card p-4 flex flex-col gap-1.5 min-w-0 text-[14px]">
            <span className="font-bold flex flex-wrap items-center gap-2 break-words">{r.name}<DemoBadge show={r.is_demo} /></span>
            <span className="text-sub line-clamp-2">{r.description}</span>
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 self-start">{t('resources.visit')}<ExternalLink size={12} aria-hidden /></a>
            {r.provenance && <TrustBadge p={r.provenance} />}
          </li>))}</ul></>}
      {f.draft && name === 'organize_event' && <>{h('workflows.draft')}
        <dl className="card p-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px] min-w-0">
          {(['title', 'starts_at', 'ends_at', 'timezone', 'venue_name', 'city', 'country', 'category'] as const).map((k) => (
            <div key={k} className="contents"><dt className="text-sub">{t(`workflows.d.${k}`)}</dt>
              <dd className={`break-words ${f.uncertain?.includes(k) ? 'text-warn font-semibold' : ''}`}>{f.draft[k] ?? '…'}{f.uncertain?.includes(k) ? ` (${t('workflows.uncertain')})` : ''}</dd></div>
          ))}
        </dl>
        {f.ai === false && <p className="hint">{t('workflows.ruleBased')}</p>}
        {f.issues?.length > 0 && <ul className="notice notice-warn text-[14px] list-disc pl-8">{f.issues.map((i: string) => <li key={i}>{t(`workflows.issue.${i}`) === `workflows.issue.${i}` ? i : t(`workflows.issue.${i}`)}</li>)}</ul>}
        {f.duplicates?.length > 0 && <div className="notice notice-warn text-[14px]"><p className="font-semibold">{t('workflows.duplicates', { n: f.duplicates.length })}</p>
          <ul className="mt-1">{f.duplicates.map((d: any) => <li key={d.id}><Link to={`/events/${d.slug}`} className="link">{d.title}</Link> · {d.city}</li>)}</ul></div>}
        <p className="hint">{t('workflows.neverPublish')} <Link to="/organize/events/new" state={{ workflowDraft: f.draft, uncertain: f.uncertain ?? [] }} className="link">{t('workflows.openForm')}</Link></p>
      </>}
      {name === 'save_link' && <SaveLinkFindings f={f} />}
      {f.draft && name === 'creator_campaign' && <>{h('workflows.draft')}
        <p className="card p-4 text-[14px] whitespace-pre-line break-words">{f.draft.brief}</p>
        <p className="hint">{t('workflows.disclosure')}</p>
        {f.capability && <ul className="text-[14px] flex flex-col gap-0.5">{Object.entries(f.capability).map(([k, v]) => <li key={k}>{t(`workflows.capKey.${k}`)}: <span className={v === 'available' ? 'text-ok font-semibold' : 'text-warn font-semibold'}>{t(`workflows.capStatus.${v}`) === `workflows.capStatus.${v}` ? String(v) : t(`workflows.capStatus.${v}`)}</span></li>)}</ul>}
      </>}
    </div>
  );
}

/** What the capture contract found for a shared link: verified event or draft facts with their source, and what stays unknown. */
function SaveLinkFindings({ f }: { f: Record<string, any> }) {
  const { t, locale } = useApp();
  const src = (field: string) => (f.evidence ?? []).find((e: any) => e.field === field)?.source as string | undefined;
  return (
    <div className="flex flex-col gap-2 min-w-0 text-[14px]">
      {f.host && <p className="break-words">{t('workflows.link.site')} <span className="font-semibold">{f.host}</span>{f.removed?.length > 0 && <span className="text-sub"> · {t('workflows.link.removed', { n: f.removed.length })}</span>}</p>}
      {f.event && (
        <div className="card p-4 flex flex-col gap-1 min-w-0">
          <span className="badge badge-ok self-start">{t('workflows.link.verified')}</span>
          <Link to={`/events/${f.event.slug}`} className="link font-bold break-words">{f.event.title}</Link>
          <span className="text-sub">{fmtDateTime(f.event.starts_at, locale)}{f.event.venue_name ? ` · ${f.event.venue_name}` : ''}{f.event.city ? ` · ${f.event.city}` : ''}</span>
        </div>
      )}
      {!f.event && f.draft && (
        <dl className="card p-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 min-w-0">
          {(['title', 'starts_at', 'venue', 'price'] as const).map((k) => (
            <div key={k} className="contents"><dt className="text-sub">{t(`workflows.link.f.${k}`)}</dt>
              <dd className="break-words">{f.draft[k] ?? <span className="text-sub">{t('workflows.link.unknown')}</span>}{f.draft[k] && src(k) ? <span className="hint"> · {t(`workflows.link.src.${src(k)}`)}</span> : null}</dd></div>
          ))}
        </dl>
      )}
      {f.dateMismatch && <p className="notice notice-warn">{t('workflows.link.mismatch', { event: f.eventDate, target: f.targetDate })}</p>}
      {f.cancelled && <p className="notice notice-warn">{t('workflows.link.cancelled')}</p>}
      {f.alreadySaved?.plan_id && <p className="notice">{t('workflows.link.already')} <Link to={`/me/plans/${f.alreadySaved.plan_id}`} className="link">{t('workflows.openPlan')}</Link></p>}
      {f.captureUrl && <Link to={f.captureUrl} className="btn btn-sm btn-outline self-start">{t('workflows.link.openCapture')}</Link>}
      {f.targetDate && !f.dateMismatch && !f.event && <p className="hint">{t('workflows.link.planDate', { date: f.targetDate })}</p>}
    </div>
  );
}

function Proposals({ run, onDone }: { run: WorkflowRun; onDone: (r: WorkflowRun, once?: Record<string, any>) => void }) {
  const { t, errorText, locale } = useApp();
  const props: WorkflowProposal[] = run.output?.proposals ?? [];
  const [sel, setSel] = useState<number[]>(props.map((p) => p.seq));
  const [busy, setBusy] = useState<'confirm' | 'cancel' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function confirm() {
    setBusy('confirm'); setErr(null);
    // The digest binds this confirmation to exactly what is shown here; the server refuses a changed or expired offer.
    try { const r = await post<{ run: WorkflowRun; returnedOnce?: Record<string, any> }>(`/concierge/runs/${run.id}/confirm`, { steps: sel, digest: run.confirm_digest ?? undefined }); onDone(r.run, r.returnedOnce); }
    catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setErr(code === 'confirmation_expired' ? t('workflows.err.expired') : code === 'confirmation_mismatch' ? t('workflows.err.mismatch') : code === 'proposal_stale' ? t('workflows.err.stale') : errorText(e));
      // The server cancelled the stale offer; show the cancelled run, which explains why and offers a fresh replan.
      if (code === 'proposal_stale') { try { onDone((await get<{ run: WorkflowRun }>(`/concierge/runs/${run.id}`)).run); } catch { /* keep the message */ } }
    } finally { setBusy(null); }
  }
  async function cancel() {
    setBusy('cancel'); setErr(null);
    try { await post(`/concierge/runs/${run.id}/cancel`); onDone((await get<{ run: WorkflowRun }>(`/concierge/runs/${run.id}`)).run); }
    catch (e) { setErr(e instanceof ApiError && e.code === 'not_cancellable' ? t('workflows.err.notCancellable') : errorText(e)); } finally { setBusy(null); }
  }
  return (
    <div className="card p-4 flex flex-col gap-3 border-accent-line">
      <p className="font-bold flex items-center gap-2"><ShieldCheck size={18} className="text-accent" aria-hidden />{t('workflows.awaiting')}</p>
      <p className="hint">{t('workflows.awaitingHint')}{run.confirm_expires_at && new Date(run.confirm_expires_at).getTime() > Date.now() ? ` ${t('workflows.validUntil', { time: fmtTime(run.confirm_expires_at, locale) })}` : ''}</p>
      <ul className="flex flex-col gap-2">
        {props.map((p) => (
          <li key={p.seq}>
            <label className="check items-start">
              <input type="checkbox" checked={sel.includes(p.seq)} onChange={(e) => setSel((s) => e.target.checked ? [...s, p.seq] : s.filter((x) => x !== p.seq))} />
              <span><span className="font-semibold">{t(`workflows.tool.${p.tool}`) === `workflows.tool.${p.tool}` ? p.tool : t(`workflows.tool.${p.tool}`)}</span>
                {p.label && <span className="block text-sub text-[13px] break-words">{p.label}</span>}</span>
            </label>
            <ExactPreview p={p} />
          </li>
        ))}
      </ul>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={!!busy || !sel.length} onClick={confirm}>{busy === 'confirm' ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <CheckCircle2 size={18} aria-hidden />}{t('workflows.confirm', { n: sel.length })}</button>
        <button type="button" className="btn btn-outline" disabled={!!busy} onClick={cancel}><XCircle size={18} aria-hidden />{t('workflows.cancel')}</button>
      </div>
    </div>
  );
}

/** Inputs the run actually used, so the person can check what was interpreted. Internal ids are left out. */
const HIDDEN_INPUTS = new Set(['orgId', 'eventId', 'planId', 'optionId', 'cityId', 'userId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Shown fields: not an internal id and not empty. */
const shown = ([k, v]: [string, unknown]) => !HIDDEN_INPUTS.has(k) && !(typeof v === 'string' && UUID.test(v)) && v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);
function fmtInput(v: unknown, t: (k: string, p?: any) => string): string {
  if (typeof v === 'boolean') return v ? t('workflows.input.yes') : t('workflows.input.no');
  if (Array.isArray(v)) return v.length ? (v.every((x) => typeof x === 'string' && !UUID.test(x)) ? v.join(', ') : t('workflows.input.count', { n: v.length })) : '…';
  if (v && typeof v === 'object') return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}: ${String(x)}`).join(', ');
  const s = String(v ?? ''); return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}
function RunInputs({ input }: { input: Record<string, unknown> | null | undefined }) {
  const { t } = useApp();
  const rows = Object.entries(input ?? {}).filter(shown);
  if (!rows.length) return null;
  const label = (k: string) => { const l = t(`workflows.input.${k}`); return l === `workflows.input.${k}` ? k : l; };
  return (
    <details className="card p-3 text-[14px]" data-testid="run-inputs">
      <summary className="cursor-pointer font-semibold min-h-[32px] inline-flex items-center">{t('workflows.input.heading')}</summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 mt-2">
        {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-sub">{label(k)}</dt><dd className="break-words">{fmtInput(v, t)}</dd></div>)}
      </dl>
    </details>
  );
}
/** Exact preview of one proposed write: what it changes, where, and through which provider. Nothing runs until confirmed. */
function ExactPreview({ p }: { p: WorkflowProposal }) {
  const { t } = useApp();
  const fields = Object.entries(p.input ?? {}).filter(shown);
  return (
    <details className="ml-8 mt-1 text-[13px]" data-testid={`exact-${p.seq}`}>
      <summary className="cursor-pointer text-accent min-h-[32px] inline-flex items-center">{t('workflows.exact.open')}</summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 mt-1">
        <dt className="text-sub">{t('workflows.exact.scope')}</dt><dd className="break-words">{p.scope}</dd>
        <dt className="text-sub">{t('workflows.exact.provider')}</dt><dd>{p.provider}</dd>
        {fields.map(([k, v]) => <div key={k} className="contents"><dt className="text-sub">{t(`workflows.input.${k}`) === `workflows.input.${k}` ? k : t(`workflows.input.${k}`)}</dt><dd className="break-words">{fmtInput(v, t)}</dd></div>)}
      </dl>
      <p className="hint mt-1">{t('workflows.exact.note')}</p>
    </details>
  );
}

function ReceiptView({ run, once }: { run: WorkflowRun; once: Record<string, any> | null }) {
  const { t, locale } = useApp();
  const rc = run.receipt!;
  return (
    <div className="card p-4 flex flex-col gap-3">
      <p className="font-bold flex items-center gap-2"><CheckCircle2 size={18} className={rc.final === 'completed' ? 'text-ok' : 'text-warn'} aria-hidden />{t('workflows.receipt')}</p>
      <p className="hint">{t('workflows.receiptMeta', { when: fmtDateTime(rc.generatedAt, locale) })}{rc.authorization?.confirmedAt ? ` · ${t('workflows.authorizedAt', { when: fmtDateTime(rc.authorization.confirmedAt, locale) })}` : ''}</p>
      <ul className="flex flex-col gap-2">
        {rc.actions.map((a) => {
          const o = once?.[String(a.seq)];
          const res = (a.result ?? {}) as Record<string, any>;
          return (
            <li key={a.seq} className="border border-line rounded-[14px] p-3 text-[14px] flex flex-col gap-1.5 min-w-0">
              <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{t(`workflows.tool.${a.tool}`) === `workflows.tool.${a.tool}` ? a.tool : t(`workflows.tool.${a.tool}`)}</span><StepBadge s={a.state} /></span>
              {a.verification && (
                <span className={a.verification.ok ? 'text-ok' : 'text-warn'}>{a.verification.ok ? t('workflows.verified') : t('workflows.notVerified')}
                  {a.verification.evidence && <span className="block text-sub text-[13px] break-words">{t('workflows.evidence', { e: typeof a.verification.evidence === 'string' ? a.verification.evidence : JSON.stringify(a.verification.evidence) })}</span>}</span>
              )}
              {a.error && <span className="err">{a.error}</span>}
              {res.planId && <Link to={`/me/plans/${res.planId}`} className="link self-start">{t('workflows.openPlan')}</Link>}
              {res.calendarUrl && typeof res.calendarUrl === 'string' && res.calendarUrl.startsWith('/') && <a href={res.calendarUrl} className="link self-start inline-flex items-center gap-1"><CalendarDays size={14} aria-hidden />{t('plan.ics')}</a>}
              {res.editUrl && typeof res.editUrl === 'string' && res.editUrl.startsWith('/') && <Link to={res.editUrl} className="link self-start">{t('workflows.openDraft')}</Link>}
              {o?.url && (
                <div className="notice notice-accent flex flex-col gap-2">
                  <span className="font-semibold">{t('workflows.inviteOnce')}</span>
                  <code className="text-[13px] break-all">{absolute(o.url)}</code>
                  <span className="flex flex-wrap gap-2 items-center"><CopyButton text={absolute(o.url)} />{o.expiresAt && <span className="hint">{t('plan.inviteExpires', { date: fmtDateTime(o.expiresAt, locale) })}</span>}</span>
                </div>
              )}
              {!o && res.url === '[returned_once]' && <span className="hint">{t('workflows.inviteHidden')}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
const absolute = (u: string) => (u.startsWith('/') ? `${window.location.origin}${u}` : u);

export function RunView({ run: initial, once: initialOnce = null, onBack }: { run: WorkflowRun; once?: Record<string, any> | null; onBack: () => void }) {
  const { t, errorText } = useApp();
  const [run, setRun] = useState(initial);
  const [once, setOnce] = useState<Record<string, any> | null>(initialOnce);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setRun(initial); setOnce(initialOnce); }, [initial, initialOnce]);

  // Poll while the server is still working on this run.
  useEffect(() => {
    if (!BUSY.includes(run.state)) return;
    const h = window.setTimeout(async () => { try { setRun((await get<{ run: WorkflowRun }>(`/concierge/runs/${run.id}`)).run); } catch { /* keep last state */ } }, 1500);
    return () => window.clearTimeout(h);
  }, [run]);

  async function resume() {
    setBusy(true); setErr(null);
    try { const r = await post<{ run: WorkflowRun; returnedOnce?: Record<string, any> }>(`/concierge/runs/${run.id}/resume`); setRun(r.run); if (r.returnedOnce) setOnce(r.returnedOnce); }
    catch (e) { setErr(e instanceof ApiError && e.code === 'attempts_exhausted' ? t('workflows.err.exhausted') : errorText(e)); } finally { setBusy(false); }
  }
  const o = run.output;
  return (
    <div className="flex flex-col gap-4">
      <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline self-start min-h-[32px]" onClick={onBack}><ArrowLeft size={16} aria-hidden />{t('workflows.back')}</button>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[20px] font-bold">{t(`workflows.name.${run.workflow}`)}</h3><StateBadge s={run.state} />
      </div>
      <Progress run={run} />
      <RunInputs input={run.input} />
      {o && <p className="text-[16px] whitespace-pre-line">{o.reply}</p>}
      {o?.outcome === 'provider_unavailable' && <p className="notice notice-warn text-[14px] flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden />{t('workflows.providerUnavailable')}</p>}
      {o?.outcome === 'no_data' && <p className="notice text-[14px]">{t('workflows.noData')}</p>}
      {o?.missing?.length ? <p className="notice text-[14px]">{t('workflows.missing', { fields: o.missing.map((m) => t(`workflows.miss.${m}`) === `workflows.miss.${m}` ? m : t(`workflows.miss.${m}`)).join(', ') })}</p> : null}
      {run.state === 'awaiting_confirmation' && <Proposals run={run} onDone={(r, ro) => { setRun(r); if (ro) setOnce(ro); }} />}
      {run.state === 'failed' && (
        <div className="notice notice-danger text-[14px] flex flex-col gap-2">
          <span>{t('workflows.failed', { n: run.attempts, max: run.max_attempts })}{run.error ? ` ${run.error}` : ''}</span>
          {run.attempts < run.max_attempts && <button type="button" className="btn btn-sm btn-outline self-start" disabled={busy} onClick={resume}><RotateCcw size={16} aria-hidden />{t('workflows.resume')}</button>}
        </div>
      )}
      {run.state === 'cancelled' && <p className="notice text-[14px]" data-testid="run-cancelled">{run.error === 'proposal_stale' ? t('workflows.staleCancelled') : t('workflows.cancelled')}</p>}
      {run.replanned_from && <p className="hint">{t('workflows.replannedFrom')}</p>}
      {REPLANNABLE.includes(run.workflow) && (run.state === 'awaiting_confirmation' || run.state === 'completed' || (run.state === 'cancelled' && run.error === 'proposal_stale')) && o?.findings && <Replan run={run} onReplanned={(r) => { setRun(r); setOnce(null); }} />}
      {err && <p className="err" role="alert">{err}</p>}
      {run.receipt && <ReceiptView run={run} once={once} />}
      {o?.findings && <Findings name={run.workflow} f={o.findings} />}
      {run.steps && run.steps.length > 0 && (
        <details className="text-[13px] text-sub">
          <summary className="cursor-pointer min-h-[32px] inline-flex items-center">{t('workflows.stepsLog', { n: run.steps.length })}</summary>
          <ol className="mt-1 flex flex-col gap-0.5">
            {run.steps.map((s) => <li key={s.seq} className="break-words">{s.seq}. {t(`workflows.tool.${s.tool}`) === `workflows.tool.${s.tool}` ? s.tool : t(`workflows.tool.${s.tool}`)} · {t(`workflows.phase.${s.phase}`)} · {t(`workflows.step.${s.state}`) === `workflows.step.${s.state}` ? s.state : t(`workflows.step.${s.state}`)}</li>)}
          </ol>
        </details>
      )}
    </div>
  );
}

/* ------------------------------ panel ------------------------------ */

function RecentRuns({ onOpen, version }: { onOpen: (id: string) => void; version: number }) {
  const { t, locale } = useApp();
  const q = useQuery<{ runs: WorkflowRun[] }>(`/concierge/runs?v=${version}`);
  if (!q.data?.runs.length) return null;
  return (
    <section className="mt-6">
      <h3 className="font-bold text-[17px] mb-2">{t('workflows.recent')}</h3>
      <ul className="card divide-y divide-line">
        {q.data.runs.slice(0, 8).map((r) => (
          <li key={r.id}>
            <button type="button" className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-2 hover:bg-bg2 min-h-[44px]" onClick={() => onOpen(r.id)}>
              <span className="font-semibold">{t(`workflows.name.${r.workflow}`)}</span><StateBadge s={r.state} />
              <span className="text-sub text-[13px] ml-auto">{fmtRelative(r.updated_at, locale)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WorkflowsPanel({ selected, prefill, onSelect }: { selected: WorkflowName | null; prefill: Prefill; onSelect: (w: WorkflowName | null) => void }) {
  const { t, user, errorText } = useApp();
  const caps = useCapabilities();
  const [run, setRun] = useState<WorkflowRun | null>(null);
  const [version, setVersion] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  async function open(id: string) {
    setOpening(true); setErr(null);
    try { setRun((await get<{ run: WorkflowRun }>(`/concierge/runs/${id}`)).run); } catch (e) { setErr(errorText(e)); } finally { setOpening(false); }
  }
  const back = () => { setRun(null); onSelect(null); setVersion((v) => v + 1); };

  if (!user) return <div><SignInPrompt text={t('workflows.signIn')} /><GuideGrid caps={caps} /></div>;
  if (run) return <RunView run={run} onBack={back} />;
  if (selected) {
    const c = capState(selected, caps);
    return (
      <div className="flex flex-col gap-4">
        <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline self-start min-h-[32px]" onClick={() => onSelect(null)}><ArrowLeft size={16} aria-hidden />{t('workflows.back')}</button>
        <div>
          <h3 className="text-[20px] font-bold flex flex-wrap items-center gap-2">{t(`workflows.name.${selected}`)}<CapBadge name={selected} caps={caps} /></h3>
          <p className="text-sub mt-1">{t(`workflows.desc.${selected}`)}</p>
        </div>
        {c.state === 'unavailable' && <p className="notice notice-warn text-[14px]">{t(`workflows.capNote.${selected}`)}</p>}
        {c.state === 'degraded' && <p className="notice text-[14px]">{t(`workflows.capNote.${selected}`)}</p>}
        <WorkflowForm name={selected} prefill={prefill} onStarted={setRun} />
      </div>
    );
  }
  return (
    <div>
      <p className="text-sub">{t('workflows.intro')}</p>
      <GuideGrid caps={caps} onSelect={onSelect} />
      {opening && <Spinner className="mt-4" />}
      {err && <p className="err mt-2" role="alert">{err}</p>}
      <RecentRuns onOpen={open} version={version} />
    </div>
  );
}
