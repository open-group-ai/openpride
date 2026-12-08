import { useState } from 'react';
import { Link } from 'react-router';
import { CITY_LAUNCH_STATUSES, PLACE_KINDS } from '@openpride/shared';
import { ApiError, patch, post, qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { browserTz, fmtDate, fmtDateTime, fmtRelative, localInputToIso } from '../../lib/format';
import type { Place } from '../../lib/types';
import { TrustBadge } from '../../components/Provenance';
import { Async, DemoBadge, Dialog, Field } from '../../components/ui';
import { LaunchBadge } from '../cities/Cities';
import { placeKind } from '../cities/shared';
import { NoteDialog, Table } from './panels';

const humanError = (e: unknown, t: (k: string) => string, errorText: (e: unknown) => string) =>
  e instanceof ApiError && e.code === 'human_reviewer_required' ? t('admin.graph.humanRequired') : errorText(e);

/* ------------------------------ corrections ------------------------------ */

type Correction = {
  id: string; entity_kind: string; entity_id: string; kind: string; body: string; status: string; resolution: string | null; reviewed_at: string | null; created_at: string; organizer_note?: string | null;
  has_reporter: boolean; entity: { slug: string | null; name: string; status: string | null; trust_status: string | null } | null;
};
const entityLink = (kind: string, slug: string | null | undefined) => {
  if (!slug) return null;
  return ({ place: `/places/${slug}`, event: `/events/${slug}`, organization: `/organizations/${slug}`, city: `/cities/${slug}` } as Record<string, string>)[kind] ?? null;
};

export function CorrectionsPanel() {
  const { t, locale, toast, errorText } = useApp();
  const [status, setStatus] = useState<'open' | 'accepted' | 'rejected' | 'duplicate'>('open');
  const q = useQuery<{ corrections: Correction[] }>(`/admin/corrections?status=${status}`);
  const [target, setTarget] = useState<{ c: Correction; outcome: 'accepted' | 'rejected' | 'duplicate' } | null>(null);
  return (
    <>
      <div className="tabbar mb-4" role="group" aria-label={t('admin.graph.statusFilter')}>
        {(['open', 'accepted', 'rejected', 'duplicate'] as const).map((s) => <button key={s} type="button" className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>{t(`admin.corrections.status.${s}`)}</button>)}
      </div>
      <p className="hint mb-3">{t('admin.corrections.hint')}</p>
      <Async q={q}>
        {(d) => d.corrections.length === 0 ? <p className="text-sub">{t('admin.empty')}</p> : (
          <ul className="flex flex-col gap-3">
            {d.corrections.map((c) => {
              const to = entityLink(c.entity_kind, c.entity?.slug);
              return (
                <li key={c.id} className="card p-4 flex flex-col gap-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge">{t(`admin.corrections.entity.${c.entity_kind}`) === `admin.corrections.entity.${c.entity_kind}` ? c.entity_kind : t(`admin.corrections.entity.${c.entity_kind}`)}</span>
                    <span className="badge badge-accent">{t(`trust.kind.${c.kind}`) === `trust.kind.${c.kind}` ? c.kind : t(`trust.kind.${c.kind}`)}</span>
                    <span className="text-sub text-[13px]">{fmtRelative(c.created_at, locale)}</span>
                  </div>
                  <p className="font-semibold break-words">{c.entity ? (to ? <Link to={to} className="hover:underline">{c.entity.name}</Link> : c.entity.name) : t('admin.corrections.entityGone')}</p>
                  <p className="text-[15px] whitespace-pre-line break-words">{c.body}</p>
                  {c.organizer_note && <p className="text-[14px] break-words border-l-4 border-line pl-3">{t('admin.corrections.organizerNote', { note: c.organizer_note })}</p>}
                  {c.resolution && <p className="hint">{t('admin.corrections.resolution', { r: c.resolution })}{c.reviewed_at ? ` · ${fmtDateTime(c.reviewed_at, locale)}` : ''}</p>}
                  {c.status === 'open' && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => setTarget({ c, outcome: 'accepted' })}>{t('admin.corrections.accept')}</button>
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => setTarget({ c, outcome: 'duplicate' })}>{t('admin.corrections.duplicate')}</button>
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => setTarget({ c, outcome: 'rejected' })}>{t('admin.corrections.reject')}</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Async>
      <NoteDialog open={!!target} title={target ? t(`admin.corrections.${target.outcome === 'accepted' ? 'accept' : target.outcome === 'rejected' ? 'reject' : 'duplicate'}`) : ''}
        body={target?.outcome === 'accepted' ? t('admin.corrections.acceptHint') : undefined}
        label={t('admin.corrections.resolutionLabel')} confirm={t('common.save')} onClose={() => setTarget(null)}
        onConfirm={async (note) => {
          try {
            await post(`/admin/corrections/${target!.c.id}/resolve`, { status: target!.outcome, resolution: note });
            toast(t('admin.corrections.resolved')); setTarget(null); q.reload();
          } catch (e) { toast(humanError(e, t, errorText), 'error'); }
        }} />
    </>
  );
}

/* ------------------------------ places ------------------------------ */

type AdminPlace = Place & { human_verified: boolean; consent_status: string; status: string };

function VerifyDialog({ place, onClose, onDone }: { place: AdminPlace | null; onClose: () => void; onDone: () => void }) {
  const { t, toast, errorText } = useApp();
  const [trust, setTrust] = useState<'source_verified' | 'org_claimed' | 'community_reported'>('source_verified');
  const [evidence, setEvidence] = useState('');
  const [days, setDays] = useState(180);
  const [busy, setBusy] = useState(false);
  const close = () => { setEvidence(''); onClose(); };
  return (
    <Dialog open={!!place} onClose={close} title={t('admin.places.verifyTitle', { name: place?.name ?? '' })}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" disabled={busy || evidence.trim().length < 10} onClick={async () => {
          setBusy(true);
          try { await post(`/admin/places/${place!.id}/verify`, { trustStatus: trust, evidence: evidence.trim(), nextReviewDays: days }); toast(t('admin.places.verified')); setEvidence(''); onDone(); }
          catch (e) { toast(humanError(e, t, errorText), 'error'); } finally { setBusy(false); }
        }}>{t('admin.places.verify')}</button>
      </>}>
      <div className="grid gap-3">
        <p className="text-sub text-[14px]">{t('admin.places.verifyHint')}</p>
        <Field label={t('admin.places.trust')}>{(p) => (
          <select {...p} className="input" value={trust} onChange={(e) => setTrust(e.target.value as typeof trust)}>
            {(['source_verified', 'org_claimed', 'community_reported'] as const).map((s) => <option key={s} value={s}>{t(`trust.status.${s}`)}</option>)}
          </select>)}</Field>
        <Field label={t('admin.places.evidence')} hint={t('admin.places.evidenceHint')} required>{(p) => <textarea {...p} className="input" rows={4} maxLength={1000} value={evidence} onChange={(e) => setEvidence(e.target.value)} />}</Field>
        <Field label={t('admin.places.nextReview')}>{(p) => (
          <select {...p} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[30, 90, 180, 365, 730].map((n) => <option key={n} value={n}>{t('admin.places.days', { n })}</option>)}
          </select>)}</Field>
      </div>
    </Dialog>
  );
}

const emptyPlace = { name: '', kind: 'venue', citySlug: '', address: '', lat: '', lng: '', website: '', description: '', queerOwned: false, ownerConsentAt: '', canonicalUrl: '', sourceAttribution: '', dataLicense: '' };

function CreatePlaceDialog({ open, onClose, onDone, cities }: { open: boolean; onClose: () => void; onDone: () => void; cities: { slug: string; name: string }[] }) {
  const { t, toast, errorText } = useApp();
  const [f, setF] = useState(emptyPlace);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof emptyPlace, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const close = () => { setErr(null); onClose(); };
  async function save() {
    const num = (s: string) => (s.trim() === '' ? null : Number(s));
    const lat = num(f.lat); const lng = num(f.lng);
    if (f.name.trim().length < 2 || !f.citySlug) { setErr(t('admin.places.errRequired')); return; }
    if ((lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) || (lng != null && (!Number.isFinite(lng) || lng < -180 || lng > 180))) { setErr(t('admin.places.errCoords')); return; }
    if (f.queerOwned && !f.ownerConsentAt) { setErr(t('admin.places.errConsent')); return; }
    setErr(null); setBusy(true);
    try {
      await post('/admin/places', {
        name: f.name.trim(), kind: f.kind, citySlug: f.citySlug, description: f.description.trim(), address: f.address.trim() || null, lat, lng,
        website: f.website.trim() || null, queerOwned: f.queerOwned, ownerConsentAt: f.queerOwned ? localInputToIso(f.ownerConsentAt, browserTz()) : null,
        canonicalUrl: f.canonicalUrl.trim() || null, sourceAttribution: f.sourceAttribution.trim() || null, dataLicense: f.dataLicense.trim() || null,
      });
      toast(t('admin.places.created')); setF(emptyPlace); onDone();
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'invalid' ? t('admin.places.errInvalid') : humanError(e, t, errorText));
    } finally { setBusy(false); }
  }
  const text = (k: keyof typeof emptyPlace, label: string, type = 'text', hint?: string) => (
    <Field label={label} hint={hint}>{(p) => <input {...p} type={type} className="input" value={String(f[k])} onChange={(e) => set(k, e.target.value)} />}</Field>
  );
  return (
    <Dialog open={open} onClose={close} wide title={t('admin.places.create')}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{t('admin.places.createDraft')}</button>
      </>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <p className="hint sm:col-span-2">{t('admin.places.createHint')}</p>
        <Field label={t('admin.places.name')} required>{(p) => <input {...p} className="input" maxLength={140} value={f.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label={t('admin.places.kind')}>{(p) => (
          <select {...p} className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>{PLACE_KINDS.map((k) => <option key={k} value={k}>{placeKind(k, t)}</option>)}</select>)}</Field>
        <Field label={t('admin.places.city')} required>{(p) => (
          <select {...p} className="input" value={f.citySlug} onChange={(e) => set('citySlug', e.target.value)}>
            <option value="">—</option>{cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>)}</Field>
        {text('address', t('admin.places.address'))}
        {text('lat', t('admin.places.lat'), 'text', t('admin.places.coordsHint'))}
        {text('lng', t('admin.places.lng'))}
        {text('website', t('admin.places.website'), 'url')}
        {text('canonicalUrl', t('admin.places.canonicalUrl'), 'url', t('admin.places.canonicalHint'))}
        {text('sourceAttribution', t('admin.places.attribution'))}
        {text('dataLicense', t('admin.places.license'))}
        <div className="sm:col-span-2">
          <Field label={t('admin.places.description')}>{(p) => <textarea {...p} className="input" rows={3} maxLength={2000} value={f.description} onChange={(e) => set('description', e.target.value)} />}</Field>
        </div>
        <label className="check sm:col-span-2"><input type="checkbox" checked={f.queerOwned} onChange={(e) => set('queerOwned', e.target.checked)} />{t('admin.places.queerOwned')}</label>
        {f.queerOwned && <div className="sm:col-span-2">{text('ownerConsentAt', t('admin.places.consentAt'), 'datetime-local', t('admin.places.consentHint'))}</div>}
        {err && <p className="err sm:col-span-2" role="alert">{err}</p>}
      </div>
    </Dialog>
  );
}

export function PlacesAdminPanel() {
  const { t, locale, hasRole } = useApp();
  const canWrite = hasRole('admin');
  const [status, setStatus] = useState<'' | 'draft' | 'active' | 'closed' | 'hidden'>('');
  const q = useQuery<{ places: AdminPlace[] }>(`/admin/places${qs({ status: status || undefined })}`);
  const cities = useQuery<{ cities: { slug: string; name: string }[] }>('/admin/cities');
  const [verify, setVerify] = useState<AdminPlace | null>(null);
  const [creating, setCreating] = useState(false);
  const { pending, run } = useAction();
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="tabbar !mb-0" role="group" aria-label={t('admin.graph.statusFilter')}>
          {(['', 'draft', 'active', 'closed', 'hidden'] as const).map((s) => <button key={s || 'all'} type="button" className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>{t(`admin.places.status.${s || 'all'}`)}</button>)}
        </div>
        {canWrite && <button type="button" className="btn btn-primary btn-sm ml-auto" onClick={() => setCreating(true)} disabled={!cities.data}>{t('admin.places.create')}</button>}
      </div>
      <Async q={q}>
        {(d) => (
          <Table empty={!d.places.length} head={[t('admin.places.name'), t('admin.places.city'), t('admin.places.statusCol'), t('admin.places.trust'), '']}>
            {d.places.map((p) => (
              <tr key={p.id}>
                <td><span className="flex flex-wrap items-center gap-1.5">{p.status === 'active' ? <Link to={`/places/${p.slug}`} className="font-semibold hover:underline">{p.name}</Link> : <span className="font-semibold">{p.name}</span>}<DemoBadge show={p.is_demo} /></span>
                  <span className="block text-sub text-[13px]">{placeKind(p.kind, t)}{p.queer_owned ? ` · ${t('orgs.queerOwned')}` : ''}</span></td>
                <td>{p.city_name ?? p.city_slug}</td>
                <td><span className="badge">{t(`admin.places.status.${p.status}`)}</span></td>
                <td><span className="flex flex-col gap-1"><TrustBadge p={p.provenance} />
                  <span className="text-[12px] text-sub">{p.human_verified ? t('admin.places.humanVerified') : t('admin.places.notHumanVerified')}{p.provenance.nextReviewAt ? ` · ${t('admin.places.reviewBy', { when: fmtDate(p.provenance.nextReviewAt, locale) })}` : ''}</span></span></td>
                <td>{canWrite && <span className="flex flex-wrap gap-1.5 justify-end">
                  {(p.status === 'draft' || p.status === 'active') && <button type="button" className="btn btn-sm btn-outline" onClick={() => setVerify(p)}>{p.status === 'draft' ? t('admin.places.verifyPublish') : t('admin.places.reverify')}</button>}
                  {p.status !== 'hidden' && <button type="button" className="btn btn-sm btn-ghost" disabled={pending === p.id}
                    onClick={async () => { if (await run(p.id, () => patch(`/admin/places/${p.id}`, { status: 'hidden' }), t('admin.places.hidden')) !== undefined) q.reload(); }}>{t('admin.places.hide')}</button>}
                  {p.status === 'hidden' && <button type="button" className="btn btn-sm btn-ghost" disabled={pending === p.id}
                    onClick={async () => { if (await run(p.id, () => patch(`/admin/places/${p.id}`, { status: 'draft' }), t('admin.places.toDraft')) !== undefined) q.reload(); }}>{t('admin.places.restoreDraft')}</button>}
                </span>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      <VerifyDialog place={verify} onClose={() => setVerify(null)} onDone={() => { setVerify(null); q.reload(); }} />
      <CreatePlaceDialog open={creating} cities={cities.data?.cities ?? []} onClose={() => setCreating(false)} onDone={() => { setCreating(false); setStatus('draft'); q.reload(); }} />
    </>
  );
}

/* ------------------------------ cities ------------------------------ */

type AdminCity = { id: string; slug: string; name: string; country: string; timezone: string; launch_status: string; is_demo: boolean; updated_at: string };

export function CitiesAdminPanel() {
  const { t, locale, toast, errorText, hasRole } = useApp();
  const q = useQuery<{ cities: AdminCity[] }>('/admin/cities');
  const [target, setTarget] = useState<AdminCity | null>(null);
  const [next, setNext] = useState<string>('pilot');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setTarget(null); setEvidence(''); };
  return (
    <>
      <p className="hint mb-3">{t('admin.cities.hint')}</p>
      <Async q={q}>
        {(d) => (
          <Table empty={!d.cities.length} head={[t('admin.cities.city'), t('admin.cities.status'), t('admin.cities.updated'), '']}>
            {d.cities.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/cities/${c.slug}`} className="font-semibold hover:underline">{c.name}</Link> <span className="text-sub text-[13px]">{c.country}</span> <DemoBadge show={c.is_demo} /></td>
                <td><LaunchBadge s={c.launch_status} /></td>
                <td className="text-sub text-[13px]">{fmtRelative(c.updated_at, locale)}</td>
                <td className="text-right">{hasRole('admin') && <button type="button" className="btn btn-sm btn-outline" onClick={() => { setTarget(c); setNext(c.launch_status); }}>{t('admin.cities.change')}</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      <Dialog open={!!target} onClose={close} title={t('admin.cities.changeTitle', { city: target?.name ?? '' })}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" disabled={busy || evidence.trim().length < 10 || next === target?.launch_status} onClick={async () => {
            setBusy(true);
            try { await post(`/admin/cities/${target!.slug}/launch-status`, { launchStatus: next, evidence: evidence.trim() }); toast(t('admin.cities.saved')); close(); q.reload(); }
            catch (e) { toast(e instanceof ApiError && e.code === 'readiness_gate_not_met' ? t('admin.launch.gateBlocked') : e instanceof ApiError && e.status === 404 && target?.is_demo ? t('admin.cities.demoOnlyDev') : humanError(e, t, errorText), 'error'); } finally { setBusy(false); }
          }}>{t('common.save')}</button>
        </>}>
        <div className="grid gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="label mb-1">{t('admin.cities.status')}</legend>
            {CITY_LAUNCH_STATUSES.map((s) => (
              <label key={s} className="check items-start"><input type="radio" name="launch" checked={next === s} onChange={() => setNext(s)} />
                <span><span className="font-semibold">{t(`cities.launch.${s}`)}</span><span className="block text-sub text-[13px]">{t(`admin.cities.desc.${s}`)}</span></span></label>
            ))}
          </fieldset>
          {target?.is_demo && <p className="notice notice-warn text-[14px]">{t('admin.cities.demoOnlyDev')}</p>}
          <Field label={t('admin.places.evidence')} hint={t('admin.cities.evidenceHint')} required>{(p) => <textarea {...p} className="input" rows={4} maxLength={1000} value={evidence} onChange={(e) => setEvidence(e.target.value)} />}</Field>
        </div>
      </Dialog>
    </>
  );
}

/* ------------------------------ capabilities ------------------------------ */

type Capability = { app: string; capability: string; status: string; detail: string | null; last_success_at: string | null; last_error: string | null; contract_url: string | null; checked_at: string | null };
const CAP_STYLE: Record<string, string> = { available: 'badge-ok', degraded: 'badge-warn', unavailable: 'badge-danger', not_configured: '' };

export function CapabilitiesPanel() {
  const { t, locale } = useApp();
  const q = useQuery<{ capabilities: Capability[] }>('/admin/capabilities');
  const { pending, run } = useAction();
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <button type="button" className="btn btn-outline" disabled={pending === 'check'}
          onClick={async () => { if (await run('check', () => post('/admin/integrations/check'), t('admin.integrations.checked')) !== undefined) q.reload(); }}>
          {pending === 'check' ? t('common.loading') : t('admin.capabilities.runCheck')}
        </button>
        <p className="hint">{t('admin.capabilities.hint')}</p>
      </div>
      <Async q={q}>
        {(d) => (
          <Table empty={!d.capabilities.length} head={[t('admin.capabilities.app'), t('admin.capabilities.capability'), t('admin.capabilities.status'), t('admin.capabilities.lastSuccess'), t('admin.capabilities.checked')]}>
            {d.capabilities.map((c) => (
              <tr key={`${c.app}-${c.capability}`}>
                <td className="font-semibold">{c.app}</td>
                <td><code className="text-[13px] break-all">{c.capability}</code>
                  {c.detail && <span className="block text-sub text-[13px]">{c.detail}</span>}
                  {c.last_error && <span className="block err text-[13px] break-words">{c.last_error}</span>}
                  {c.contract_url && <a href={c.contract_url} target="_blank" rel="noopener noreferrer" className="link text-[13px]">{t('admin.capabilities.contract')}</a>}</td>
                <td><span className={`badge ${CAP_STYLE[c.status] ?? ''}`}>{t(`admin.capabilities.st.${c.status}`) === `admin.capabilities.st.${c.status}` ? c.status : t(`admin.capabilities.st.${c.status}`)}</span></td>
                <td className="text-[13px]">{c.last_success_at ? fmtDateTime(c.last_success_at, locale) : t('admin.capabilities.never')}</td>
                <td className="text-[13px] text-sub">{c.checked_at ? fmtRelative(c.checked_at, locale) : '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
    </>
  );
}
