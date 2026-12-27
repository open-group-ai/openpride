import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { EVENT_CATEGORIES, GRAPH_SOURCE_KINDS, SOURCE_REFRESH_POLICIES } from '@openpride/shared';
import { ApiError, del, patch, post, qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { fmtDateTime, fmtRelative } from '../../lib/format';
import { Async, Dialog, Field } from '../../components/ui';
import { NoteDialog, Table } from './panels';

/** City Launch Studio (OP-EVO-2026-12-06-01 §2.1): readiness gate, source registry and accountable stewards. */

type Criterion = { key: string; value: number; required: number; pass: boolean };
type Readiness = { city: { slug: string; name: string; launchStatus: string; isDemo: boolean }; ready: boolean; launchable: boolean; criteria: Criterion[]; breakdown: { events: { upcoming30d: number; series30d?: number; organizers30d?: number } }; missingCategories: string[]; computedAt: string };
type Source = {
  rights_until: string | null; withdrawal_url: string; live_rights: boolean; geography: string; allowed_fields: string[]; attribution: string;
  id: string; city_slug: string | null; name: string; kind: string; owner: string; canonical_url: string; license: string; license_url: string | null;
  terms_reviewed_at: string | null; refresh_policy: string; enabled: boolean; disabled_reason: string | null; health: string; last_success_at: string | null;
  last_commit?: string | null; last_refresh_at?: string | null; last_refresh?: { decision?: 'approved' | 'held'; ok: boolean; paused?: boolean; dead?: boolean; oldestPendingAt?: string; retryAt?: string; error?: string; confirmed?: number; pending?: { create: number; update: number; duplicate: number } } | null;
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
            {r.breakdown.events.series30d != null && r.breakdown.events.organizers30d != null && (
              <p className="hint mt-3">{t('admin.launch.concentration', {
                dates: r.breakdown.events.upcoming30d, series: r.breakdown.events.series30d, organizers: r.breakdown.events.organizers30d,
              })}</p>
            )}
            {r.missingCategories.length > 0 && <p className="hint mt-3">{t('admin.launch.missing', { list: r.missingCategories.map((k) => t(`categories.${k}`)).join(', ') })}</p>}
          </div>
        )}
      </Async>
    </section>
  );
}

const emptySource = { name: '', kind: 'manual', owner: '', canonicalUrl: '', license: '', licenseUrl: '', attribution: '', refreshPolicy: 'manual', retentionDays: 365, national: false };

/** Public Lisboa programmes with a tested importer. A person still reviews the terms, checks the preview and commits. */
const LISBOA_SOURCES = [
  { ...emptySource, name: 'ILGA Portugal, Centro LGBTI+', kind: 'official_api', owner: 'ILGA Portugal', canonicalUrl: 'https://ilga-portugal.pt/centro-lgbti/programacao/',
    license: 'facts-with-attribution', attribution: 'ILGA Portugal, ilga-portugal.pt', refreshPolicy: 'daily' },
  { ...emptySource, name: 'Agenda Cultural de Lisboa', kind: 'municipal_dataset', owner: 'Município de Lisboa', canonicalUrl: 'https://www.agendalx.pt/wp-json/agendalx/v1/events',
    license: 'facts-with-attribution', attribution: 'Agenda Cultural de Lisboa, Município de Lisboa', refreshPolicy: 'daily' },
];
const isIlga = (url: string | null) => !!url?.startsWith(LISBOA_SOURCES[0].canonicalUrl);

