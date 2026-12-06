import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, CheckCircle2, MessageSquareWarning, RotateCcw, ShieldCheck } from 'lucide-react';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { fmtDate, fmtDateTime, isoToLocalInput, localInputToIso } from '../../lib/format';
import { Async, Dialog, Field, PageHeader, RequireAuth, Section } from '../../components/ui';

type Listing = { id: string; slug: string; title: string; starts_at: string; timezone: string; venue_name: string | null; city: string | null; last_verified_at: string | null; days_since_check: number };
type Correction = { id: string; kind: string; body: string; created_at: string; organizer_note: string | null; organizer_noted_at: string | null; event_id: string; event_slug: string; event_title: string; starts_at: string; ends_at: string | null; venue_name: string | null; timezone: string };
type Batch = { id: string; kind: 'confirm' | 'correction'; created_at: string; undone_at: string | null; correction_id: string | null; changes: number; titles: string | null };
type Mismatch = { field: 'start' | 'venue' | 'price' | 'cancelled'; source: string | boolean | null; ours: string | boolean | null };
type SourceMismatch = { event_id: string; event_slug: string; event_title: string; starts_at: string; timezone: string; source_name: string; source_url: string | null; mismatch: Mismatch[] };
type Queue = { toConfirm: Listing[]; corrections: Correction[]; batches: Batch[]; sourceMismatches?: SourceMismatch[]; confirmDays: number };

