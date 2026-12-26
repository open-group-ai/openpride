import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CalendarPlus, Check, Lock, Scale, Star } from 'lucide-react';
import { del, post, put, uuid } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDateTime, fmtMoney, noteParts } from '../../lib/format';
import type { DecisionChoice, DecisionOption, DecisionView, PlanItem } from '../../lib/types';
import { Dialog, Field } from '../../components/ui';

const CHOICES: DecisionChoice[] = ['yes', 'maybe', 'no'];
const DAY_CHOICES = [1, 2, 3, 5, 7, 10, 14];

/**
 * "Decide together": a private group decision on a few plan items. Everything shown here comes from the API's
 * privacy-filtered view: totals only once enough people responded, never who answered what.
 */
export function PlanDecision({ planId, items, onPlanChanged }: { planId: string; items: PlanItem[]; onPlanChanged: () => void }) {
  const { t, locale } = useApp();
  const q = useQuery<DecisionView>(`/plans/${planId}/decision`);
  const d = q.data;
  const round = d?.round ?? null;
  const set = (v: DecisionView) => q.setData(() => v);
  // Plan items changed elsewhere on the page: refresh availability and the plan revision used by confirm.
  const sig = items.map((i) => i.id).join(',');
  const [seen, setSeen] = useState(sig);
  useEffect(() => { if (sig !== seen) { setSeen(sig); q.reload(); } }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="decide-h">
      <h2 id="decide-h" tabIndex={-1} className="scroll-mt-24 font-bold text-[17px] flex items-center gap-2"><Scale size={18} className="text-accent" aria-hidden />{t('plan.decide.title')}</h2>
      {!d ? (q.error ? <p className="text-sub text-[14px]">{t('errors.generic')}</p> : <p className="text-sub text-[14px]" aria-busy="true">…</p>) : (
        <>
          {round && <RoundStatus d={d} />}
          {(!round || round.state === 'cancelled' || round.state === 'confirmed') && (
            <>
              {round?.state === 'confirmed' && round.receipt && <Receipt d={d} />}
              {!round && <p className="text-sub text-[14px]">{t('plan.decide.intro')}</p>}
              <StartRound planId={planId} items={items} onStarted={() => { q.reload(); onPlanChanged(); }} />
            </>
          )}
          {round && round.state === 'open' && <AnswerForm planId={planId} d={d} onSaved={set} />}
          {round && (round.state === 'open' || round.state === 'closed') && (
            <>
              <Results d={d} />
              {(round.can_manage || round.can_confirm) && <OrganizerActions planId={planId} d={d} onDone={(v) => { if (v) set(v); else q.reload(); onPlanChanged(); }} />}
            </>
          )}
          {round && round.state !== 'confirmed' && <p className="hint">{t('plan.decide.resume')}</p>}
          {round?.state === 'open' && <p className="hint">{t('plan.decide.deadlineAt', { date: fmtDateTime(round.deadline, locale) })}</p>}
        </>
      )}
    </section>
  );
}

function RoundStatus({ d }: { d: DecisionView }) {
  const { t } = useApp();
  const r = d.round!; const p = d.participation;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`badge ${r.state === 'open' ? 'badge-accent' : r.state === 'confirmed' ? 'badge-ok' : ''}`}>{t(`plan.decide.state.${r.state}`)}</span>
        {p && r.state !== 'cancelled' && <span className="text-[14px] font-medium" aria-live="polite">{t('plan.decide.responded', { n: p.responded, m: p.eligible })}</span>}
      </div>
      {p && (r.state === 'open' || r.state === 'closed') && (
        <p className="hint flex gap-1.5 items-start"><Lock size={14} className="mt-0.5 shrink-0" aria-hidden />{t('plan.decide.privacy', { n: p.threshold })}</p>
      )}
    </div>
  );
}

function Receipt({ d }: { d: DecisionView }) {
  const { t, locale } = useApp();
  const r = d.round!.receipt!;
  return (
    <div className="rounded-lg border border-line p-3 flex flex-col gap-2" role="status">
      <p className="font-semibold flex items-center gap-1.5"><Check size={16} className="text-ok" aria-hidden />{t('plan.decide.confirmed', { title: r.title ?? t('plan.decide.removedOption') })}</p>
      {r.starts_at && <p className="text-sub text-[14px]">{fmtDateTime(r.starts_at, locale)}</p>}
      <a href={`/api/v1/plans/${r.plan_id}/calendar.ics`} download className="btn btn-sm btn-outline self-start"><CalendarPlus size={16} aria-hidden />{t('plan.ics')}</a>
    </div>
  );
}