function SourcesSection({ slug, canEdit }: { slug: string; canEdit: boolean }) {
  const { t, locale, toast, errorText } = useApp();
  const q = useQuery<{ sources: Source[] }>(`/admin/sources${qs({ city: slug })}`);
  const [adding, setAdding] = useState(false);
  const [review, setReview] = useState<Source | null>(null);
  const [off, setOff] = useState<Source | null>(null);
  const [imp, setImp] = useState<Source | null>(null);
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
                  {s.rights_until && <p className="text-sm break-words">{s.geography} · {s.allowed_fields.join(', ')} · {t('proposal.attribution')} {s.attribution} · {t('proposal.until')} {s.rights_until} · <a className="link" href={s.withdrawal_url} rel="noreferrer">{t('proposal.withdrawal')}</a></p>}
                  <p className="text-[13px] mt-1 flex flex-wrap items-center gap-2">
                    <span>{t('admin.launch.s.license')}: {s.license_url ? <a href={s.license_url} target="_blank" rel="noopener noreferrer" className="hover:underline">{s.license || '—'}</a> : (s.license || '—')}</span>
                    {s.terms_reviewed_at
                      ? <span className="badge badge-ok">{t('admin.launch.s.reviewed', { t: fmtRelative(s.terms_reviewed_at, locale) })}</span>
                      : <span className="badge badge-warn">{t('admin.launch.s.notReviewed')}</span>}
                    <span className={`badge ${s.enabled ? '' : 'badge-danger'}`}>{s.enabled ? t('admin.launch.s.enabled') : t('admin.launch.s.disabled')}</span>
                  </p>
                  {!s.enabled && s.disabled_reason && <p className="text-sub text-[13px] mt-1 break-words">{t('admin.launch.s.reason')}: {s.disabled_reason}</p>}
                  {s.last_commit && <p className="text-sub text-[13px]">{t('admin.launch.auto.commit', { t: fmtRelative(s.last_commit, locale) })}</p>}
                  {s.refresh_policy !== 'manual' && (
                    <p className="text-sub text-[13px] mt-1 break-words">
                      {t(`admin.launch.auto.${s.refresh_policy}`)} · {!s.last_refresh_at ? t('admin.launch.auto.never')
                        : s.last_refresh?.ok === false ? <span className="text-danger">{t('admin.launch.auto.failed', { t: fmtRelative(s.last_refresh_at, locale), error: s.last_refresh.error ?? '' })}</span>
                        : t('admin.launch.auto.ok', { t: fmtRelative(s.last_refresh_at, locale), n: s.last_refresh?.confirmed ?? 0 })}
                      {s.last_refresh?.decision && <span className="badge">{t('proposal.' + s.last_refresh.decision)}</span>}
                      {s.last_refresh?.oldestPendingAt && <> · {t('admin.launch.auto.oldest', { t: fmtRelative(s.last_refresh.oldestPendingAt, locale) })}</>}
                      {s.last_refresh?.retryAt && <> · {t('admin.launch.auto.retry', { t: fmtRelative(s.last_refresh.retryAt, locale) })}</>}
                      {(s.last_refresh?.paused || s.last_refresh?.dead) && <span className="badge badge-danger ml-2">{t(s.last_refresh.paused ? 'admin.launch.auto.paused' : 'admin.launch.auto.dead')}</span>}
                      {(() => { const p = s.last_refresh?.pending; const n = p ? p.create + p.update + p.duplicate : 0; return n > 0 ? <span className="badge badge-warn ml-2">{t('admin.launch.auto.pending', { n })}</span> : null; })()}
                    </p>
                  )}
                </div>
                {canEdit && <div className="flex flex-wrap gap-2 shrink-0">
                  {s.enabled && s.live_rights && s.terms_reviewed_at && s.refresh_policy !== 'manual' && (s.last_refresh?.paused || s.last_refresh?.dead) &&
                    <button type="button" className="btn btn-sm btn-outline" onClick={async () => {
                      try { await post(`/admin/sources/${s.id}/replay`, {}); done(t('admin.launch.auto.queued')); }
                      catch (e) { toast(humanErr(e, t, errorText), 'error'); }
                    }}>{t('admin.launch.auto.replay')}</button>}
                  {s.city_slug && s.enabled && s.live_rights && <button type="button" className="btn btn-sm btn-primary" onClick={() => setImp(s)}>{t('admin.launch.imp.open')}</button>}
                  {s.live_rights && !s.terms_reviewed_at && <button type="button" className="btn btn-sm btn-outline" onClick={() => s.license ? setReview(s) : toast(t('admin.launch.s.needLicense'), 'error')}>{t('admin.launch.s.review')}</button>}
                  {s.enabled
                    ? <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOff(s)}>{t('admin.launch.s.disable')}</button>
                    : <button disabled={!!s.rights_until && (!s.terms_reviewed_at || !s.live_rights)} type="button" className="btn btn-sm btn-ghost" onClick={async () => {
                        try { await patch(`/admin/sources/${s.id}`, { enabled: true }); done(t('admin.launch.s.saved')); } catch (e) { toast(humanErr(e, t, errorText), 'error'); }
                      }}>{t('admin.launch.s.enable')}</button>}
                </div>}
              </li>
            ))}
          </ul>
        )}
      </Async>
      {imp?.kind === "osm" ? <PlaceImportDialog src={imp} onClose={() => { setImp(null); q.reload(); }} /> : imp && <ImportDialog src={imp} onClose={() => { setImp(null); q.reload(); }} />}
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

