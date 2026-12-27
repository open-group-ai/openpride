import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { AttendEditor } from '../../components/AttendEditor';
import { Mic, MicOff, Minus, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ACCESSIBILITY_NEEDS, EVENT_CATEGORIES, eventInputSchema } from '@openpride/shared';
import { ApiError, del, get, patch, post, put } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { TIMEZONES, browserTz, fmtDateTime, isoToLocalInput, localInputToIso, rangeWord } from '../../lib/format';
import { CopyButton, Dialog, ErrorState, Field, Loading, PageHeader, RequireAuth, Section } from '../../components/ui';
import { StatusBadge } from './shared';
import { PublicationReview } from './PublicationReview';
import { PracticalEditor } from './PracticalEditor';

const ACCESSIBILITY = ACCESSIBILITY_NEEDS;
const PLATFORMS = ['instagram', 'bluesky', 'linkedin', 'facebook', 'threads', 'tiktok'] as const;
const DRAFT_STATUSES = ['draft', 'pending_approval', 'approved', 'exported'] as const;

type Form = {
  title: string; summary: string; description: string; category: string; start: string; end: string; timezone: string; venueName: string;
  outdoor: boolean; onlineOnly: boolean; city: string; country: string; addressPrivate: string; visibility: string; accessibility: string[]; ageSuitability: string; isFree: boolean;
  costMin: string; costMax: string; currency: string; alcoholFree: boolean; familyFriendly: boolean; languages: string; capacity: string;
  ticketUrl: string; sourceUrl: string; orgId: string; imageUrl: string; imageAlt: string;
};
type FKey = keyof Form;

const emptyForm = (): Form => ({
  title: '', summary: '', description: '', category: 'community', start: '', end: '', timezone: browserTz(), venueName: '', outdoor: false, onlineOnly: false, city: '', country: 'PT',
  addressPrivate: '', visibility: 'public', accessibility: [], ageSuitability: 'all', isFree: true, costMin: '', costMax: '', currency: 'EUR',
  alcoholFree: false, familyFriendly: false, languages: '', capacity: '', ticketUrl: '', sourceUrl: '', orgId: '', imageUrl: '', imageAlt: '',
});

/** API field name (camelCase input schema) → form key. */
const API_TO_FORM: Record<string, FKey> = {
  title: 'title', summary: 'summary', description: 'description', category: 'category', startsAt: 'start', endsAt: 'end', timezone: 'timezone',
  venueName: 'venueName', city: 'city', country: 'country', addressPrivate: 'addressPrivate', visibility: 'visibility', accessibility: 'accessibility',
  ageSuitability: 'ageSuitability', isFree: 'isFree', costMin: 'costMin', costMax: 'costMax', currency: 'currency', alcoholFree: 'alcoholFree',
  familyFriendly: 'familyFriendly', languages: 'languages', capacity: 'capacity', ticketUrl: 'ticketUrl', sourceUrl: 'sourceUrl', orgId: 'orgId',
  imageUrl: 'imageUrl', imageAlt: 'imageAlt',
};
/** AI draft (snake_case) → form key. */
const DRAFT_TO_FORM: Record<string, FKey> = {
  title: 'title', summary: 'summary', category: 'category', starts_at: 'start', ends_at: 'end', timezone: 'timezone', venue_name: 'venueName', city: 'city',
  country: 'country', is_free: 'isFree', cost_min: 'costMin', currency: 'currency', ticket_url: 'ticketUrl', accessibility: 'accessibility', age_suitability: 'ageSuitability', source_url: 'sourceUrl',
};
const ERR_FIELDS = ['title', 'summary', 'description', 'category', 'start', 'end', 'timezone', 'city', 'country', 'costMin', 'costMax', 'currency', 'capacity', 'ticketUrl', 'sourceUrl', 'imageUrl', 'imageAlt', 'languages', 'venueName', 'addressPrivate'];

const nul = (s: string) => (s.trim() ? s.trim() : null);
const num = (s: string) => (s.trim() === '' ? null : Number(s));


function formFromEvent(e: any): Form {
  const tz = e.timezone || browserTz();
  return {
    title: e.title ?? '', summary: e.summary ?? '', description: e.description ?? '', category: e.category ?? 'community',
    start: isoToLocalInput(e.starts_at, tz), end: isoToLocalInput(e.ends_at, tz), timezone: tz, venueName: e.venue_name ?? '', outdoor: e.outdoor === true, onlineOnly: !!e.id && !e.city, city: e.city ?? '',
    country: e.country ?? '', addressPrivate: e.address_private ?? '', visibility: e.visibility ?? 'public', accessibility: e.accessibility ?? [],
    ageSuitability: e.age_suitability ?? 'all', isFree: !!e.is_free, costMin: e.cost_min != null ? String(e.cost_min) : '', costMax: e.cost_max != null ? String(e.cost_max) : '',
    currency: e.currency ?? 'EUR', alcoholFree: !!e.alcohol_free, familyFriendly: !!e.family_friendly, languages: (e.languages ?? []).join(', '),
    capacity: e.capacity != null ? String(e.capacity) : '', ticketUrl: e.ticket_url ?? '', sourceUrl: e.source_url ?? '', orgId: e.org_id ?? '',
    imageUrl: e.image_url ?? '', imageAlt: e.image_alt ?? '',
  };
}

function toBody(f: Form) {
  return {
    title: f.title.trim(), summary: f.summary.trim(), description: f.description.trim(), category: f.category,
    startsAt: localInputToIso(f.start, f.timezone) ?? '', endsAt: f.end ? localInputToIso(f.end, f.timezone) : null, timezone: f.timezone,
    // Online only: no place at all — no venue, city, country or private address (never a placeholder).
    outdoor: !f.onlineOnly && f.outdoor,
    ...(f.onlineOnly ? { venueName: null, city: null, country: null, addressPrivate: null, lat: null, lng: null }
      : { venueName: nul(f.venueName), city: f.city.trim(), country: f.country.trim().toUpperCase(), addressPrivate: nul(f.addressPrivate) }),
    visibility: f.visibility, accessibility: f.accessibility, ageSuitability: f.ageSuitability, isFree: f.isFree,
    costMin: f.isFree ? null : num(f.costMin), costMax: f.isFree ? null : num(f.costMax), currency: (f.currency.trim() || 'EUR').toUpperCase(),
    alcoholFree: f.alcoholFree, familyFriendly: f.familyFriendly, languages: f.languages.split(',').map((s) => s.trim()).filter(Boolean),
    capacity: f.capacity.trim() ? Math.round(Number(f.capacity)) : null, ticketUrl: nul(f.ticketUrl), sourceUrl: nul(f.sourceUrl), orgId: f.orgId || null,
    imageUrl: nul(f.imageUrl), imageAlt: nul(f.imageAlt),
  };
}

