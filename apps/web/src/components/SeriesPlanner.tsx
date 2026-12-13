import { useState } from 'react';
import { Link } from 'react-router';
import { PRACTICAL_FIELDS } from '@openpride/shared/src/practical.ts';
import { get, post, uuid } from '../lib/api';
import { useApp } from '../lib/app';
import { useQuery } from '../lib/hooks';
import type { WorkflowRun } from '../lib/types';
import { priceLabel, sourceName } from './EventCard';

type Choice = {
  selection: { eventId:string; planId:string; snapshot:string }; startsAt:string; endsAt:string|null; slug:string;
  prices: {status:string; min:number|null; max:number|null; currency:string|null}[];
  source:string; verifiedAt:string|null; buffer:number;
};
const shift = (date:string, days:number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0,10);

export function SeriesPlanner({ sourceId, timezone }: { sourceId:string; timezone:string }) {
  const { t } = useApp();
  const [open,setOpen] = useState(false);
  try {
    if (timezone !== 'UTC' && !timezone.includes('/')) throw new RangeError();
    new Intl.DateTimeFormat('en',{timeZone:timezone});
  } catch { return <p>{t('event.zoneUnknown')}</p>; }
  return open ? <SearchDates sourceId={sourceId} timezone={timezone} /> :
    <button type="button" className="btn btn-outline self-start" onClick={() => setOpen(true)}>{t('event.findDate')}</button>;
}

