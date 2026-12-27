import { travelLeg } from '../../lib/trip';
import { dayItinerary, savedDayValid, type OfflineDay } from '@openpride/shared';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Accessibility, ArrowLeft, CalendarPlus, Link2, LogOut, MapPin, Plus, Sparkles, StickyNote, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { del, get, patch, post, put, qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { TIMEZONES, browserTz, fmtDate, fmtDateTime, fmtMoney, fmtRange, localInputToIso, noteParts, rangeWord } from '../../lib/format';
import type { EventItem, Place, PlanDetail as Detail, PlanInvite, PlanItem } from '../../lib/types';
import { Async, CopyButton, Dialog, Field, RequireAuth } from '../../components/ui';
import { placeKind } from '../cities/shared';
import { ContinuityBadge, ContinuityPanel, PlanAlerts } from './PlanContinuity';
import { PlanDecision } from './PlanDecision';
import { NearbyPlaces } from './PlanNearby';
import { PlanRecovery } from './PlanRecovery';
import { NextStop, useOnline } from './PlanDay';

export default function PlanDetailPage() {
  const { user } = useApp();
  const { id } = useParams();
  return <RequireAuth><PlanSession key={JSON.stringify([user?.id, id])} /></RequireAuth>;
}

type Saved = { day: OfflineDay; started: number };

function PlanSession() {
  const online = useOnline();
  const [epoch, reset] = useState(0);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [expired, setExpired] = useState(false);
  const previous = useRef<number | undefined>(undefined);
  const { t, locale } = useApp();

  useDocumentTitle(online ? null : t('day.offlineTitle'));
  useEffect(() => {
    const clear = () => setSaved(null);
    const invalidate = () => { clear(); reset((n) => n + 1); };
    let channel: BroadcastChannel | undefined;
    try {
      channel = new BroadcastChannel('op-session');
      channel.onmessage = invalidate;
    } catch { /* use storage events */ }
    const account = (e: StorageEvent) => { if (e.key === 'op.member' || !e.key) invalidate(); };
    window.addEventListener('pagehide', clear);
    window.addEventListener('storage', account);
    window.addEventListener('online', clear);
    return () => {
      channel?.close();
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('storage', account);
      window.removeEventListener('online', clear);
    };
  }, []);
  useEffect(() => {
    if (!saved) return;
    const check = () => {
      if (!savedDayValid(saved.day, performance.now() - saved.started, Date.now())) {
        setSaved(null);
        setExpired(true);
      }
    };
    check();
    const timer = window.setInterval(check, 1000);
    document.addEventListener('visibilitychange', check);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [saved]);
  // Unmount the private query, dialogs and confirmation state on disconnect.
  // Reconnection mounts a new authenticated query before any controls can appear.
  if (online) return <PlanDetailInner key={epoch} saved={saved} save={(value) => { setExpired(false); setSaved(value); }} previous={previous} />;
  const day = saved && savedDayValid(saved.day, performance.now() - saved.started, Date.now()) ? saved.day : null;
  return <section className="container-op max-w-2xl py-8">
    <h1 className="text-2xl font-bold">{t('day.offlineTitle')}</h1>
    {!day ? <p role="status">{t(expired ? 'day.offlineExpired' : 'day.reconnect')}</p> :
      <div className="card p-5 mt-4 flex flex-col gap-4">
        <p role="status">{t('day.offline', { time: fmtDateTime(day.checked_at, locale) })}</p>
        <p className="hint">{t('day.until', { revision: day.revision, time: fmtDateTime(day.expires_at, locale) })}</p>
        <ol className="divide-y divide-line">
          {dayItinerary(day.stops, Date.now()).stops.map((stop) => (
            <li className="py-3 break-words" key={stop.id}>
              <p className="font-bold">{stop.title}</p>
              <p>{fmtDateTime(stop.starts_at, locale, stop.timezone)} · {stop.timezone}</p>
              {stop.status === 'cancelled' ? <p>{t('day.statusCancelled')}</p> : <>
                {stop.state === 'changed' && <p className="text-warn">{t('plan.continuity.stateChanged')}</p>}
                <p>{stop.venue || t('day.locationUnknown')}</p>
              </>}
              <p className="hint">{stop.verified_at ? t('day.sourceChecked', { when: fmtDateTime(stop.verified_at, locale) }) : t('day.notChecked')}</p>
            </li>
          ))}
        </ol>
        <button className="btn btn-outline" onClick={() => setSaved(null)}>{t('day.forget')}</button>
      </div>}
  </section>;
}

function itemTime(i: PlanItem) { return i.starts_at ?? i.event_starts_at; }

function priceText(i: PlanItem, locale: string, t: (k: string, v?: Record<string, string | number>) => string) {
  if (i.kind !== 'event') return null;
  if (i.is_free) return t('event.free');
  const m = fmtMoney(i.cost_min, i.currency ?? 'EUR', locale);
  return m ? t('event.fromPrice', { price: m }) : t('event.checkPrice');
}

function ItemRow({ i, planId, tz, canRemove, isOwner, bufferMin, onVote, onRemove, onChanged }: { i: PlanItem; planId: string; tz: string; canRemove: boolean; isOwner: boolean; bufferMin: number; onVote: (v: Partial<PlanItem>) => void; onRemove: () => void; onChanged: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const vote = async (value: 1 | -1) => {
    const next = i.my_vote === value ? 0 : value;
    const r = await run('vote', () => put<{ score: number; up: number; down: number; my_vote: number | null }>(`/plans/${planId}/items/${i.id}/vote`, { value: next }));
    if (r) onVote(r);
  };
  const when = itemTime(i);
  const zone = i.timezone || tz;
  const note = i.kind === 'note' ? noteParts(i.note, i.venue_name) : { title: '', details: i.note };
  const name = i.title ?? note.title; const details = note.details;
  const to = i.kind === 'event' && i.slug ? `/events/${i.slug}` : i.kind === 'place' && i.slug ? `/places/${i.slug}` : null;
  const price = priceText(i, locale, t);
  const access = i.kind === 'event' ? (i.event_accessibility ?? []) : Object.entries(i.place_accessibility ?? {}).filter(([, a]) => a?.value).map(([k]) => k);
  return (
    <li id={`item-${i.id}`} className="card p-4 flex gap-3 items-start min-w-0 scroll-mt-20">
      <div className="flex flex-col items-center gap-0.5 shrink-0" role="group" aria-label={t('plan.voteLabel', { title: name })}>
        <button type="button" className={`btn btn-icon btn-sm ${i.my_vote === 1 ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={i.my_vote === 1} aria-label={t('plan.voteUp')} disabled={pending === 'vote'} onClick={() => vote(1)}><ThumbsUp size={16} aria-hidden /></button>
        <span className="text-[14px] font-bold tabular-nums" aria-label={t('plan.score', { up: i.up, down: i.down })}>{i.score}</span>
        <button type="button" className={`btn btn-icon btn-sm ${i.my_vote === -1 ? 'btn-dark' : 'btn-ghost'}`} aria-pressed={i.my_vote === -1} aria-label={t('plan.voteDown')} disabled={pending === 'vote'} onClick={() => vote(-1)}><ThumbsDown size={16} aria-hidden /></button>
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap gap-1.5">
          <span className="badge">{i.kind === 'event' ? t('cities.mapEvent') : i.kind === 'place' ? placeKind(i.place_kind ?? 'other', t) : t('plan.note')}</span>
          {i.event_status === 'cancelled' && <span className="badge badge-danger">{t('event.cancelled')}</span>}
          <ContinuityBadge state={i.continuity?.state} />
          {price && <span className="badge">{price}</span>}
          {access.length > 0 && <span className="badge badge-ok"><Accessibility size={12} aria-hidden />{t('plan.accessInfo', { n: access.length })}</span>}
        </div>
        <p className="font-semibold text-[16px] break-words">{to ? <Link to={to} className="hover:underline">{i.title}</Link> : name}</p>
        <p className="text-sub text-[14px]">
          {when ? fmtRange(when, i.kind === 'note' ? i.ends_at : null, locale, zone) : t('plan.noTime')}
          {when && zone !== browserTz() && ` (${zone})`}
          {(i.venue_name || i.place_address) && <> · <MapPin size={12} className="inline" aria-hidden /> {i.venue_name ?? i.place_address}</>}
        </p>
        {details && <p className="text-[14px] whitespace-pre-line break-words">{details}</p>}
        {i.kind === 'place' && <p className="hint">{t('places.hoursNotVerified')}</p>}
        <ContinuityPanel i={i} planId={planId} isOwner={isOwner} bufferMin={bufferMin} onChanged={onChanged} />
      </div>
      {canRemove && (
        <button type="button" className="btn btn-icon btn-sm btn-ghost shrink-0" aria-label={t('plan.removeItem', { title: name })} disabled={pending === 'rm'}
          onClick={async () => { if (await run('rm', () => del(`/plans/${planId}/items/${i.id}`), t('plan.removed'))) onRemove(); }}><X size={16} aria-hidden /></button>
      )}
    </li>
  );
}

function AddItem({ planId, onAdded }: { planId: string; onAdded: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'event' | 'place' | 'note' | 'trip'>('event');
  const [qText, setQText] = useState('');
  const [results, setResults] = useState<{ id: string; label: string; sub: string }[] | null>(null);
  const [note, setNote] = useState('');
  const [invalidTrip, setInvalidTrip] = useState(false);
  const [when, setWhen] = useState('');
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run('search', async () => {
      if (mode === 'event') return (await get<{ events: EventItem[] }>(`/events${qs({ q: qText, limit: 8 })}`)).events.map((x) => ({ id: x.id, label: x.title, sub: `${fmtDateTime(x.starts_at, locale, x.timezone)} · ${x.city}` }));
      return (await get<{ places: Place[] }>(`/places${qs({ q: qText, limit: 8 })}`)).places.map((x) => ({ id: x.id, label: x.name, sub: [x.neighborhood, x.city_name].filter(Boolean).join(' · ') || placeKind(x.kind, t) }));
    });
    if (r) setResults(r);
  };
  const add = async (body: Record<string, unknown>) => {
    if (await run('add', () => post(`/plans/${planId}/items`, body), t('plan.added'))) { setOpen(false); setResults(null); setQText(''); setNote(''); setWhen(''); onAdded(); }
  };
  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setOpen(true)}><Plus size={18} aria-hidden />{t('plan.suggest')}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('plan.suggestTitle')}>
        <div className="flex flex-col gap-4">
          <div className="tabbar flex-wrap" role="group" aria-label={t('plan.suggestKind')}>
            {(['event', 'place', 'note', 'trip'] as const).map((m) => <button key={m} type="button" className="chip" aria-pressed={mode === m} onClick={() => { setMode(m); setResults(null); }}>{t(m === 'trip' ? 'plan.trip' : `plan.add.${m}`)}</button>)}
          </div>
          {mode === 'trip' ? (
            <form className="flex flex-col gap-3" onChange={() => setInvalidTrip(false)} onSubmit={e => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const read = (key: string) => String(data.get(key) ?? '');
              const leg = travelLeg(read('from'), read('to'), read('depart'), read('arrive'), read('zone'));
              setInvalidTrip(!leg);
              if (leg) void add(leg);
            }}>
              <p className="hint">{t('plan.tripPrivacy')}</p>
              {(['from','to','depart','arrive'] as const).map(key =>
                <Field key={key} label={t('plan.trip_' + key)} required>{props =>
                  <input {...props} required name={key} type={key === 'from' || key === 'to' ? 'text' : 'datetime-local'}
                    maxLength={160} className="input min-w-0" />}</Field>)}
              <Field label={t('plan.tripZone')}>{props =>
                <select {...props} name="zone" className="input" defaultValue={browserTz()}>
                  {[...new Set([browserTz(), 'UTC', ...TIMEZONES])].map(zone => <option key={zone}>{zone}</option>)}
                </select>}</Field>
              {invalidTrip && <p role="alert">{t('plan.tripError')}</p>}
              <button type="submit" disabled={!!pending} className="btn btn-primary">{t('plan.tripSave')}</button>
            </form>
          ) : mode === 'note' ? (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void add({ kind: 'note', note: note.trim(), startsAt: when ? localInputToIso(when, browserTz()) : null }); }}>
              <Field label={t('plan.noteLabel')} required>{(p) => <textarea {...p} className="input" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
              <Field label={t('plan.timeLabel')} hint={t('plan.timeHint', { tz: browserTz() })}>{(p) => <input {...p} type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} />}</Field>
              <button type="submit" className="btn btn-primary self-start" disabled={!note.trim() || pending === 'add'}>{t('plan.addNote')}</button>
            </form>
          ) : (
            <>
              <form className="flex gap-2" onSubmit={search}>
                <label className="sr-only" htmlFor="plan-search">{t('common.search')}</label>
                <input id="plan-search" className="input" placeholder={mode === 'event' ? t('plan.searchEvents') : t('plan.searchPlaces')} value={qText} onChange={(e) => setQText(e.target.value)} />
                <button type="submit" className="btn btn-outline shrink-0" disabled={pending === 'search'}>{t('common.search')}</button>
              </form>
              {results && (results.length ? (
                <ul className="flex flex-col divide-y divide-line">
                  {results.map((r) => (
                    <li key={r.id} className="py-2 flex items-center gap-3">
                      <div className="flex-1 min-w-0"><p className="font-semibold truncate">{r.label}</p><p className="text-sub text-[13px] truncate">{r.sub}</p></div>
                      <button type="button" className="btn btn-sm btn-primary shrink-0" disabled={pending === 'add'} onClick={() => add({ kind: mode, refId: r.id })}>{t('plan.addThis')}</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sub">{t('plan.noResults')}</p>)}
            </>
          )}
        </div>
      </Dialog>
    </>
  );
}

function Invites({ planId, invites, reload }: { planId: string; invites: PlanInvite[]; reload: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [hours, setHours] = useState(72);
  const [uses, setUses] = useState(10);
  const [fresh, setFresh] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<PlanInvite | null>(null);
  const [removeToo, setRemoveToo] = useState(false);
  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="inv-h">
      <h2 id="inv-h" className="font-bold text-[17px] flex items-center gap-2"><Link2 size={18} className="text-accent" aria-hidden />{t('plan.invites')}</h2>
      <p className="text-sub text-[14px]">{t('plan.invitesBody')}</p>
      <form className="grid grid-cols-2 gap-3 items-end" onSubmit={async (e) => {
        e.preventDefault();
        const r = await run('inv', () => post<{ token: string }>(`/plans/${planId}/invites`, { expiresInHours: hours, maxUses: uses }));
        if (r) { setFresh(`${window.location.origin}/plan-invites/${r.token}`); reload(); }
      }}>
        <Field label={t('plan.expiresIn')}>{(p) => <select {...p} className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[24, 72, 168, 720].map((h) => <option key={h} value={h}>{t('plan.hours', { n: h })}</option>)}</select>}</Field>
        <Field label={t('plan.maxUses')}>{(p) => <input {...p} type="number" min={1} max={50} className="input" value={uses} onChange={(e) => setUses(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} />}</Field>
        <button type="submit" className="btn btn-primary col-span-2 justify-self-start" disabled={pending === 'inv'}>{t('plan.createInvite')}</button>
      </form>
      {invites.length > 0 && (
        <ul className="flex flex-col divide-y divide-line text-[14px]">
          {invites.map((i) => (
            <li key={i.id} className="py-2 flex flex-wrap items-center gap-2">
              <span className={`badge ${i.state === 'ok' ? 'badge-ok' : ''}`}>{t(`plan.inviteState.${i.state}`)}</span>{' '}
              <span className="text-sub flex-1 min-w-[10rem]">{t('plan.inviteMeta', { uses: i.uses, max: i.max_uses, date: fmtDateTime(i.expires_at, locale) })}</span>
              {i.state === 'ok' && <button type="button" className="btn btn-sm btn-ghost text-danger" onClick={() => { setRemoveToo(false); setRevoking(i); }}>{t('plan.revoke')}</button>}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!revoking} onClose={() => setRevoking(null)} title={t('plan.revokeTitle')} footer={<>
        <button type="button" className="btn btn-ghost" onClick={() => setRevoking(null)}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-danger" disabled={pending === 'rv'} onClick={async () => {
          if (!revoking) return;
          const done = await run('rv', () => del(`/plans/${planId}/invites/${revoking.id}${removeToo ? '?removeMembers=true' : ''}`), t('plan.inviteRevoked'));
          if (done) { setRevoking(null); reload(); }
        }}>{t('plan.revoke')}</button>
      </>}>
        <div className="flex flex-col gap-3">
          <p>{t('plan.revokeBody')}</p>
          {!!revoking?.joined && <label className="flex items-start gap-2 min-h-[44px]">
            <input type="checkbox" className="mt-1" checked={removeToo} onChange={(e) => setRemoveToo(e.target.checked)} />
            <span>{t('plan.revokeRemove', { n: revoking.joined })}</span>
          </label>}
        </div>
      </Dialog>
      <Dialog open={!!fresh} onClose={() => setFresh(null)} title={t('plan.inviteCreated')} footer={<button type="button" className="btn btn-primary" onClick={() => setFresh(null)}>{t('common.close')}</button>}>
        <div className="flex flex-col gap-3">
          <input className="input font-mono text-[13px]" readOnly value={fresh ?? ''} onFocus={(x) => x.currentTarget.select()} aria-label={t('plan.inviteCreated')} />
          {fresh && <CopyButton text={fresh} className="btn btn-outline self-start" />}
          <p className="hint">{t('plan.inviteOnce')}</p>
        </div>
      </Dialog>
    </section>
  );
}

function PlanDetailInner({ saved, save, previous }: {
  saved: Saved | null; save: (value: Saved | null) => void; previous: { current: number | undefined };
}) {
  const { id = '' } = useParams();
  const { t, locale, toast } = useApp();
  const nav = useNavigate();
  const q = useQuery<Detail>(`/plans/${id}`);
  const { hash } = useLocation();
  const loadedId = q.data?.plan.id;
  useEffect(() => {
    if (loadedId !== id || (hash !== '#decide-h' && hash !== '#alerts-h')) return;
    const heading = document.getElementById(hash.slice(1));
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView();
  }, [hash, id, loadedId]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (q.error || q.data?.role === 'invited' || (saved && q.data && q.data.plan.revision !== saved.day.revision)) save(null);
  }, [q.error, q.data, saved]);
  useEffect(() => {
    if (!q.data || q.error) return;
    const revision = q.data.plan.revision;
    if (previous.current !== undefined) toast(t(previous.current === revision ? 'day.backOnline' : 'day.changedSince'), 'ok');
    previous.current = undefined;
    const remember = () => { previous.current = revision; };
    window.addEventListener('offline', remember);
    return () => window.removeEventListener('offline', remember);
  }, [q.data, q.error]);
  const { pending, run } = useAction();
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useDocumentTitle(q.data?.plan.title ?? t('me.tabs.plans'));
  const setItem = (itemId: string, p: Partial<PlanItem>) => q.setData((d) => d && { ...d, items: d.items.map((x) => (x.id === itemId ? { ...x, ...p } : x)) });
  return (
    <div className="container-op max-w-5xl pb-10">
      <Link to="/me/plans" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline mt-6"><ArrowLeft size={16} aria-hidden />{t('me.tabs.plans')}</Link>
      <Async q={q} rows={3}>
        {(d) => {
          const p = d.plan;
          if (d.role === 'invited') return (
            <div className="card p-6 mt-4 flex flex-col gap-3">
              <h1 className="text-[26px] font-extrabold">{p.title}</h1>
              <p>{t('plan.invitedBody')}</p>
              <div className="flex gap-2">
                <button type="button" className="btn btn-primary" disabled={!!pending} onClick={async () => { if (await run('acc', () => post(`/me/plans/${p.id}/respond`, { status: 'accepted' }), t('me.plans.acceptedToast'))) q.reload(); }}>{t('common.accept')}</button>
                <button type="button" className="btn btn-outline" disabled={!!pending} onClick={async () => { if (await run('dec', () => post(`/me/plans/${p.id}/respond`, { status: 'declined' }), t('me.plans.declinedToast'))) nav('/me/plans'); }}>{t('common.decline')}</button>
              </div>
            </div>
          );
          const items = [...d.items].sort((a, b) => b.score - a.score || (itemTime(a) ?? '9').localeCompare(itemTime(b) ?? '9'));
          return (
            <div>
              <header className="pt-4 pb-6 flex flex-col gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {p.by_assistant && <span className="badge badge-accent"><Sparkles size={12} aria-hidden />{t('me.plans.byAssistant')}</span>}
                  <span className="badge">{d.role === 'owner' ? t('plan.youOwn') : t('plan.youMember')}</span>
                  <span className="badge">{t('plan.private')}</span>
                </div>
                <h1 className="text-[28px] sm:text-[36px] font-extrabold break-words">{p.title}</h1>
                <p className="text-sub">{p.starts_on ? (p.ends_on && p.ends_on !== p.starts_on ? `${fmtDate(p.starts_on, locale, 'UTC')} ${rangeWord(locale)} ${fmtDate(p.ends_on, locale, 'UTC')}` : fmtDate(p.starts_on, locale, 'UTC', { dateStyle: 'full' })) : t('me.plans.noDate')}</p>
                <details className="my-3 text-sm">
                  <summary className="cursor-pointer font-semibold py-2">{t('plan.tripBefore')}</summary>
                  <ul className="list-disc ps-5 space-y-1">
                    {['Dates','Access','Return'].map(key => <li key={key}>{t('plan.tripCheck' + key)}</li>)}
                  </ul>
                </details>
                {p.notes && <p className="whitespace-pre-line max-w-2xl">{p.notes}</p>}
                <div className="flex flex-wrap gap-2 mt-2">
                  <AddItem planId={p.id} onAdded={q.reload} />
                  <NearbyPlaces planId={p.id} onAdded={q.reload} />
                  <a href={`/api/v1/plans/${p.id}/calendar.ics`} download className="btn btn-outline" title={t('day.calendarHint')}><CalendarPlus size={18} aria-hidden />{t('plan.ics')}</a>
                  {d.role === 'member' && <button type="button" className="btn btn-danger-outline" onClick={() => setLeaving(true)}><LogOut size={18} aria-hidden />{t('plan.leave')}</button>}
                </div>
              </header>
              <NextStop d={d} online />
              <section className="card p-4 mb-5 flex flex-wrap items-center gap-3">
                <p className="hint flex-1 min-w-40" role="status">{saved ? t('day.until', { revision: saved.day.revision, time: fmtDateTime(saved.day.expires_at, locale) }) : t('day.memory')}</p>
                <button className="btn btn-outline" disabled={!!pending} onClick={async () => {
                  if (saved) { save(null); return; }
                  const started = performance.now();
                  const controller = new AbortController();
                  request.current = controller;
                  const day = await run('saveDay', () => get<OfflineDay>(`/plans/${p.id}/day`, controller.signal));
                  if (!day || controller.signal.aborted || !navigator.onLine) return;
                  if (day.revision !== p.revision) { q.reload(); toast(t('day.changedSince')); return; }
                  if (!day.stops.length) { toast(t('day.noPublic')); return; }
                  save({ day, started });
                }}>{t(saved ? 'day.forget' : 'day.save')}</button>
              </section>
              <fieldset className="contents">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr] items-start">
                <section aria-labelledby="items-h" className="min-w-0">
                  <h2 id="items-h" className="text-[20px] font-bold mb-1">{t('plan.items')}</h2>
                  <p className="hint mb-3">{t('plan.itemsHint')}</p>
                  {items.length ? (
                    <ul className="flex flex-col gap-3">
                      {items.map((i) => <ItemRow key={i.id} i={i} planId={p.id} tz={p.timezone || browserTz()} canRemove={d.role === 'owner' || i.added_by_me} isOwner={d.role === 'owner'} bufferMin={p.travel_buffer_min ?? 15} onVote={(v) => setItem(i.id, v)} onRemove={q.reload} onChanged={q.reload} />)}
                    </ul>
                  ) : <div className="card p-6 text-center text-sub"><StickyNote className="mx-auto mb-2" aria-hidden />{t('plan.noItems')}</div>}
                </section>
                <aside className="flex flex-col gap-4 min-w-0">
                  <section className="card p-5 flex flex-col gap-3" aria-labelledby="mem-h">
                    <h2 id="mem-h" className="font-bold text-[17px]">{t('me.plans.members')}</h2>
                    <ul className="flex flex-col gap-1.5 text-[15px]">
                      {d.members.map((m) => (
                        <li key={m.participant} className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{m.display_name ?? t('plan.participant', { n: m.participant })}</span>
                          {m.self && <span className="badge">{t('plan.you')}</span>}
                          {m.is_owner ? <span className="badge badge-accent">{t('plan.owner')}</span>
                            : m.status ? <span className="badge">{t(`me.plans.memberStatus.${m.status}`)}</span> : <span className="text-sub text-[13px]">{t('plan.attendanceHidden')}</span>}
                        </li>
                      ))}
                    </ul>
                    {d.role === 'member' && d.me && (
                      <div className="border-t border-line pt-3 flex flex-col gap-1">
                        <p className="label">{t('plan.myVisibility')}</p>
                        {(['show_profile', 'show_attendance'] as const).map((k) => (
                          <label key={k} className="check"><input type="checkbox" checked={d.me![k]} disabled={pending === k} onChange={async (e) => {
                            const body = k === 'show_profile' ? { showProfile: e.target.checked } : { showAttendance: e.target.checked };
                            const r = await run(k, () => patch<{ me: NonNullable<Detail['me']> }>(`/plans/${p.id}/me`, body), t('passport.settingsSaved'));
                            if (r) q.setData((x) => x && { ...x, me: r.me });
                          }} />{t(`plan.${k}`)}</label>
                        ))}
                      </div>
                    )}
                  </section>
                  <PlanRecovery planId={p.id} isOwner={d.role === 'owner'} items={d.items} bufferMin={p.travel_buffer_min ?? 15} revision={p.revision ?? 1} online onPlanChanged={q.reload} />
                  <PlanDecision planId={p.id} items={d.items} onPlanChanged={q.reload} />
                  <PlanAlerts planId={p.id} enabled={!!d.alerts} onSet={(v) => q.setData((x) => x && { ...x, alerts: v })} />
                  {d.role === 'owner' && <Invites planId={p.id} invites={d.invites} reload={q.reload} />}
                  {d.role === 'owner' && <button type="button" className="btn btn-danger-outline self-start" onClick={() => setDeleting(true)}>{t('plan.delete')}</button>}
                </aside>
              </div>
              </fieldset>
              <Dialog open={deleting} onClose={() => setDeleting(false)} title={t('plan.deleteTitle')}
                footer={<>
                  <button type="button" className="btn btn-ghost" onClick={() => setDeleting(false)}>{t('common.cancel')}</button>
                  <button type="button" className="btn btn-danger" disabled={pending === 'delete'} onClick={async () => { if (await run('delete', () => del(`/me/plans/${p.id}`), t('plan.deleted'))) { save(null); nav('/me/plans'); } }}>{t('plan.delete')}</button>
                </>}>
                <p>{t('plan.deleteBody', { title: p.title })}</p>
              </Dialog>
              <Dialog open={leaving} onClose={() => setLeaving(false)} title={t('plan.leaveTitle')}
                footer={<>
                  <button type="button" className="btn btn-ghost" onClick={() => setLeaving(false)}>{t('common.cancel')}</button>
                  <button type="button" className="btn btn-danger" disabled={pending === 'leave'} onClick={async () => { if (await run('leave', () => post(`/plans/${p.id}/leave`), t('plan.left'))) nav('/me/plans'); }}>{t('plan.leave')}</button>
                </>}>
                <p>{t('plan.leaveBody', { title: p.title })}</p>
              </Dialog>
            </div>
          );
        }}
      </Async>
    </div>
  );
}

