import { planLinks } from '../lib/planLinks';
import { BeforeYouGo } from '../components/BeforeYouGo';
import { TravelInfo } from '../components/TravelInfo';
import { MapLinks } from './cities/shared';
import { PortugalContext } from '../components/PortugalContext';
import { takeQuestion } from '../lib/conciergeHandoff';
import { containsUnsafeLink, findPrivateAccess } from '@openpride/shared/src/linkPolicy.ts';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { CheckCircle2, ExternalLink, PlayCircle, History, Info, LifeBuoy, RotateCcw, Send, Sparkles, Trash2, XCircle } from 'lucide-react';
import { api, del, get, post } from '../lib/api';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDateTime, fmtRelative } from '../lib/format';
import type { ConciergeResult, ProposedAction, Receipt } from '../lib/types';
import { WatchSearch } from '../components/SavedSearch';
import { EventCard } from '../components/EventCard';
import { Dialog, SignInPrompt, Spinner, Tabs } from '../components/ui';
import { isWorkflow, WorkflowsPanel, type WorkflowName } from './concierge/Workflows';
import { CrisisBanner } from './Resources';
import { ShortlistPanel } from './concierge/Shortlist';

type Msg =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; ai?: boolean; result?: ConciergeResult; runId?: string | null; receipt?: Receipt; cancelled?: boolean };

type Run = { id: string; status: string; messages: { role: 'user' | 'assistant'; text: string; at: string; ai?: boolean }[]; proposed_actions: ProposedAction[]; receipt: Receipt | null; created_at: string; updated_at: string };

let seq = 0;
const nid = () => `m${++seq}`;

function actionText(a: ProposedAction, t: (k: string, v?: Record<string, string | number>) => string) {
  switch (a.type) {
    case 'save_event': return t('concierge.act.save', { title: a.label });
    case 'rsvp_event': return t('concierge.act.rsvp', { title: a.label });
    case 'create_plan': return t('concierge.act.plan', { title: a.title, n: a.eventIds.length });
    case 'create_event_draft': return t('concierge.act.draft', { title: a.label });
  }
}

function SavedPlan({ detail }: { detail: Receipt['results'][number]['detail'] }) {
  const { t } = useApp();
  const links = planLinks(detail.planId);
  const label = t('concierge.rc.plan', { title: detail.title, n: detail.items });
  if (!links) return <>{label} <Link to="/me/plans" className="link">{t('concierge.rc.openPlans')}</Link></>;
  return <>
    <Link to={links.plan} className="link">{label}</Link>
    <span className="mt-2 flex flex-wrap gap-2">
      <a href={links.calendar} download className="btn btn-outline" title={t('day.calendarHint')}>{t('plan.ics')}</a>
      <Link to={links.decision} className="btn btn-outline">{t('plan.decide.title')}</Link>
      <Link to={links.alerts} className="btn btn-outline">{t('plan.continuity.alertsTitle')}</Link>
    </span>
  </>;
}

function ReceiptView({ r }: { r: Receipt }) {
  const { t, locale } = useApp();
  return (
    <div className="card p-4 border-accent-line" role="status">
      <p className="font-bold flex items-center gap-2"><CheckCircle2 size={18} className="text-ok" aria-hidden />{t('concierge.receiptTitle')}</p>
      <p className="hint">{t('concierge.receiptAt', { date: fmtDateTime(r.executedAt, locale) })}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {r.results.map((x, i) => (
          <li key={i} className="flex gap-2 text-[15px]">
            {x.ok ? <CheckCircle2 size={18} className="text-ok shrink-0 mt-0.5" aria-label={t('concierge.ok')} /> : <XCircle size={18} className="text-danger shrink-0 mt-0.5" aria-label={t('concierge.failed')} />}
            <span>
              {x.action === 'save_event' && (x.ok ? <>{t('concierge.rc.saved')} <Link to={`/events/${x.detail.slug}`} className="link">{x.detail.title}</Link></> : t('concierge.rc.saveFailed'))}
              {x.action === 'rsvp_event' && (x.ok ? <>{x.detail.status === 'waitlist' ? t('concierge.rc.waitlist') : t('concierge.rc.going')} <Link to={`/events/${x.detail.eventId}`} className="link">{t('concierge.rc.viewEvent')}</Link></>
                : t('concierge.rc.rsvpFailed', { reason: x.detail.error ? t(`errors.${x.detail.error}`) : '' }))}
              {x.action === 'create_plan' && (x.ok ? <SavedPlan detail={x.detail} /> : t('concierge.rc.planFailed'))}
              {x.action === 'create_event_draft' && <>{t('concierge.rc.draft')} <Link to="/organize/events/new" className="link">{t('concierge.rc.openForm')}</Link></>}
              {x.action === 'unknown' && t('concierge.rc.invalid')}
            </span>
          </li>
        ))}
      </ul>
      <p className="hint mt-2">{t('concierge.receiptNote')}</p>
    </div>
  );
}