function SearchDates({ sourceId, timezone }: { sourceId:string; timezone:string }) {
  const { t,locale } = useApp();
  const plans = useQuery<{plans:{id:string; title:string; owner:boolean}[]}>('/me/plans');
  const own = plans.data?.plans.filter(p => p.owner);
  const today = new Intl.DateTimeFormat('sv-SE',{ timeZone:timezone }).format(new Date());
  const saturday = shift(today, (6 - new Date(today).getUTCDay()) || 7);
  const fmt = (value:string) => new Intl.DateTimeFormat(locale,{ dateStyle:'medium',timeStyle:'short',timeZone:timezone }).format(new Date(value));
  const [from,setFrom] = useState(saturday);
  const [to,setTo] = useState(saturday);
  const [after,setAfter] = useState('18:00');
  const [plan,setPlan] = useState('');
  const planId = plan || own?.[0]?.id;
  const [choices,setChoices] = useState<Choice[]>();
  const [run,setRun] = useState<WorkflowRun>();
  const [pending,setPending] = useState(0);
  const busy = pending > 0;
  const [cancelling,setCancelling] = useState(false);
  const [error,setError] = useState(false);
  const [uncertain,setUncertain] = useState(false);
  const expired = run?.state === 'awaiting_confirmation' && run.confirm_expires_at && Date.parse(run.confirm_expires_at) <= Date.now();
  const active = !!run && !expired && ['awaiting_confirmation','executing','verifying'].includes(run.state);
  const saved = run?.state === 'completed' && run.receipt?.actions.find(a => a.verification?.ok && a.result?.status === 'saved')?.result;
  const chosen = choices?.find(x => x.selection.eventId === run?.input.eventId);
  async function request(fn:()=>Promise<void>) {
    setPending(n=>n+1); setError(false);
    try { await fn(); } catch { setError(true); } finally { setPending(n=>n-1); }
  }
  async function read(id:string) {
    setUncertain(true);
    const result = await get<{run:WorkflowRun}>(`/concierge/runs/${id}`);
    setRun(prev => prev?.id === id && ['completed','failed','cancelled'].includes(prev.state) ? prev : result.run);
    setUncertain(false);
  }
  function decide(action:'cancel'|'confirm') {
    if (!run) return;
    void request(async () => {
      if (action === 'cancel') setCancelling(true);
      try { await post(`/concierge/runs/${run.id}/${action}`,action === 'confirm' ? { digest:run.confirm_digest } : {}); }
      finally {
        try { await read(run.id); }
        finally { if (action === 'cancel') setCancelling(false); }
      }
    });
  }
  if (plans.error) return <button type="button" className="link" onClick={plans.reload}>{t('common.retry')}</button>;
  if (!own) return <p role="status">{t('common.loading')}</p>;
  if (!own.length) return <Link className="link" to="/me/plans">{t('me.plans.new')}</Link>;
  return <div className="grid gap-3">
    <h3 className="font-bold">{t('event.findDate')}</h3>
    <form hidden={!!active || !!saved} onChange={() => { setChoices(undefined); setRun(undefined); }} onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      setChoices(undefined); setRun(undefined);
      void request(async () => {
        const result = await post<{choices:Choice[]; narrow:boolean}>('/concierge/series-dates',{
          planId,sourceId,timezone,from,to,after:after || undefined, needs:data.getAll('needs'),
          maxEUR:data.get('max') ? Number(data.get('max')) : undefined,
        });
        if (result.narrow) setError(true); else setChoices(result.choices);
      });
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-2">
        <select className="input" aria-label={t('event.destination')} value={planId} onChange={e=>setPlan(e.target.value)}>
          {own.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <button type="button" className="btn btn-sm btn-outline justify-self-start" onClick={() => {
          setFrom(saturday); setTo(saturday); setAfter('18:00'); setChoices(undefined); setRun(undefined);
        }}>{t('event.nextSat')} 18:00 · {saturday}</button>
        <p className="hint">{timezone}</p>
        <div className="flex flex-wrap gap-2">
          <label>{t('event.dateFrom')}<input type="date" className="input" required min={today} value={from} onChange={e=>setFrom(e.target.value)} /></label>
          <label>{t('event.dateTo')}<input type="date" className="input" required min={from} max={from ? shift(from,89) : undefined} value={to} onChange={e=>setTo(e.target.value)} /></label>
          <label>{t('event.dateAfter')}<input type="time" className="input" value={after} onChange={e=>setAfter(e.target.value)} /></label>
          <label>{t('event.entryPrice')}<input type="number" className="input" name="max" min="0" max="100000" step="0.01" /></label>
        </div>
        <details><summary>{t('event.mustHave')}</summary>
          {PRACTICAL_FIELDS.map(f=><label key={f} className="block"><input type="checkbox" name="needs" value={f}/> {t('practical.field.'+f)}</label>)}
        </details>
        <button className="btn btn-primary">{t('common.search')}</button>
      </fieldset>
    </form>
    {error && !saved && <p role="alert">{t(uncertain ? 'event.checkReceipt' : 'event.trySearch')}</p>}
    <div aria-live="polite" className="grid gap-2">
      {busy && <p>{t('common.loading')}</p>}
      {!run && choices?.length === 0 && <><p>{t('event.noFit')}</p><button className="btn btn-outline" type="button" disabled={busy || to >= shift(from,89)}
        onClick={() => {setTo(shift(to,7) > shift(from,89) ? shift(from,89) : shift(to,7)); setChoices(undefined);}}>{t('event.extendWeek')}</button></>}
      {!run && choices?.map(c=><div key={c.slug} className="card grid gap-1 p-3">
        <Link to={'/events/'+c.slug} className="link">{fmt(c.startsAt)} · {timezone}</Link>
        <span>{c.prices.map(p=>p.status !== 'free' && (p.status !== 'paid' || !/^[A-Z]{3}$/.test(p.currency ?? '')) ? t('event.checkPrice') : priceLabel({price_status:p.status, is_free:p.status==='free', cost_min:p.min, cost_max:p.max, currency:p.currency ?? ''},locale,t)).join(' / ')}</span>
        <span className="hint">{sourceName(c.source)} · {c.verifiedAt ? fmt(c.verifiedAt) : t('event.unverifiedDate')}</span>
        <p>{t('event.fitsPlan',{ n:c.buffer })}</p>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void request(async () => {
          const r = await post<{run:WorkflowRun}>('/concierge/workflows/series_date',{ input:c.selection,idempotencyKey:uuid(),locale });
          setRun(r.run);
        })}>{t('event.reviewDate')}</button>
      </div>)}
      {active && chosen && run && <>
        <strong>{fmt(chosen.startsAt)} · {timezone} → {own.find(p=>p.id===planId)?.title}</strong>
        <p>{t('event.saveOnly')}</p>
        {run.confirm_expires_at && <p>{t('event.expiresDate')} {fmt(run.confirm_expires_at)}</p>}
        {!uncertain && run.state==='awaiting_confirmation' ?
          <button className="btn btn-primary" type="button" disabled={busy} onClick={()=>decide('confirm')}>{t('common.confirm')}</button> :
          <button className="btn btn-outline" type="button" disabled={busy} onClick={()=>void request(()=>read(run.id))}>{t('event.checkReceipt')}</button>}
        <button className="btn btn-outline" type="button" disabled={uncertain || cancelling || run.state==='verifying'} onClick={()=>decide('cancel')}>{t('common.cancel')}</button>
      </>}
      {saved && <Link className="link" to={`/me/plans/${saved.planId}#item-${saved.itemId}`}>{t('event.savedDate')}</Link>}
      {run && !active && !saved && <p>{t(run.state==='cancelled' && !run.error ? 'event.stopped' : 'event.trySearch')}</p>}
    </div>
  </div>;
}
