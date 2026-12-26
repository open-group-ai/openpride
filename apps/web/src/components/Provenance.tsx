import { useState } from 'react';
import { BadgeCheck, CircleHelp, ExternalLink, Flag, Megaphone, ShieldCheck, Users } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { fmtDate, fmtRelative } from '../lib/format';
import type { EventItem, Freshness, Org, Provenance, Resource, TrustStatus } from '../lib/types';
import { Dialog, Field, SignInPrompt } from './ui';

/** Freshness windows (days) per kind — mirrors the API policy (fresh within, aging within 2×, stale beyond). */
const POLICY_DAYS = { event: 14, place: 180, organization: 180, resource: 365 } as const;
export function freshnessOf(kind: keyof typeof POLICY_DAYS, checkedAt: string | null | undefined): Freshness {
  if (!checkedAt) return 'unknown';
  const age = (Date.now() - new Date(checkedAt).getTime()) / 86400_000;
  const w = POLICY_DAYS[kind];
  return age <= w ? 'fresh' : age <= 2 * w ? 'aging' : 'stale';
}

const base = (p: Partial<Provenance>): Provenance => ({
  sourceProvider: 'openpride', sourceId: null, canonicalUrl: null, attribution: null, license: null, verifiedAt: null, lastCheckedAt: null, nextReviewAt: null, freshness: 'unknown', ...p,
});

/** Provenance for endpoints that do not return a provenance block yet (trust status is then left unreported). */
export function eventProvenance(e: EventItem & { provenance?: Provenance }): Provenance {
  if (e.provenance) return e.provenance;
  return base({ sourceProvider: e.source_kind, canonicalUrl: e.source_url, lastCheckedAt: e.last_verified_at, freshness: freshnessOf('event', e.last_verified_at) });
}
export function resourceProvenance(r: Resource & { provenance?: Provenance }): Provenance {
  if (r.provenance) return r.provenance;
  return base({ canonicalUrl: r.source_url ?? r.url, attribution: r.provider, lastCheckedAt: r.last_verified_at, freshness: freshnessOf('resource', r.last_verified_at) });
}
export function orgProvenance(o: Org & { provenance?: Provenance }): Provenance {
  if (o.provenance) return o.provenance;
  return base({ canonicalUrl: o.website });
}

const TRUST_STYLE: Record<TrustStatus, { cls: string; Icon: typeof ShieldCheck }> = {
  source_verified: { cls: 'badge-ok', Icon: ShieldCheck },
  org_claimed: { cls: 'badge-accent', Icon: BadgeCheck },
  community_reported: { cls: 'badge-warn', Icon: Users },
  unverified: { cls: '', Icon: CircleHelp },
};

export function sourceLabel(p: string, t: (k: string) => string) {
  const key = `trust.source.${p}`;
  const v = t(key);
  return v === key ? p.charAt(0).toUpperCase() + p.slice(1) : v;
}

/** One-line plain-language freshness: "Checked 3 days ago" / "May be out of date — checked 7 Jan 2026" / "Not checked yet". */
export function freshnessText(p: Provenance, t: (k: string, v?: Record<string, string | number>) => string, locale: string) {
  if (!p.lastCheckedAt) return t('trust.fresh.unknown');
  const when = p.freshness === 'fresh' ? fmtRelative(p.lastCheckedAt, locale) : fmtDate(p.lastCheckedAt, locale);
  return t(`trust.fresh.${p.freshness}`, { when });
}

/** Compact trust + freshness pill. Pass `withFreshness={false}` where space is tight. A listing whose source was checked but
 *  whose details nobody confirmed gets one badge that says both, instead of "Unverified" next to "Checked". */
export function TrustBadge({ p, withFreshness = true, checkedOnly = false, className = '' }: { p: Provenance; withFreshness?: boolean; checkedOnly?: boolean; className?: string }) {
  const { t, locale } = useApp();
  // Support resources are link-checked by staff: next to "Checked 3 days ago", an "Unverified" pill contradicts itself.
  const st = p.trustStatus && !(checkedOnly && p.trustStatus === 'unverified' && p.lastCheckedAt) ? TRUST_STYLE[p.trustStatus] : null;
  const fresh = freshnessText(p, t, locale);
  if (withFreshness && !checkedOnly && p.trustStatus === 'unverified' && p.lastCheckedAt) return (
    <span className={`badge !whitespace-normal max-w-full ${p.freshness === 'stale' ? 'badge-warn' : ''} ${className}`} title={t('trust.statusHint.unverified')}>
      <CircleHelp size={12} className="shrink-0" aria-hidden />{t('trust.checkedOnly', { when: p.freshness === 'fresh' ? fmtRelative(p.lastCheckedAt, locale) : fmtDate(p.lastCheckedAt, locale) })}
    </span>
  );
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {st && p.trustStatus && (
        <span className={`badge ${st.cls}`} title={t(`trust.statusHint.${p.trustStatus}`)}>
          <st.Icon size={12} aria-hidden />{t(`trust.status.${p.trustStatus}`)}
        </span>
      )}
      {withFreshness && <span className={`badge !whitespace-normal max-w-full ${p.freshness === 'stale' ? 'badge-warn' : ''}`}>{fresh}</span>}
    </span>
  );
}