function StartRound({ planId, items, onStarted }: { planId: string; items: PlanItem[]; onStarted: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [days, setDays] = useState(3);
  const [min, setMin] = useState(2);
  // At least two responses: one person alone never decides for the group.
  const usable = items.filter((i) => (i.kind === 'event' || i.kind === 'place') && i.ref_id && (!i.continuity || ['ok', 'changed', 'stale'].includes(i.continuity.state)));
  const valid = picked.length >= 2 && picked.length <= 8;
  return (
    <>
      <button type="button" className="btn btn-outline self-start" onClick={() => { setPicked([]); setOpen(true); }}>{t('plan.decide.start')}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('plan.decide.startTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          <button type="submit" form="decide-start" className="btn btn-primary" disabled={!valid || pending === 'start'}>{t('plan.decide.create')}</button>
        </>}>
        {usable.length < 2 ? <p>{t('plan.decide.noOptions')}</p> : (
          <form id="decide-start" className="flex flex-col gap-4" onSubmit={async (e) => {
            e.preventDefault(); if (!valid) return;
            const deadline = new Date(Date.now() + days * 86400_000 - 60_000).toISOString();
            const r = await run('start', () => post(`/plans/${planId}/decision`, { itemIds: picked, deadline, minResponses: min }), t('plan.decide.started'));
            if (r) { setOpen(false); onStarted(); }
          }}>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="label">{t('plan.decide.pickOptions')}</legend>
              {usable.map((i) => (
                <label key={i.id} className="check">
                  <input type="checkbox" checked={picked.includes(i.id)} disabled={!picked.includes(i.id) && picked.length >= 8}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i.id] : p.filter((x) => x !== i.id)))} />
                  <span className="break-words min-w-0">{i.title ?? noteParts(i.note).title}</span>
                </label>
              ))}
            </fieldset>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('plan.decide.deadline')}>{(p) => <select {...p} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {DAY_CHOICES.map((n) => <option key={n} value={n}>{t('plan.decide.days', { n })}</option>)}</select>}</Field>
              <Field label={t('plan.decide.minResponses')}>{(p) => <input {...p} type="number" min={2} max={50} className="input" value={min} onChange={(e) => setMin(Math.max(2, Math.min(50, Number(e.target.value) || 2)))} />}</Field>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}