type ImpRow = { warnings?: string[]; sourceRecordId: string; title: string; startsAt: string; action: string; reasons: string[]; matchTitle?: string };
type Batch = { rejection?: string; id: string; status: string; summary: Record<string, number>; created_at: string; rows?: ImpRow[] };
const ACTION_TONE: Record<string, string> = { create: 'badge-ok', update: 'badge-ok', duplicate: 'badge-warn', invalid: 'badge-danger', expired: '', unchanged: '' };

/** Source import (§2.1): paste or fetch ICS/CSV → preview with dedup → human commit → rollback. */
type ImpKind = 'ilga' | 'ticketmaster' | 'jsonld' | 'ics' | 'csv' | 'agendalx' | 'eventbrite' | 'google_calendar';
const PROVIDER_KINDS: ImpKind[] = ['eventbrite', 'google_calendar'];
const FETCH_KINDS: ImpKind[] = ['jsonld', 'ticketmaster', 'ilga'];
function PlaceImportDialog({ src, onClose }: { src: Source; onClose: () => void }) {
  const { t, toast, errorText } = useApp();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ digest: string; rows: { name: string; url: string }[] }>();
  const path = `/admin/sources/${src.id}/places`;
  async function run() {
    setBusy(true);
    try {
      if (!preview) setPreview(await post<NonNullable<typeof preview>>(path, {}));
      else {
        const result = await post<{ created: number }>(path, { digest: preview.digest });
        toast(t('admin.launch.imp.placesCreated', { n: result.created }));
        onClose();
      }
    } catch (e) { setPreview(undefined); toast(humanErr(e, t, errorText), 'error'); }
    finally { setBusy(false); }
  }
  return <Dialog open onClose={onClose} title={src.name} footer={<>
    <button className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
    <button className="btn btn-primary" disabled={busy || !src.terms_reviewed_at || preview?.rows.length === 0}
      onClick={run}>{t(preview ? 'admin.launch.imp.placeDrafts' : 'admin.launch.imp.preview')}</button>
  </>}>
    <a className="link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL 1.0</a>
    {!src.terms_reviewed_at && <p>{t('admin.launch.imp.termsFirst')}</p>}
    {preview && (preview.rows.length ? <ul>{preview.rows.map(row => <li key={row.url}>
      <a className="link break-words" target="_blank" rel="noopener noreferrer" href={row.url}>{row.name}</a></li>)}</ul>
      : <p>{t('admin.launch.imp.nothing')}</p>)}
  </Dialog>;
}