function Actions({ m, active, onReceipt, onCancelled }: { m: Extract<Msg, { role: 'assistant' }>; active: boolean; onReceipt: (r: Receipt) => void; onCancelled: () => void }) {
  const { t, user, errorText } = useApp();
  const acts = m.result?.proposedActions ?? [];
  const [sel, setSel] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!acts.length || m.receipt) return m.receipt ? <ReceiptView r={m.receipt} /> : null;
  if (m.cancelled) return <p className="hint">{t('concierge.cancelledNote')}</p>;
  if (!user) return <SignInPrompt text={t('concierge.signInToAct')} />;
  const confirmable = acts.map((a, i) => ({ a, i })).filter(({ a }) => a.type !== 'create_event_draft');
  return (
    <fieldset className="card p-4 flex flex-col gap-1" disabled={!active || busy}>
      {/* One heading: the legend itself is the visible title (float + full width lets it lay out like a block inside the card). */}
      <legend className="font-bold float-left w-full p-0">{t('concierge.proposedTitle')}</legend>
      <p className="hint mb-1 clear-both">{active ? t('concierge.proposedHint') : t('concierge.superseded')}</p>
      {confirmable.map(({ a, i }) => (
        <label key={i} className="check">
          <input type="checkbox" checked={sel.includes(i)} onChange={(e) => setSel(e.target.checked ? [...sel, i] : sel.filter((x) => x !== i))} />
          <span>{actionText(a, t)}</span>
        </label>
      ))}
      {acts.some((a) => a.type === 'create_event_draft') && <p className="text-[14px]">{t('concierge.draftNote')} <Link to="/organize/events/new" className="link">{t('concierge.rc.openForm')}</Link></p>}
      {err && <p className="err" role="alert">{err}</p>}
      {active && (
        <div className="flex flex-wrap gap-2 mt-2">
          {sel.length > 0 && <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
            setBusy(true); setErr(null);
            try { onReceipt(await post<Receipt>(`/concierge/${m.runId}/confirm`, { actions: [...sel].sort((a, b) => a - b) })); }
            catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
          }}>{busy ? t('common.sending') : t('concierge.confirm', { n: sel.length })}</button>}
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const result = await post<{ ok: boolean }>(`/concierge/${m.runId}/cancel`); if (result.ok) onCancelled(); else setErr(t('errors.nothing_to_confirm')); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
          }}>{t('concierge.cancelActions')}</button>
        </div>
      )}
    </fieldset>
  );
}

// Only propose an alert where the coarse alert model can represent the city and category.
function alertParams(r: ConciergeResult) {
  const sp = new URLSearchParams();
  const { city, categories, free_only, budget_max } = r.intent;
  const attend = r.resolved?.attend;
  if (attend === 'online' && city) return null;
  if (typeof city === 'string') sp.set('city', city);
  if (attend) sp.set('attend', attend);
  if (Array.isArray(categories) && categories.length > 1) return null;
  if (Array.isArray(categories) && typeof categories[0] === 'string') sp.set('category', categories[0]);
  if (free_only) sp.set('free', 'true');
  else if (typeof budget_max === 'number') sp.set('maxCost', String(budget_max));
  return sp;
}

