import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ExternalLink, History, Sparkles, WifiOff, Wrench } from 'lucide-react';
import { ApiError, get, post, uuid } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import type { PlanAlternative, PlanItem, PlanRecoveryProposal, PlanRecoveryReceipt, PlanSourceChange } from '../../lib/types';
import { valueText } from './PlanContinuity';

/**
 * Change recovery (OP-EVO-2026-12-08-01 §2.3): what changed at the source since you last looked, a deterministic
 * revised plan from the organizer's own choices, and a digest-bound confirmation with a receipt every participant can read.
 * Nothing is applied while offline; reconnecting drops the preview so it is computed again from current data.
 */
const STALE = new Set(['plan_changed', 'source_changed', 'replacement_changed', 'replacement_unavailable', 'expired', 'confirmation_mismatch', 'cancelled', 'already_in_plan']);
const BUFFERS = [0, 10, 15, 20, 30, 45, 60, 90];
const PRIORITIES = ['keep_time', 'same_type', 'fewest_changes'] as const;
type Suggestion = { source: 'concierge' | 'deterministic'; fallback_reason: string | null; input: { bufferMin: number; replacements: { itemId: string; eventId: string }[]; removeItemIds: string[] }; candidates: { item_id: string; alternatives: PlanAlternative[] }[] };

type Preview = { id: string; digest: string; expires_at: string; proposal: PlanRecoveryProposal; key: string };

