import { useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, ArrowRight, BellRing, Check, ExternalLink, RefreshCw } from 'lucide-react';
import { get, post, put } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction } from '../../lib/hooks';
import { fmtDate, fmtDateTime, fmtMoney } from '../../lib/format';
import type { PlanAlternative, PlanContinuityState, PlanItem } from '../../lib/types';
import { Dialog } from '../../components/ui';

type T = (k: string, v?: Record<string, string | number>) => string;

const STATE_BADGE: Record<Exclude<PlanContinuityState, 'ok'>, string> = {
  changed: 'badge-warn', cancelled: 'badge-danger', stale: '', past: '', unavailable: 'badge-danger',
};
const STATE_KEY: Record<Exclude<PlanContinuityState, 'ok'>, string> = {
  changed: 'stateChanged', cancelled: 'stateCancelled', stale: 'stateStale', past: 'statePast', unavailable: 'stateUnavailable',
};

export function ContinuityBadge({ state }: { state?: PlanContinuityState }) {
  const { t } = useApp();
  if (!state || state === 'ok' || state === 'cancelled') return null; // cancelled already has its own badge
  return <span className={`badge ${STATE_BADGE[state]}`}>{t(`plan.continuity.${STATE_KEY[state]}`)}</span>;
}

export function valueText(field: string, v: unknown, locale: string, t: T, currency: string | null) {
  if (v === null || v === undefined || v === '') return t('plan.continuity.unknown');
  if (field === 'starts_at' || field === 'ends_at') return fmtDateTime(String(v), locale);
  if (field === 'status') return v === 'cancelled' ? t('event.cancelled') : String(v);
  if (field === 'cost') return Number(v) === 0 ? t('plan.continuity.free') : (fmtMoney(v as number, currency ?? 'EUR', locale) ?? String(v));
  return String(v);
}