function AssistantMessage({ m, active, onChip, update, onWorkflow }: { m: Extract<Msg, { role: 'assistant' }>; active: boolean; onChip: (text: string) => void; update: (p: Partial<Extract<Msg, { role: 'assistant' }>>) => void; onWorkflow: (w: WorkflowName, city?: string, extra?: { url?: string; when?: string }) => void }) {
  const { t } = useApp();
  const r = m.result;
  const watch = r?.signedIn && !r.events.length && r.steps.some(step => step.label === 'searched_events') ? alertParams(r) : null;
  const cities = useQuery<{ cities: { city: string }[] }>(r?.missing.includes('city') && active ? '/cities' : null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-accent"><Sparkles size={15} aria-hidden />{t('nav.concierge')}
        {m.ai === false && <span className="badge badge-warn" title={t('concierge.basicModeHint')}>{t('concierge.basicMode')}</span>}</div>
      <p className="text-[16px] whitespace-pre-line">{m.text
        ? m.text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) => i % 2 ? <strong key={i}>{part.slice(2, -2)}</strong> : part)
        : t('concierge.noReply')}</p>
      {m.ai === false && <p className="hint flex gap-1.5"><Info size={14} className="shrink-0 mt-0.5" aria-hidden />{t('concierge.basicModeHint')}</p>}
      {r && r.resources.some((x) => x.category === 'crisis') && <CrisisBanner />}
      {active && r && !r.events.length && r.steps.some(step => step.label === 'searched_events') && (
        <Link className="btn btn-primary self-start" to="/resources">{t('footer.resources')}</Link>
      )}
      {active && watch && <WatchSearch sp={watch} />}
      {r?.intent.intent === "plan" && r.events.some(e => e.country === "PT" || e.country === "Portugal") && <PortugalContext />}
      {r && r.events.length > 0 && (
        <ul className={r.intent.intent === 'plan' ? 'flex flex-col gap-3' : 'grid grid-cols-1 gap-2 sm:grid-cols-2'} aria-label={t('concierge.matchedEvents')}>
          {r.events.map((e, i) => <li key={e.id}>
            {r.intent.intent === 'plan' && i > 0 && <p className="hint mb-2">{e.gapMinutes != null ? t('concierge.gap', { n: e.gapMinutes }) : t('concierge.transfer')}
              {e.leg && <a className="block underline" href={e.leg.directionsUrl} target="_blank" rel="noopener noreferrer">
                {t('concierge.leg', { n: e.leg.straightLineKm })}
              </a>}
            </p>}
            <EventCard e={e} compact={r.intent.intent !== 'plan'} />
            {r.intent.intent === 'plan' && <>
              {e.directionsAvailable && e.lat != null && e.lng != null && <MapLinks lat={e.lat} lng={e.lng} className="my-2" />}
              <TravelInfo e={e} />
              {e.practical && <details><summary className="link cursor-pointer">{t('practical.title')}</summary><BeforeYouGo p={e.practical} /></details>}
            </>}
          </li>)}
        </ul>
      )}
      {r && r.resources.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label={t('concierge.matchedResources')}>
          {r.resources.map((x) => (
            <li key={x.id} className="card p-4 text-[14px]">
              <p className="font-bold flex items-center gap-2"><LifeBuoy size={16} className="text-accent" aria-hidden />{x.name}</p>
              <p className="text-sub line-clamp-2 mt-1">{x.description}</p>
              <a href={x.url} target="_blank" rel="noopener noreferrer" className="link mt-1 inline-flex items-center gap-1">{t('resources.visit')}<ExternalLink size={12} aria-hidden /></a>
            </li>
          ))}
        </ul>
      )}
      {r && r.news.length > 0 && (
        <ul className="card divide-y divide-line" aria-label={t('concierge.matchedNews')}>
          {r.news.map((n) => (
            <li key={n.id} className="p-3 text-[14px]">
              <Link to={`/news/${n.id}`} className="font-semibold hover:underline">{n.title}</Link>
              <p className="text-sub text-[13px]">{t('concierge.newsSource', { source: n.source_name })}</p>
            </li>
          ))}
        </ul>
      )}
      {active && r && r.missing.length > 0 && (
        <div className="flex flex-col gap-2">
          {r.missing.includes('city') && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('concierge.missing.city')}>
              <span className="text-[13px] text-sub w-full">{t('concierge.missing.city')}</span>
              {(cities.data?.cities.slice(0, 5).map((c) => c.city) ?? ['Lisboa', 'Porto']).map((c) => (
                <button key={c} type="button" className="chip" onClick={() => onChip(t('concierge.chip.city', { city: c }))}>{c}</button>
              ))}
            </div>
          )}
          {r.missing.includes('budget') && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('concierge.missing.budget')}>
              <span className="text-[13px] text-sub w-full">{t('concierge.missing.budget')}</span>
              <button type="button" className="chip" onClick={() => onChip(t('concierge.chip.free'))}>{t('event.free')}</button>
              {[10, 25, 50].map((b) => <button key={b} type="button" className="chip" onClick={() => onChip(t('concierge.chip.budget', { n: b }))}>{t('concierge.chip.upTo', { n: b })}</button>)}
            </div>
          )}
        </div>
      )}
      {r && r.steps.length > 0 && (
        <details open={r.intent.intent === 'plan'} className="text-[13px] text-sub">
          <summary className="cursor-pointer min-h-[32px] inline-flex items-center">{t('concierge.stepsTitle')}</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {r.steps.map((s, i) => <li key={i}>{s.ok ? '✓' : '✗'} {t(`concierge.steps.${s.label}`)}</li>)}
          </ul>
        </details>
      )}
      {active && r && isWorkflow(r.suggestedWorkflow) && (
        <div className="card p-3 flex flex-wrap items-center gap-2 text-[14px]">
          <span className="text-sub">{t('workflows.suggested')}</span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => onWorkflow(r.suggestedWorkflow as WorkflowName, typeof r.intent.city === 'string' ? r.intent.city : undefined, r.suggestedInput ?? undefined)}><PlayCircle size={16} aria-hidden />{t(`workflows.name.${r.suggestedWorkflow}`)}</button>
        </div>
      )}
      <Actions m={m} active={active} onReceipt={(rc) => update({ receipt: rc })} onCancelled={() => update({ cancelled: true })} />
    </div>
  );
}

