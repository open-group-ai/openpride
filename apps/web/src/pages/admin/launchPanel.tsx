import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { GRAPH_SOURCE_KINDS, SOURCE_REFRESH_POLICIES } from '@openpride/shared';
import { ApiError, del, patch, post, qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { fmtRelative } from '../../lib/format';
import { Async, Dialog, Field } from '../../components/ui';
import { NoteDialog, Table } from './panels';

/** City Launch Studio (OP-EVO-2026-12-06-01 §2.1): readiness gate, source registry and accountable stewards. */

type Criterion = { key: string; value: number; required: number; pass: boolean };
type Readiness = { city: { slug: string; name: string; launchStatus: string; isDemo: boolean }; ready: boolean; launchable: boolean; criteria: Criterion[]; missingCategories: string[]; computedAt: string };
type Source = {
  id: string; city_slug: string | null; name: string; kind: string; owner: string; canonical_url: string; license: string; license_url: string | null;
  terms_reviewed_at: string | null; refresh_policy: string; enabled: boolean; disabled_reason: string | null; health: string; last_success_at: string | null;
};
type Steward = { id: string; role: string; note: string; appointed_at: string; revoked_at: string | null; display_name: string; org_name: string | null };

const humanErr = (e: unknown, t: (k: string) => string, errorText: (e: unknown) => string) =>
  e instanceof ApiError && e.code === 'human_reviewer_required' ? t('admin.graph.humanRequired') : errorText(e);

export function LaunchPanel() {
  const { t, hasRole } = useApp();
  const cities = useQuery<{ cities: { slug: string; name: string; is_demo: boolean }[] }>('/admin/cities');
  const [slug, setSlug] = useState('');
  useEffect(() => { if (!slug && cities.data?.cities.length) setSlug(cities.data.cities[0].slug); }, [cities.data, slug]);
  const isAdmin = hasRole('admin');
  return (
    <>
      <p className="hint mb-3">{t('admin.launch.hint')}</p>
      <Async q={cities}>
        {(d) => (
          <Field label={t('admin.launch.city')}>{(p) => (
            <select {...p} className="input max-w-xs" value={slug} onChange={(e) => setSlug(e.target.value)}>
              {d.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}{c.is_demo ? ' (demo)' : ''}</option>)}
            </select>)}</Field>
        )}
      </Async>
      {slug && <>
        <ReadinessCard slug={slug} />
        <SourcesSection slug={slug} canEdit={isAdmin} />
        <StewardsSection slug={slug} canEdit={isAdmin} />
      </>}
    </>
  );
}