/** Organizer review queue (OP-EVO-2026-12-06-02 B2): confirm listings in bulk, apply or dispute member corrections, undo any batch. */
function Inner() {
  const { id } = useParams();
  const { t, locale } = useApp();
  const q = useQuery<Queue>(`/orgs/${id}/review`);
  useDocumentTitle(t('partner.review.title'));
  const { pending, run } = useAction();
  const [sel, setSel] = useState<Set<string> | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [applying, setApplying] = useState<Correction | null>(null);
  const [disputing, setDisputing] = useState<Correction | null>(null);
  const selected = useMemo(() => sel ?? new Set(q.data?.toConfirm.map((e) => e.id) ?? []), [sel, q.data]);
  const toggle = (eid: string) => { const n = new Set(selected); if (n.has(eid)) n.delete(eid); else n.add(eid); setSel(n); };
  const done = () => { setSel(null); q.reload(); };

  const confirm = async () => {
    const n = selected.size;
    const r = await run('confirm', () => post<{ confirmed: number }>(`/orgs/${id}/review/confirm`, { eventIds: [...selected] }), t('partner.review.confirmed', { n }));
    if (r) { setConfirmOpen(false); done(); }
  };
  const undo = async (b: Batch) => { if (await run(`undo-${b.id}`, () => post(`/orgs/${id}/review/batches/${b.id}/undo`), t('partner.review.undone'))) done(); };

  return (
    <div className="container-op max-w-4xl">
      <PageHeader eyebrow={<Link to={`/organize/orgs/${id}/overview`} className="hover:underline">← {t('partner.title')}</Link>}
        title={t('partner.review.title')} subtitle={t('partner.review.subtitle')} />
      <Async q={q}>
        {(d) => {
          const chosen = d.toConfirm.filter((e) => selected.has(e.id));
          return (
            <>
              <Section id="confirm" title={t('partner.review.confirmTitle')}>
                {d.toConfirm.length === 0 ? <p className="flex items-center gap-2"><CheckCircle2 size={18} aria-hidden className="text-ok" />{t('partner.review.nothingToConfirm', { days: d.confirmDays })}</p> : (
                  <>
                    <p className="text-sub text-[14px] mb-3">{t('partner.review.confirmHint', { days: d.confirmDays })}</p>
                    <label className="check mb-2"><input type="checkbox" checked={chosen.length === d.toConfirm.length}
                      onChange={(e) => setSel(new Set(e.target.checked ? d.toConfirm.map((x) => x.id) : []))} />{t('partner.review.selectAll', { n: d.toConfirm.length })}</label>
                    <ul className="grid gap-2" role="list">
                      {d.toConfirm.map((e) => (
                        <li key={e.id} className="card p-4">
                          <label className="check items-start">
                            <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} />
                            <span className="min-w-0">
                              <span className="font-semibold block break-words">{e.title}</span>
                              <span className="text-sub text-[13px] block">{fmtDateTime(e.starts_at, locale, e.timezone)}{e.venue_name ? ` · ${e.venue_name}` : ''}{e.city ? ` · ${e.city}` : ''}</span>
                              <span className="text-sub text-[13px] block">{t('partner.review.lastChecked', { n: e.days_since_check })}</span>
                            </span>
                          </label>
                          <p className="text-[14px] mt-2 ml-7 flex flex-wrap gap-x-4"><Link to={`/events/${e.slug}`} className="link">{t('partner.viewListing')}</Link><Link to={`/organize/events/${e.id}`} className="link">{t('partner.review.edit')}</Link></p>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap gap-2 items-center">
                      <button type="button" className="btn btn-primary" disabled={chosen.length === 0} onClick={() => setConfirmOpen(true)}>
                        <ShieldCheck size={18} aria-hidden />{t('partner.review.reviewSelected', { n: chosen.length })}</button>
                    </div>
                  </>
                )}
              </Section>

              <Section id="corrections" title={t('partner.review.correctionsTitle')}>
                {d.corrections.length === 0 ? <p className="text-sub">{t('partner.noCorrections')}</p> : (
                  <ul className="grid gap-2" role="list">
                    {d.corrections.map((c) => (
                      <li key={c.id} className="card p-4 flex flex-col gap-2">
                        <p className="text-[13px] text-sub">{t(`partner.correctionKind.${c.kind}`)} · {fmtDateTime(c.created_at, locale)}</p>
                        <p className="font-semibold break-words"><Link to={`/events/${c.event_slug}`} className="hover:underline">{c.event_title}</Link></p>
                        <blockquote className="border-l-4 border-line pl-3 break-words">{c.body}</blockquote>
                        <p className="text-sub text-[13px]">{t('partner.review.currently', { when: fmtDateTime(c.starts_at, locale, c.timezone), venue: c.venue_name ?? t('plan.continuity.unknown') })}</p>
                        {c.organizer_note && <p className="text-[14px] flex items-start gap-1.5"><MessageSquareWarning size={16} aria-hidden className="shrink-0 mt-0.5" />{t('partner.review.yourNote', { note: c.organizer_note })}</p>}
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => setApplying(c)}>{t('partner.review.apply')}</button>
                          {!c.organizer_note && <button type="button" className="btn btn-sm btn-outline" onClick={() => setDisputing(c)}>{t('partner.review.dispute')}</button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              {(d.sourceMismatches?.length ?? 0) > 0 && (
                <Section id="source-mismatches" title={t('partner.review.mismatchTitle')}>
                  <p className="text-sub text-[14px] mb-3">{t('partner.review.mismatchHint')}</p>
                  <ul className="grid gap-2" role="list">
                    {d.sourceMismatches!.map((m) => {
                      const val = (f: Mismatch['field'], v: Mismatch['source']) => v == null ? t('plan.continuity.unknown')
                        : f === 'start' ? fmtDateTime(String(v), locale, m.timezone) : f === 'price' ? t(v ? 'partner.review.mm.free' : 'partner.review.mm.paid')
                        : f === 'cancelled' ? t(v ? 'partner.review.mm.isCancelled' : 'partner.review.mm.going') : String(v);
                      return (
                        <li key={`${m.event_id}-${m.source_name}`} className="card p-4 flex flex-col gap-2">
                          <p className="font-semibold break-words"><Link to={`/events/${m.event_slug}`} className="hover:underline">{m.event_title}</Link></p>
                          <p className="text-[13px] text-sub break-words">{t('partner.review.mismatchSource', { source: m.source_name })}{m.source_url && <> · <a href={m.source_url} className="link" target="_blank" rel="noopener noreferrer">{t('partner.review.mismatchOpen')}</a></>}</p>
                          <dl className="grid gap-1 text-[14px]">
                            {m.mismatch.map((x) => (
                              <div key={x.field} className="flex flex-wrap gap-x-2">
                                <dt className="font-semibold">{t(`partner.review.mm.${x.field}`)}:</dt>
                                <dd className="min-w-0 break-words">{t('partner.review.mismatchValues', { source: val(x.field, x.source), ours: val(x.field, x.ours) })}</dd>
                              </div>
                            ))}
                          </dl>
                          <p className="text-[14px]"><Link to={`/organize/events/${m.event_id}`} className="link">{t('partner.review.edit')}</Link></p>
                        </li>
                      );
                    })}
                  </ul>
                </Section>
              )}

              <Section id="batches" title={t('partner.review.historyTitle')}>
                {d.batches.length === 0 ? <p className="text-sub">{t('partner.review.noBatches')}</p> : (
                  <ul className="grid gap-1 text-[14px]" role="list">
                    {d.batches.map((b) => (
                      <li key={b.id} className="flex flex-col sm:flex-row sm:items-center gap-x-3 gap-y-2 border-b border-line py-2">
                        <div className="flex-1 min-w-0">
                          <p><span className="text-sub">{fmtDateTime(b.created_at, locale)}</span> · <span className="font-semibold">{t(b.kind === 'confirm' ? 'partner.review.batchConfirm' : 'partner.review.batchCorrection', { n: b.changes })}</span></p>
                          {b.titles && <p className="text-sub break-words">{b.titles}</p>}
                        </div>
                        {b.undone_at ? <span className="badge self-start sm:self-auto shrink-0">{t('partner.review.undoneAt', { date: fmtDate(b.undone_at, locale) })}</span> : (
                          <button type="button" className="btn btn-sm btn-outline self-start sm:self-auto shrink-0" disabled={pending === `undo-${b.id}`} onClick={() => undo(b)}>
                            <RotateCcw size={14} aria-hidden />{t('partner.review.undo')}</button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="hint mt-2">{t('partner.review.undoHint')}</p>
              </Section>

              <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={t('partner.review.confirmDialog', { n: chosen.length })}
                footer={<>
                  <button type="button" className="btn btn-outline" onClick={() => setConfirmOpen(false)}>{t('common.cancel')}</button>
                  <button type="button" className="btn btn-primary" disabled={pending === 'confirm' || chosen.length === 0}
                    onClick={confirm}>{t('partner.review.confirmN', { n: chosen.length })}</button>
                </>}>
                <p className="text-sub text-[14px] mb-2">{t('partner.review.confirmBody')}</p>
                <ul className="flex flex-col divide-y divide-line text-[14px]">
                  {chosen.map((e) => (
                    <li key={e.id} className="py-2">
                      <p className="font-semibold break-words">{e.title}</p>
                      <p><span className="text-sub">{t('partner.review.field.last_verified_at')}: </span>
                        <s className="text-sub">{e.last_verified_at ? fmtDate(e.last_verified_at, locale) : t('plan.continuity.unknown')}</s> <ArrowRight size={12} className="inline" aria-label="→" /> <strong>{t('partner.review.today')}</strong></p>
                    </li>
                  ))}
                </ul>
              </Dialog>
              {applying && <ApplyDialog orgId={id!} c={applying} onClose={() => setApplying(null)} onDone={() => { setApplying(null); done(); }} />}
              {disputing && <DisputeDialog orgId={id!} c={disputing} onClose={() => setDisputing(null)} onDone={() => { setDisputing(null); done(); }} />}
            </>
          );
        }}
      </Async>
    </div>
  );
}

function ApplyDialog({ orgId, c, onClose, onDone }: { orgId: string; c: Correction; onClose: () => void; onDone: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const tz = c.timezone || 'Europe/Lisbon';
  const [start, setStart] = useState(isoToLocalInput(c.starts_at, tz));
  const [end, setEnd] = useState(isoToLocalInput(c.ends_at, tz));
  const [venue, setVenue] = useState(c.venue_name ?? '');
  const [resolution, setResolution] = useState('');
  const startIso = localInputToIso(start, tz); const endIso = end ? localInputToIso(end, tz) : null;
  const diff: { field: string; before: string; after: string }[] = [];
  if (startIso && new Date(startIso).getTime() !== new Date(c.starts_at).getTime()) diff.push({ field: 'starts_at', before: fmtDateTime(c.starts_at, locale, tz), after: fmtDateTime(startIso, locale, tz) });
  const endChanged = (endIso ? new Date(endIso).getTime() : null) !== (c.ends_at ? new Date(c.ends_at).getTime() : null);
  if (endChanged) diff.push({ field: 'ends_at', before: c.ends_at ? fmtDateTime(c.ends_at, locale, tz) : t('plan.continuity.unknown'), after: endIso ? fmtDateTime(endIso, locale, tz) : t('plan.continuity.unknown') });
  const venueChanged = venue.trim() !== (c.venue_name ?? '');
  if (venueChanged) diff.push({ field: 'venue_name', before: c.venue_name ?? t('plan.continuity.unknown'), after: venue.trim() || t('plan.continuity.unknown') });
  const invalid = !startIso || resolution.trim().length < 3;
  const submit = async () => {
    const body: Record<string, unknown> = { resolution: resolution.trim() };
    if (diff.some((x) => x.field === 'starts_at')) body.startsAt = startIso;
    if (endChanged) body.endsAt = endIso;
    if (venueChanged) body.venueName = venue.trim() || null;
    if (await run('apply', () => post(`/orgs/${orgId}/review/corrections/${c.id}/apply`, body), t('partner.review.applied'))) onDone();
  };
  return (
    <Dialog open onClose={onClose} title={t('partner.review.applyTitle')} wide
      footer={<>
        <button type="button" className="btn btn-outline" onClick={onClose}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" disabled={invalid || pending === 'apply'} onClick={submit}>{t(diff.length ? 'partner.review.applySave' : 'partner.review.applyNoEdit')}</button>
      </>}>
      <div className="flex flex-col gap-3">
        <blockquote className="border-l-4 border-line pl-3 break-words text-[14px]">{c.body}</blockquote>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('organize.event.start')} hint={t('organize.event.inTimezone', { tz })}>{(p) => <input {...p} type="datetime-local" className="input" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
          <Field label={t('organize.event.end')}>{(p) => <input {...p} type="datetime-local" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
        </div>
        <Field label={t('partner.review.field.venue_name')}>{(p) => <input {...p} className="input" maxLength={200} value={venue} onChange={(e) => setVenue(e.target.value)} />}</Field>
        <div className="rounded-xl border border-line p-3 text-[14px]" role="group" aria-label={t('partner.review.diffTitle')} aria-live="polite">
          <p className="font-semibold mb-1">{t('partner.review.diffTitle')}</p>
          {diff.length === 0 ? <p className="text-sub">{t('partner.review.noEdits')}</p> : (
            <ul className="flex flex-col gap-1">
              {diff.map((x) => <li key={x.field} className="break-words"><span className="text-sub">{t(`partner.review.field.${x.field}`)}: </span><s className="text-sub">{x.before}</s> <ArrowRight size={12} className="inline" aria-label="→" /> <strong>{x.after}</strong></li>)}
            </ul>
          )}
          {diff.some((x) => x.field === 'starts_at') && <p className="hint mt-1">{t('partner.review.attendeesNotified')}</p>}
        </div>
        <Field label={t('partner.review.resolution')} hint={t('partner.review.resolutionHint')} required>{(p) => <textarea {...p} className="input" rows={2} maxLength={500} value={resolution} onChange={(e) => setResolution(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

function DisputeDialog({ orgId, c, onClose, onDone }: { orgId: string; c: Correction; onClose: () => void; onDone: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const [note, setNote] = useState('');
  return (
    <Dialog open onClose={onClose} title={t('partner.review.disputeTitle')}
      footer={<>
        <button type="button" className="btn btn-outline" onClick={onClose}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" disabled={note.trim().length < 3 || pending === 'dispute'}
          onClick={async () => { if (await run('dispute', () => post(`/orgs/${orgId}/review/corrections/${c.id}/dispute`, { note: note.trim() }), t('partner.review.disputed'))) onDone(); }}>{t('partner.review.disputeSend')}</button>
      </>}>
      <div className="flex flex-col gap-3">
        <blockquote className="border-l-4 border-line pl-3 break-words text-[14px]">{c.body}</blockquote>
        <p className="text-sub text-[14px]">{t('partner.review.disputeBody')}</p>
        <Field label={t('partner.review.disputeNote')} required>{(p) => <textarea {...p} className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

export default function OrgReview() {
  return <RequireAuth><Inner /></RequireAuth>;
}
