import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, MinusCircle, XCircle } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction } from '../lib/hooks';
import { fmtDate } from '../lib/format';
import { track } from '../lib/analytics';
import type { AccessQuestions, PracticalField, PracticalFieldSummary, PracticalStatus, PracticalSummary } from '../lib/types';

/** Icon + colour per status; text always carries the meaning (icons are decorative). */
export function StatusIcon({ s, size = 18 }: { s: PracticalStatus; size?: number }) {
  const cls = 'shrink-0 mt-0.5';
  if (s === 'confirmed') return <CheckCircle2 size={size} className={`${cls} text-ok`} aria-hidden />;
  if (s === 'not_available') return <XCircle size={size} className={`${cls} text-danger`} aria-hidden />;
  if (s === 'partial') return <MinusCircle size={size} className={`${cls} text-warn`} aria-hidden />;
  if (s === 'conflicting' || s === 'stale') return <AlertTriangle size={size} className={`${cls} text-warn`} aria-hidden />;
  return <CircleHelp size={size} className={`${cls} text-sub`} aria-hidden />;
}

export function NextAction({ p, className = '' }: { p: PracticalSummary; className?: string }) {
  const { t } = useApp();
  const a = p.nextAction;
  const label = a.kind === 'source' ? t('practical.askSource') : a.kind === 'organizer' ? t('practical.askOrganizer') : t('practical.askSupport');
  return a.kind === 'source'
    ? <a href={a.url} target="_blank" rel="noopener noreferrer" className={`link inline-flex items-center gap-1 ${className}`} onClick={() => track('practical_source_opened')}>{label}<ExternalLink size={14} aria-hidden /></a>
    : <Link to={a.url} className={`link ${className}`} onClick={() => track('practical_source_opened')}>{label}</Link>;
}

function Row({ f }: { f: PracticalFieldSummary }) {
  const { t, locale } = useApp();
  return (
    <li className="flex gap-3 py-2.5 border-t border-line first:border-t-0">
      <StatusIcon s={f.status} />
      <div className="min-w-0">
        <p className="font-semibold text-[15px]">{t(`practical.field.${f.field}`)}</p>
        <p className="text-[14px]">{t(`practical.status.${f.status}`)}</p>
        {f.note && <p className="text-[14px] text-sub break-words">{f.note}</p>}
        {f.sourceLabel && f.observedAt && (
          <p className="text-[13px] text-sub">
            {f.sourceUrl ? <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="link">{t('practical.byOn', { source: f.sourceLabel, date: fmtDate(f.observedAt, locale) })}</a>
              : t('practical.byOn', { source: f.sourceLabel, date: fmtDate(f.observedAt, locale) })}
          </p>
        )}
        {f.venue && f.status !== 'confirmed' && (
          <p className="text-[13px] text-sub break-words">{f.venue.evidence ? t('practical.venueClaim', { evidence: f.venue.evidence }) : t('practical.venueClaimNoEvidence')}</p>
        )}
      </div>
    </li>
  );
}

const ANSWERED: PracticalStatus[] = ['confirmed', 'partial', 'not_available'];

/** One tap asks the organiser to confirm a detail. They see the question and not who asked. */
export function AskAccess({ p, eventId, access, onAsked }: { p: PracticalSummary; eventId: string; access: AccessQuestions; onAsked: (access: AccessQuestions) => void }) {
  const { t, user } = useApp();
  const { run, pending } = useAction();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const missing = p.fields.filter((f) => !ANSWERED.includes(f.status)).map((f) => f.field);
  const asked = access.asked.filter((f) => missing.includes(f)); const left = missing.filter((f) => !asked.includes(f));
  async function send(field: PracticalField) {
    const r = await run(`ask-${field}`, () => post<AccessQuestions>(`/events/${eventId}/access-questions`, { field }), t('practical.askSent'));
    if (r) onAsked({ canAsk: r.canAsk, asked: r.asked });
  }
  if (!missing.length) return null;
  return (
    <div className="mt-4 border-t border-line pt-4" data-testid="ask-access">
      {asked.length > 0 && <p className="text-[14px] mb-2" role="status"><span className="font-semibold">{t('practical.askWaiting')}</span> {asked.map((f) => t(`practical.field.${f}`)).join(' · ')}</p>}
      {left.length > 0 && (!user
        ? <Link to={`/signin?next=${encodeURIComponent(loc.pathname + loc.search)}`} className="link text-[14px]">{t('practical.askSignIn')}</Link>
        : !open
          ? <button type="button" className="btn btn-sm btn-outline" onClick={() => setOpen(true)}>{t('practical.askOpen')}</button>
          : <fieldset>
              <legend className="font-semibold text-[15px]">{t('practical.askTitle')}</legend>
              <p className="hint mb-2">{t('practical.askPrivate')}</p>
              <div className="flex flex-wrap gap-2">
                {left.map((f) => <button key={f} type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={() => send(f)}>{t(`practical.field.${f}`)}</button>)}
              </div>
            </fieldset>)}
    </div>
  );
}

/** "Before you go": event-specific evidence first, venue claims shown separately, uncertainty in plain language. */
export function BeforeYouGo({ p, ask }: { p: PracticalSummary; ask?: { eventId: string; access: AccessQuestions; onAsked: (access: AccessQuestions) => void } }) {
  const { t } = useApp();
  const uncertain = p.fields.length - p.counts.confirmed - p.counts.not_available - p.counts.partial;
  // Plain unknowns collapse into one line; anything with a status, note or venue claim keeps its own row.
  const isBare = (f: PracticalFieldSummary) => f.status === 'unknown' && !f.note && !f.venue && !f.sourceLabel;
  const known = p.fields.filter((f) => !isBare(f)); const unknown = p.fields.filter(isBare);
  return (
    <section className="mt-8 card p-5" aria-labelledby="byg-h" data-testid="before-you-go">
      <h2 id="byg-h" className="text-[20px] font-bold">{t('practical.title')}</h2>
      <p className="text-[14px] text-sub mt-1">{t('practical.intro')}</p>
      {known.length > 0 && <ul className="mt-3">{known.map((f) => <Row key={f.field} f={f} />)}</ul>}
      {unknown.length > 0 && (
        <p className="mt-3 flex gap-3 text-[14px]" data-testid="practical-unknown">
          <CircleHelp size={18} className="shrink-0 mt-0.5 text-sub" aria-hidden />
          <span><span className="font-semibold">{t('practical.status.unknown')}:</span> {unknown.map((f) => t(`practical.field.${f.field}`)).join(' · ')}</span>
        </p>
      )}
      <p className="text-[14px] mt-3">
        {uncertain > 0 ? <>{t('practical.missingHint')} <NextAction p={p} /></> : t('practical.allConfirmed')}
      </p>
      {ask?.access.canAsk && uncertain > 0 && <AskAccess p={p} {...ask} />}
    </section>
  );
}