function ReadinessCard({ slug }: { slug: string }) {
  const { t, locale } = useApp();
  const q = useQuery<{ readiness: Readiness }>(`/admin/cities/${slug}/readiness`);
  return (
    <section className="mt-5" aria-labelledby="readiness-h">
      <Async q={q}>
        {({ readiness: r }) => (
          <div className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 id="readiness-h" className="text-[17px] font-bold">
                <span className={`badge ${r.launchable ? 'badge-ok' : 'badge-warn'}`}>{r.launchable ? t('admin.launch.ready') : t('admin.launch.notReady')}</span>
              </h2>
              <span className="text-sub text-[13px]">{t('admin.launch.computed', { t: fmtRelative(r.computedAt, locale) })}
                {' · '}<button type="button" className="link" onClick={() => q.reload()}>{t('admin.launch.refresh')}</button></span>
            </div>
            {r.city.isDemo && <p className="notice notice-warn text-[14px] mb-3">{t('admin.cities.demoOnlyDev')}</p>}
            <ul className="grid gap-2">
              {r.criteria.map((c) => (
                <li key={c.key} className="flex items-start gap-2">
                  {c.pass ? <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-[color:var(--ok)]" aria-hidden /> : <XCircle size={18} className="shrink-0 mt-0.5 text-[color:var(--danger)]" aria-hidden />}
                  <span className="sr-only">{c.pass ? '✓' : '✗'}</span>
                  <span className="flex-1">{t(`admin.launch.crit.${c.key}`)}</span>
                  <span className="font-semibold tabular-nums">{c.value}</span>
                  <span className="text-sub text-[13px] w-20 sm:w-28 text-right shrink-0">{t(c.key === 'criticalIssues' ? 'admin.launch.atMost' : 'admin.launch.needs', { n: c.required })}</span>
                </li>
              ))}
            </ul>
            {r.missingCategories.length > 0 && <p className="hint mt-3">{t('admin.launch.missing', { list: r.missingCategories.map((k) => t(`categories.${k}`)).join(', ') })}</p>}
          </div>
        )}
      </Async>
    </section>
  );
}

const emptySource = { name: '', kind: 'manual', owner: '', canonicalUrl: '', license: '', licenseUrl: '', attribution: '', refreshPolicy: 'manual', retentionDays: 365, national: false };

function SourcesSection({ slug, canEdit }: { slug: string; canEdit: boolean }) {
  const { t, locale, toast, errorText } = useApp();
  const q = useQuery<{ sources: Source[] }>(`/admin/sources${qs({ city: slug })}`);
  const [adding, setAdding] = useState(false);
  const [review, setReview] = useState<Source | null>(null);
  const [off, setOff] = useState<Source | null>(null);
  const done = (msg: string) => { toast(msg); q.reload(); };
  return (
    <section className="mt-6" aria-labelledby="sources-h">
      <div className="flex items-center justify-between mb-2">
        <h2 id="sources-h" className="text-[17px] font-bold">{t('admin.launch.sources')}</h2>
        {canEdit && <button type="button" className="btn btn-sm btn-primary" onClick={() => setAdding(true)}>{t('admin.launch.addSource')}</button>}
      </div>
      <Async q={q}>
        {(d) => d.sources.length === 0 ? <p className="text-sub">{t('admin.launch.noSources')}</p> : (
          <ul className="card divide-y divide-[color:var(--line)]">
            {d.sources.map((s) => (
              <li key={s.id} className={`p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${s.enabled ? '' : 'opacity-75'}`}>
                <div className="min-w-0">
                  <a href={s.canonical_url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline break-words">{s.name}</a>
                  <p className="text-sub text-[13px] break-words">{t(`admin.launch.kinds.${s.kind}`)} · {s.owner}{s.city_slug ? '' : ` · ${t('admin.launch.s.national')}`}</p>
                  <p className="text-[13px] mt-1 flex flex-wrap items-center gap-2">
                    <span>{t('admin.launch.s.license')}: {s.license_url ? <a href={s.license_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{s.license || '—'}</a> : (s.license || '—')}</span>
                    {s.terms_reviewed_at
                      ? <span className="badge badge-ok">{t('admin.launch.s.reviewed', { t: fmtRelative(s.terms_reviewed_at, locale) })}</span>
                      : <span className="badge badge-warn">{t('admin.launch.s.notReviewed')}</span>}
                    <span className={`badge ${s.enabled ? '' : 'badge-danger'}`}>{s.enabled ? t('admin.launch.s.enabled') : t('admin.launch.s.disabled')}</span>
                  </p>
                  {!s.enabled && s.disabled_reason && <p className="text-sub text-[13px] mt-1 break-words">{t('admin.launch.s.reason')}: {s.disabled_reason}</p>}
                </div>
                {canEdit && <div className="flex flex-wrap gap-2 shrink-0">
                  {!s.terms_reviewed_at && <button type="button" className="btn btn-sm btn-outline" onClick={() => s.license ? setReview(s) : toast(t('admin.launch.s.needLicense'), 'error')}>{t('admin.launch.s.review')}</button>}
                  {s.enabled
                    ? <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOff(s)}>{t('admin.launch.s.disable')}</button>
                    : <button type="button" className="btn btn-sm btn-ghost" onClick={async () => {
                        try { await patch(`/admin/sources/${s.id}`, { enabled: true }); done(t('admin.launch.s.saved')); } catch (e) { toast(humanErr(e, t, errorText), 'error'); }
                      }}>{t('admin.launch.s.enable')}</button>}
                </div>}
              </li>
            ))}
          </ul>
        )}
      </Async>
      <SourceDialog open={adding} slug={slug} onClose={() => setAdding(false)} onDone={() => { setAdding(false); done(t('admin.launch.s.created')); }} />
      <NoteDialog open={!!review} title={t('admin.launch.s.reviewTitle', { name: review?.name ?? '' })} body={t('admin.launch.s.reviewBody')}
        label={t('admin.launch.s.evidence')} confirm={t('admin.launch.s.review')} onClose={() => setReview(null)}
        onConfirm={async (note) => {
          try { await post(`/admin/sources/${review!.id}/terms-review`, { evidence: note }); setReview(null); done(t('admin.launch.s.saved')); }
          catch (e) { toast(humanErr(e, t, errorText), 'error'); }
        }} />
      <NoteDialog open={!!off} danger title={t('admin.launch.s.disableTitle', { name: off?.name ?? '' })} label={t('admin.launch.s.reason')}
        confirm={t('admin.launch.s.disable')} onClose={() => setOff(null)}
        onConfirm={async (note) => {
          try { await patch(`/admin/sources/${off!.id}`, { enabled: false, disabledReason: note }); setOff(null); done(t('admin.launch.s.saved')); }
          catch (e) { toast(humanErr(e, t, errorText), 'error'); }
        }} />
    </section>
  );
}

function SourceDialog({ open, slug, onClose, onDone }: { open: boolean; slug: string; onClose: () => void; onDone: () => void }) {
  const { t, toast, errorText } = useApp();
  const [f, setF] = useState(emptySource);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof emptySource, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const close = () => { setF(emptySource); onClose(); };
  const valid = f.name.trim().length >= 2 && f.owner.trim().length >= 2 && /^https?:\/\/\S+\.\S+/i.test(f.canonicalUrl.trim()) && (!f.licenseUrl || /^https?:\/\//i.test(f.licenseUrl));
  const text = (k: 'name' | 'owner' | 'canonicalUrl' | 'license' | 'licenseUrl' | 'attribution', label: string, req = false, type = 'text') => (
    <Field label={label} required={req}>{(p) => <input {...p} type={type} className="input" maxLength={k === 'attribution' ? 300 : 500} value={f[k]} onChange={(e) => set(k, e.target.value)} />}</Field>
  );
  return (
    <Dialog open={open} onClose={close} wide title={t('admin.launch.addSource')}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" disabled={busy || !valid} onClick={async () => {
          setBusy(true);
          try {
            await post('/admin/sources', {
              citySlug: f.national ? null : slug, name: f.name.trim(), kind: f.kind, owner: f.owner.trim(), canonicalUrl: f.canonicalUrl.trim(),
              license: f.license.trim(), licenseUrl: f.licenseUrl.trim() || null, attribution: f.attribution.trim(), refreshPolicy: f.refreshPolicy, retentionDays: Number(f.retentionDays) || 365,
            });
            setF(emptySource); onDone();
          } catch (e) { toast(humanErr(e, t, errorText), 'error'); } finally { setBusy(false); }
        }}>{t('admin.launch.addSource')}</button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {text('name', t('admin.launch.s.name'), true)}
        <Field label={t('admin.launch.s.kind')}>{(p) => (
          <select {...p} className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
            {GRAPH_SOURCE_KINDS.map((k) => <option key={k} value={k}>{t(`admin.launch.kinds.${k}`)}</option>)}</select>)}</Field>
        {text('owner', t('admin.launch.s.owner'), true)}
        {text('canonicalUrl', t('admin.launch.s.url'), true, 'url')}
        {text('license', t('admin.launch.s.license'))}
        {text('licenseUrl', t('admin.launch.s.licenseUrl'), false, 'url')}
        {text('attribution', t('admin.launch.s.attribution'))}
        <Field label={t('admin.launch.s.refresh')}>{(p) => (
          <select {...p} className="input" value={f.refreshPolicy} onChange={(e) => set('refreshPolicy', e.target.value)}>
            {SOURCE_REFRESH_POLICIES.map((k) => <option key={k} value={k}>{k}</option>)}</select>)}</Field>
        <Field label={t('admin.launch.s.retention')}>{(p) => <input {...p} type="number" min={1} max={3650} className="input" value={f.retentionDays} onChange={(e) => set('retentionDays', e.target.value)} />}</Field>
        <label className="check sm:col-span-2"><input type="checkbox" checked={f.national} onChange={(e) => set('national', e.target.checked)} /> {t('admin.launch.s.national')}</label>
      </div>
    </Dialog>
  );
}

function StewardsSection({ slug, canEdit }: { slug: string; canEdit: boolean }) {
  const { t, locale, toast, errorText } = useApp();
  const q = useQuery<{ stewards: Steward[] }>(`/admin/cities/${slug}/stewards`);
  const [open, setOpen] = useState(false);
  const [revoke, setRevoke] = useState<Steward | null>(null);
  const [f, setF] = useState({ email: '', role: 'partner', orgSlug: '', note: '' });
  const [busy, setBusy] = useState(false);
  const active = (q.data?.stewards ?? []).filter((s) => !s.revoked_at);
  const ERR: Record<string, string> = { real_person_required: 'admin.launch.st.realOnly', user_not_found: 'admin.launch.st.errNotFound', not_org_member: 'admin.launch.st.errOrg', already_appointed: 'admin.launch.st.errDup' };
  return (
    <section className="mt-6 mb-10" aria-labelledby="stewards-h">
      <div className="flex items-center justify-between mb-2">
        <h2 id="stewards-h" className="text-[17px] font-bold">{t('admin.launch.stewards')}</h2>
        {canEdit && <button type="button" className="btn btn-sm btn-primary" onClick={() => setOpen(true)}>{t('admin.launch.appoint')}</button>}
      </div>
      <Async q={q}>
        {() => active.length === 0 ? <p className="text-sub">{t('admin.launch.noStewards')}</p> : (
          <Table head={[t('admin.launch.st.role'), '', '']}>
            {active.map((s) => (
              <tr key={s.id}>
                <td><span className="font-semibold">{s.display_name}</span><span className="block text-sub text-[13px]">{t(`admin.launch.st.${s.role}`)}{s.org_name ? ` · ${s.org_name}` : ''}</span></td>
                <td className="text-sub text-[13px]">{s.note} · {fmtRelative(s.appointed_at, locale)}</td>
                <td className="text-right">{canEdit && <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRevoke(s)}>{t('admin.launch.st.revoke')}</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('admin.launch.appoint')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" disabled={busy || !/\S+@\S+\.\S+/.test(f.email) || f.note.trim().length < 10} onClick={async () => {
            setBusy(true);
            try {
              await post(`/admin/cities/${slug}/stewards`, { email: f.email.trim(), role: f.role, orgSlug: f.orgSlug.trim() || null, note: f.note.trim() });
              toast(t('admin.launch.st.appointed')); setOpen(false); setF({ email: '', role: 'partner', orgSlug: '', note: '' }); q.reload();
            } catch (e) { toast(e instanceof ApiError && ERR[e.code ?? ''] ? t(ERR[e.code!]) : humanErr(e, t, errorText), 'error'); } finally { setBusy(false); }
          }}>{t('admin.launch.appoint')}</button>
        </>}>
        <div className="grid gap-3">
          <p className="hint">{t('admin.launch.st.realOnly')}</p>
          <Field label={t('admin.launch.st.email')} required>{(p) => <input {...p} type="email" className="input" maxLength={200} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
          <Field label={t('admin.launch.st.role')}>{(p) => (
            <select {...p} className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
              <option value="partner">{t('admin.launch.st.partner')}</option><option value="moderator">{t('admin.launch.st.moderator')}</option></select>)}</Field>
          <Field label={t('admin.launch.st.org')}>{(p) => <input {...p} className="input" maxLength={120} value={f.orgSlug} onChange={(e) => setF({ ...f, orgSlug: e.target.value })} />}</Field>
          <Field label={t('admin.launch.st.note')} required>{(p) => <textarea {...p} className="input" rows={3} maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />}</Field>
        </div>
      </Dialog>
      <NoteDialog open={!!revoke} danger title={t('admin.launch.st.revokeTitle', { name: revoke?.display_name ?? '' })} label={t('admin.launch.s.reason')}
        confirm={t('admin.launch.st.revoke')} onClose={() => setRevoke(null)}
        onConfirm={async () => {
          try { await del(`/admin/stewards/${revoke!.id}`); setRevoke(null); toast(t('admin.launch.st.revoked')); q.reload(); }
          catch (e) { toast(humanErr(e, t, errorText), 'error'); }
        }} />
    </section>
  );
}