/* ------------------------------ Extract panel ------------------------------ */
type ExtractResult = { draft: Record<string, any>; uncertain: string[]; evidence?: Record<string, string>; file?: { kind: 'image' | 'pdf'; metadataRemoved?: boolean; pages?: number } | null };
const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_PDF = 1_400_000; // stays under the API/edge body limit once base64-encoded
const EVIDENCE_LABEL: Record<string, string> = {
  title: 'organize.event.title', summary: 'organize.event.summary', category: 'organize.event.category', starts_at: 'organize.event.start', ends_at: 'organize.event.end',
  venue_name: 'organize.event.venue', city: 'common.city', country: 'common.country', cost_min: 'organize.event.costMin', currency: 'organize.event.currency',
  ticket_url: 'organize.event.ticketUrl', timezone: 'organize.event.timezone', is_free: 'organize.event.isFree', accessibility: 'organize.event.accessibility', age_suitability: 'organize.event.age',
};

const b64 = (buf: ArrayBuffer) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };

/** Re-encode images in the browser (max 1600 px, JPEG q0.8): smaller uploads and no camera metadata leaves the device. */
async function prepareUpload(file: File): Promise<{ mime: string; data_base64: string; name: string }> {
  if (!FILE_TYPES.includes(file.type)) throw new Error('unsupported_type');
  if (file.type === 'application/pdf') {
    if (file.size > MAX_PDF) throw new Error('file_too_large');
    return { mime: file.type, name: file.name, data_base64: b64(await file.arrayBuffer()) };
  }
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('corrupt_image'); });
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d'); if (!ctx) throw new Error('corrupt_image');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  for (const q of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 1_000_000) return { mime: 'image/jpeg', name: file.name, data_base64: b64(await blob.arrayBuffer()) };
  }
  throw new Error('image_too_large');
}

/** Browser speech recognition (only where supported; the browser vendor may process audio — said in the hint). */
function useDictation(lang: string, onText: (s: string) => void) {
  const Ctor = typeof window !== 'undefined' ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition) : undefined;
  const ref = useRef<any>(null);
  const [on, setOn] = useState(false);
  useEffect(() => () => ref.current?.abort?.(), []);
  const start = () => {
    if (!Ctor || on) return;
    const r = new Ctor(); r.lang = lang; r.continuous = true; r.interimResults = false;
    r.onresult = (e: any) => { let s = ''; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) s += e.results[i][0].transcript; if (s.trim()) onText(s.trim()); };
    r.onend = () => setOn(false); r.onerror = () => setOn(false);
    ref.current = r; r.start(); setOn(true);
  };
  const stop = () => { ref.current?.stop?.(); setOn(false); };
  return { supported: !!Ctor, on, start, stop };
}

function ExtractPanel({ onDraft }: { onDraft: (r: ExtractResult) => void }) {
  const { t, errorText, locale } = useApp();
  const [mode, setMode] = useState<'text' | 'url' | 'file'>('text');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dict = useDictation(locale, (s) => setText((x) => (x ? `${x} ${s}` : s).slice(0, 12000)));
  const code = (m: string) => t(`errors.${m}`);
  const modes = [['text', 'organize.extract.fromText'], ['file', 'organize.extract.fromFile'], ['url', 'organize.extract.fromLink']] as const;
  return (
    <section className="card p-5 mb-6 bg-accent-soft border-accent-line" aria-labelledby="extract-h">
      <h2 id="extract-h" className="font-bold text-[18px] flex items-center gap-2"><Sparkles size={18} aria-hidden />{t('organize.extract.title')}</h2>
      <p className="text-sub text-[14px] mt-1">{t('organize.extract.intro')}</p>
      <div className="flex flex-wrap gap-2 mt-3" role="radiogroup" aria-label={t('organize.extract.title')}>
        {modes.map(([m, k]) => <button key={m} type="button" role="radio" aria-checked={mode === m} className={`chip ${mode === m ? 'is-active' : ''}`} onClick={() => { setMode(m); setErr(null); }}>{t(k)}</button>)}
      </div>
      <form className="mt-3 grid gap-3" onSubmit={async (e) => {
        e.preventDefault(); setErr(null); setDone(null);
        if (dict.on) dict.stop();
        if (!(mode === 'text' ? text.trim() : mode === 'url' ? url.trim() : file)) return;
        setBusy(true);
        try {
          const body = mode === 'text' ? { text: text.trim() } : mode === 'url' ? { url: url.trim() } : { file: await prepareUpload(file!) };
          const r = await post<ExtractResult>('/organize/extract', body);
          onDraft(r);
          if (r.file) setDone(r.file.kind === 'pdf' ? t('organize.extract.pdfRead', { n: r.file.pages ?? 1 }) : t('organize.extract.imageRead'));
        } catch (ex) { setErr(ex instanceof ApiError ? errorText(ex) : ex instanceof Error && /^[a-z_]+$/.test(ex.message) ? code(ex.message) : errorText(ex)); }
        finally { setBusy(false); }
      }}>
        {mode === 'text' ? (
          <>
            <Field label={t('organize.extract.textLabel')}>
              {(p) => <textarea {...p} className="input" rows={5} maxLength={12000} value={text} onChange={(e) => setText(e.target.value)} />}
            </Field>
            {dict.supported && (
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={`btn ${dict.on ? 'btn-primary' : 'btn-outline'}`} aria-pressed={dict.on} onClick={() => (dict.on ? dict.stop() : dict.start())}>
                  {dict.on ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />}{dict.on ? t('organize.extract.dictateStop') : t('organize.extract.dictate')}
                </button>
                <span className="text-[13px] text-sub" aria-live="polite">{dict.on ? <span className="font-semibold text-danger">● {t('organize.extract.listening')}</span> : t('organize.extract.dictateHint')}</span>
              </div>
            )}
          </>
        ) : mode === 'url' ? (
          <Field label={t('organize.extract.urlLabel')} hint={t('organize.extract.urlHint')}>
            {(p) => <input {...p} type="url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} />}
          </Field>
        ) : (
          <Field label={t('organize.extract.fileLabel')} hint={t('organize.extract.fileHint')}>
            {(p) => <span className="input file-field">
              <span className="file-field-pick" aria-hidden>{t('organize.extract.fileChoose')}</span>
              {file && <span className="file-field-name" aria-hidden>{file.name}</span>}
              <input {...p} type="file" accept={FILE_TYPES.join(',')} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErr(null); }} />
            </span>}
          </Field>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        {done && !err && <p className="text-[14px]" role="status">{done}</p>}
        <div><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('organize.extract.working') : t('organize.extract.run')}</button></div>
      </form>
    </section>
  );
}

function EvidenceList({ evidence }: { evidence: Record<string, string> }) {
  const { t } = useApp();
  const items = Object.entries(evidence).filter(([k]) => EVIDENCE_LABEL[k]);
  if (!items.length) return null;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer font-semibold text-[14px]">{t('organize.extract.evidenceTitle')}</summary>
      <p className="hint mt-1">{t('organize.extract.evidenceHint')}</p>
      <dl className="mt-2 grid gap-1 text-[14px]">
        {items.map(([k, v]) => <div key={k} className="min-w-0"><dt className="inline font-semibold">{t(EVIDENCE_LABEL[k])}: </dt><dd className="inline break-words">“{v}”</dd></div>)}
      </dl>
    </details>
  );
}

