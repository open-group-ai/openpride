import { Link } from 'react-router';
import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, MinusCircle, XCircle } from 'lucide-react';
import { useApp } from '../lib/app';
import { fmtDate } from '../lib/format';
import { track } from '../lib/analytics';
import type { PracticalFieldSummary, PracticalStatus, PracticalSummary } from '../lib/types';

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

/** "Before you go": event-specific evidence first, venue claims shown separately, uncertainty in plain language. */
export function BeforeYouGo({ p }: { p: PracticalSummary }) {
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
    </section>
  );
}