export function PlanRecovery({ planId, isOwner, items, bufferMin, revision, online, onPlanChanged }: {
  planId: string; isOwner: boolean; items: PlanItem[]; bufferMin: number; revision: number; online: boolean; onPlanChanged: () => void;
}) {
  const { t, locale, toast } = useApp();
  const { pending, run } = useAction();
  const changes = useQuery<{ changes: PlanSourceChange[] }>(`/plans/${planId}/changes`);
  const receipts = useQuery<{ receipts: PlanRecoveryReceipt[] }>(`/plans/${planId}/recovery`);
  const [open, setOpen] = useState(false);
  const [buffer, setBuffer] = useState(bufferMin);
  const [choice, setChoice] = useState<Record<string, string>>({}); // item id → '' (keep) | 'remove' | event id
  const [alts, setAlts] = useState<Record<string, PlanAlternative[]>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('keep_time');
  const [suggested, setSuggested] = useState<Suggestion['source'] | null>(null);
  const wasOnline = useRef(online);

  // Re-read diffs and receipts whenever the plan revision moves.
  const firstRev = useRef(revision);
  useEffect(() => { if (revision !== firstRev.current) { firstRev.current = revision; changes.reload(); receipts.reload(); } }, [revision]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back online: discard any preview so it is rechecked against current data before anything can be confirmed.
  useEffect(() => {
    if (online && !wasOnline.current && preview) { setPreview(null); setErr(t('plan.recovery.recheck')); }
    wasOnline.current = online;
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps

  const problems = items.filter((i) => i.kind === 'event' && i.continuity && (['changed', 'cancelled', 'unavailable'].includes(i.continuity.state) || i.continuity.conflicts_with.length > 0));
  const diff = changes.data?.changes ?? [];
  const done = receipts.data?.receipts ?? [];
  if (!problems.length && !diff.length && !done.length) return null;

  const startRecovery = async () => {
    setOpen(true); setErr(null); setBuffer(bufferMin);
    const found: Record<string, PlanAlternative[]> = {};
    await Promise.all(problems.map(async (i) => {
      const r = await get<{ alternatives: PlanAlternative[] }>(`/plans/${planId}/items/${i.id}/alternatives`).catch(() => null);
      found[i.id] = r?.alternatives ?? [];
    }));
    setAlts(found);
  };
  // Concierge only pre-fills the manual controls from candidates the server computed; preview and confirm stay deterministic.
  const ask = async () => {
    setErr(null);
    const r = await run('ask', () => post<Suggestion>(`/plans/${planId}/recovery/suggest`, { priority, bufferMin: buffer }));
    if (!r) { setErr(t('plan.recovery.askFailed')); return; }
    const next: Record<string, string> = {};
    for (const x of r.input.replacements) next[x.itemId] = x.eventId;
    for (const id of r.input.removeItemIds) next[id] = 'remove';
    // Make sure every suggested event is selectable even if the alternatives list moved since it was loaded.
    setAlts((cur) => { const m = { ...cur }; for (const c of r.candidates) { const have = new Set((m[c.item_id] ?? []).map((x) => x.id)); m[c.item_id] = [...(m[c.item_id] ?? []), ...c.alternatives.filter((x) => !have.has(x.id))]; } return m; });
    setChoice(next); setBuffer(r.input.bufferMin); setSuggested(r.source);
  };
  const doPreview = async () => {
    setErr(null);
    const replacements = Object.entries(choice).filter(([, v]) => v && v !== 'remove').map(([itemId, eventId]) => ({ itemId, eventId }));
    const removeItemIds = Object.entries(choice).filter(([, v]) => v === 'remove').map(([k]) => k);
    try {
      const r = await post<Omit<Preview, 'key'>>(`/plans/${planId}/recovery`, { bufferMin: buffer, replacements, removeItemIds });
      setPreview({ ...r, key: uuid() }); // one idempotency key per preview, reused on retry
    } catch (e) { setErr(t(`plan.recovery.error.${e instanceof ApiError && e.code in ERRS ? e.code : 'generic'}`)); }
  };
  const confirm = async () => {
    if (!preview || !online) return;
    setErr(null);
    try {
      await post(`/plans/${planId}/recovery/${preview.id}/confirm`, { digest: preview.digest, expectedRevision: revision, idempotencyKey: preview.key });
      toast(t('plan.recovery.confirmed'), 'ok');
      setPreview(null); setOpen(false); setChoice({}); setSuggested(null);
      onPlanChanged();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'generic';
      if (STALE.has(code)) setPreview(null);
      setErr(t(`plan.recovery.error.${code in ERRS ? code : 'generic'}`));
    }
  };
  const discard = async () => {
    if (preview) await run('discard', () => post(`/plans/${planId}/recovery/${preview.id}/cancel`), t('plan.recovery.discarded'));
    setPreview(null);
  };
  const title = (id: string) => items.find((i) => i.id === id)?.title ?? '—';

  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="recovery-h">
      <h2 id="recovery-h" className="font-bold text-[17px] flex items-center gap-2"><Wrench size={18} className="text-accent" aria-hidden />{t('plan.recovery.title')}</h2>

      <div className="flex flex-col gap-2">
        <h3 className="font-semibold text-[15px]">{t('plan.recovery.sinceTitle')}</h3>
        {diff.length ? (
          <ul className="flex flex-col gap-2">
            {diff.map((c) => (
              <li key={c.item_id} className="rounded-xl border border-line p-3 text-[14px] flex flex-col gap-1">
                <p className="font-semibold break-words">{c.title ?? '—'}</p>
                <p className="text-sub text-[13px]">{t('plan.recovery.revisionRange', { from: c.from_revision, to: c.to_revision })}{c.changed_at && ` · ${fmtDateTime(c.changed_at, locale)}`}</p>
                <ul className="flex flex-col gap-0.5">
                  {c.changes.map((ch) => (
                    <li key={ch.field} className="break-words"><span className="text-sub">{t(`plan.continuity.field.${ch.field}`)}: </span>
                      {ch.field === 'location' ? t('plan.continuity.locationMoved') : <><s className="text-sub">{valueText(ch.field, ch.before, locale, t, null)}</s> <ArrowRight size={12} className="inline" aria-label="→" /> <strong>{valueText(ch.field, ch.after, locale, t, null)}</strong></>}
                    </li>
                  ))}
                </ul>
                {c.source_url && <a href={c.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-[13px] inline-flex items-center gap-1 hover:underline w-fit">{t('plan.continuity.source')}<ExternalLink size={12} aria-hidden /></a>}
              </li>
            ))}
          </ul>
        ) : <p className="text-sub text-[14px]">{t('plan.recovery.none')}</p>}
        {diff.length > 0 && (
          <button type="button" className="btn btn-sm btn-outline w-fit" disabled={pending === 'seen' || !online}
            onClick={async () => { if (await run('seen', () => post(`/plans/${planId}/changes/seen`, { itemIds: diff.map((c) => c.item_id) }), t('plan.recovery.seenDone'))) changes.reload(); }}>
            <Check size={16} aria-hidden />{t('plan.recovery.markSeen')}</button>
        )}
      </div>

      {!online && <p className="text-[14px] flex items-start gap-1.5" role="status"><WifiOff size={16} className="shrink-0 mt-0.5" aria-hidden />{t('plan.recovery.offline')}</p>}
      {err && <p className="text-[14px] text-danger" role="alert">{err}</p>}

      {problems.length > 0 && (isOwner ? (
        !open ? <button type="button" className="btn btn-sm btn-primary w-fit" onClick={startRecovery} disabled={!online}>{t('plan.recovery.start')}</button> : !preview ? (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <label className="flex flex-col gap-1 text-[14px]"><span className="label">{t('plan.recovery.bufferLabel')}</span>
              <select className="input" value={buffer} onChange={(e) => setBuffer(Number(e.target.value))}>
                {(BUFFERS.includes(buffer) ? BUFFERS : [...BUFFERS, buffer].sort((a, b) => a - b)).map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[14px]"><span className="label">{t('plan.recovery.priorityLabel')}</span>
                <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as (typeof PRIORITIES)[number])}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{t(`plan.recovery.priority_${p}`)}</option>)}
                </select>
              </label>
              <button type="button" className="btn btn-sm btn-outline" onClick={ask} disabled={!online || pending === 'ask'}>
                <Sparkles size={16} aria-hidden />{t(pending === 'ask' ? 'plan.recovery.asking' : 'plan.recovery.ask')}</button>
            </div>
            {suggested && <p className="hint" role="status">{t(suggested === 'concierge' ? 'plan.recovery.byConcierge' : 'plan.recovery.byRules')}</p>}
            {problems.map((i) => (
              <label key={i.id} className="flex flex-col gap-1 text-[14px]"><span className="label break-words">{i.title ?? '—'}</span>
                <select className="input" value={choice[i.id] ?? ''} onChange={(e) => setChoice((c) => ({ ...c, [i.id]: e.target.value }))}>
                  <option value="">{t('plan.recovery.keepItem')}</option>
                  <option value="remove">{t('plan.recovery.removeItem')}</option>
                  {(alts[i.id] ?? []).map((a) => <option key={a.id} value={a.id}>{t('plan.recovery.replaceWith', { title: a.title, when: fmtDateTime(a.starts_at, locale) })}</option>)}
                </select>
              </label>
            ))}
            <p className="hint">{t('plan.recovery.manual')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-sm btn-primary" onClick={doPreview} disabled={!online}>{t('plan.recovery.preview')}</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setOpen(false); setErr(null); setSuggested(null); }}>{t('common.cancel')}</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 border-t border-line pt-3 text-[14px]" aria-live="polite">
            <h3 className="font-semibold">{t('plan.recovery.previewTitle')}</h3>
            <ul className="flex flex-col gap-1">
              {preview.proposal.buffer && <li>{t('plan.recovery.bufferChange', { from: preview.proposal.buffer.from, to: preview.proposal.buffer.to })}</li>}
              {preview.proposal.replacements.map((r) => (
                <li key={r.item_id} className="break-words">{r.from_title ?? '—'} <ArrowRight size={12} className="inline" aria-label="→" /> <strong>{r.to_title}</strong>
                  <span className="text-sub"> · {fmtDateTime(r.to_starts_at, locale)}{r.to_venue_name ? ` · ${r.to_venue_name}` : ''}</span>
                  {' '}<span className="badge">{t(r.suggested ? 'plan.recovery.suggested' : 'plan.recovery.yourChoice')}</span>
                  {r.source_url && <> <a href={r.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 hover:underline text-[13px]">{t('plan.continuity.source')}<ExternalLink size={12} aria-hidden /></a></>}
                </li>
              ))}
              {preview.proposal.removals.map((r) => <li key={r.item_id} className="break-words">{t('plan.recovery.removeLine', { title: r.title ?? '—' })}</li>)}
            </ul>
            <p className="label mt-1">{t('plan.recovery.order')}</p>
            <ol className="list-decimal ps-5 flex flex-col gap-0.5">
              {preview.proposal.order.map((o) => <li key={o.item_id} className="break-words">{o.title ?? title(o.item_id)}{o.starts_at && <span className="text-sub"> · {fmtDateTime(o.starts_at, locale)}</span>}</li>)}
            </ol>
            <p>{t('plan.recovery.conflicts', { before: preview.proposal.conflicts_before.length, after: preview.proposal.conflicts_after.length })}</p>
            <p className="hint">{t('plan.recovery.expires', { time: fmtDateTime(preview.expires_at, locale) })}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-sm btn-primary" onClick={confirm} disabled={!online}>{t('plan.recovery.confirm')}</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={discard} disabled={pending === 'discard' || !online}>{t('plan.recovery.discard')}</button>
            </div>
          </div>
        )
      ) : <p className="hint">{t('plan.recovery.ownerOnly')}</p>)}

      {done.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <h3 className="font-semibold text-[15px] flex items-center gap-1.5"><History size={16} aria-hidden />{t('plan.recovery.receiptsTitle')}</h3>
          <ul className="flex flex-col gap-2 text-[14px]">
            {done.map((r) => (
              <li key={r.recovery_id} className="break-words">
                <p className="text-sub text-[13px]">{t('plan.recovery.receiptLine', { from: r.previous_revision, to: r.plan_revision, date: fmtDateTime(r.confirmed_at, locale) })}</p>
                {r.buffer && <p>{t('plan.recovery.bufferChange', { from: r.buffer.from, to: r.buffer.to })}</p>}
                {r.replaced.map((x) => <p key={x.item_id}>{x.from_title ?? '—'} → <strong>{x.to_title}</strong></p>)}
                {r.removed_titles.map((x, n) => <p key={n}>{t('plan.recovery.removeLine', { title: x ?? '—' })}</p>)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const ERRS: Record<string, true> = { plan_changed: true, source_changed: true, replacement_changed: true, replacement_unavailable: true, expired: true, confirmation_mismatch: true, cancelled: true, already_in_plan: true, no_changes: true, rate_limited: true };