/* ------------------------------ Event form ------------------------------ */
function EventForm({ initial, eventId, onSaved }: { initial: Form; eventId?: string; onSaved?: () => void }) {
  const { t, errorText, toast } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState<Form>(initial);
  const [errors, setErrors] = useState<Partial<Record<FKey, string>>>({});
  const [uncertain, setUncertain] = useState<Set<FKey>>(new Set());
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const orgs = useQuery<{ orgs: { id: string; name: string; role: string }[] }>('/me/orgs');
  const editableOrgs = (orgs.data?.orgs ?? []).filter((o) => ['owner', 'admin', 'editor'].includes(o.role));

  const set = <K extends FKey>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    if (uncertain.has(k)) setUncertain((u) => { const n = new Set(u); n.delete(k); return n; });
  };
  const errMsg = (k: string) => t(`organize.event.errors.${ERR_FIELDS.includes(k) ? k : 'generic'}`);
  const uc = (k: FKey) => (uncertain.has(k) ? ' input-uncertain' : '');

  // A Concierge organize_event run can hand its draft over via router state. It only prefills the form; nothing is saved or published.
  const location = useLocation();
  const handoff = useRef(false);
  useEffect(() => {
    if (eventId || handoff.current) return;
    const st = location.state as { workflowDraft?: unknown; uncertain?: unknown; from?: unknown } | null;
    const raw = st?.workflowDraft;
    if (!raw || typeof raw !== 'object') return;
    handoff.current = true;
    const d: Record<string, any> = {};
    for (const k of Object.keys(DRAFT_TO_FORM)) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') d[k] = v;
      else if (k === 'accessibility' && Array.isArray(v)) d[k] = v.filter((x) => typeof x === 'string');
    }
    const unc = Array.isArray(st?.uncertain) ? (st!.uncertain as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    applyDraft(d, unc, t(st?.from === 'capture' ? 'organize.extract.fromCapture' : 'organize.extract.fromWorkflow'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  /** The form as it would look with every extracted value taken (pure; nothing applied yet). */
  function draftToForm(base: Form, d: Record<string, any>): Form {
    const next = { ...base };
    const tz = typeof d.timezone === 'string' && TIMEZONES.includes(d.timezone) ? d.timezone : base.timezone;
    next.timezone = tz;
    for (const [k, key] of Object.entries(DRAFT_TO_FORM)) {
      const v = d[k];
      if (v === null || v === undefined || k === 'timezone') continue;
      if (key === 'start' || key === 'end') next[key] = isoToLocalInput(String(v), tz);
      else if (key === 'isFree') next.isFree = !!v;
      else if (key === 'costMin') next.costMin = String(v);
      else if (key === 'accessibility') next.accessibility = (v as string[]).filter((a) => (ACCESSIBILITY as readonly string[]).includes(a));
      else if (key === 'category') { if ((EVENT_CATEGORIES as readonly string[]).includes(v)) next.category = v; }
      else if (key === 'ageSuitability') { if (['all', '16+', '18+'].includes(v)) next.ageSuitability = v; }
      else if (key === 'country') next.country = String(v).slice(0, 2).toUpperCase();
      else (next as any)[key] = String(v);
    }
    if (d.cost_min != null && Number(d.cost_min) > 0) next.isFree = false;
    return next;
  }

  function applyDraft(d: Record<string, any>, unc: string[], message?: string, only?: Set<FKey>) {
    const all = draftToForm(f, d);
    const next = { ...f };
    for (const k of Object.keys(all) as FKey[]) if (!only || only.has(k)) (next as any)[k] = all[k];
    setF(next);
    const u = new Set<FKey>();
    for (const name of unc) { const key = DRAFT_TO_FORM[name] ?? API_TO_FORM[name]; if (key && (!only || only.has(key))) u.add(key); }
    setUncertain(u);
    toast(message ?? t('organize.extract.applied'), 'info');
    document.getElementById('event-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* §3.4 An extracted source or poster is a proposal: every change is previewed next to the current value, a value the
     organizer already typed is flagged as a conflict and kept unless they choose the extracted one. */
  const [proposal, setProposal] = useState<{ d: Record<string, any>; unc: string[]; rows: ChangeRow[]; pick: Set<FKey> } | null>(null);
  function propose(d: Record<string, any>, unc: string[]) {
    const next = draftToForm(f, d);
    const rows: ChangeRow[] = [];
    for (const k of Object.keys(next) as FKey[]) {
      if (same(next[k], f[k])) continue;
      rows.push({ key: k, from: show(f[k]), to: show(next[k]), conflict: filled(f[k], emptyForm()[k]), uncertain: unc.some((n) => (DRAFT_TO_FORM[n] ?? API_TO_FORM[n]) === k) });
    }
    if (!rows.length) { toast(t('organize.review.nothing'), 'info'); return; }
    setProposal({ d, unc, rows, pick: new Set(rows.filter((r) => !r.conflict).map((r) => r.key)) });
  }

  /* §3.4 Before a new draft is created, likely duplicates (same link, or the same title within 36 hours) are shown; the organizer decides. */
  const [dupes, setDupes] = useState<Dupe[] | null>(null);
  const [dupesOk, setDupesOk] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setFormErr(null);
    const body = toBody(f);
    const p = eventInputSchema.safeParse(body);
    const errs: Partial<Record<FKey, string>> = {};
    if (!f.start) errs.start = errMsg('start');
    if (!p.success) for (const i of p.error.issues) { const k = API_TO_FORM[String(i.path[0])]; if (k && !errs[k]) errs[k] = errMsg(k); }
    if (body.endsAt && body.startsAt && new Date(body.endsAt) <= new Date(body.startsAt)) errs.end = t('errors.ends_before_start');
    setErrors(errs);
    if (Object.keys(errs).length) { setFormErr(t('errors.invalid')); return; }
    setBusy(true);
    try {
      if (eventId) {
        const r = await put<{ ok: boolean; rescheduled: boolean }>(`/organize/events/${eventId}`, body);
        toast(r.rescheduled ? t('organize.event.savedRescheduled') : t('organize.event.saved'));
        onSaved?.();
      } else {
        if (!dupesOk && body.title.length >= 3 && body.startsAt) {
          const dc = await post<{ candidates: Dupe[] }>('/organize/duplicates', { title: body.title, startsAt: body.startsAt, sourceUrl: body.sourceUrl ?? null, ticketUrl: body.ticketUrl ?? null }).catch(() => null);
          if (dc?.candidates.length) { setDupes(dc.candidates); return; }
        }
        const r = await post<{ id: string }>('/organize/events', body);
        toast(t('organize.event.draftCreated'));
        nav(`/organize/events/${r.id}`, { replace: true });
      }
    } catch (ex) {
      if (ex instanceof ApiError && Array.isArray(ex.body.issues)) {
        const e2: Partial<Record<FKey, string>> = {};
        for (const path of ex.body.issues as string[]) { const k = API_TO_FORM[path.split('.')[0]]; if (k) e2[k] = errMsg(k); }
        setErrors(e2);
      }
      if (ex instanceof ApiError && ex.code === 'ends_before_start') setErrors({ end: t('errors.ends_before_start') });
      setFormErr(errorText(ex));
    } finally { setBusy(false); }
  }

  const text = (k: FKey, label: string, opts: { required?: boolean; hint?: string; type?: string; max?: number; area?: boolean; className?: string } = {}) => (
    <Field label={label} required={opts.required} hint={opts.hint} error={errors[k]}>
      {(p) => opts.area
        ? <textarea {...p} className={`input${uc(k)}`} maxLength={opts.max} value={f[k] as string} onChange={(e) => set(k, e.target.value as any)} />
        : <input {...p} type={opts.type ?? 'text'} className={`input${uc(k)} ${opts.className ?? ''}`} maxLength={opts.max} value={f[k] as string} onChange={(e) => set(k, e.target.value as any)} />}
    </Field>
  );

  return (
    <>
      {!eventId && <ExtractPanel onDraft={(r) => { setEvidence(r.evidence ?? {}); propose(r.draft, r.uncertain ?? []); }} />}
      {proposal && (
        <ChangePreview rows={proposal.rows} pick={proposal.pick}
          onToggle={(k) => setProposal((p) => { if (!p) return p; const n = new Set(p.pick); if (n.has(k)) n.delete(k); else n.add(k); return { ...p, pick: n }; })}
          onApply={() => { applyDraft(proposal.d, proposal.unc, undefined, proposal.pick); setProposal(null); }}
          onDiscard={() => { setProposal(null); setEvidence({}); }} />
      )}
      {uncertain.size > 0 && (
        <div className="notice notice-warn mb-4" role="status">
          <p className="font-semibold">{t('organize.extract.reviewTitle')}</p>
          <p>{t('organize.extract.reviewBody', { n: uncertain.size })}</p>
          <EvidenceList evidence={evidence} />
        </div>
      )}
      {uncertain.size === 0 && Object.keys(evidence).length > 0 && <div className="notice mb-4"><EvidenceList evidence={evidence} /></div>}
      <form id="event-form" onSubmit={submit} noValidate className="grid gap-6">
        <fieldset className="card p-5 grid gap-4">
          <legend className="font-bold text-[18px] px-1">{t('organize.event.sectionBasics')}</legend>
          {text('title', t('organize.event.title'), { required: true, max: 140 })}
          {text('summary', t('organize.event.summary'), { max: 280, hint: t('organize.event.summaryHint') })}
          {text('description', t('common.description'), { area: true, max: 8000 })}
          <Field label={t('organize.event.category')} required error={errors.category}>
            {(p) => <select {...p} className={`input${uc('category')}`} value={f.category} onChange={(e) => set('category', e.target.value)}>
              {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
            </select>}
          </Field>
          {editableOrgs.length > 0 && (
            <Field label={t('organize.event.org')} hint={eventId ? t('organize.event.orgLocked') : t('organize.event.orgHint')}>
              {(p) => <select {...p} className="input" value={f.orgId} disabled={!!eventId} onChange={(e) => set('orgId', e.target.value)}>
                <option value="">{t('organize.event.personal')}</option>
                {editableOrgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>}
            </Field>
          )}
        </fieldset>

        <fieldset className="card p-5 grid gap-4">
          <legend className="font-bold text-[18px] px-1">{t('organize.event.sectionWhen')}</legend>
          <Field label={t('organize.event.timezone')} required error={errors.timezone}>
            {(p) => <select {...p} className={`input${uc('timezone')}`} value={f.timezone} onChange={(e) => set('timezone', e.target.value)}>
              {(TIMEZONES.includes(f.timezone) ? TIMEZONES : [f.timezone, ...TIMEZONES]).map((z) => <option key={z} value={z}>{z}</option>)}
            </select>}
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {text('start', t('organize.event.start'), { required: true, type: 'datetime-local', hint: t('organize.event.inTimezone', { tz: f.timezone }) })}
            {text('end', t('organize.event.end'), { type: 'datetime-local' })}
          </div>
        </fieldset>

        <fieldset className="card p-5 grid gap-4">
          <legend className="font-bold text-[18px] px-1">{t('organize.event.sectionWhere')}</legend>
          <label className="check"><input type="checkbox" checked={f.onlineOnly} onChange={(e) => set('onlineOnly', e.target.checked)} aria-describedby="online-only-hint" />{t('attend.onlineOnly')}</label>
          <p id="online-only-hint" className="text-sub text-[14px] -mt-2">{t('attend.onlineOnlyHint')}</p>
          {!f.onlineOnly && <>
            <label className="check"><input type="checkbox" checked={f.outdoor} onChange={(e) => set('outdoor', e.target.checked)} />{t('attend.outdoor')}</label>
          {text('venueName', t('organize.event.venue'), { max: 140 })}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
            {text('city', t('common.city'), { required: true, max: 80 })}
            {text('country', t('common.country'), { required: true, max: 2, hint: t('organize.countryHint'), className: 'uppercase' })}
          </div>
          {text('addressPrivate', t('organize.event.addressPrivate'), { max: 240, hint: t('organize.event.addressPrivateHint') })}
          </>}
        </fieldset>

        <fieldset className="card p-5 grid gap-4">
          <legend className="font-bold text-[18px] px-1">{t('organize.event.sectionAccess')}</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('common.visibility')}>
              {(p) => <select {...p} className="input" value={f.visibility} onChange={(e) => set('visibility', e.target.value)}>
                {['public', 'unlisted', 'private'].map((v) => <option key={v} value={v}>{t(`visibility.${v}`)}</option>)}
              </select>}
            </Field>
            <Field label={t('organize.event.age')}>
              {(p) => <select {...p} className={`input${uc('ageSuitability')}`} value={f.ageSuitability} onChange={(e) => set('ageSuitability', e.target.value)}>
                <option value="all">{t('organize.event.ageAll')}</option><option value="16+">16+</option><option value="18+">18+</option>
              </select>}
            </Field>
          </div>
          <fieldset className={`rounded-[14px] p-3 border border-line${uncertain.has('accessibility') ? ' input-uncertain' : ''}`}>
            <legend className="label px-1">{t('organize.event.accessibility')}</legend>
            <div className="grid sm:grid-cols-2 gap-x-4">
              {ACCESSIBILITY.map((a) => (
                <label key={a} className="check">
                  <input type="checkbox" checked={f.accessibility.includes(a)}
                    onChange={(e) => set('accessibility', e.target.checked ? [...f.accessibility, a] : f.accessibility.filter((x) => x !== a))} />
                  {t(`organize.access.${a}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-x-6">
            <label className="check"><input type="checkbox" checked={f.alcoholFree} onChange={(e) => set('alcoholFree', e.target.checked)} />{t('organize.event.alcoholFree')}</label>
            <label className="check"><input type="checkbox" checked={f.familyFriendly} onChange={(e) => set('familyFriendly', e.target.checked)} />{t('organize.event.familyFriendly')}</label>
          </div>
          {text('languages', t('organize.event.languages'), { hint: t('organize.event.languagesHint') })}
          {text('capacity', t('organize.event.capacity'), { type: 'number', hint: t('organize.event.capacityHint') })}
        </fieldset>

        <fieldset className="card p-5 grid gap-4">
          <legend className="font-bold text-[18px] px-1">{t('organize.event.sectionPrice')}</legend>
          <label className={`check${uc('isFree')}`}><input type="checkbox" checked={f.isFree} onChange={(e) => set('isFree', e.target.checked)} />{t('organize.event.isFree')}</label>
          {!f.isFree && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {text('costMin', t('organize.event.costMin'), { type: 'number' })}
              {text('costMax', t('organize.event.costMax'), { type: 'number' })}
              {text('currency', t('organize.event.currency'), { max: 3, className: 'uppercase' })}
            </div>
          )}
          {text('ticketUrl', t('organize.event.ticketUrl'), { type: 'url', hint: 'https://…' })}
          {text('sourceUrl', t('organize.event.sourceUrl'), { type: 'url', hint: t('organize.event.sourceUrlHint') })}
        </fieldset>

        <fieldset className="card p-5 grid gap-4">
          <legend className="font-bold text-[18px] px-1">{t('organize.event.sectionImage')}</legend>
          {text('imageUrl', t('organize.event.imageUrl'), { type: 'url', hint: 'https://…' })}
          {text('imageAlt', t('organize.event.imageAlt'), { max: 240, hint: t('organize.event.imageAltHint') })}
        </fieldset>

        {formErr && <p className="err" role="alert">{formErr}</p>}
        {dupes && !dupesOk && (
          <DuplicateReview dupes={dupes} onCancel={() => setDupes(null)}
            onContinue={() => { setDupesOk(true); setDupes(null); setTimeout(() => (document.getElementById('event-form') as HTMLFormElement | null)?.requestSubmit(), 0); }} />
        )}
        <div className="flex flex-wrap gap-2 justify-end">
          <Link to="/organize" className="btn btn-ghost">{t('common.cancel')}</Link>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('common.saving') : eventId ? t('organize.event.saveChanges') : t('organize.event.saveDraft')}</button>
        </div>
        {!eventId && <p className="hint text-right">{t('organize.event.draftNote')}</p>}
      </form>
    </>
  );
}


/* ------------------------------ §3.4 review helpers ------------------------------ */
type ChangeRow = { key: FKey; from: string; to: string; conflict: boolean; uncertain: boolean };
type Dupe = { id: string; slug: string; title: string; startsAt: string; city: string | null; status: string; mine: boolean; sameLink: boolean };
const FORM_LABEL: Partial<Record<FKey, string>> = Object.fromEntries(Object.entries(DRAFT_TO_FORM).map(([d, k]) => [k, EVIDENCE_LABEL[d]]).filter(([, l]) => l));
const same = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b);
const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? '✓' : '✗') : String(v ?? ''));
/** A value the organizer already set (different from the blank form). Booleans and the default zone never count as typed. */
const filled = (cur: unknown, blank: unknown) => (typeof cur === 'boolean' ? false : Array.isArray(cur) ? cur.length > 0 && !same(cur, blank) : String(cur ?? '').trim() !== '' && cur !== blank);

function ChangePreview({ rows, pick, onToggle, onApply, onDiscard }: { rows: ChangeRow[]; pick: Set<FKey>; onToggle: (k: FKey) => void; onApply: () => void; onDiscard: () => void }) {
  const { t } = useApp();
  const conflicts = rows.filter((r) => r.conflict).length;
  return (
    <section className="card p-5 mb-6" aria-labelledby="review-h" data-testid="change-preview">
      <h2 id="review-h" className="font-bold text-[18px]">{t('organize.review.title')}</h2>
      <p className="hint mt-1">{t('organize.review.intro')}</p>
      {conflicts > 0 && <p className="notice notice-warn mt-2 text-[14px]" role="status">{t('organize.review.conflicts', { n: conflicts })}</p>}
      <ul className="mt-3 grid gap-2">
        {rows.map((r) => (
          <li key={r.key} className="flex items-start gap-2 text-[14px]" data-conflict={r.conflict || undefined}>
            <input id={`pick-${r.key}`} type="checkbox" className="mt-1" checked={pick.has(r.key)} onChange={() => onToggle(r.key)} />
            <label htmlFor={`pick-${r.key}`} className="min-w-0">
              <span className="font-semibold">{FORM_LABEL[r.key] ? t(FORM_LABEL[r.key]!) : r.key}</span>
              {r.conflict && <span className="badge ml-2">{t('organize.review.conflict')}</span>}
              {r.uncertain && <span className="badge ml-2">{t('organize.review.uncertain')}</span>}
              <span className="block break-words text-sub">{r.from ? <>{t('organize.review.current')}: “{r.from}” → </> : null}{t('organize.review.extracted')}: “{r.to}”</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" className="btn btn-primary" data-testid="review-apply" disabled={pick.size === 0} onClick={onApply}>{t('organize.review.apply', { n: pick.size })}</button>
        <button type="button" className="btn btn-ghost" onClick={onDiscard}>{t('organize.review.discard')}</button>
      </div>
      <p className="hint mt-2">{t('organize.review.nothingSaved')}</p>
    </section>
  );
}

function DuplicateReview({ dupes, onContinue, onCancel }: { dupes: Dupe[]; onContinue: () => void; onCancel: () => void }) {
  const { t, locale } = useApp();
  return (
    <section className="notice notice-warn" role="alert" data-testid="duplicate-review">
      <p className="font-semibold">{t('organize.dupes.title', { n: dupes.length })}</p>
      <p className="text-[14px]">{t('organize.dupes.intro')}</p>
      <ul className="mt-2 grid gap-1 text-[14px]">
        {dupes.map((d) => (
          <li key={d.id}>
            <Link className="link" to={d.mine ? `/organize/events/${d.id}` : `/events/${d.slug}`} target="_blank" rel="noopener">{d.title}</Link>
            {' · '}{fmtDateTime(d.startsAt, locale)}{d.city ? ` · ${d.city}` : ''}
            {d.sameLink && <span className="badge ml-2">{t('organize.dupes.sameLink')}</span>}
            {d.mine && <span className="badge ml-2">{t('organize.dupes.yours')}</span>}
            {d.status !== 'published' && <span className="badge ml-2">{t(`organize.dupes.status_${d.status === 'draft' ? 'draft' : 'cancelled'}`)}</span>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="btn btn-sm btn-primary" data-testid="dupes-continue" onClick={onContinue}>{t('organize.dupes.continue')}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onCancel}>{t('organize.dupes.cancel')}</button>
      </div>
    </section>
  );
}

/* ------------------------------ Manage existing ------------------------------ */
type Manage = {
  event: any;
  roles: { id: string; title: string; description: string; shift_start: string | null; shift_end: string | null; slots: number; filled: number }[];
  attendees: { id: string; display_name: string; status: string; created_at: string }[];
  drafts: { id: string; platform: string; body: string; hashtags: string[] | null; alt_text: string | null; status: string; planned_for: string | null; created_at: string }[];
  analytics: { going: number; waitlist: number; saves: number; volunteerSlots: number; volunteerFilled: number; views30?: number };
  volunteers?: { role_id: string; display_name: string; created_at: string }[];
  series?: { id: string; slug: string; starts_at: string; status: string }[];
};

function Actions({ data, reload }: { data: Manage; reload: () => void }) {
  const { t, toast } = useApp();
  const nav = useNavigate();
  const { pending, run } = useAction();
  const [dlg, setDlg] = useState<null | 'cancel' | 'announce' | 'delete'>(null);
  const [text, setText] = useState('');
  const e = data.event;
  const close = () => { setDlg(null); setText(''); };
  return (
    <div className="flex flex-wrap gap-2">
      {e.status !== 'draft' && <Link to={`/events/${e.slug}`} className="btn btn-outline btn-sm">{t('organize.publicPage')}</Link>}
      {e.status === 'draft' && e.source_kind === 'organizer' && <PublicationReview key={e.id} id={e.id} reload={reload} />}
      {e.status === 'published' && <button type="button" className="btn btn-outline btn-sm" onClick={() => setDlg('announce')}>{t('organize.event.announce')}</button>}
      {e.status === 'published' && <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => setDlg('cancel')}>{t('organize.event.cancelEvent')}</button>}
      {e.status === 'draft' && <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => setDlg('delete')}><Trash2 size={16} aria-hidden />{t('organize.event.deleteDraft')}</button>}

      <Dialog open={dlg === 'cancel'} onClose={close} title={t('organize.event.cancelTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('common.back')}</button>
          <button type="button" className="btn btn-danger" disabled={text.trim().length < 3 || pending === 'cancel'}
            onClick={async () => { const r = await run('cancel', () => post<{ notified: number }>(`/organize/events/${e.id}/cancel`, { reason: text.trim() })); if (r) { toast(t('organize.event.cancelledNotified', { n: r.notified })); close(); reload(); } }}>
            {t('organize.event.confirmCancel')}
          </button>
        </>}>
        <p className="text-sub mb-3">{t('organize.event.cancelBody')}</p>
        <Field label={t('common.reason')} required hint={t('organize.event.reasonHint')}>
          {(p) => <textarea {...p} className="input" maxLength={500} value={text} onChange={(ev) => setText(ev.target.value)} />}
        </Field>
      </Dialog>

      <Dialog open={dlg === 'announce'} onClose={close} title={t('organize.event.announceTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" disabled={text.trim().length < 3 || pending === 'announce'}
            onClick={async () => { const r = await run('announce', () => post<{ notified: number }>(`/organize/events/${e.id}/announce`, { body: text.trim() })); if (r) { toast(t('organize.event.announcedNotified', { n: r.notified })); close(); } }}>
            {t('organize.event.sendAnnouncement')}
          </button>
        </>}>
        <p className="text-sub mb-3">{t('organize.event.announceBody')}</p>
        <Field label={t('organize.event.message')} required>
          {(p) => <textarea {...p} className="input" maxLength={1000} value={text} onChange={(ev) => setText(ev.target.value)} />}
        </Field>
      </Dialog>

      <Dialog open={dlg === 'delete'} onClose={close} title={t('organize.event.deleteTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-danger" disabled={pending === 'delete'}
            onClick={async () => { if (await run('delete', () => del(`/organize/events/${e.id}`), t('organize.event.deleted'))) nav('/organize'); }}>
            {t('common.delete')}
          </button>
        </>}>
        <p>{t('organize.event.deleteBody')}</p>
      </Dialog>
    </div>
  );
}

function Roles({ data, reload }: { data: Manage; reload: () => void }) {
  const { t, locale, toast } = useApp();
  const { pending, run } = useAction();
  const tz = data.event.timezone || browserTz();
  const [r, setR] = useState({ title: '', description: '', start: '', end: '', slots: '1' });
  const [msg, setMsg] = useState({ body: '', roleId: '' });
  const cap = (data.event as { volunteer_shift_cap?: number | null }).volunteer_shift_cap ?? null;
  const setSlots = async (id: string, slots: number) => { if (await run(id, () => patch(`/organize/roles/${id}`, { slots }))) reload(); };
  const filledTotal = data.roles.reduce((n, x) => n + x.filled, 0);
  return (
    <Section title={t('organize.roles.title')}>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <Field label={t('organize.roles.cap')} hint={t('organize.roles.capHint')}>{(p) => (
          <select {...p} className="input w-auto" value={cap ?? ''} disabled={pending === 'cap'}
            onChange={async (e) => { const v = e.target.value ? Number(e.target.value) : null; if (await run('cap', () => put(`/organize/events/${data.event.id}/volunteer-settings`, { shiftCap: v }), t('organize.roles.capSaved'))) reload(); }}>
            <option value="">{t('organize.roles.capNone')}</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{t('organize.roles.capN', { n })}</option>)}
          </select>)}</Field>
      </div>
      {data.roles.length === 0 ? <p className="text-sub mb-4">{t('organize.roles.none')}</p> : (
        <ul className="grid gap-2 mb-4" role="list">
          {data.roles.map((x) => (
            <li key={x.id} className="card p-4 flex flex-wrap items-start gap-3">
              <div className="basis-full sm:basis-0 flex-1 min-w-0">
                <p className="font-semibold">{x.title}</p>
                {x.description && <p className="text-sub text-[14px]">{x.description}</p>}
                <p className="text-sub text-[13px]">{x.shift_start ? fmtDateTime(x.shift_start, locale, tz) : ''}{x.shift_end ? ` ${rangeWord(locale)} ${fmtDateTime(x.shift_end, locale, tz)}` : ''}</p>
                {(() => { const names = (data.volunteers ?? []).filter((v) => v.role_id === x.id).map((v) => v.display_name); return names.length ? <p className="text-[13px] mt-1"><span className="font-semibold">{t('organize.roles.roster')}:</span> {names.join(', ')}</p> : null; })()}
              </div>
              <div className="flex items-center gap-1 ml-auto sm:ml-0" role="group" aria-label={t('organize.roles.slots')}>
                <button type="button" className="btn btn-sm btn-ghost" aria-label={t('organize.roles.fewer', { title: x.title })} disabled={!!pending || x.slots <= Math.max(1, x.filled)} onClick={() => setSlots(x.id, x.slots - 1)}><Minus size={14} aria-hidden /></button>
                <span className="badge whitespace-nowrap">{t('organize.roles.filled', { filled: x.filled, slots: x.slots })}</span>
                <button type="button" className="btn btn-sm btn-ghost" aria-label={t('organize.roles.more', { title: x.title })} disabled={!!pending || x.slots >= 500} onClick={() => setSlots(x.id, x.slots + 1)}><Plus size={14} aria-hidden /></button>
              </div>
              <button type="button" className="btn btn-sm btn-ghost" aria-label={t('organize.roles.delete', { title: x.title })} disabled={pending === x.id}
                onClick={async () => { if (await run(x.id, () => del(`/organize/roles/${x.id}`))) reload(); }}><Trash2 size={16} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      <form className="card p-4 grid gap-3" onSubmit={async (e) => {
        e.preventDefault();
        const body = { title: r.title.trim(), description: r.description.trim(), shiftStart: r.start ? localInputToIso(r.start, tz) : null, shiftEnd: r.end ? localInputToIso(r.end, tz) : null, slots: Number(r.slots) || 1 };
        if (await run('role', () => post(`/organize/events/${data.event.id}/roles`, body), t('organize.roles.added'))) { setR({ title: '', description: '', start: '', end: '', slots: '1' }); reload(); }
      }}>
        <h3 className="font-semibold">{t('organize.roles.add')}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
          <Field label={t('organize.roles.roleTitle')} required>{(p) => <input {...p} className="input" minLength={2} maxLength={100} required value={r.title} onChange={(e) => setR({ ...r, title: e.target.value })} />}</Field>
          <Field label={t('organize.roles.slots')} required>{(p) => <input {...p} type="number" min={1} max={500} className="input" required value={r.slots} onChange={(e) => setR({ ...r, slots: e.target.value })} />}</Field>
        </div>
        <Field label={t('common.description')}>{(p) => <input {...p} className="input" maxLength={1000} value={r.description} onChange={(e) => setR({ ...r, description: e.target.value })} />}</Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('organize.roles.shiftStart')} hint={tz}>{(p) => <input {...p} type="datetime-local" className="input" value={r.start} onChange={(e) => setR({ ...r, start: e.target.value })} />}</Field>
          <Field label={t('organize.roles.shiftEnd')}>{(p) => <input {...p} type="datetime-local" className="input" value={r.end} onChange={(e) => setR({ ...r, end: e.target.value })} />}</Field>
        </div>
        <div><button type="submit" className="btn btn-outline" disabled={pending === 'role'}>{t('common.add')}</button></div>
      </form>
      {filledTotal > 0 && (
        <form className="card p-4 grid gap-3 mt-4" onSubmit={async (e) => {
          e.preventDefault();
          const res = await run('msg', () => post<{ recipients: number }>(`/organize/events/${data.event.id}/volunteers/message`, { body: msg.body.trim(), roleId: msg.roleId || null }));
          if (res) { toast(t('organize.roles.messageSent', { n: res.recipients })); setMsg({ body: '', roleId: '' }); }
        }}>
          <h3 className="font-semibold">{t('organize.roles.message')}</h3>
          <p className="hint">{t('organize.roles.messageHint')}</p>
          <Field label={t('organize.roles.messageTo')}>{(p) => (
            <select {...p} className="input" value={msg.roleId} onChange={(e) => setMsg({ ...msg, roleId: e.target.value })}>
              <option value="">{t('organize.roles.allVolunteers')}</option>
              {data.roles.filter((x) => x.filled > 0).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>)}</Field>
          <Field label={t('organize.roles.messageBody')} required>{(p) => <textarea {...p} className="input min-h-[88px]" minLength={3} maxLength={1000} required value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value })} />}</Field>
          <div><button type="submit" className="btn btn-outline" disabled={pending === 'msg' || msg.body.trim().length < 3}>{t('organize.roles.send')}</button></div>
        </form>
      )}
    </Section>
  );
}

function Attendees({ data }: { data: Manage }) {
  const { t, locale } = useApp();
  return (
    <Section title={t('organize.attendees.title')}>
      <p className="hint mb-3">{t('organize.attendees.privacy')}</p>
      {data.attendees.length === 0 ? <p className="text-sub">{t('organize.attendees.none')}</p> : (
        <div className="card overflow-x-auto" tabIndex={0} role="region" aria-label={t('organize.attendees.title')}>
          <table className="table">
            <thead><tr><th scope="col">{t('common.name')}</th><th scope="col">{t('common.status')}</th><th scope="col">{t('common.date')}</th></tr></thead>
            <tbody>
              {data.attendees.map((a) => (
                <tr key={a.id}><td>{a.display_name}</td><td><span className={`badge ${a.status === 'going' ? 'badge-ok' : 'badge-warn'}`}>{t(`organize.attendees.${a.status === 'going' ? 'going' : 'waitlist'}`)}</span></td><td>{fmtDateTime(a.created_at, locale)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function SocialDraft({ d, reload }: { d: Manage['drafts'][number]; reload: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const [body, setBody] = useState(d.body);
  const tags = (d.hashtags ?? []).map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
  return (
    <li className="card p-4 grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{t(`organize.social.platforms.${d.platform}`)}</span>
        <span className="badge">{t(`organize.social.status.${d.status}`)}</span>
      </div>
      <Field label={t('organize.social.text')}>
        {(p) => <textarea {...p} className="input" rows={5} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />}
      </Field>
      {tags && <p className="text-[14px] text-sub">{tags}</p>}
      {d.alt_text && <p className="text-[13px] text-sub">{t('organize.social.altText')}: {d.alt_text}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm btn-outline" disabled={body === d.body || pending === 'save'}
          onClick={async () => { if (await run('save', () => patch(`/organize/social/${d.id}`, { body }), t('common.saved'))) reload(); }}>{t('common.save')}</button>
        <CopyButton text={tags ? `${body}\n\n${tags}` : body} label={t('organize.social.copy')} />
        {DRAFT_STATUSES.filter((s) => s !== d.status && s !== 'draft').map((s) => (
          <button key={s} type="button" className="btn btn-sm btn-ghost" disabled={pending === s}
            onClick={async () => { if (await run(s, () => patch(`/organize/social/${d.id}`, { status: s }), t('common.saved'))) reload(); }}>
            {t(`organize.social.mark.${s}`)}
          </button>
        ))}
      </div>
    </li>
  );
}

function Social({ data, reload }: { data: Manage; reload: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [platform, setPlatform] = useState<string>('instagram');
  const [lang, setLang] = useState<string>(locale);
  return (
    <Section title={t('organize.social.title')}>
      <p className="notice notice-accent mb-4">{t('organize.social.neverAuto')}</p>
      {!data.event.org_id ? <p className="text-sub">{t('errors.org_required')}</p> : data.event.status !== 'published' ? <p className="text-sub">{t('errors.publish_first')}</p> : (
        <form className="card p-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end mb-4" onSubmit={async (e) => {
          e.preventDefault();
          if (await run('gen', () => post(`/organize/events/${data.event.id}/social`, { platform, locale: lang }), t('organize.social.generated'))) reload();
        }}>
          <Field label={t('organize.social.platform')}>
            {(p) => <select {...p} className="input" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              {PLATFORMS.map((x) => <option key={x} value={x}>{t(`organize.social.platforms.${x}`)}</option>)}
            </select>}
          </Field>
          <Field label={t('organize.social.language')}>
            {(p) => <select {...p} className="input" value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="pt-PT">Português</option><option value="en">English</option><option value="es">Español</option>
            </select>}
          </Field>
          <button type="submit" className="btn btn-primary" disabled={pending === 'gen'}><Sparkles size={16} aria-hidden />{pending === 'gen' ? t('organize.social.generating') : t('organize.social.generate')}</button>
        </form>
      )}
      {data.drafts.length > 0 && <ul className="grid gap-3" role="list">{data.drafts.map((d) => <SocialDraft key={d.id} d={d} reload={reload} />)}</ul>}
    </Section>
  );
}

/** Recurring events: create the next occurrences as drafts (same local time, DST-safe); each is published separately. */
function Repeat({ data, reload }: { data: Manage; reload: () => void }) {
  const { t, locale, toast, errorText } = useApp();
  const [interval, setIv] = useState<'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [count, setCount] = useState('4');
  const [busy, setBusy] = useState(false);
  type Preview = { digest: string; timezone: string; slots: { n: number; starts_at: string; existing: boolean; invalid: boolean }[] };
  const [preview, setPreview] = useState<Preview | null>(null);
  const [exclude, setExclude] = useState<number[]>([]);
  const tz = data.event.timezone || browserTz();
  const series = data.series ?? [];
  return (
    <Section title={t('organize.repeat.title')}>
      <p className="text-sub text-[14px] mb-3">{t('organize.repeat.intro')}</p>
      {series.length > 0 && (
        <ul className="grid gap-2 mb-4" role="list">
          {series.map((x) => (
            <li key={x.id} className="card p-3 flex flex-wrap items-center gap-3">
              <span className="flex-1 min-w-0">{fmtDateTime(x.starts_at, locale, tz)}</span>
              <StatusBadge status={x.status} />
              <Link to={`/organize/events/${x.id}`} className="btn btn-sm btn-outline">{t('organize.manage')}</Link>
            </li>
          ))}
        </ul>
      )}
      <form className="card p-4 flex flex-wrap items-end gap-3" onSubmit={async (ev) => {
        ev.preventDefault(); setBusy(true);
        try {
          const path = `/organize/events/${data.event.id}/repeat`;
          const body = { interval, count: Number(count) };
          if (!preview) {
            setExclude([]);
            setPreview(await post<Preview>(path, { ...body, preview: true }));
            return;
          }
          const r = await post<{ created: unknown[]; skipped: number }>(path, { ...body, digest: preview.digest, exclude });
          setPreview(null);
          toast(t('organize.repeat.done', { n: r.created.length }) + (r.skipped ? ` ${t('organize.repeat.skipped', { n: r.skipped })}` : ''));
          reload();
        } catch (e) {
          setPreview(null);
          toast(e instanceof ApiError && e.code === 'stale_preview' ? t('organize.repeat.stale') : errorText(e), 'error');
        } finally { setBusy(false); }
      }}>
        <Field label={t('organize.repeat.every')}>{(p) => (
          <select {...p} className="input" value={interval} disabled={busy} onChange={(e) => { setPreview(null); setIv(e.target.value as typeof interval); }}>
            {(['weekly', 'biweekly', 'monthly'] as const).map((k) => <option key={k} value={k}>{t(`organize.repeat.${k}`)}</option>)}
          </select>)}
        </Field>
        <Field label={t('organize.repeat.count')}>{(p) => <input {...p} type="number" min={1} max={12} className="input w-24" value={count} disabled={busy} onChange={(e) => { setPreview(null); setCount(e.target.value); }} />}</Field>
        {preview && <fieldset className="w-full min-w-0" disabled={busy}>
          <legend>{t('organize.repeat.scope')} · {preview.timezone}</legend>
          {preview.slots.map(x => <label key={x.n} className="flex items-center gap-2 py-3">
            <input type="checkbox" disabled={x.existing || x.invalid} checked={!x.existing && !x.invalid && !exclude.includes(x.n)}
              onChange={e => setExclude(e.target.checked ? exclude.filter(n => n !== x.n) : [...exclude, x.n])} />
            {fmtDateTime(x.starts_at, locale, preview.timezone)}
            {x.existing ? t('organize.repeat.reserved') : x.invalid ? t('organize.repeat.invalid') : ''}
          </label>)}
        </fieldset>}
        <button type="submit" className="btn btn-outline" disabled={busy || !!preview?.slots.every(x => x.existing || x.invalid || exclude.includes(x.n))}>
          {t(preview ? 'organize.repeat.create' : 'organize.repeat.preview')}
        </button>
      </form>
    </Section>
  );
}

function ManageEvent({ id }: { id: string }) {
  const { t } = useApp();
  const [n, setN] = useState(0);
  const [data, setData] = useState<Manage | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const reload = () => setN((x) => x + 1);
  useEffect(() => {
    let alive = true;
    get<Manage>(`/organize/events/${id}`).then((d) => { if (alive) { setData(d); setErr(null); } }).catch((e) => { if (alive) setErr(e); });
    return () => { alive = false; };
  }, [id, n]);
  const initial = useMemo(() => (data ? formFromEvent(data.event) : null), [data?.event?.id, data?.event?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  useDocumentTitle(data?.event?.title ?? t('organize.event.manageTitle'));

  if (err && !data) return <div className="container-op py-10"><ErrorState error={err} onRetry={reload} /></div>;
  if (!data || !initial) return <div className="container-op py-10"><Loading /></div>;
  const a = data.analytics; const e = data.event;
  const stats: [string, string | number][] = [
    [t('organize.stats.going'), e.capacity ? `${a.going}/${e.capacity}` : a.going], [t('organize.stats.waitlist'), a.waitlist],
    [t('organize.stats.saves'), a.saves], [t('organize.stats.volunteers'), `${a.volunteerFilled}/${a.volunteerSlots}`],
    ...(e.status === 'published' ? [[t('organize.stats.views30'), a.views30 ?? 0] as [string, number]] : []),
  ];
  return (
    <div className="container-op max-w-4xl">
      <PageHeader eyebrow={<Link to="/organize" className="hover:underline">← {t('organize.title')}</Link>}
        title={e.title} subtitle={<span className="flex flex-wrap gap-2 items-center"><StatusBadge status={e.status} />{e.is_demo && <span className="badge badge-warn">{t('common.demo')}</span>}{e.cancel_reason && <span>{t('organize.event.cancelReason', { reason: e.cancel_reason })}</span>}</span>}
        actions={<Actions data={data} reload={reload} />} />
      {e.status === 'draft' && <p className="notice notice-warn mb-4">{t('organize.event.draftBanner')}</p>}
      <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-2">
        {stats.map(([k, v]) => <div key={k} className="card p-4"><dt className="text-sub text-[13px]">{k}</dt><dd className="text-[24px] font-extrabold">{v}</dd></div>)}
      </dl>
      <p className="hint mb-8">{t('organize.stats.measured')}</p>
      <h2 className="text-[22px] font-bold mb-4">{t('organize.event.details')}</h2>
      <EventForm key={`${e.id}-${e.updated_at}`} initial={initial} eventId={e.id} onSaved={reload} />
      {e.source_kind === 'organizer' && <AttendEditor eventId={e.id} timezone={e.timezone} laterDates={(data.series ?? []).filter((x) => x.starts_at > e.starts_at && x.status !== 'cancelled').length} />}
      {e.source_kind === 'organizer' && <PracticalEditor eventId={e.id} legacyTags={e.accessibility ?? []} onSaved={reload} />}
      {e.status !== 'cancelled' && e.source_kind === 'organizer' && <Repeat key={e.id} data={data} reload={reload} />}
      <Roles data={data} reload={reload} />
      <Attendees data={data} />
      <Social data={data} reload={reload} />
    </div>
  );
}

function EditorInner() {
  const { id } = useParams();
  const { t } = useApp();
  useDocumentTitle(id ? null : t('organize.event.newTitle'));
  const initial = useMemo(emptyForm, []);
  if (id) return <ManageEvent id={id} />;
  return (
    <div className="container-op max-w-4xl">
      <PageHeader eyebrow={<Link to="/organize" className="hover:underline">← {t('organize.title')}</Link>} title={t('organize.event.newTitle')} subtitle={t('organize.event.newSubtitle')} />
      <EventForm initial={initial} />
    </div>
  );
}

export default function EventEditor() {
  return <RequireAuth><EditorInner /></RequireAuth>;
}