function HistoryDialog({ open, onClose, onLoad }: { open: boolean; onClose: () => void; onLoad: (r: Run) => void }) {
  const { t, locale, errorText, toast } = useApp();
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => { if (open) { setRuns(null); setErr(null); get<{ runs: Run[] }>('/concierge/history').then((d) => setRuns(d.runs)).catch(setErr); } }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title={t('concierge.history')} wide
      footer={runs && runs.length > 0 ? <button type="button" className="btn btn-danger-outline" onClick={async () => {
        if (!confirm(t('concierge.clearConfirm'))) return;
        try { await del('/concierge/history'); setRuns([]); toast(t('concierge.cleared')); } catch (e) { toast(errorText(e), 'error'); }
      }}><Trash2 size={16} aria-hidden />{t('concierge.clearHistory')}</button> : undefined}>
      {err ? <p className="err">{errorText(err)}</p> : !runs ? <Spinner /> : runs.length === 0 ? <p className="text-sub">{t('concierge.noHistory')}</p> : (
        <ul className="flex flex-col divide-y divide-line">
          {runs.map((r) => (
            <li key={r.id} className="py-3 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{r.messages.find((m) => m.role === 'user')?.text ?? '…'}</p>
                <p className="text-[13px] text-sub">{fmtRelative(r.updated_at, locale)} · {t(`concierge.status.${r.status}`)} · {t('concierge.msgCount', { n: r.messages.length })}</p>
              </div>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => { onLoad(r); onClose(); }}>{t('common.open')}</button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint mt-3">{t('concierge.historyNote')}</p>
    </Dialog>
  );
}

function AiAllowance() {
  const { t, errorText } = useApp();
  const { data, error, reload } = useQuery<{ used: number; limit: number; monthUsed?: number; monthLimit?: number; remaining: number }>('/me/ai-usage');
  if (error) return <p className="hint mt-2">{errorText(error)} <button className="link" onClick={reload}>{t('common.retry')}</button></p>;
  if (!data) return null;
  return (
    <details className="mt-2 text-[14px] text-sub">
      <summary className="cursor-pointer py-2">{t('allowance.count', { used: data.used, limit: data.limit })}</summary>
      {data.monthLimit != null && <p>{t('allowance.month', { used: data.monthUsed ?? 0, limit: data.monthLimit })}</p>}
      <p>{t('allowance.detail')}</p>
      {data.remaining === 0 && <p className="mt-1">{t('allowance.basic')}</p>}
    </details>
  );
}

function PlanChoices({ send }: { send: (text: string) => void }) {
  const { t } = useApp();
  const groups = [
    { label: 'when', choices: ['tonight', 'weekend'] },
    { label: 'where', choices: ['Lisboa', 'Porto'] },
    { label: 'vibe', choices: ['culture', 'sports', 'party'] },
  ];
  const [selected, setSelected] = useState<Record<string, string>>({});
  const name = (group: string, value: string) => group === 'where' ? value :
    t(group === 'when' ? 'concierge.quick.' + value : 'categories.' + value);
  function pick(group: string, value: string) {
    const next = { ...selected, [group]: value };
    setSelected(next);
    if (next.when && next.where && next.vibe) {
      send(t('concierge.quick.prompt', { when: name('when', next.when), city: next.where, vibe: name('vibe', next.vibe) }));
    }
  }
  return <fieldset className="mb-5 grid gap-2">
    <legend className="font-semibold mb-2">{t('concierge.quick.title')}</legend>
    {groups.map(({ label, choices }) => <div key={label} role="group" aria-label={t('concierge.quick.' + label)}
      className="flex items-start gap-3">
      <span className="text-sub w-16 shrink-0 pt-2.5 text-[14px]">{t('concierge.quick.' + label)}</span>
      <div className="flex flex-wrap gap-2 min-w-0">{choices.map(value => <button type="button" key={value} className="chip" aria-pressed={selected[label] === value}
        onClick={() => pick(label, value)}>{name(label, value)}</button>)}</div>
    </div>)}
  </fieldset>;
}

export default function Concierge() {
  const { t, locale, user, errorText } = useApp();
  useDocumentTitle(t('nav.concierge'));
  const [sp, setSp] = useSearchParams();
  const location = useLocation();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [runId, setRunId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [histOpen, setHistOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);

  // Replies belong only to the conversation that sent the request.
  const conversation = useRef(0);
  const search = useRef<AbortController | null>(null);
  function switchConversation() {
    search.current?.abort();
    search.current = null;
    conversation.current++;
    setBusy(false);
    setErr(null);
    setInput('');
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy || search.current) return;
    if (findPrivateAccess(message) || containsUnsafeLink(message)) { setErr(t('errors.private_url')); return; }
    setErr(null); setBusy(true); setInput('');
    const controller = new AbortController();
    search.current = controller;
    const origin = conversation.current;
    const pendingId = nid();
    setMsgs((m) => [...m, { id: pendingId, role: 'user', text: message }]);
    try {
      // The zone only resolves "my time" for this request; the API never stores it.
      const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } })();
      const r = await api<ConciergeResult>('/concierge', {
        method: 'POST', signal: controller.signal,
        body: { message, locale, ...(tz ? { tz } : {}), ...(runId ? { runId } : {}) },
      });
      controller.signal.throwIfAborted();
      if (origin !== conversation.current) return;
      setRunId(r.runId);
      setMsgs((m) => [...m, { id: nid(), role: 'assistant', text: r.reply, ai: r.ai, result: r, runId: r.runId }]);
    } catch (e) {
      if (origin !== conversation.current) return;
      if (!controller.signal.aborted) setErr(errorText(e));
      // Unsent: take the bubble back out and return the text to the box, so a retry is not a duplicate.
      setMsgs((m) => m.filter((x) => x.id !== pendingId));
      setInput(draft => draft || message);
    } finally {
      if (search.current === controller) search.current = null;
      if (origin === conversation.current) setBusy(false);
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const question = takeQuestion(location.state?.conciergeRef, user?.id ?? null);
    if (question) void send(question);
    else if (sp.has('q')) {
      // Old bookmarks can prefill the editor, but opening a URL must not submit private text.
      setInput((sp.get('q') ?? '').slice(0, 2000));
      setSp({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!msgs.length) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    endRef.current?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'nearest' });
  }, [msgs.length, busy]);

  const latest = [...msgs].reverse().find((m) => m.role === 'assistant');
  const lastAssistant = latest?.id;
  const lastQuestion = [...msgs].reverse().find(m => m.role === 'user');
  const canRefine = !input && !busy && lastQuestion && latest?.result && !latest.result.events.length &&
    latest.result.steps.some(step => step.label === 'searched_events');
  // Leave the composer in normal flow while a decision is pending, including with a mobile keyboard.
  const reviewing = !!(latest?.result?.proposedActions.length && !latest.receipt && !latest.cancelled);
  const update = (id: string) => (p: Partial<Extract<Msg, { role: 'assistant' }>>) => setMsgs((ms) => ms.map((m) => (m.id === id ? ({ ...m, ...p } as Msg) : m)));

  function loadRun(r: Run) {
    const out: Msg[] = r.messages.map((m) => (m.role === 'user' ? { id: nid(), role: 'user', text: m.text } : { id: nid(), role: 'assistant', text: m.text, ai: m.ai, runId: r.id }));
    const lastA = [...out].reverse().find((m) => m.role === 'assistant') as Extract<Msg, { role: 'assistant' }> | undefined;
    if (lastA && (r.proposed_actions?.length || r.receipt)) {
      lastA.result = { runId: r.id, reply: lastA.text, ai: lastA.ai ?? true, signedIn: true, intent: {}, events: [], resources: [], news: [], proposedActions: r.proposed_actions ?? [], missing: [], steps: [] };
      if (r.receipt) lastA.receipt = r.receipt;
      if (r.status === 'cancelled') lastA.cancelled = true;
    }
    switchConversation();
    setMsgs(out);
    setRunId(r.id);
  }

  const wfParam = sp.get('workflow');
  const tab: 'chat' | 'workflows' | 'shortlist' = sp.get('tab') === 'workflows' || sp.get('tab') === 'guided' || isWorkflow(wfParam) ? 'workflows' : sp.get('tab') === 'shortlist' || sp.get('tab') === 'needs' ? 'shortlist' : 'chat';
  // The link to save stays in memory, never in the page URL (it can carry private browsing context).
  const [linkPrefill, setLinkPrefill] = useState<{ url?: string; when?: string }>({});
  function openWorkflow(w: WorkflowName | null, city?: string, extra?: { url?: string; when?: string }) {
    setLinkPrefill(extra ?? {});
    const n = new URLSearchParams({ tab: 'workflows' });
    if (w) n.set('workflow', w);
    const c = city ?? sp.get('city');
    if (c) n.set('city', c);
    setSp(n);
  }
  const setTab = (v: 'chat' | 'workflows' | 'shortlist') => (v === 'chat' ? setSp({}) : v === 'shortlist' ? setSp({ tab: 'shortlist' }) : openWorkflow(null));

  const examples = ['home.conciergeEx1', 'home.conciergeEx2', 'home.conciergeEx3', 'concierge.ex4'];

  return (
    <div className="container-op max-w-4xl">
      <header className="pt-6 sm:pt-10 pb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] sm:text-[36px] font-extrabold flex items-center gap-2"><Sparkles className="text-accent" aria-hidden />{t('nav.concierge')}</h1>
          <p className="text-sub mt-1 max-w-2xl">{t('concierge.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2 scroll-mt-24">
          {msgs.length > 0 && <button type="button" className="btn btn-sm btn-outline" onClick={() => { switchConversation(); setMsgs([]); setRunId(null); inputRef.current?.focus(); }}><RotateCcw size={16} aria-hidden />{t('concierge.newChat')}</button>}
          {user && <button type="button" className="btn btn-sm btn-outline" onClick={() => setHistOpen(true)}><History size={16} aria-hidden />{t('concierge.history')}</button>}
        </div>
      </header>


      {user && <AiAllowance key={user.id + ':' + (runId ?? 'start') + ':' + tab} />}

      <div className="mt-5 scroll-mt-24"><Tabs value={tab} onChange={setTab} label={t('workflows.modeLabel')} items={[{ id: 'chat', label: t('workflows.tabChat') }, { id: 'workflows', label: t('workflows.tabWorkflows') }, { id: 'shortlist', label: t('workflows.tabNeeds') }]} /></div>
      {tab === 'shortlist' ? (
        <div className="mt-5 mb-8"><ShortlistPanel initialCity={sp.get('city') ?? undefined} /></div>
      ) : tab === 'workflows' ? (
        <div className="mt-5 mb-8"><WorkflowsPanel key={wfParam ?? 'none'} selected={isWorkflow(wfParam) ? wfParam : null} prefill={{ city: sp.get('city') ?? undefined, ...linkPrefill }} onSelect={(w) => openWorkflow(w)} /></div>
      ) : (<div className="flex flex-col">
      <section className="mt-5 flex flex-col gap-5" role="log" aria-live="polite" aria-relevant="additions" aria-label={t('concierge.conversation')}>
        {msgs.length === 0 && !busy && (
          <div className="card p-6">
            <PlanChoices send={send} />
            <p className="font-semibold">{t('concierge.emptyTitle')}</p>
            <ul className="grid gap-2 mt-3 sm:grid-cols-2">{examples.map((k) => <li key={k}><button type="button" onClick={() => send(t(k))}
              className="group w-full h-full min-h-[44px] flex items-center gap-2.5 text-left rounded-[14px] border border-line bg-card px-3.5 py-2.5 text-[14px] leading-snug hover:bg-bg2 hover:border-sub/40 transition-colors">
              <Sparkles size={16} aria-hidden className="text-accent shrink-0" /><span className="min-w-0 flex-1">{t(k)}</span>
              <Send size={14} aria-hidden className="text-sub shrink-0 transition-transform group-hover:translate-x-0.5" /></button></li>)}</ul>
            {!user && <p className="hint mt-4">{t('concierge.signedOutNote')}</p>}
          </div>
        )}
        {msgs.map((m) => m.role === 'user' ? (
          <div key={m.id} className="self-end max-w-[85%] bg-ink text-bg rounded-[18px] rounded-br-[6px] px-4 py-2.5 text-[15px] whitespace-pre-line">
            <span className="sr-only">{t('concierge.youSaid')} </span>{m.text}
          </div>
        ) : (
          <div key={m.id} className="max-w-full"><AssistantMessage m={m} active={m.id === lastAssistant && !!m.runId} onChip={(fact) => {
            const question = msgs.slice(0, msgs.indexOf(m)).reverse().find(x => x.role === 'user');
            setInput([question?.text, fact].filter(Boolean).join('. '));
            inputRef.current?.focus();
          }} update={update(m.id)} onWorkflow={openWorkflow} /></div>
        ))}
        {canRefine && lastQuestion && (
          <button type="button" className="btn btn-outline self-start" onClick={() => {
            setInput(lastQuestion.text);
            inputRef.current?.focus();
          }}>{t('concierge.editSearch')}</button>
        )}
        {busy && <div className="card flex flex-wrap items-center justify-between gap-3 p-3">
          <Spinner label={t('concierge.thinking')} />
          <button type="button" className="btn btn-outline" onClick={() => {
            search.current?.abort();
            inputRef.current?.focus();
          }}>{t('common.cancel')}</button>
        </div>}
        {/* Auto-scroll target keeps the newest card clear of the sticky composer (and the mobile tab bar under it). */}
        <div ref={endRef} className="scroll-mb-[200px] min-[900px]:scroll-mb-[120px]" />
      </section>

      <form className={`${msgs.length === 0 && !busy ? 'order-first mt-5' : reviewing ? 'mt-6' : 'mt-6 sticky bottom-[calc(96px+env(safe-area-inset-bottom))] min-[900px]:bottom-4'} card card-shadow p-2 flex items-end gap-2 bg-card`} onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <label htmlFor="concierge-input" className="sr-only">{t('concierge.inputLabel')}</label>
        <textarea id="concierge-input" ref={inputRef} rows={1} maxLength={2000} className="input !border-0 !shadow-none resize-none placeholder:truncate [field-sizing:content] !min-h-[44px] max-h-40" placeholder={t('concierge.placeholder')}
          value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(input); } }} />
        <button type="submit" className="btn btn-primary btn-icon shrink-0" disabled={busy || !input.trim()} aria-label={t('common.send')}><Send size={18} aria-hidden /></button>
      </form>
      {err && <p className="err mt-2" role="alert">{err}</p>}
      <p className="hint mt-3">{t('concierge.footerNote')} <Link to="/privacy" className="link">{t('footer.privacy')}</Link></p>
      </div>)}
      {user && <HistoryDialog open={histOpen} onClose={() => setHistOpen(false)} onLoad={loadRun} />}
    </div>
  );
}