function ImportDialog({ src, onClose }: { src: Source; onClose: () => void }) {
  const { t, locale, toast, errorText } = useApp();
  const hist = useQuery<{ batches: Batch[] }>(`/admin/sources/${src.id}/imports`);
  const [kind, setKind] = useState<ImpKind>(src.rights_until ? (src.kind === 'partner_feed' ? 'jsonld' : 'ics') : src.kind === 'csv' ? 'csv' : isIlga(src.canonical_url) ? 'ilga' : /agendalx\.pt/.test(src.canonical_url ?? '') ? 'agendalx' : /eventbrite\./.test(src.canonical_url ?? '') ? 'eventbrite' : /calendar\.google\.com|@group\.calendar\.google\.com$/.test(src.canonical_url ?? '') ? 'google_calendar' : 'ics');
  const [text, setText] = useState('');
  const [fetchUrl, setFetchUrl] = useState(!!src.rights_until || /agendalx\.pt/.test(src.canonical_url ?? ''));
  const [category, setCategory] = useState('community');
  const [preview, setPreview] = useState<{ batch: Batch; termsReviewed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState('');
  const [rejection, setRejection] = useState('');
  const [undo, setUndo] = useState<Batch | null>(null);
  const err = (e: unknown) => toast(humanErr(e, t, errorText), 'error');
  const run = async () => {
    setApproval('');
    setRejection('');
    setBusy(true);
    try {
      const r = await post<{ batch: Batch | null; termsReviewed?: boolean; noChanges?: boolean }>(`/admin/sources/${src.id}/imports`, { inputKind: kind, ...(FETCH_KINDS.includes(kind) ? { fetch: true } : PROVIDER_KINDS.includes(kind) ? { text: '' } : fetchUrl ? { fetch: true } : { text }), defaultCategory: category });
      if (r.noChanges || !r.batch) toast(t('admin.launch.imp.noChanges')); else setPreview({ batch: r.batch, termsReviewed: !!r.termsReviewed });
    }
    catch (e) { err(e); } finally { setBusy(false); }
  };
  const s = preview?.batch.summary ?? {};
  const n = (s.create ?? 0) + (s.update ?? 0) + (s.duplicate ?? 0);
  const reason = (r: ImpRow) => r.reasons.map((x) => t(`admin.launch.imp.r.${x}`)).join(', ') + (r.matchTitle ? ` “${r.matchTitle}”` : '');
  return (
    <Dialog open onClose={onClose} wide title={t('admin.launch.imp.title', { name: src.name })}
      footer={preview ? <>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setPreview(null)}>{t('admin.launch.imp.back')}</button>
        <button type="button" className="btn btn-primary" disabled={busy || approval.trim().length < 8 || !!rejection || n === 0 || !preview.termsReviewed} onClick={async () => {
          setBusy(true);
          try { await post(`/admin/imports/${preview.batch.id}/commit`, { reason: approval.trim() }); toast(t('admin.launch.imp.committed', { c: s.create ?? 0, u: s.update ?? 0 })); setPreview(null); setText(''); hist.reload(); }
          catch (e) { err(e); } finally { setBusy(false); }
        }}>{t('admin.launch.imp.commit', { n })}</button>
      </> : <>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" disabled={busy || (!FETCH_KINDS.includes(kind) && !PROVIDER_KINDS.includes(kind) && !fetchUrl && text.trim().length < 10)} onClick={run}>{t('admin.launch.imp.preview')}</button>
      </>}>
      {!preview ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('admin.launch.imp.format')}>{(p) => (
            <select disabled={!!src.rights_until} {...p} className="input" value={kind} onChange={(e) => setKind(e.target.value as ImpKind)}>{isIlga(src.canonical_url) && <option value="ilga">ILGA Portugal</option>}<option value="ticketmaster">Ticketmaster · LGBTQ / Pride (PT / ES)</option><option value="jsonld">Schema.org Event (JSON-LD)</option><option value="ics">ICS</option><option value="csv">CSV</option><option value="agendalx">{t('admin.launch.imp.agendalx')}</option><option value="eventbrite">{t('admin.launch.imp.eventbrite')}</option><option value="google_calendar">{t('admin.launch.imp.googleCalendar')}</option></select>)}</Field>
          <Field label={t('admin.launch.imp.category')}>{(p) => (
            <select {...p} className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}</select>)}</Field>
          {FETCH_KINDS.includes(kind) ? <p className="hint break-all">{t('admin.launch.imp.fetch')} ({src.canonical_url})</p> : kind === 'google_calendar' ? <p className="hint sm:col-span-2">{t('admin.launch.imp.googleCalendarHint')}</p> : kind === 'eventbrite' ? <p className="hint sm:col-span-2">{t('admin.launch.imp.eventbriteHint')}</p> : <>
          <label className="check sm:col-span-2"><input disabled={!!src.rights_until} type="checkbox" checked={fetchUrl} onChange={(e) => setFetchUrl(e.target.checked)} /> <span className="min-w-0 break-all">{t('admin.launch.imp.fetch')} ({src.canonical_url})</span></label>
          {!fetchUrl && <div className="sm:col-span-2"><Field label={t('admin.launch.imp.paste')} hint={t('admin.launch.imp.pasteHint')}>{(p) => (
            <textarea {...p} className="input font-mono text-[13px]" rows={8} maxLength={900000} value={text} onChange={(e) => setText(e.target.value)} />)}</Field></div>}
          </>}
        </div>
      ) : (
        <div>
          <div className="flex flex-wrap gap-2 mb-3" aria-live="polite">
            {Object.entries(ACTION_TONE).map(([k, tone]) => (s[k] ?? 0) > 0 && <span key={k} className={`badge ${tone}`}>{t(`admin.launch.imp.a.${k}`)}: {s[k]}</span>)}
          </div>
          <p className={`text-[13px] mb-3 ${preview.termsReviewed ? 'text-sub' : 'text-[color:var(--danger)]'}`}>
            {!preview.termsReviewed ? t('admin.launch.imp.termsFirst') : n === 0 ? t('admin.launch.imp.nothing') : t('admin.launch.imp.commitHint')}</p>
          {(s.duplicate ?? 0) > 0 && <p className="hint mb-3">{t('admin.launch.imp.mergeHint')}</p>}
          {preview.termsReviewed && n > 0 && <label className="block mb-3">
            {t('admin.launch.imp.approveReason')}
            <textarea className="input" minLength={8} maxLength={500} disabled={busy || !!rejection}
              value={approval} onChange={e => setApproval(e.target.value)} />
          </label>}
          <div className="flex flex-wrap gap-2 mb-3">
            <select className="input min-w-0 flex-1" aria-label={t('admin.launch.imp.rejectReason')} value={rejection} disabled={busy} onChange={e => setRejection(e.target.value)}>
              <option value="">{t('admin.launch.imp.rejectReason')}</option>
              {['age', 'safety', 'priceTime', 'rights', 'duplicate'].map(k => <option key={k} value={k}>{t(`admin.launch.imp.rejectFor.${k}`)}</option>)}
            </select>
            <button type="button" className="btn btn-outline" disabled={!rejection || busy} onClick={async () => {
              setBusy(true);
              try {
                await post(`/admin/imports/${preview.batch.id}/reject`, { reason: rejection });
                setPreview(null); setText(''); hist.reload();
              } catch (e) { err(e); } finally { setBusy(false); }
            }}>{t('admin.launch.imp.rejectBatch')}</button>
          </div>
          <ul className="card divide-y divide-[color:var(--line)] max-h-[50vh] overflow-y-auto" tabIndex={0} aria-label={t('admin.launch.imp.rowsLabel')}>
            {(preview.batch.rows ?? []).map((r, i) => (
              <li key={`${r.sourceRecordId}-${i}`} className="p-3 flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
                <span className={`badge shrink-0 self-start ${ACTION_TONE[r.action] ?? ''}`}>{t(`admin.launch.imp.a.${r.action}`)}</span>
                <div className="min-w-0">
                  {['safety', 'age', 'price', 'time'].map(key => r.warnings?.includes('ai_' + key) &&
                    <p key={key} className="font-bold">{t('admin.launch.imp.aiReview.' + key)}</p>)}
                  {r.warnings?.includes('age_review') && <p className="font-bold">{t('admin.launch.imp.ageReview')}</p>}
                  {r.warnings?.some(w => w.startsWith('price_')) && <p className="font-bold">{t('admin.launch.imp.priceReview')}</p>}
                  <p className="font-semibold break-words">{r.title || '—'}</p>
                  <p className="text-sub text-[13px]">{r.startsAt ? fmtDateTime(r.startsAt, locale) : '—'}{r.reasons.length > 0 && <> · <span className="break-words">{reason(r)}</span></>}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <h3 className="font-bold mt-5 mb-2">{t('admin.launch.imp.history')}</h3>
      <Async q={hist}>{(d) => d.batches.filter((b) => b.status !== 'preview').length === 0 ? <p className="text-sub text-[13px]">{t('admin.launch.imp.noHistory')}</p> : (
        <ul className="divide-y divide-[color:var(--line)]">
          {d.batches.filter((b) => b.status !== 'preview').map((b) => (
            <li key={b.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span><span className={`badge ${b.status === 'committed' ? 'badge-ok' : ''}`}>{b.rejection ? t('admin.launch.imp.rejected') + ' · ' + t(`admin.launch.imp.rejectFor.${b.rejection}`) : t(`admin.launch.imp.st.${b.status}`)}</span>{' '}
                {fmtRelative(b.created_at, locale)} · {t('admin.launch.imp.a.create')} {b.summary.create ?? 0} · {t('admin.launch.imp.a.update')} {b.summary.update ?? 0}</span>
              {b.status === 'committed' && <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUndo(b)}>{t('admin.launch.imp.rollback')}</button>}
            </li>
          ))}
        </ul>)}
      </Async>
      <NoteDialog open={!!undo} danger title={t('admin.launch.imp.rollbackTitle')} body={t('admin.launch.imp.rollbackBody')} label={t('admin.launch.s.reason')}
        confirm={t('admin.launch.imp.rollback')} onClose={() => setUndo(null)}
        onConfirm={async (note: string) => {
          try { await post(`/admin/imports/${undo!.id}/rollback`, { reason: note }); setUndo(null); toast(t('admin.launch.imp.rolledBack')); hist.reload(); } catch (e) { err(e); }
        }} />
    </Dialog>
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {slug === 'lisboa' && <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <span className="text-sub text-[13px]">{t('admin.launch.s.fill')}</span>
          {LISBOA_SOURCES.map((s) => <button key={s.name} type="button" className="btn btn-sm btn-outline" onClick={() => setF(s)}>{s.name}</button>)}
        </div>}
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
