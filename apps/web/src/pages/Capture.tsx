import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { AlertTriangle, CalendarPlus, CheckCircle2, Pencil, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { ApiError, del, get, patch, post } from '../lib/api';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { priceLabel } from '../components/EventCard';
import { fmtDate, fmtDateTime, localInputToIso } from '../lib/format';
import { CopyButton, Field, SignInPrompt, Spinner } from '../components/ui';
import { classifyLink, findPrivateAccess, isPublicLink } from '@openpride/shared/src/linkPolicy.ts';

/** Meeting-link policy v1, checked locally before any request: a room link or invitation never leaves the browser. */
const isMeetingInput = (raw: string) => { const v = raw.trim(); if (/\s/.test(v)) return !!findPrivateAccess(v); const c = classifyLink(v); return c.class === 'ambiguous' || (c.class === 'private_access' && c.reason !== 'credential' && c.reason !== 'userinfo'); };

/* Capture and continuation contract v1 (OP-EVO-2026-12-07-01 §2). The server is the source of truth. */
type Draft = { title: string | null; starts_at: string | null; ends_at: string | null; timezone: string | null; venue: string | null; address: string | null; city: string | null;
  is_free: boolean | null; price: string | null; currency: string | null; availability: string | null; accessibility: string | null; cancelled: boolean; notes: string };
type EventFacts = { series_public_id?: string | null; all_day: boolean; ends_at: string | null; price_status: string; cost_min: number | null; cost_max: number | null; currency: string;
  id: string; slug: string; title: string; starts_at: string; timezone: string; venue_name: string | null; city: string | null; status: string; cancel_reason: string | null;
  is_free: boolean | null; source_url: string | null; last_verified_at: string | null };
type Capture = { id: string; url: string; host: string; state: 'matched' | 'draft' | 'manual' | 'confirmed'; revision: number; draft: Draft; missing: string[];
  evidence: { field: string; source: string; value: string }[]; event: EventFacts | null; receipt: { plan_id: string; item_id: string; kind: string; confirmed_at: string } | null; expires_at: string };
type Check = { url: string; host: string; removed: string[]; event: EventFacts | null };

/** First https URL in a shared payload (Android share targets often put the link in `text`). */
export function sharedUrl(sp: URLSearchParams): string {
  for (const k of ['url', 'text', 'title']) {
    const m = /https:\/\/[^\s<>"']+/i.exec(sp.get(k) ?? '');
    if (m) return m[0].replace(/[).,;!?]+$/, '');
  }
  return '';
}
/** Offered while typing a time zone; browsers without the list still take the typed name. */
const ZONES: string[] = Intl.supportedValuesOf?.('timeZone') ?? [];
const newKey = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '');