/** What changed, conflicts, source and the owner's keep/replace actions for one plan item. */
export function ContinuityPanel({ i, planId, isOwner, bufferMin, onChanged }: { i: PlanItem; planId: string; isOwner: boolean; bufferMin: number; onChanged: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [alts, setAlts] = useState<PlanAlternative[] | null>(null);
  const [open, setOpen] = useState(false);
  const c = i.continuity;
  if (i.kind !== 'event') return null;
  const needsAction = c && ['changed', 'cancelled', 'unavailable'].includes(c.state);
  const findAlts = async () => {
    setOpen(true); setAlts(null);
    const r = await run('alts', () => get<{ alternatives: PlanAlternative[] }>(`/plans/${planId}/items/${i.id}/alternatives`));
    setAlts(r ? r.alternatives : []);
  };
  const replace = async (eventId: string) => {
    const ok = await run('replace', () => post(`/plans/${planId}/items/${i.id}/replace`, { eventId, fromEventId: i.ref_id }), t('plan.continuity.replaced'));
    if (ok) { setOpen(false); onChanged(); }
  };
  return (
    <div className="flex flex-col gap-2 mt-1">
      {c && c.state === 'changed' && c.changes.length > 0 && (
        <div className="rounded-xl border border-line p-3 text-[14px]" role="group" aria-label={t('plan.continuity.whatChanged')}>
          <p className="font-semibold mb-1">{t('plan.continuity.whatChanged')}{c.changed_at && <span className="text-sub font-normal"> · {t('plan.continuity.changedAt', { date: fmtDateTime(c.changed_at, locale) })}</span>}</p>
          <ul className="flex flex-col gap-1">
            {c.changes.map((ch) => (
              <li key={ch.field} className="break-words">
                <span className="text-sub">{t(`plan.continuity.field.${ch.field}`)}: </span>
                {ch.field === 'location' ? t('plan.continuity.locationMoved') : (
                  <><s className="text-sub">{valueText(ch.field, ch.before, locale, t, i.currency)}</s> <ArrowRight size={12} className="inline" aria-label="→" /> <strong>{valueText(ch.field, ch.after, locale, t, i.currency)}</strong></>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {i.event_status === 'cancelled' && i.cancel_reason && <p className="text-[14px] break-words">{i.cancel_reason}</p>}
      {c && c.conflicts_with.length > 0 && (
        <p className="text-[14px] flex items-start gap-1.5"><AlertTriangle size={16} className="shrink-0 mt-0.5 text-warn" aria-hidden />{t('plan.continuity.conflict', { n: bufferMin })}</p>
      )}
      <p className="text-sub text-[13px] flex flex-wrap gap-x-3 gap-y-1">
        {i.source_url && <a href={i.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 hover:underline">{t('plan.continuity.source')}<ExternalLink size={12} aria-hidden /></a>}
        {i.last_verified_at && <span>{t('plan.continuity.verified', { date: fmtDate(i.last_verified_at, locale) })}</span>}
      </p>
      {needsAction && (isOwner ? (
        <div className="flex flex-wrap gap-2">
          {c!.state === 'changed' && (
            <button type="button" className="btn btn-sm btn-outline" disabled={pending === 'ack'}
              onClick={async () => { if (await run('ack', () => post(`/plans/${planId}/items/${i.id}/acknowledge`), t('plan.continuity.keepDone'))) onChanged(); }}>
              <Check size={16} aria-hidden />{t('plan.continuity.keep')}</button>
          )}
          <button type="button" className="btn btn-sm btn-primary" disabled={pending === 'alts'} onClick={findAlts}><RefreshCw size={16} aria-hidden />{t('plan.continuity.findReplacement')}</button>
        </div>
      ) : <p className="hint">{t('plan.continuity.ownerOnly')}</p>)}
      <Dialog open={open} onClose={() => setOpen(false)} title={t('plan.continuity.replaceTitle')}>
        <div className="flex flex-col gap-3">
          <p className="text-sub text-[14px]">{t('plan.continuity.replaceBody')}</p>
          {alts === null ? <p className="text-sub" role="status">{t('common.loading')}</p> : alts.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {alts.map((a) => (
                <li key={a.id} className="py-2 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold break-words"><Link to={`/events/${a.slug}`} className="hover:underline">{a.title}</Link></p>
                    <p className="text-sub text-[13px]">{fmtDateTime(a.starts_at, locale)}{a.venue_name ? ` · ${a.venue_name}` : ''}</p>
                    {a.why.length > 0 && <p className="flex flex-wrap gap-1 mt-1">{a.why.map((w) => <span key={w} className="badge">{t(`plan.continuity.why.${w}`)}</span>)}</p>}
                  </div>
                  <button type="button" className="btn btn-sm btn-primary shrink-0" disabled={pending === 'replace'} onClick={() => replace(a.id)}>{t('plan.continuity.replaceWith')}</button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sub">{t('plan.continuity.noAlternatives')} <Link to="/explore" className="link">{t('nav.explore')}</Link></p>}
        </div>
      </Dialog>
    </div>
  );
}

/** Per-plan, per-participant opt-in for change alerts. */
export function PlanAlerts({ planId, enabled, onSet }: { planId: string; enabled: boolean; onSet: (v: boolean) => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  return (
    <section className="card p-5 flex flex-col gap-2" aria-labelledby="alerts-h">
      <h2 id="alerts-h" tabIndex={-1} className="scroll-mt-24 font-bold text-[17px] flex items-center gap-2"><BellRing size={18} className="text-accent" aria-hidden />{t('plan.continuity.alertsTitle')}</h2>
      <label className="check"><input type="checkbox" checked={enabled} disabled={pending === 'alerts'} onChange={async (e) => {
        const on = e.target.checked;
        const r = await run('alerts', () => put<{ alerts: boolean }>(`/plans/${planId}/alerts`, { enabled: on }), t(on ? 'plan.continuity.alertsOn' : 'plan.continuity.alertsOff'));
        if (r) onSet(r.alerts);
      }} />{t('plan.continuity.alertsLabel')}</label>
      <p className="hint">{t('plan.continuity.alertsHint')}</p>
    </section>
  );
}