/** Detailed provenance: what was checked, by which source, when, and what is not claimed. */
export function ProvenancePanel({ p, kind, entityId, title, className = '' }: { p: Provenance; kind: 'place' | 'event' | 'organization' | 'resource' | 'city'; entityId?: string; title?: string; className?: string }) {
  const { t, locale } = useApp();
  return (
    <section className={`card p-4 text-[14px] flex flex-col gap-2 ${className}`} aria-label={t('trust.panelTitle')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-[15px]">{t('trust.panelTitle')}</h2>
        <TrustBadge p={p} withFreshness={false} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-sub">{t('trust.sourceLabel')}</dt>
        <dd className="min-w-0 break-words">
          {sourceLabel(p.sourceProvider, t)}{p.attribution ? ` · ${p.attribution}` : ''}
          {p.canonicalUrl && <> · <a href={p.canonicalUrl} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1">{t('trust.viewSource')}<ExternalLink size={12} aria-hidden /></a></>}
        </dd>
        {p.trustStatus && <><dt className="text-sub">{t('trust.statusLabel')}</dt><dd>{t(`trust.statusHint.${p.trustStatus}`)}</dd></>}
        <dt className="text-sub">{t('trust.lastChecked')}</dt>
        <dd>{p.lastCheckedAt ? `${fmtDate(p.lastCheckedAt, locale)} · ${freshnessText(p, t, locale)}` : t('trust.fresh.unknown')}</dd>
        {p.verifiedAt && <><dt className="text-sub">{t('trust.verifiedAt')}</dt><dd>{fmtDate(p.verifiedAt, locale)}</dd></>}
        {p.nextReviewAt && <><dt className="text-sub">{t('trust.nextReview')}</dt><dd>{fmtDate(p.nextReviewAt, locale)}</dd></>}
        {p.license && <><dt className="text-sub">{t('trust.license')}</dt><dd className="break-words">{p.license}</dd></>}
      </dl>
      <p className="hint">{t('trust.noSafetyClaim')}</p>
      {entityId && kind !== 'city' && <SuggestCorrection kind={kind} entityId={entityId} title={title} />}
    </section>
  );
}

/** "Suggest a correction" → POST /corrections. Reviewed by a human moderator; never auto-applied. */
export function SuggestCorrection({ kind, entityId, title, iconOnly = false, className = 'btn btn-sm btn-outline self-start' }: { kind: 'place' | 'event' | 'organization' | 'resource' | 'city'; entityId: string; title?: string; iconOnly?: boolean; className?: string }) {
  const { t, user, toast, errorText } = useApp();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'correction' | 'duplicate' | 'stale'>('correction');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = () => { setOpen(false); setErr(null); };
  return (
    <>
      <button type="button" className={`inline-flex items-center gap-1.5 ${className}`} title={iconOnly ? t('trust.suggest') : undefined} onClick={() => setOpen(true)}><Flag size={14} aria-hidden /><span className={iconOnly ? 'sr-only' : undefined}>{t('trust.suggest')}{iconOnly && title ? `: ${title}` : ''}</span></button>
      <Dialog open={open} onClose={close} title={t('trust.suggestTitle')}
        footer={user ? <>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
          <button type="submit" form={`corr-${entityId}`} className="btn btn-primary" disabled={busy || body.trim().length < 5}>{busy ? t('common.sending') : t('common.send')}</button>
        </> : undefined}>
        {!user ? <SignInPrompt text={t('trust.signInToSuggest')} /> : (
          <form id={`corr-${entityId}`} className="flex flex-col gap-4" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setErr(null);
            try {
              await post('/corrections', { entityKind: kind, entityId, kind: type, body: body.trim() });
              toast(t('trust.suggestSent')); setBody(''); setOpen(false);
            } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
          }}>
            {title && <p className="text-sub flex items-center gap-2"><Megaphone size={16} aria-hidden />{title}</p>}
            <fieldset className="flex flex-col gap-1">
              <legend className="label">{t('trust.suggestKind')}</legend>
              {(['correction', 'stale', 'duplicate'] as const).map((k) => (
                <label key={k} className="check"><input type="radio" name={`ck-${entityId}`} checked={type === k} onChange={() => setType(k)} />{t(`trust.kind.${k}`)}</label>
              ))}
            </fieldset>
            <Field label={t('trust.suggestBody')} hint={t('trust.suggestHint')} required error={err}>
              {(p) => <textarea {...p} className="input" rows={4} minLength={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />}
            </Field>
          </form>
        )}
      </Dialog>
    </>
  );
}