function AnswerForm({ planId, d, onSaved }: { planId: string; d: DecisionView; onSaved: (v: DecisionView) => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const r = d.round!; const me = d.me;
  const options = [...(d.options ?? [])].sort((a, b) => a.position - b.position);
  const [answers, setAnswers] = useState<Record<string, DecisionChoice>>(me?.answers ?? {});
  const k0 = me?.constraints;
  const [earliest, setEarliest] = useState(k0?.earliest_start ?? '');
  const [latest, setLatest] = useState(k0?.latest_end ?? '');
  const [budget, setBudget] = useState(k0?.max_budget != null ? String(k0.max_budget) : '');
  const [stepFree, setStepFree] = useState(!!k0?.needs_step_free);
  useEffect(() => { setAnswers(me?.answers ?? {}); }, [r.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasReq = !!(earliest || latest || budget || stepFree);
  const list = Object.entries(answers).filter(([id]) => options.some((o) => o.id === id && o.available)).map(([optionId, choice]) => ({ optionId, choice }));
  return (
    <form className="flex flex-col gap-3 border-t border-line pt-3" aria-labelledby="decide-me-h" onSubmit={async (e) => {
      e.preventDefault(); if (!list.length) return;
      const constraints = hasReq ? { earliestStart: earliest || null, latestEnd: latest || null, maxBudget: budget === '' ? null : Number(budget), needsStepFree: stepFree } : null;
      const v = await run('answer', () => put<DecisionView>(`/plans/${planId}/decision/${r.id}/answers`, { answers: list, constraints }), t('plan.decide.saved'));
      if (v) onSaved(v);
    }}>
      <h3 id="decide-me-h" className="font-semibold">{t('plan.decide.yourAnswers')}</h3>
      {options.map((o) => (
        <fieldset key={o.id} className="flex flex-col gap-1 min-w-0" disabled={!o.available}>
          <legend className="text-[14px] font-medium break-words">{o.title ?? t('plan.decide.removedOption')}{!o.available && o.unavailable_reason && <span className="text-sub font-normal"> · {t(`plan.decide.unavailable.${o.unavailable_reason}`)}</span>}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {CHOICES.map((c) => (
              <label key={c} className="check"><input type="radio" name={`ans-${o.id}`} value={c} checked={answers[o.id] === c} onChange={() => setAnswers((a) => ({ ...a, [o.id]: c }))} />{t(`plan.decide.choice.${c}`)}</label>
            ))}
          </div>
        </fieldset>
      ))}
      <details className="rounded-lg border border-line p-3" open={hasReq || undefined}>
        <summary className="cursor-pointer font-medium text-[14px]">{t('plan.decide.requirements')}</summary>
        <div className="flex flex-col gap-3 mt-3">
          <p className="hint">{t('plan.decide.requirementsHint')}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={t('plan.decide.earliestStart')}>{(p) => <input {...p} type="time" className="input" value={earliest} onChange={(e) => setEarliest(e.target.value)} />}</Field>
            <Field label={t('plan.decide.latestEnd')} hint={t('plan.decide.latestEndHint')}>{(p) => <input {...p} type="time" className="input" value={latest} onChange={(e) => setLatest(e.target.value)} />}</Field>
            <Field label={t('plan.decide.maxBudget', { currency: r.currency })}>{(p) => <input {...p} type="number" inputMode="decimal" min={0} max={100000} step="0.01" className="input" value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
          </div>
          <label className="check"><input type="checkbox" checked={stepFree} onChange={(e) => setStepFree(e.target.checked)} />{t('plan.decide.stepFree')}</label>
        </div>
      </details>
      <p className="hint">{t('plan.decide.consent')}</p>
      {!list.length && <p className="hint">{t('plan.decide.answerAll')}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={!list.length || pending === 'answer'}>{me?.responded ? t('plan.decide.update') : t('plan.decide.send')}</button>
        {me?.responded && (
          <button type="button" className="btn btn-ghost" disabled={pending === 'withdraw'} onClick={async () => {
            const v = await run('withdraw', () => del<DecisionView>(`/plans/${planId}/decision/${r.id}/answers`), t('plan.decide.withdrawn'));
            if (v) { setAnswers({}); setEarliest(''); setLatest(''); setBudget(''); setStepFree(false); onSaved(v); }
          }}>{t('plan.decide.withdraw')}</button>
        )}
      </div>
    </form>
  );
}

function OptionFacts({ o }: { o: DecisionOption }) {
  const { t, locale } = useApp();
  const price = o.price.is_free ? t('event.free') : o.price.cost_min != null && o.price.currency ? fmtMoney(o.price.cost_min, o.price.currency, locale) : null;
  const list = (xs: string[], prefix: string) => xs.map((x) => t(`${prefix}.${x}`)).join(', ');
  return (
    <div className="flex flex-col gap-1 text-[13px] text-sub">
      {(o.starts_at || price || o.venue_name) && <p>{[o.starts_at ? fmtDateTime(o.starts_at, locale, o.timezone) : null, o.venue_name, price].filter(Boolean).join(' · ')}</p>}
      {o.affected && o.affected.length > 0 && <p>{t('plan.decide.affected', { types: list(o.affected, 'plan.decide.type') })}</p>}
      {o.unchecked && o.unchecked.length > 0 && <p>{t('plan.decide.unchecked', { types: list(o.unchecked, 'plan.decide.type') })}</p>}
      {o.unknown.length > 0 && <p>{t('plan.decide.unknown', { facts: list(o.unknown, 'plan.decide.fact') })}</p>}
      {o.changed && o.available && <p>{t('plan.decide.changed')}</p>}
      <p>{t('plan.decide.source', { provider: o.source.provider ?? 'OpenPride', freshness: t(`plan.decide.freshness.${o.source.freshness}`) })}</p>
    </div>
  );
}

function OptionTitle({ o }: { o: DecisionOption }) {
  const { t } = useApp();
  const title = o.title ?? t('plan.decide.removedOption');
  if (o.kind === 'event' && o.slug) return <Link to={`/events/${o.slug}`} className="font-semibold hover:underline break-words">{title}</Link>;
  return <span className="font-semibold break-words">{title}</span>;
}

function Results({ d }: { d: DecisionView }) {
  const { t } = useApp();
  const p = d.participation!;
  const opts = d.options ?? [];
  if (!p.aggregates_visible) {
    // Hidden aggregates: shortlist order and answer-independent facts only. No fit, totals or requirement labels.
    return (
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <h3 className="font-semibold">{t('plan.decide.results')}</h3>
        <p className="text-[14px]">{p.suppressed ? t('plan.decide.suppressed') : t('plan.decide.belowThreshold', { n: p.threshold })}</p>
        <ol className="flex flex-col gap-2">
          {opts.map((o) => (
            <li key={o.id} className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <OptionTitle o={o} />
                {!o.available && o.unavailable_reason && <span className="badge">{t(`plan.decide.unavailable.${o.unavailable_reason}`)}</span>}
              </div>
              <OptionFacts o={o} />
            </li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className="font-semibold">{t('plan.decide.results')}</h3>
      <ol className="flex flex-col gap-3">
        {opts.map((o) => (
          <li key={o.id} className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <OptionTitle o={o} />
              {d.recommended_option_id === o.id && <span className="badge badge-accent"><Star size={12} aria-hidden />{t('plan.decide.recommended')}</span>}
              {!o.available && o.unavailable_reason ? <span className="badge">{t(`plan.decide.unavailable.${o.unavailable_reason}`)}</span>
                : <span className={`badge ${o.fits_all ? 'badge-ok' : ''}`}>{o.fits_all ? t('plan.decide.fits') : t('plan.decide.notFit')}</span>}
            </div>
            {o.counts && <p className="text-[14px]">{t('plan.decide.counts', o.counts)}</p>}
            <OptionFacts o={o} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function OrganizerActions({ planId, d, onDone }: { planId: string; d: DecisionView; onDone: (v?: DecisionView) => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const r = d.round!; const p = d.participation!;
  const [cancelling, setCancelling] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const available = (d.options ?? []).filter((o) => o.available);
  const [choice, setChoice] = useState<string>('');
  const [key, setKey] = useState('');
  const chosen = available.find((o) => o.id === choice);
  const others = (d.options ?? []).filter((o) => o.id !== choice && o.item_id);
  const short = Math.max(0, r.min_responses - p.responded);
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      {r.can_confirm && !p.enough_responses && <p className="hint">{t('plan.decide.needMore', { n: short })}</p>}
      {!r.can_confirm && <p className="hint">{t('plan.decide.ownerConfirms')}</p>}
      <div className="flex flex-wrap gap-2">
        {r.can_confirm && <button type="button" className="btn btn-primary" disabled={!p.enough_responses || !available.length}
          onClick={() => { setChoice(d.recommended_option_id ?? available[0]?.id ?? ''); setKey(uuid()); setConfirming(true); }}>{t('plan.decide.confirm')}</button>}
        {r.can_manage && r.state === 'open' && <button type="button" className="btn btn-outline" disabled={pending === 'close'} onClick={async () => {
          const v = await run('close', () => post<DecisionView>(`/plans/${planId}/decision/${r.id}/close`), t('plan.decide.closed'));
          if (v) onDone(v);
        }}>{t('plan.decide.close')}</button>}
        {r.can_manage && <button type="button" className="btn btn-ghost text-danger" onClick={() => setCancelling(true)}>{t('plan.decide.cancel')}</button>}
      </div>
      <Dialog open={cancelling} onClose={() => setCancelling(false)} title={t('plan.decide.cancelTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setCancelling(false)}>{t('plan.decide.keep')}</button>
          <button type="button" className="btn btn-danger" disabled={pending === 'cancel'} onClick={async () => {
            const v = await run('cancel', () => post<DecisionView>(`/plans/${planId}/decision/${r.id}/cancel`), t('plan.decide.cancelled'));
            if (v) { setCancelling(false); onDone(v); }
          }}>{t('plan.decide.cancel')}</button>
        </>}>
        <p>{t('plan.decide.cancelBody')}</p>
      </Dialog>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title={t('plan.decide.confirmTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" disabled={!chosen || pending === 'confirm'} onClick={async () => {
            // The same key is reused if this request is retried, so a double submit yields one result.
            const res = await run('confirm', () => post(`/plans/${planId}/decision/${r.id}/confirm`, { optionId: choice, expectedRevision: d.plan_revision, idempotencyKey: key }), t('plan.decide.confirmedToast'));
            if (res) { setConfirming(false); onDone(); }
          }}>{t('plan.decide.confirmDo')}</button>
        </>}>
        <div className="flex flex-col gap-3">
          <Field label={t('plan.decide.chooseToConfirm')}>{(fp) => <select {...fp} className="input" value={choice} onChange={(e) => setChoice(e.target.value)}>
            {available.map((o) => <option key={o.id} value={o.id}>{o.title ?? t('plan.decide.removedOption')}{o.starts_at ? ` · ${fmtDateTime(o.starts_at, locale, o.timezone)}` : ''}</option>)}
          </select>}</Field>
          {chosen && <p>{t('plan.decide.confirmKeep', { title: chosen.title ?? '' })}</p>}
          {others.length > 0 && (
            <div>
              <p>{t('plan.decide.confirmRemove')}</p>
              <ul className="list-disc ps-5 text-sub">{others.map((o) => <li key={o.id}>{o.title ?? t('plan.decide.removedOption')}</li>)}</ul>
            </div>
          )}
          <p className="hint">{t('plan.decide.confirmNotice')}</p>
        </div>
      </Dialog>
    </div>
  );
}