export default function CapturePage() {
  const { t, user, ready, errorText } = useApp();
  useDocumentTitle(t('capture.title'));
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const initial = useMemo(() => (sp.get('via') === 'chrome' && new URLSearchParams(window.location.hash.slice(1)).get('url')) || sharedUrl(sp), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [url, setUrl] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [cap, setCap] = useState<Capture | null>(null);
  const surface = sp.get('via') === 'share' ? 'share_target' : sp.get('via') === 'chrome' ? 'chrome' : 'web';
  const auto = useRef(false);

  const urlInput = useRef<HTMLInputElement | null>(null);
  const refuseLink = (raw: string) => { setUrl(''); setCheck(null); setCap(null); setErr(t(isMeetingInput(raw) ? 'errors.meeting_link' : 'errors.private_url')); requestAnimationFrame(() => urlInput.current?.focus()); };
  const submit = async (raw: string, previewOnly = false) => {
    if (!isPublicLink(raw)) return refuseLink(raw);
    setBusy(true); setErr(null); setCheck(null); setCap(null);
    try {
      const c = await post<Check>('/captures/check', { url: raw });
      setCheck(c);
      if (user && !previewOnly) {
        const r = await post<{ capture: Capture }>('/captures', { url: c.url, surface });
        setCap(r.capture);
        setSp({ id: r.capture.id }, { replace: true });
      }
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  // A shared link is previewed, never saved silently: signed-in members see the exact URL first (step 1), then save.
  const existingId = sp.get('id');
  useEffect(() => {
    if (!ready || auto.current) return;
    auto.current = true;
    // Keep the shared link out of browser history and later referrers: it lives in page state from here on.
    if (initial || sp.get('via') === 'chrome' || sp.has('text') || sp.has('title') || sp.has('url')) {
      const next = new URLSearchParams();
      for (const k of ['via', 'id']) { const v = sp.get(k); if (v) next.set(k, v); }
      setSp(next, { replace: true });
    }
    if (existingId && user) get<{ capture: Capture }>(`/captures/${encodeURIComponent(existingId)}`).then((r) => setCap(r.capture)).catch((e) => setErr(errorText(e)));
    else if (initial && !isPublicLink(initial)) refuseLink(initial);
    else if (initial) post<Check>('/captures/check', { url: initial }).then(setCheck).catch((e) => setErr(errorText(e)));
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="container-op max-w-2xl py-8 flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="text-[28px] font-extrabold leading-tight">{t('capture.title')}</h1>
        {!cap && <p className="text-sub">{t('capture.lead')}</p>}
      </header>

      {cap ? (
        <CaptureView cap={cap} onChange={setCap} onDiscard={() => { setCap(null); setCheck(null); setUrl(''); nav('/capture', { replace: true }); }} />
      ) : (
        <>
          <form className="card p-5 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (url.trim()) submit(url.trim()); }} noValidate>
            <Field label={t('capture.urlLabel')} hint={t('capture.urlHint')} error={err}>
              {(p) => <input {...p} ref={urlInput} className="input" type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}
            </Field>
            {check && !user && <PreviewUrl c={check} />}
            <button className="btn btn-primary self-start" disabled={busy || !url.trim()}>{busy ? <Spinner label={t('capture.checking')} /> : user ? t('capture.check') : t('capture.checkGuest')}</button>
          </form>
          {check && !user && (
            <div className="flex flex-col gap-3">
              {check.event ? <EventCard key={check.event.id} e={check.event} choose={(next) => { setUrl(next); submit(next, true); }} /> : <p className="notice">{t('capture.guestNoMatch')}</p>}
              <SignInPrompt text={t('capture.signInToSave')} />
            </div>
          )}
          {check && user && !cap && !busy && (
            <div className="card p-5 flex flex-col gap-3">
              <PreviewUrl c={check} />
              {check.event && <EventCard key={check.event.id} e={check.event} choose={(next) => { setUrl(next); submit(next, true); }} />}
              <button type="button" className="btn btn-primary self-start" onClick={() => submit(check.url)}>{t('capture.save')}</button>
            </div>
          )}
          {user && <Recent />}
          <p className="hint flex items-start gap-2"><ShieldCheck size={16} aria-hidden className="mt-0.5 shrink-0" />{t('capture.privacy')}</p>
        </>
      )}
    </div>
  );
}

function PreviewUrl({ c }: { c: Check }) {
  const { t } = useApp();
  return (
    <div className="flex flex-col gap-1">
      <p className="text-[14px] font-semibold">{t('capture.willSend')}</p>
      <p className="font-mono text-[13px] break-all bg-bg2 rounded-[10px] px-3 py-2">{c.url}</p>
      {c.removed.length > 0 && <p className="hint">{t('capture.removed', { n: c.removed.length })}</p>}
    </div>
  );
}

function EventCard({ e, choose, busy }: { e: EventFacts; choose: (url: string) => void; busy?: boolean }) {
  const [cursor, setCursor] = useState('');
  const dates = useQuery<{ dates: EventFacts[]; next_cursor: string | null }>(e.series_public_id
    ? `/series/${e.series_public_id}/dates${cursor ? '?cursor=' + encodeURIComponent(cursor) : ''}` : null);
  const label = (d: EventFacts) => d.all_day ? fmtDate(d.starts_at, locale, d.timezone) + ' · ' + t('event.allDay') : fmtDateTime(d.starts_at, locale, d.timezone);
  const price = (d: EventFacts) => d.price_status === 'free' || (d.price_status === 'paid' && /^[A-Z]{3}$/.test(d.currency ?? ''))
    ? priceLabel({ ...d, is_free: d.is_free === true }, locale, t) : t('event.checkPrice');
  const { t, locale } = useApp();
  return (
    <div className="card p-5 flex flex-col gap-2">
      <p className="text-[13px] font-semibold text-accent flex items-center gap-1.5"><CheckCircle2 size={15} aria-hidden />{t('capture.matched')}</p>
      <h2 className="text-[20px] font-bold break-words">{e.title}</h2>
      <p className="text-sub">{label(e)} · {e.timezone} · {price(e)}{e.venue_name ? ` · ${e.venue_name}` : ''}{e.city ? `, ${e.city}` : ''}</p>
      {e.status === 'cancelled' && <p className="notice notice-danger flex gap-2" role="status"><AlertTriangle size={16} aria-hidden />{t('capture.cancelled')}</p>}
      {e.last_verified_at && <p className="hint">{t('capture.verified', { date: fmtDateTime(e.last_verified_at, locale) })}</p>}
      {dates.loading ? <Spinner /> : dates.error instanceof ApiError && dates.error.status === 404 ? null : dates.error ? <button type="button" className="link self-start" onClick={dates.reload}>{t('event.seriesMore')}</button> : dates.data && (cursor || dates.data.next_cursor || dates.data.dates.some(d => d.id !== e.id)) && (
        <details>
          <summary className="cursor-pointer">{t('event.seriesTitle')}</summary>
          {dates.data.dates.filter(d => d.id !== e.id).map(d => (
            <button key={d.id} type="button" className="link block text-left py-2" disabled={busy}
              onClick={() => choose(`https://openpride.run/events/${d.slug}`)}>{label(d)} · {d.timezone} · {price(d)}</button>
          ))}
          {dates.data.next_cursor && <button type="button" className="btn btn-ghost" onClick={() => setCursor(dates.data!.next_cursor!)}>{t('event.seriesMore')}</button>}
          {cursor && <button type="button" className="link" onClick={() => setCursor('')}>{t('common.back')}</button>}
        </details>
      )}
      <Link to={`/events/${e.slug}`} className="link self-start">{t('capture.openEvent')}</Link>
    </div>
  );
}

function Recent() {
  const { t, locale } = useApp();
  const q = useQuery<{ captures: Capture[] }>('/captures');
  const list = q.data?.captures ?? [];
  if (!list.length) return null;
  return (
    <section aria-labelledby="cap-recent" className="flex flex-col gap-2">
      <h2 id="cap-recent" className="text-[17px] font-bold">{t('capture.recent')}</h2>
      <ul className="flex flex-col gap-2">
        {list.map((c) => (
          <li key={c.id}>
            <Link to={`/capture?id=${c.id}`} className="card p-3 flex items-center justify-between gap-3 hover:bg-bg2">
              <span className="min-w-0"><span className="block font-semibold truncate">{c.draft.title || c.host}</span><span className="hint">{t(`capture.state.${c.state}`)} · {fmtDateTime(c.expires_at, locale)}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const MISSING_ORDER = ['title', 'starts_at', 'timezone', 'venue', 'price', 'availability', 'accessibility'];


/**
 * §3.4 A member who organizes the event can start a public draft from their private capture. Only the structured draft and
 * the source link are handed over (never notes); the organizer form then runs its normal review: every field editable,
 * unknown or price facts marked to check, a duplicate review before the draft is saved, and a separate explicit publish.
 */
export function organizerHandoff(cap: Capture) {
  const d = cap.draft;
  const cost = d.price && /^\d+(?:[.,]\d{1,2})?$/.test(d.price.trim()) ? Number(d.price.trim().replace(',', '.')) : null;
  // A start the member typed is wall-clock time in the event's zone (no offset): make it an instant before handing it over.
  const instant = (v: string | null) => (!v ? null : /(Z|[+-]\d{2}:?\d{2})$/.test(v) ? v : d.timezone ? localInputToIso(v.slice(0, 16), d.timezone) : null);
  const workflowDraft: Record<string, unknown> = {
    title: d.title, starts_at: instant(d.starts_at), ends_at: instant(d.ends_at), timezone: d.timezone, venue_name: d.venue, city: d.city,
    is_free: d.is_free, cost_min: d.is_free ? null : cost, currency: d.currency, source_url: cap.url,
  };
  for (const k of Object.keys(workflowDraft)) if (workflowDraft[k] === null || workflowDraft[k] === undefined || workflowDraft[k] === '') delete workflowDraft[k];
  const uncertain = ['starts_at', 'timezone', 'venue_name', 'city', 'is_free', 'cost_min'].filter((k) => k in workflowDraft && !cap.evidence.some((e) => e.source === 'jsonld' && (e.field === k || (k === 'venue_name' && e.field === 'venue'))));
  return { workflowDraft, uncertain, from: 'capture' as const };
}

export function CaptureView({ cap, onChange, onDiscard }: { cap: Capture; onChange: (c: Capture) => void; onDiscard: () => void }) {
  const { t, locale, errorText, toast } = useApp();
  const nav = useNavigate();
  const editable = cap.state === 'draft' || cap.state === 'manual';
  const [form, setForm] = useState({ title: cap.draft.title ?? '', starts_at: (cap.draft.starts_at ?? '').slice(0, 16), timezone: cap.draft.timezone ?? '', venue: cap.draft.venue ?? '', notes: cap.draft.notes ?? '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = editable && (form.title !== (cap.draft.title ?? '') || form.starts_at !== (cap.draft.starts_at ?? '').slice(0, 16) || form.timezone !== (cap.draft.timezone ?? '') || form.venue !== (cap.draft.venue ?? '') || form.notes !== (cap.draft.notes ?? ''));
  const plans = useQuery<{ plans: { id: string; title: string }[] }>(cap.state === 'confirmed' ? null : '/me/plans');
  const [target, setTarget] = useState<string>('new');
  const [planTitle, setPlanTitle] = useState('');
  const key = useRef(newKey());
  const [handoff, setHandoff] = useState<{ url: string; expires_at: string } | null>(null);
  const [suggested, setSuggested] = useState(false);

  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body: Record<string, unknown> = { revision: cap.revision };
      if (form.title.trim()) body.title = form.title.trim();
      body.starts_at = form.starts_at || null; body.timezone = form.timezone || null; body.venue = form.venue.trim() || null; body.notes = form.notes;
      const r = await patch<{ capture: Capture }>(`/captures/${cap.id}`, body);
      onChange({ ...r.capture, event: cap.event }); toast(t('capture.saved'));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'stale' && e.body.capture) { onChange(e.body.capture as Capture); setErr(t('capture.staleReloaded')); } else setErr(errorText(e));
    } finally { setBusy(false); }
  };
  const confirm = async () => {
    setBusy(true); setErr(null);
    try {
      const body = { revision: cap.revision, idempotencyKey: key.current, ...(target === 'new' ? { newPlanTitle: planTitle.trim() || cap.draft.title || cap.event?.title || t('capture.defaultPlan') } : { planId: target }) };
      const r = await post<{ receipt: Capture['receipt'] }>(`/captures/${cap.id}/confirm`, body);
      onChange({ ...cap, state: 'confirmed', receipt: r.receipt });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_confirmed') onChange({ ...cap, state: 'confirmed', receipt: e.body.receipt as Capture['receipt'] });
      else if (e instanceof ApiError && e.code === 'stale' && e.body.capture) { onChange(e.body.capture as Capture); setErr(t('capture.staleReloaded')); }
      else setErr(errorText(e)); // network errors keep the same key, so retrying cannot save twice
    } finally { setBusy(false); }
  };

  const suggest = async () => {
    setBusy(true); setErr(null);
    try { await post(`/captures/${cap.id}/suggest`, { consent: true }); setSuggested(true); }
    catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  const choose = async (url: string) => {
    setBusy(true); setErr(null);
    try {
      const { capture } = await post<{ capture: Capture }>('/captures', { url });
      if (!capture.event || capture.event.series_public_id !== cap.event?.series_public_id || url !== `https://openpride.run/events/${capture.event.slug}`) {
        setErr(t('errors.proposal_changed')); return;
      }
      key.current = newKey();
      setHandoff(null);
      onChange(capture);
      nav(`/capture?id=${capture.id}`, { replace: true });
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  const fromPage = cap.evidence.filter((e) => e.source === 'jsonld' || e.source === 'og').map((e) => t(`capture.field.${e.field}`, {}));
  const missing = MISSING_ORDER.filter((m) => cap.missing.includes(m));
  // With a title the event reads as a card and the form waits behind "Edit details"; without one the form comes first.
  const summarised = editable && !!cap.draft.title;
  const source = <a href={cap.url} target="_blank" rel="noopener noreferrer nofollow" className="link break-all text-[14px]">{cap.url}</a>;
  const canSuggest = !new URL(cap.url).search;
  const facts = [cap.draft.starts_at && fmtDateTime(cap.draft.starts_at.slice(0, 16), locale), [cap.draft.venue, cap.draft.city].filter(Boolean).join(', ')].filter(Boolean);
  const price = cap.draft.is_free ? t('capture.free') : cap.draft.price ? t('capture.price', { price: `${cap.draft.price} ${cap.draft.currency ?? ''}`.trim() }) : null;

  const editor = (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className={cap.state === 'manual' ? 'notice' : 'hint'}>{cap.state === 'manual' ? t('capture.manual') : fromPage.length ? t('capture.fromPage', { fields: fromPage.join(', ') }) : t('capture.draftHint')}</p>
      <Field label={t('capture.field.title')} required>{(p) => <input {...p} className="input" value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('capture.field.starts_at')}>{(p) => <input {...p} className="input" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />}</Field>
        <Field label={t('capture.field.timezone')} hint={t('capture.tzHint')}>{(p) => <input {...p} className="input" value={form.timezone} placeholder="Europe/Lisbon" list="capture-zones" maxLength={64} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />}</Field>
        <datalist id="capture-zones">{ZONES.map((z) => <option key={z} value={z} />)}</datalist>
      </div>
      <Field label={t('capture.field.venue')}>{(p) => <input {...p} className="input" value={form.venue} maxLength={200} onChange={(e) => setForm({ ...form, venue: e.target.value })} />}</Field>
      <Field label={t('capture.field.notes')}>{(p) => <textarea {...p} className="input min-h-[80px]" value={form.notes} maxLength={1000} onChange={(e) => setForm({ ...form, notes: e.target.value })} />}</Field>
      {dirty && <button className="btn btn-outline self-start" disabled={busy}>{t('capture.saveDraft')}</button>}
    </form>
  );

  return (
    <div className="flex flex-col gap-4">
      {!summarised && <div className="card p-4 flex flex-col gap-1">
        <p className="text-[13px] font-semibold text-sub">{t('capture.source')}</p>
        {source}
      </div>}

      {cap.state === 'confirmed' && cap.receipt ? (
        <div className="card p-5 flex flex-col gap-3" role="status">
          <p className="font-bold text-[18px] flex items-center gap-2"><CheckCircle2 size={20} className="text-accent" aria-hidden />{t('capture.done')}</p>
          <p className="text-sub">{t('capture.doneBody', { date: fmtDateTime(cap.receipt.confirmed_at, locale) })}</p>
          <Link to={`/me/plans/${cap.receipt.plan_id}#item-${cap.receipt.item_id}`} className="btn btn-primary self-start">{t('capture.openPlan')}</Link>
        </div>
      ) : (
        <>
          {cap.state === 'matched' && cap.event && <EventCard key={cap.event.id} e={cap.event} choose={choose} busy={busy} />}
          {editable && (
            <div className="card p-5 flex flex-col gap-3">
              {summarised && <>
                <h2 className="text-[20px] font-bold leading-snug break-words">{cap.draft.title}</h2>
                {facts.length > 0 && <div className="flex flex-col gap-0.5">{facts.map((f) => <p key={f as string}>{f}</p>)}</div>}
                {price && <p className="text-[14px]">{price}</p>}
                {source}
              </>}
              {cap.draft.cancelled && <p className="notice notice-danger" role="status">{t('capture.sourceCancelled')}</p>}
              {summarised && missing.length > 0 && <p className="hint">{t('capture.unknown', { fields: missing.map((m) => t(`capture.field.${m}`, {})).join(', ') })}</p>}
              {summarised ? (
                <details open={cap.state === 'manual'}>
                  <summary className="font-semibold cursor-pointer min-h-[44px] flex items-center gap-2"><Pencil size={16} aria-hidden />{t('capture.edit')}</summary>
                  <div className="pt-2">{editor}</div>
                </details>
              ) : editor}
            </div>
          )}

          {cap.state === 'matched' && !cap.event && <p role="status" className="notice">{t('errors.proposal_changed')}</p>}
          {(cap.state === 'matched' ? cap.event?.status === 'published' && Date.parse(cap.event.ends_at ?? cap.event.starts_at) >= Date.now() : !cap.draft.cancelled) && <div className="card p-5 flex flex-col gap-3">
            <h2 className="text-[18px] font-bold flex items-center gap-2"><CalendarPlus size={18} aria-hidden />{t('capture.addTitle')}</h2>
            {!!plans.data?.plans.length && <Field label={t('capture.plan')}>
              {(p) => (
                <select {...p} className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="new">{t('capture.newPlan')}</option>
                  {plans.data!.plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.title}</option>)}
                </select>
              )}
            </Field>}
            {target === 'new' && <Field label={t('capture.newPlanTitle')}>{(p) => <input {...p} className="input" value={planTitle} maxLength={120} placeholder={cap.draft.title || cap.event?.title || t('capture.defaultPlan')} onChange={(e) => setPlanTitle(e.target.value)} />}</Field>}
            <p className="hint">{t('capture.privateNote')}</p>
            <button type="button" className="btn btn-primary self-start" disabled={busy || dirty || (editable && !cap.draft.title)} onClick={confirm}>{busy ? t('common.sending') : t('capture.confirm')}</button>
            {dirty && <p className="hint">{t('capture.saveFirst')}</p>}
          </div>}
          {editable && !cap.draft.cancelled && (cap.draft.title || canSuggest) && (
            <div className="card px-5 divide-y divide-line">
              {cap.draft.title && (
                <div className="py-5 flex flex-col gap-2" data-testid="capture-organize">
                  <h2 className="text-[17px] font-bold">{t('capture.organize.title')}</h2>
                  <p className="hint">{t('capture.organize.body')}</p>
                  <button type="button" className="btn btn-outline self-start" disabled={dirty}
                    onClick={() => nav('/organize/events/new', { state: organizerHandoff(cap) })}>{t('capture.organize.cta')}</button>
                </div>
              )}
              {canSuggest && (
                <div className="py-5 flex flex-col gap-2" data-testid="capture-suggest">
                  <h2 className="text-[17px] font-bold">{t('capture.suggest.title')}</h2>
                  {suggested ? <p role="status">{t('capture.suggest.sent')}</p> : <>
                    <p className="hint">{t('capture.suggest.body')}</p>
                    <button type="button" className="btn btn-outline self-start" disabled={busy} onClick={suggest}>{t('capture.suggest.cta')}</button>
                  </>}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {err && <p className="err" role="alert">{err}</p>}

      {cap.state !== 'confirmed' && (
        <details className="card p-4">
          <summary className="font-semibold cursor-pointer min-h-[44px] flex items-center gap-2"><Smartphone size={16} aria-hidden />{t('capture.continueTitle')}</summary>
          <div className="flex flex-col gap-2 pt-2">
            <p className="hint">{t('capture.continueBody')}</p>
            {handoff ? (
              <>
                <p className="font-mono text-[13px] break-all bg-bg2 rounded-[10px] px-3 py-2">{handoff.url}</p>
                <p className="hint">{t('capture.continueExpires', { date: fmtDateTime(handoff.expires_at, locale) })}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={handoff.url} />
                  <button type="button" className="btn btn-sm btn-ghost" onClick={async () => { try { await del(`/captures/${cap.id}/handoff`); setHandoff(null); } catch (e) { setErr(errorText(e)); } }}>{t('capture.revoke')}</button>
                </div>
              </>
            ) : (
              <button type="button" className="btn btn-sm btn-outline self-start" onClick={async () => { try { setHandoff(await post(`/captures/${cap.id}/handoff`)); } catch (e) { setErr(errorText(e)); } }}>{t('capture.continueMake')}</button>
            )}
          </div>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <p className="hint">{t('capture.expires', { date: fmtDateTime(cap.expires_at, locale) })}</p>
        <button type="button" className="btn btn-sm btn-ghost text-danger" onClick={async () => { try { await del(`/captures/${cap.id}`); onDiscard(); } catch (e) { setErr(errorText(e)); } }}><Trash2 size={15} aria-hidden />{t('capture.discard')}</button>
      </div>
    </div>
  );
}

/** Resume a capture from another client via a short-lived, account-bound reference. */
export function CaptureResume() {
  const { token = '' } = useParams();
  const { t, user, ready } = useApp();
  useDocumentTitle(t('capture.title'));
  const nav = useNavigate();
  const q = useQuery<{ capture: Capture }>(ready && user ? `/captures/resume/${encodeURIComponent(token)}` : null);
  const [cap, setCap] = useState<Capture | null>(null);
  useEffect(() => { if (q.data) setCap(q.data.capture); }, [q.data]);
  const code = q.error instanceof ApiError ? q.error.code : null;
  return (
    <div className="container-op max-w-2xl py-8 flex flex-col gap-5">
      <h1 className="text-[28px] font-extrabold">{t('capture.resumeTitle')}</h1>
      {!ready ? <Spinner /> : !user ? <SignInPrompt text={t('capture.resumeSignIn')} /> : q.error ? (
        <div className="card p-5 flex flex-col gap-2"><p className="font-bold">{t(code === 'expired' ? 'capture.resumeExpired' : 'capture.resumeInvalid')}</p><Link to="/capture" className="btn btn-primary self-start">{t('capture.startNew')}</Link></div>
      ) : !cap ? <Spinner /> : <CaptureView cap={cap} onChange={setCap} onDiscard={() => nav('/capture', { replace: true })} />}
    </div>
  );
}
