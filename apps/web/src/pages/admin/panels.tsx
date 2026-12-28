import { Fragment, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { patch, post, put, qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useDebounced, useQuery } from '../../lib/hooks';
import { fmtDate, fmtDateTime, fmtRelative, rangeWord } from '../../lib/format';
import type { Integration } from '../../lib/types';
import { Async, Dialog, Empty, Field, Section } from '../../components/ui';


/* ------------------------------ helpers ------------------------------ */

/** Dialog that requires a note/reason (min 3 chars) before confirming. */
export function NoteDialog({ open, title, body, label, confirm, danger, onClose, onConfirm, children }: {
  open: boolean; title: string; body?: ReactNode; label: string; confirm: string; danger?: boolean; onClose: () => void;
  onConfirm: (note: string) => Promise<unknown>; children?: ReactNode;
}) {
  const { t } = useApp();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setNote(''); onClose(); };
  return (
    <Dialog open={open} onClose={close} title={title}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
        <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={note.trim().length < 3 || busy}
          onClick={async () => { setBusy(true); try { await onConfirm(note.trim()); setNote(''); } finally { setBusy(false); } }}>{confirm}</button>
      </>}>
      <div className="grid gap-3">
        {body && <div className="text-sub">{body}</div>}
        {children}
        <Field label={label} required hint={t('admin.noteHint')}>
          {(p) => <textarea {...p} className="input" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: boolean }) {
  const { t } = useApp();
  if (empty) return <p className="text-sub">{t('admin.empty')}</p>;
  return (
    <div className="card overflow-x-auto" tabIndex={0} role="region" aria-label={t('common.scrollableTable')}>
      <table className="table">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const Json = ({ v }: { v: unknown }) => (v == null || (typeof v === 'object' && !Object.keys(v as object).length)) ? null
  : typeof v !== 'object' ? <p className="text-[13px] text-sub mt-2 [overflow-wrap:anywhere]">{String(v)}</p>
  : <dl className="text-[13px] text-sub mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 [overflow-wrap:anywhere]">{Object.entries(v as Record<string, unknown>).map(([k, x]) => <Fragment key={k}><dt className="font-medium text-ink">{k}</dt><dd>{typeof x === 'object' && x != null ? JSON.stringify(x) : String(x)}</dd></Fragment>)}</dl>;

function IntegrationsList({ items }: { items: Integration[] }) {
  const { t, locale } = useApp();
  if (!items.length) return <p className="text-sub">{t('admin.integrations.none')}</p>;
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" role="list">
      {items.map((i) => (
        <li key={i.app} className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{i.app}</span>
            <span className={`badge ${i.status === 'ok' || i.status === 'healthy' ? 'badge-ok' : i.status === 'partial' ? 'badge-warn' : i.status === 'unavailable' ? 'badge-danger' : ''}`}>{i.status}</span>
          </div>
          <p className="text-[13px] text-sub mt-1">{i.checked_at ? t('admin.integrations.checkedAt', { date: fmtDateTime(i.checked_at, locale) }) : t('admin.integrations.neverChecked')}</p>
          <Json v={i.detail} />
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------ Overview ------------------------------ */
export function OverviewPanel() {
  const { t } = useApp();
  const q = useQuery<{ counts: Record<string, number>; integrations: Integration[] }>('/admin/overview');
  const keys = ['users', 'users_7d', 'upcoming_events', 'orgs', 'open_reports', 'overdue_reports', 'open_appeals', 'open_claims', 'news_review', 'news_24h', 'outbox_pending', 'outbox_dead', 'ai_calls_24h', 'ai_failures_24h', 'captures_failed', 'captures_stale', 'suggestions_waiting'];
  return (
    <Async q={q}>
      {(d) => (
        <>
          <p className="hint mb-3">{t('admin.overview.note')}</p>
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {keys.map((k) => (
              <div key={k} className="card p-4"><dt className="text-sub text-[13px]">{t(`admin.overview.counts.${k}`)}</dt><dd className="text-[26px] font-extrabold">{d.counts[k] ?? 0}</dd></div>
            ))}
          </dl>
          <Section title={t('admin.tabs.integrations')}><IntegrationsList items={d.integrations} /></Section>
        </>
      )}
    </Async>
  );
}

/* ------------------------------ Users ------------------------------ */
type AdminUser = { id: string; email: string; display_name: string; roles: string[]; account_type: string; plan: string; email_verified_at: string | null; suspended_at: string | null; created_at: string };
const ROLES = ['member', 'moderator', 'editor', 'admin'] as const;

export function UsersPanel() {
  const { t, locale, toast } = useApp();
  const [search, setSearch] = useState('');
  const dq = useDebounced(search);
  const q = useQuery<{ users: AdminUser[] }>(`/admin/users${qs({ q: dq })}`);
  const { run } = useAction();
  const [edit, setEdit] = useState<{ u: AdminUser; mode: 'roles' | 'suspend' | 'unsuspend'; roles: string[] } | null>(null);
  return (
    <>
      <div className="max-w-md mb-4">
        <Field label={t('admin.users.search')}>{(p) => <input {...p} type="search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} />}</Field>
      </div>
      <Async q={q}>
        {(d) => (
          <Table empty={!d.users.length} head={[t('common.name'), t('common.email'), t('admin.users.roles'), t('admin.users.type'), t('common.status'), t('admin.users.joined'), t('common.actions')]}>
            {d.users.map((u) => (
              <tr key={u.id}>
                <td className="font-medium">{u.display_name}</td>
                <td className="break-all">{u.email}</td>
                <td>{u.roles.map((r) => <span key={r} className="badge mr-1">{t(`admin.users.role.${r}`)}</span>)}</td>
                <td>{u.account_type}</td>
                <td>{u.suspended_at ? <span className="badge badge-danger">{t('admin.users.suspended')}</span> : <span className="badge badge-ok">{t('admin.users.active')}</span>}</td>
                <td>{fmtDateTime(u.created_at, locale)}</td>
                <td className="whitespace-nowrap">
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEdit({ u, mode: 'roles', roles: u.roles })}>{t('admin.users.editRoles')}</button>
                  {u.suspended_at
                    ? <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEdit({ u, mode: 'unsuspend', roles: u.roles })}>{t('admin.users.unsuspend')}</button>
                    : <button type="button" className="btn btn-sm btn-danger-outline" onClick={() => setEdit({ u, mode: 'suspend', roles: u.roles })}>{t('admin.users.suspend')}</button>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      <NoteDialog open={!!edit} onClose={() => setEdit(null)} danger={edit?.mode === 'suspend'}
        title={edit ? t(`admin.users.dialog.${edit.mode}`, { name: edit.u.display_name }) : ''}
        label={t('common.reason')} confirm={t('common.confirm')}
        body={edit?.mode === 'suspend' ? t('admin.users.suspendBody') : undefined}
        onConfirm={async (reason) => {
          if (!edit) return;
          const body = edit.mode === 'roles' ? { roles: edit.roles, reason } : { suspended: edit.mode === 'suspend', reason };
          if (await run('u', () => patch(`/admin/users/${edit.u.id}`, body))) { toast(t('admin.saved')); setEdit(null); q.reload(); }
        }}>
        {edit?.mode === 'roles' && (
          <fieldset><legend className="label mb-1">{t('admin.users.roles')}</legend>
            {ROLES.map((r) => (
              <label key={r} className="check mr-4">
                <input type="checkbox" checked={edit.roles.includes(r)} onChange={(e) => setEdit({ ...edit, roles: e.target.checked ? [...edit.roles, r] : edit.roles.filter((x) => x !== r) })} />
                {t(`admin.users.role.${r}`)}
              </label>
            ))}
          </fieldset>
        )}
      </NoteDialog>
    </>
  );
}

/* ------------------------------ Orgs & claims ------------------------------ */
const VERIFICATIONS = ['unverified', 'owner_claimed', 'community_submitted', 'verified'] as const;
type AdminOrg = { id: string; slug: string; name: string; kind: string; verification: string; city: string | null; website: string | null; is_demo: boolean; created_at: string; events: number; website_proved_at: string | null };
type Claim = { id: string; org_id: string; org_name: string; display_name: string; email: string; evidence: string; created_at: string };

export function OrgsPanel() {
  const { t, locale, toast } = useApp();
  const q = useQuery<{ orgs: AdminOrg[]; claims: Claim[] }>('/admin/orgs');
  const { pending, run } = useAction();
  const [ver, setVer] = useState<{ o: AdminOrg; v: string } | null>(null);
  return (
    <Async q={q}>
      {(d) => (
        <>
          <h2 className="text-[20px] font-bold mb-3">{t('admin.orgs.claims')}</h2>
          {d.claims.length === 0 ? <p className="text-sub mb-6">{t('admin.orgs.noClaims')}</p> : (
            <ul className="grid gap-3 mb-8" role="list">
              {d.claims.map((c) => (
                <li key={c.id} className="card p-4 grid gap-2">
                  <p><span className="font-semibold">{c.org_name}</span> · {c.display_name} ({c.email}) · <span className="text-sub text-[13px]">{fmtDateTime(c.created_at, locale)}</span></p>
                  <p className="text-[14px] whitespace-pre-wrap bg-bg2 rounded-[12px] p-3">{c.evidence}</p>
                  <div className="flex gap-2">
                    {(['approved', 'rejected'] as const).map((dec) => (
                      <button key={dec} type="button" className={`btn btn-sm ${dec === 'approved' ? 'btn-primary' : 'btn-danger-outline'}`} disabled={pending === c.id + dec}
                        onClick={async () => { if (await run(c.id + dec, () => post(`/admin/claims/${c.id}`, { decision: dec }), t('admin.saved'))) q.reload(); }}>
                        {dec === 'approved' ? t('common.approve') : t('common.reject')}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h2 className="text-[20px] font-bold mb-3">{t('admin.tabs.orgs')}</h2>
          <Table empty={!d.orgs.length} head={[t('common.name'), t('admin.orgs.kind'), t('common.city'), t('admin.orgs.events'), t('admin.orgs.verification'), t('common.actions')]}>
            {d.orgs.map((o) => (
              <tr key={o.id}>
                <td><Link to={`/organizations/${o.slug}`} className="link">{o.name}</Link>{o.is_demo && <span className="badge badge-warn ml-2">{t('common.demo')}</span>}</td>
                <td>{o.kind}</td><td>{o.city ?? '—'}</td><td>{o.events}</td>
                <td><span className={`badge ${o.verification === 'verified' ? 'badge-ok' : ''}`}>{t(`admin.orgs.v.${o.verification}`)}</span>
                  {o.website_proved_at && o.website && <p className="mt-1 text-[13px] text-sub break-all"><a href={o.website} target="_blank" rel="noopener noreferrer" className="link">{o.website}</a><br />{t('admin.orgs.websiteProved', { date: fmtDateTime(o.website_proved_at, locale) })}</p>}</td>
                <td>
                  <label className="sr-only" htmlFor={`v-${o.id}`}>{t('admin.orgs.verification')}</label>
                  <select id={`v-${o.id}`} className="input !min-h-[36px] !py-1 !w-auto" value={o.verification} onChange={(e) => setVer({ o, v: e.target.value })}>
                    {VERIFICATIONS.map((v) => <option key={v} value={v}>{t(`admin.orgs.v.${v}`)}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </Table>
          <NoteDialog open={!!ver} onClose={() => setVer(null)} title={ver ? t('admin.orgs.changeVerification', { name: ver.o.name, v: t(`admin.orgs.v.${ver.v}`) }) : ''}
            label={t('common.note')} confirm={t('common.confirm')}
            onConfirm={async (note) => { if (ver && await run('v', () => post(`/admin/orgs/${ver.o.id}/verification`, { verification: ver.v, note }))) { toast(t('admin.saved')); setVer(null); q.reload(); } }} />
        </>
      )}
    </Async>
  );
}

/* ------------------------------ Moderation ------------------------------ */
type Report = { id: string; target_kind: string; target_id: string; reason: string; details: string; status: string; priority: number; triage: { category?: string; rationale?: string } | null; resolution: string | null; created_at: string; target_preview: string | null; report_count: number; due_at?: string; overdue?: boolean };

export function ModerationPanel() {
  const { t, locale, toast, hasRole } = useApp();
  const [status, setStatus] = useState<'open' | 'actioned' | 'dismissed'>('open');
  const q = useQuery<{ reports: Report[] }>(`/admin/reports${qs({ status })}`);
  const { run } = useAction();
  const [res, setRes] = useState<{ r: Report; action: 'dismiss' | 'hide' | 'suspend_author' } | null>(null);
  return (
    <>
      <div className="tabbar mb-4" role="group" aria-label={t('common.status')}>
        {(['open', 'actioned', 'dismissed'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} className="chip" onClick={() => setStatus(s)}>{t(`admin.moderation.status.${s}`)}</button>
        ))}
      </div>
      {status === 'open' && <p className="hint mb-3">{t('admin.moderation.slaNote')}</p>}
      <Async q={q}>
        {(d) => d.reports.length === 0 ? <Empty title={t('admin.moderation.none')} /> : (
          <ul className="grid gap-3" role="list">
            {d.reports.map((r) => (
              <li key={r.id} className="card p-4 grid gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${r.priority <= 1 ? 'badge-danger' : r.priority === 2 ? 'badge-warn' : ''}`}>{t('admin.moderation.priority', { n: r.priority })}</span>
                  <span className="badge">{t(`admin.moderation.kind.${r.target_kind}`)}</span>
                  <span className="badge badge-accent">{t(`report.reasons.${r.reason}`)}</span>
                  {r.report_count > 1 && <span className="badge">{t('admin.moderation.count', { n: r.report_count })}</span>}
                  {r.status === 'open' && r.due_at && (r.overdue
                    ? <span className="badge badge-danger">{t('admin.moderation.overdue', { t: fmtRelative(r.due_at, locale) })}</span>
                    : <span className="badge">{t('admin.moderation.due', { t: fmtRelative(r.due_at, locale) })}</span>)}
                  <span className="text-sub text-[13px] ml-auto">{fmtDateTime(r.created_at, locale)}</span>
                </div>
                {r.target_preview && <blockquote className="bg-bg2 rounded-[12px] p-3 text-[14px] whitespace-pre-wrap">{r.target_preview}</blockquote>}
                {r.details && <p className="text-[14px]"><span className="font-semibold">{t('admin.moderation.details')}:</span> {r.details}</p>}
                {r.triage?.rationale && <p className="text-[13px] text-sub">{t('admin.moderation.triage', { r: r.triage.rationale })}</p>}
                {r.resolution && <p className="text-[13px]"><span className="font-semibold">{t('admin.moderation.resolution')}:</span> {r.resolution}</p>}
                {r.status === 'open' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => setRes({ r, action: 'dismiss' })}>{t('admin.moderation.dismiss')}</button>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => setRes({ r, action: 'hide' })}>{t('admin.moderation.hide')}</button>
                    {hasRole('admin') && ['post', 'comment', 'user'].includes(r.target_kind) &&
                      <button type="button" className="btn btn-sm btn-danger-outline" onClick={() => setRes({ r, action: 'suspend_author' })}>{t('admin.moderation.suspend')}</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Async>
      <NoteDialog open={!!res} onClose={() => setRes(null)} danger={res?.action !== 'dismiss'}
        title={res ? t(`admin.moderation.confirm.${res.action}`) : ''} body={t('admin.moderation.noteBody')}
        label={t('common.note')} confirm={t('common.confirm')}
        onConfirm={async (note) => { if (res && await run('r', () => post(`/admin/reports/${res.r.id}/resolve`, { action: res.action, note }))) { toast(t('admin.saved')); setRes(null); q.reload(); } }} />
    </>
  );
}

/* ------------------------------ Appeals ------------------------------ */
type Appeal = { id: string; report_id: string; body: string; status: string; created_at: string; target_kind: string; reason: string; resolution: string | null; display_name: string };

export function AppealsPanel() {
  const { t, locale, toast } = useApp();
  const q = useQuery<{ appeals: Appeal[] }>('/admin/appeals');
  const { run } = useAction();
  const [dec, setDec] = useState<{ a: Appeal; decision: 'upheld' | 'overturned' } | null>(null);
  return (
    <>
      <Async q={q}>
        {(d) => d.appeals.length === 0 ? <Empty title={t('admin.appeals.none')} /> : (
          <ul className="grid gap-3" role="list">
            {d.appeals.map((a) => (
              <li key={a.id} className="card p-4 grid gap-2">
                <p className="text-[14px]"><span className="font-semibold">{a.display_name}</span> · {t(`admin.moderation.kind.${a.target_kind}`)} · {t(`report.reasons.${a.reason}`)} · <span className="text-sub">{fmtDateTime(a.created_at, locale)}</span></p>
                {a.resolution && <p className="text-[13px] text-sub">{t('admin.moderation.resolution')}: {a.resolution}</p>}
                <p className="bg-bg2 rounded-[12px] p-3 text-[14px] whitespace-pre-wrap">{a.body}</p>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => setDec({ a, decision: 'upheld' })}>{t('admin.appeals.uphold')}</button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => setDec({ a, decision: 'overturned' })}>{t('admin.appeals.overturn')}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Async>
      <NoteDialog open={!!dec} onClose={() => setDec(null)} title={dec ? t(`admin.appeals.confirm.${dec.decision}`) : ''} label={t('common.note')} confirm={t('common.confirm')}
        onConfirm={async (note) => { if (dec && await run('a', () => post(`/admin/appeals/${dec.a.id}`, { decision: dec.decision, note }))) { toast(t('admin.saved')); setDec(null); q.reload(); } }} />
    </>
  );
}

/* ------------------------------ News ------------------------------ */
type Source = { id: string; name: string; owner: string; homepage: string; feed_url: string; geography: string; language: string; review_status: string; last_fetched_at: string | null; last_error: string | null; items: number };
type Item = { id: string; title: string; url: string; published_at: string; status: string; sensitive: boolean; summary: string | null; excerpt: string | null; kind: string; topics: string[]; source_name: string };
const NEWS_KINDS = ['reporting', 'opinion', 'official', 'community'] as const;

function AddSource({ onDone }: { onDone: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const blank = { name: '', owner: '', homepage: '', feedUrl: '', geography: 'global', language: 'en', topics: '', defaultKind: 'reporting', reliabilityNotes: '' };
  const [f, setF] = useState(blank);
  const inp = (k: keyof typeof blank, label: string, type = 'text', req = false) => (
    <Field label={label} required={req}>{(p) => <input {...p} type={type} required={req} className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>
  );
  return (
    <form className="card p-4 grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const body = { ...f, topics: f.topics.split(',').map((s) => s.trim()).filter(Boolean) };
      if (await run('add', () => post('/admin/news/sources', body), t('admin.news.sourceAdded'))) { setF(blank); onDone(); }
    }}>
      <h3 className="font-semibold sm:col-span-2">{t('admin.news.addSource')}</h3>
      {inp('name', t('common.name'), 'text', true)}
      {inp('owner', t('admin.news.owner'), 'text', true)}
      {inp('homepage', t('admin.news.homepage'), 'url', true)}
      {inp('feedUrl', t('admin.news.feedUrl'), 'url', true)}
      {inp('geography', t('admin.news.geography'))}
      {inp('language', t('admin.news.language'))}
      {inp('topics', t('admin.news.topics'))}
      <Field label={t('admin.news.kind')}>{(p) => <select {...p} className="input" value={f.defaultKind} onChange={(e) => setF({ ...f, defaultKind: e.target.value })}>{NEWS_KINDS.map((k) => <option key={k} value={k}>{t(`admin.news.kinds.${k}`)}</option>)}</select>}</Field>
      <div className="sm:col-span-2"><Field label={t('admin.news.reliability')}>{(p) => <textarea {...p} className="input" maxLength={1000} value={f.reliabilityNotes} onChange={(e) => setF({ ...f, reliabilityNotes: e.target.value })} />}</Field></div>
      <p className="hint sm:col-span-2">{t('admin.news.pendingNote')}</p>
      <div><button type="submit" className="btn btn-primary" disabled={pending === 'add'}>{t('common.add')}</button></div>
    </form>
  );
}

function NewsItemRow({ it, reload }: { it: Item; reload: () => void }) {
  const { t, locale, toast } = useApp();
  const { pending, run } = useAction();
  const [summary, setSummary] = useState(it.summary ?? '');
  const [dlg, setDlg] = useState<null | 'correction' | 'retract'>(null);
  return (
    <li className="card p-4 grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{t(`admin.news.itemStatus.${it.status}`)}</span>
        <span className="badge">{t(`admin.news.kinds.${it.kind}`)}</span>
        {it.sensitive && <span className="badge badge-warn">{t('admin.news.sensitive')}</span>}
        <span className="text-sub text-[13px]">{it.source_name} · {fmtDateTime(it.published_at, locale)}</span>
      </div>
      <a href={it.url} target="_blank" rel="noopener noreferrer" className="font-semibold link">{it.title}</a>
      {it.excerpt && <p className="text-[14px] text-sub line-clamp-3">{it.excerpt}</p>}
      <Field label={t('admin.news.summary')} hint={t('admin.news.summaryHint')}>
        {(p) => <textarea {...p} className="input" maxLength={600} value={summary} onChange={(e) => setSummary(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm btn-outline" disabled={summary === (it.summary ?? '') || pending === 's'}
          onClick={async () => { if (await run('s', () => patch(`/admin/news/items/${it.id}`, { summary: summary.trim() || null }), t('admin.saved'))) reload(); }}>{t('admin.news.saveSummary')}</button>
        {it.status !== 'published' && <button type="button" className="btn btn-sm btn-primary" disabled={pending === 'p'}
          onClick={async () => { if (await run('p', () => patch(`/admin/news/items/${it.id}`, { status: 'published' }), t('admin.saved'))) reload(); }}>{t('admin.news.publish')}</button>}
        {it.status === 'published' && <button type="button" className="btn btn-sm btn-outline" disabled={pending === 'r'}
          onClick={async () => { if (await run('r', () => patch(`/admin/news/items/${it.id}`, { status: 'review' }), t('admin.saved'))) reload(); }}>{t('admin.news.toReview')}</button>}
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDlg('correction')}>{t('admin.news.addCorrection')}</button>
        {it.status !== 'retracted' && <button type="button" className="btn btn-sm btn-danger-outline" onClick={() => setDlg('retract')}>{t('admin.news.retract')}</button>}
      </div>
      <NoteDialog open={!!dlg} onClose={() => setDlg(null)} danger={dlg === 'retract'} title={dlg === 'retract' ? t('admin.news.retractTitle') : t('admin.news.addCorrection')}
        body={t('admin.news.correctionBody')} label={t('admin.news.correctionNote')} confirm={t('common.confirm')}
        onConfirm={async (note) => {
          const body = dlg === 'retract' ? { status: 'retracted', correction: note } : { correction: note };
          if (await run('c', () => patch(`/admin/news/items/${it.id}`, body))) { toast(t('admin.saved')); setDlg(null); reload(); }
        }} />
    </li>
  );
}

export function NewsPanel() {
  const { t, locale, toast } = useApp();
  const sources = useQuery<{ sources: Source[] }>('/admin/news/sources');
  const [status, setStatus] = useState<'review' | 'published' | 'retracted'>('review');
  const items = useQuery<{ items: Item[] }>(`/admin/news/items${qs({ status })}`);
  const { pending, run } = useAction();
  const [rev, setRev] = useState<{ s: Source; v: string } | null>(null);
  return (
    <>
      <h2 className="text-[20px] font-bold mb-3">{t('admin.news.queue')}</h2>
      <div className="tabbar mb-4" role="group" aria-label={t('common.status')}>
        {(['review', 'published', 'retracted'] as const).map((s) => <button key={s} type="button" aria-pressed={status === s} className="chip" onClick={() => setStatus(s)}>{t(`admin.news.itemStatus.${s}`)}</button>)}
      </div>
      <Async q={items}>
        {(d) => d.items.length === 0 ? <p className="text-sub">{t('admin.empty')}</p> : <ul className="grid gap-3" role="list">{d.items.map((it) => <NewsItemRow key={it.id} it={it} reload={items.reload} />)}</ul>}
      </Async>
      <Section title={t('admin.news.sources')}>
        <Async q={sources}>
          {(d) => (
            <Table empty={!d.sources.length} head={[t('common.name'), t('admin.news.owner'), t('admin.news.items'), t('admin.news.lastFetched'), t('common.status'), t('common.actions')]}>
              {d.sources.map((s) => (
                <tr key={s.id}>
                  <td><a href={s.homepage} target="_blank" rel="noopener noreferrer" className="link">{s.name}</a><div className="text-[12px] text-sub">{s.geography} · {s.language}</div></td>
                  <td>{s.owner}</td>
                  <td>{s.items}</td>
                  <td>{s.last_fetched_at ? fmtDateTime(s.last_fetched_at, locale) : '—'}{s.last_error && <div className="err">{s.last_error}</div>}</td>
                  <td>
                    <label className="sr-only" htmlFor={`rs-${s.id}`}>{t('common.status')}</label>
                    <select id={`rs-${s.id}`} className="input !min-h-[36px] !py-1 !w-auto" value={s.review_status} onChange={(e) => setRev({ s, v: e.target.value })}>
                      {['approved', 'pending', 'suspended'].map((v) => <option key={v} value={v}>{t(`admin.news.review.${v}`)}</option>)}
                    </select>
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm btn-outline" disabled={s.review_status !== 'approved' || pending === s.id}
                      onClick={async () => { const r = await run(s.id, () => post<Record<string, unknown>>(`/admin/news/sources/${s.id}/fetch`)); if (r) { toast(t('admin.news.fetched', { r: JSON.stringify(r) })); sources.reload(); items.reload(); } }}>
                      {pending === s.id ? t('common.loading') : t('admin.news.fetchNow')}
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Async>
        <div className="mt-4"><AddSource onDone={sources.reload} /></div>
      </Section>
      <NoteDialog open={!!rev} onClose={() => setRev(null)} title={rev ? t('admin.news.changeReview', { name: rev.s.name, v: t(`admin.news.review.${rev.v}`) }) : ''}
        label={t('common.note')} confirm={t('common.confirm')}
        onConfirm={async (note) => { if (rev && await run('rv', () => patch(`/admin/news/sources/${rev.s.id}`, { reviewStatus: rev.v, note }))) { toast(t('admin.saved')); setRev(null); sources.reload(); } }} />
    </>
  );
}

/* ------------------------------ Integrations ------------------------------ */
export function IntegrationsPanel() {
  type Snapshot = { providers?: Record<'identity' | 'sources' | 'outputs', Record<string, boolean>>; integrations: Integration[]; metro?: { active: boolean; state?: string; reviewedOn?: string; validFrom?: string; stations: number; version: string; validUntil: string } };
  const { t } = useApp();
  const q = useQuery<Snapshot>('/admin/integrations');
  const { pending, run } = useAction();
  const [sync, setSync] = useState<unknown>(null);
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" className="btn btn-outline" disabled={pending === 'check'}
          onClick={async () => { const r = await run('check', () => post<Snapshot>('/admin/integrations/check'), t('admin.integrations.checked')); if (r) q.setData(r); }}>
          {pending === 'check' ? t('common.loading') : t('admin.integrations.checkNow')}
        </button>
        <button type="button" className="btn btn-outline" disabled={pending === 'sync'}
          onClick={async () => { const r = await run('sync', () => post('/admin/integrations/openparty/sync')); if (r !== undefined) { setSync(r); q.reload(); } }}>
          {pending === 'sync' ? t('common.loading') : t('admin.integrations.syncOpenParty')}
        </button>
      </div>
      {sync != null && (
        <div className="notice mb-4" role="status">
          <p className="font-semibold">{t('admin.integrations.syncResult')}</p>
          <Json v={sync} />
        </div>
      )}
      {q.data?.providers && <section className="card p-4 mb-4">
        <h3 className="font-semibold">{t('admin.integrations.providerTitle')}</h3>
        <p className="hint">{t('admin.integrations.providerHint')}</p>
        <div className="grid gap-4 mt-3 lg:grid-cols-3">
          {(['identity', 'sources', 'outputs'] as const).map(group => <div key={group}>
            <h4 className="font-semibold">{t(`admin.integrations.${group}`)}</h4>
            <dl>{Object.entries(q.data!.providers![group]).map(([name, enabled]) =>
              <div key={name} className="flex flex-wrap justify-between gap-x-2 py-1 text-sm">
                <dt>{name}</dt>
                <dd>{enabled ? t('admin.integrations.configured') : t('admin.integrations.off')}</dd>
              </div>)}</dl>
          </div>)}
        </div>
      </section>}
      {q.data?.metro && <section className="card p-4 mb-4">
        <h3 className="font-semibold">Metropolitano de Lisboa · GTFS {q.data.metro.version}</h3>
        <p className="hint">{t('metro.snapshot', { count: q.data.metro.stations, date: q.data.metro.validUntil })}</p>
        {q.data.metro.reviewedOn && <p className="hint">{t('metro.review', { date: q.data.metro.reviewedOn, start: q.data.metro.validFrom ?? '—' })}</p>}
        {q.data.metro.state === 'paused' ? <p className="notice" role="status">{t('metro.paused')}</p> : !q.data.metro.active && <p className="notice" role="status">{t('metro.refresh')}</p>}
      </section>}
      <Async q={q}>{(d) => <IntegrationsList items={d.integrations} />}</Async>
    </>
  );
}

/* ------------------------------ Flags ------------------------------ */
export function FlagsPanel() {
  const { t, locale } = useApp();
  const q = useQuery<{ flags: { key: string; enabled: boolean; note: string; updated_at: string }[] }>('/admin/flags');
  const { pending, run } = useAction();
  const [nf, setNf] = useState({ key: '', note: '', enabled: false });
  return (
    <>
      <Async q={q}>
        {(d) => (
          <Table empty={!d.flags.length} head={[t('admin.flags.key'), t('common.note'), t('admin.flags.updated'), t('admin.flags.enabled')]}>
            {d.flags.map((f) => (
              <tr key={f.key}>
                <td className="font-mono text-[13px]">{f.key}</td><td>{f.note}</td><td>{fmtDateTime(f.updated_at, locale)}</td>
                <td>
                  <label className="check !min-h-[36px]">
                    <input type="checkbox" checked={f.enabled} disabled={pending === f.key}
                      onChange={async (e) => { if (await run(f.key, () => put(`/admin/flags/${f.key}`, { enabled: e.target.checked, note: f.note }), t('admin.saved'))) q.reload(); }} />
                    <span className="sr-only">{f.key}</span>{f.enabled ? t('common.yes') : t('common.no')}
                  </label>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      <form className="card p-4 mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault();
        if (await run('new', () => put(`/admin/flags/${nf.key.trim()}`, { enabled: nf.enabled, note: nf.note }), t('admin.saved'))) { setNf({ key: '', note: '', enabled: false }); q.reload(); }
      }}>
        <Field label={t('admin.flags.key')} hint={t('admin.flags.keyHint')}>{(p) => <input {...p} className="input font-mono" required pattern="[a-z0-9_.\-]{2,60}" value={nf.key} onChange={(e) => setNf({ ...nf, key: e.target.value })} />}</Field>
        <Field label={t('common.note')}>{(p) => <input {...p} className="input" maxLength={300} value={nf.note} onChange={(e) => setNf({ ...nf, note: e.target.value })} />}</Field>
        <label className="check"><input type="checkbox" checked={nf.enabled} onChange={(e) => setNf({ ...nf, enabled: e.target.checked })} />{t('admin.flags.enabled')}</label>
        <button type="submit" className="btn btn-primary" disabled={pending === 'new'}>{t('common.add')}</button>
      </form>
    </>
  );
}

/* ------------------------------ AI usage ------------------------------ */
export function AiPanel() {
  const { t, locale } = useApp();
  const { run, pending } = useAction();
  const q = useQuery<{ byPurpose: any[]; runs: { agent: string; status: string; n: number }[]; recentErrors: { purpose: string; error: string; created_at: string }[];
    perUser: { users: number; calls: number; tokens: number; p50_calls: number; p95_calls: number; max_calls: number; users_at_cap: number; refused_calls: number; dailyCap: number };
    killSwitch: { flags: { key: string; enabled: boolean; updated_at: string }[]; disabledRefusals24h: number } }>('/admin/ai');
  return (
    <Async q={q}>
      {(d) => {
        const main = d.killSwitch.flags.find((f) => f.key === 'inference');
        const on = main?.enabled !== false;
        const offPurposes = d.killSwitch.flags.filter((f) => f.key !== 'inference' && !f.enabled).map((f) => f.key.slice('inference.'.length));
        return (
        <>
          <div className={`notice ${on ? '' : 'notice-warn'} mb-4 flex flex-wrap items-center gap-3 justify-between`} data-testid="ai-kill-switch">
            <div className="min-w-0">
              <p className="font-semibold">{on ? t('admin.ai.switchOn') : t('admin.ai.switchOff')}</p>
              <p className="text-[13px] text-sub">{t('admin.ai.switchHint')}{offPurposes.length ? ` ${t('admin.ai.purposesOff', { list: offPurposes.join(', ') })}` : ''}{!on ? ` ${t('admin.ai.refusedOff', { n: d.killSwitch.disabledRefusals24h })}` : ''}</p>
            </div>
            <button type="button" className={`btn btn-sm ${on ? 'btn-outline' : 'btn-primary'}`} disabled={pending === 'switch'}
              onClick={async () => { if (await run('switch', () => put('/admin/flags/inference', { enabled: !on, note: on ? 'Disabled from the AI panel' : 'Re-enabled from the AI panel' }), t('admin.saved'))) q.reload(); }}>
              {on ? t('admin.ai.disable') : t('admin.ai.enable')}
            </button>
          </div>
          <Section title={t('admin.ai.perUser')}>
            <p className="hint mb-2">{t('admin.ai.perUserHint', { cap: d.perUser.dailyCap })}</p>
            <Table empty={false} head={[t('admin.ai.users'), t('admin.ai.calls'), t('admin.ai.median'), t('admin.ai.p95'), t('admin.ai.max'), t('admin.ai.atCap'), t('admin.ai.refused')]}>
              <tr><td>{d.perUser.users}</td><td>{d.perUser.calls}</td><td>{d.perUser.p50_calls}</td><td>{d.perUser.p95_calls}</td><td>{d.perUser.max_calls}</td><td>{d.perUser.users_at_cap}</td><td>{d.perUser.refused_calls}</td></tr>
            </Table>
          </Section>
          <p className="hint mb-3 mt-4">{t('admin.ai.window')}</p>
          <Table empty={!d.byPurpose.length} head={[t('admin.ai.purpose'), t('admin.ai.calls'), t('admin.ai.failures'), t('admin.ai.tokensIn'), t('admin.ai.tokensOut'), t('admin.ai.latency'), t('admin.ai.model')]}>
            {d.byPurpose.map((r) => <tr key={r.purpose}><td className="font-mono text-[13px]">{r.purpose}</td><td>{r.calls}</td><td>{r.failures}</td><td>{r.tokens_in ?? 0}</td><td>{r.tokens_out ?? 0}</td><td>{r.avg_latency_ms ?? '—'}</td><td>{r.model ?? '—'}</td></tr>)}
          </Table>
          <Section title={t('admin.ai.runs')}>
            <Table empty={!d.runs.length} head={[t('admin.ai.agent'), t('common.status'), t('admin.ai.count')]}>
              {d.runs.map((r) => <tr key={r.agent + r.status}><td>{r.agent}</td><td>{r.status}</td><td>{r.n}</td></tr>)}
            </Table>
          </Section>
          <Section title={t('admin.ai.errors')}>
            <Table empty={!d.recentErrors.length} head={[t('admin.ai.purpose'), t('admin.ai.error'), t('common.date')]}>
              {d.recentErrors.map((r, i) => <tr key={i}><td className="font-mono text-[13px]">{r.purpose}</td><td className="break-all">{r.error}</td><td>{fmtDateTime(r.created_at, locale)}</td></tr>)}
            </Table>
          </Section>
        </>
        );
      }}
    </Async>
  );
}

/* ------------------------------ Audit ------------------------------ */
export function AuditPanel() {
  const { t, locale } = useApp();
  const [action, setAction] = useState('');
  const da = useDebounced(action);
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const q = useQuery<{ events: { id: number; actor_name: string | null; actor_kind: string; action: string; target_kind: string | null; target_id: string | null; meta: unknown; created_at: string }[] }>(`/admin/audit${qs({ action: da, limit, offset })}`);
  return (
    <>
      <div className="max-w-md mb-4">
        <Field label={t('admin.audit.filter')} hint={t('admin.audit.filterHint')}>{(p) => <input {...p} className="input font-mono" value={action} onChange={(e) => { setAction(e.target.value); setOffset(0); }} />}</Field>
      </div>
      <Async q={q}>
        {(d) => (
          <>
            <Table empty={!d.events.length} head={[t('common.date'), t('admin.audit.actor'), t('admin.audit.action'), t('admin.audit.target'), t('admin.audit.meta')]}>
              {d.events.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(e.created_at, locale)}</td>
                  <td>{e.actor_name ?? '—'} <span className="text-sub text-[12px]">({e.actor_kind})</span></td>
                  <td className="font-mono text-[13px]">{e.action}</td>
                  <td className="text-[13px] break-all">{e.target_kind ? `${e.target_kind}:${e.target_id ?? ''}` : '—'}</td>
                  <td><Json v={e.meta} /></td>
                </tr>
              ))}
            </Table>
            <div className="flex gap-2 mt-4">
              <button type="button" className="btn btn-sm btn-outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))}>{t('common.previous')}</button>
              <button type="button" className="btn btn-sm btn-outline" disabled={d.events.length < limit} onClick={() => setOffset(offset + limit)}>{t('common.next')}</button>
            </div>
          </>
        )}
      </Async>
    </>
  );
}

/* ------------------------------ Outbox ------------------------------ */
type JobRow = { name: string; everyMs: number; status: 'ok' | 'failing' | 'overdue' | 'never'; lastStartedAt: string | null; lastOkAt: string | null;
  lastFailedAt: string | null; lastError: string | null; lastMs: number | null; consecutiveFailures: number; runs: number; failures: number; runRequestedAt: string | null };
const JOB_BADGE: Record<JobRow['status'], string> = { ok: 'badge-ok', failing: 'badge-danger', overdue: 'badge-warn', never: '' };
const every = (ms: number, t: (k: string, v?: Record<string, string | number>) => string) => ms >= 3_600_000 ? t('admin.jobs.everyH', { n: ms / 3_600_000 }) : ms >= 60_000 ? t('admin.jobs.everyM', { n: ms / 60_000 }) : t('admin.jobs.everyS', { n: ms / 1000 });

/** Worker job health with one-click recovery: request a run now (picked up by the worker) and requeue dead outbox messages. */
export function JobsPanel() {
  const { t, locale } = useApp();
  const q = useQuery<{ jobs: JobRow[]; outbox: { pending: number; dead: number; oldest_pending: string | null } }>('/admin/jobs');
  const { pending, run } = useAction();
  return (
    <Async q={q}>
      {(d) => {
        const bad = d.jobs.filter((j) => j.status === 'failing' || j.status === 'overdue').length;
        return (
          <>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4" data-testid="jobs-summary">
              <div className="card p-3 sm:p-4"><p className="hint">{t('admin.jobs.attention')}</p><p className={`text-[20px] sm:text-[24px] font-bold ${bad ? 'text-danger' : ''}`}>{bad}</p></div>
              <div className="card p-3 sm:p-4"><p className="hint">{t('admin.jobs.outboxPending')}</p><p className="text-[20px] sm:text-[24px] font-bold">{d.outbox.pending}</p>
                {d.outbox.oldest_pending && <p className="hint">{t('admin.jobs.oldest', { when: fmtRelative(d.outbox.oldest_pending, locale) })}</p>}</div>
              <div className="card p-3 sm:p-4 flex flex-col gap-2"><p className="hint">{t('admin.jobs.outboxDead')}</p><p className={`text-[20px] sm:text-[24px] font-bold ${d.outbox.dead ? 'text-danger' : ''}`}>{d.outbox.dead}</p>
                {d.outbox.dead > 0 && <button type="button" className="btn btn-outline btn-sm self-start" disabled={pending === 'retry'}
                  onClick={async () => { const r = await run('retry', () => post<{ requeued: number }>('/admin/outbox/retry', {})); if (r) { q.reload(); } }}>{t('admin.jobs.retryDead')}</button>}</div>
            </div>
            <p className="hint mb-3">{t('admin.jobs.note')}</p>
            <Table empty={!d.jobs.length} head={[t('admin.jobs.job'), t('common.status'), t('admin.jobs.lastOk'), t('admin.jobs.lastFailure'), t('admin.jobs.runs'), '']}>
              {d.jobs.map((j) => (
                <tr key={j.name} data-testid={`job-${j.name}`}>
                  <td><span className="font-mono text-[13px]">{j.name}</span><br /><span className="hint">{every(j.everyMs, t)}</span></td>
                  <td><span className={`badge ${JOB_BADGE[j.status]}`}>{t(`admin.jobs.status.${j.status}`)}</span>
                    {j.consecutiveFailures > 1 && <span className="hint block">{t('admin.jobs.inARow', { n: j.consecutiveFailures })}</span>}</td>
                  <td className="whitespace-nowrap">{j.lastOkAt ? fmtRelative(j.lastOkAt, locale) : '—'}{j.lastMs != null && <span className="hint block">{j.lastMs} ms</span>}</td>
                  <td className="text-[13px] max-w-[22rem]">{j.lastFailedAt ? <><span className="whitespace-nowrap">{fmtRelative(j.lastFailedAt, locale)}</span><span className="block break-words text-sub">{j.lastError}</span></> : '—'}</td>
                  <td className="whitespace-nowrap">{j.runs}{j.failures > 0 && <span className="hint"> · {t('admin.jobs.failed', { n: j.failures })}</span>}</td>
                  <td>{j.runRequestedAt && (!j.lastStartedAt || j.runRequestedAt > j.lastStartedAt)
                    ? <span className="hint" role="status">{t('admin.jobs.queued')}</span>
                    : <button type="button" className="btn btn-outline btn-sm" disabled={pending === j.name} aria-label={t('admin.jobs.runNowFor', { job: j.name })}
                        onClick={async () => { if (await run(j.name, () => post(`/admin/jobs/${j.name}/run`, {}), t('admin.jobs.requested'))) q.reload(); }}>{t('admin.jobs.runNow')}</button>}</td>
                </tr>
              ))}
            </Table>
          </>
        );
      }}
    </Async>
  );
}

export function OutboxPanel() {
  const { t, locale } = useApp();
  const q = useQuery<{ items: { id: number; topic: string; attempts: number; last_error: string | null; available_at: string; processed_at: string | null; dead_at: string | null; created_at: string }[] }>('/admin/outbox');
  const { pending, run } = useAction();
  return (
    <Async q={q}>
      {(d) => (
        <>
          <p className="hint mb-3">{t('admin.outbox.note')}</p>
          <Table empty={!d.items.length} head={['#', t('admin.outbox.topic'), t('admin.outbox.attempts'), t('common.status'), t('admin.outbox.lastError'), t('common.date'), '']}>
            {d.items.map((i) => (
              <tr key={i.id}>
                <td>{i.id}</td><td className="font-mono text-[13px]">{i.topic}</td><td>{i.attempts}</td>
                <td>{i.dead_at ? <span className="badge badge-danger">{t('admin.outbox.dead')}</span> : i.processed_at ? <span className="badge badge-ok">{t('admin.outbox.sent')}</span> : <span className="badge badge-warn">{t('admin.outbox.pending')}</span>}</td>
                <td className="break-all text-[13px]">{i.last_error ?? '—'}</td>
                <td className="whitespace-nowrap">{fmtDateTime(i.created_at, locale)}</td>
                <td>{i.dead_at && !i.processed_at && <button type="button" className="btn btn-outline btn-sm" disabled={pending === `r${i.id}`} aria-label={t('admin.outbox.retryOne', { id: i.id })}
                  onClick={async () => { if (await run(`r${i.id}`, () => post('/admin/outbox/retry', { id: i.id }), t('admin.outbox.retried'))) q.reload(); }}>{t('admin.outbox.retry')}</button>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </Async>
  );
}

/* ------------------------------ Captures ------------------------------ */
type StaffCapture = { id: string; host: string; path_hash: string; state: 'matched' | 'draft' | 'manual' | 'confirmed'; surface: string; revision: number;
  missing: string[]; evidence: { field: string; source: string }[]; failed: boolean; created_at: string; updated_at: string; expires_at: string };
type CaptureHistory = { id: number; actor_kind: string; action: string; meta: Record<string, unknown>; created_at: string };

/** Failed or stale member captures, redacted (host and a path fingerprint only), with a scoped source retry and the audit trail. */
export function CapturesPanel() {
  const links = useQuery<{seasonDrafts?:{source:string;title:string;first:string;last:string;zone:string;checked:string}[];items:{id:string;public_url:string;host:string;submitted_at:string}[]}>('/admin/source-suggestions');
  const { t, locale, toast } = useApp();
  const [filter, setFilter] = useState<'failed' | 'stale'>('failed');
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery<{ captures: StaffCapture[]; counts: { failed: number; stale: number } }>(`/admin/captures${qs({ filter })}`);
  const hist = useQuery<{ events: CaptureHistory[] }>(open ? `/admin/captures/${open}/history` : null);
  const { pending, run } = useAction();
  const decide = async (id: string, status: 'listed' | 'dismissed' | 'blocked') => {
    if (await run(id, () => post(`/admin/source-suggestions/${id}`, { status }))) links.reload();
  };
  const retry = async (c: StaffCapture) => {
    const r = await run(c.id, () => post<{ result: 'filled' | 'no_change' | 'unreadable'; fields: string[] }>(`/admin/captures/${c.id}/retry`, {}));
    if (!r) return;
    toast(r.result === 'filled' ? t('admin.captures.filled', { fields: r.fields.join(', ') }) : t(`admin.captures.${r.result === 'no_change' ? 'noChange' : 'unreadable'}`), r.result === 'filled' ? 'ok' : 'error');
    q.reload(); if (open === c.id) hist.reload();
  };
  return (
    <>
      {links.data?.seasonDrafts?.map(d => <section key={d.source} className="card p-4 mb-3">
        <h3 className="font-bold">Pride 2027 · {t('inbox.draft')}</h3>
        <a className="underline" href={d.source} target="_blank" rel="noreferrer">{d.title}</a>
        <p>{d.first} {rangeWord(locale)} {d.last} · {d.zone}</p>
        <small>{t('inbox.checked')} {d.checked}</small>
      </section>)}
      <Async q={links}>{({items}) => items.length ? <section className="card p-4">
        <h3 className="font-bold">{t('inbox.queue')}</h3>
        <ul className="flex flex-col gap-4 mt-3">{items.map(item => <li key={item.id} className="flex flex-col gap-2">
          <p className="break-all"><a className="underline" href={item.public_url} target="_blank" rel="noopener noreferrer nofollow">{item.public_url}</a> · {fmtDate(item.submitted_at,locale)}</p>
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-outline btn-sm" to={`/capture?url=${encodeURIComponent(item.public_url)}`}>{t('admin.captures.suggestion.start')}</Link>
            <button type="button" className="btn btn-outline btn-sm" disabled={pending === item.id} onClick={() => decide(item.id,'listed')}>{t('admin.captures.suggestion.listed')}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={pending === item.id} onClick={() => decide(item.id,'dismissed')}>{t('admin.captures.suggestion.dismiss')}</button>
            <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={pending === item.id}
              onClick={() => { if (window.confirm(t('admin.captures.suggestion.blockAsk', { host: item.host }))) void decide(item.id,'blocked'); }}>{t('admin.captures.suggestion.block')}</button>
          </div>
        </li>)}</ul>
      </section> : null}</Async>

      <p className="hint mb-3">{t('admin.captures.note')}</p>
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label={t('admin.captures.filter')}>
        {(['failed', 'stale'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} className={`chip ${filter === f ? 'is-active' : ''}`} onClick={() => { setFilter(f); setOpen(null); }}>
            {t(`admin.captures.${f}`)}{q.data ? ` · ${q.data.counts[f]}` : ''}
          </button>
        ))}
      </div>
      <Async q={q}>
        {(d) => (
          <Table empty={!d.captures.length} head={[t('admin.captures.source'), t('common.status'), t('admin.captures.surface'), t('admin.captures.missing'), t('admin.captures.updated'), '']}>
            {d.captures.map((c) => (
              <Fragment key={c.id}>
                <tr>
                  <td><span className="font-semibold">{c.host}</span> <span className="text-sub font-mono text-[12px]" title={t('admin.captures.fingerprint')}>#{c.path_hash}</span></td>
                  <td>{c.failed ? <span className="badge badge-danger">{t('admin.captures.unreadableBadge')}</span> : <span className="badge badge-warn">{t(`admin.captures.state.${c.state}`)}</span>}</td>
                  <td className="text-[13px]">{c.surface}</td>
                  <td className="text-[13px]">{c.missing.length ? c.missing.join(', ') : '—'}</td>
                  <td className="whitespace-nowrap" title={fmtDateTime(c.updated_at, locale)}>{fmtRelative(c.updated_at, locale)}</td>
                  <td className="whitespace-nowrap">
                    <div className="flex gap-2">
                      {(c.state === 'draft' || c.state === 'manual') && (
                        <button type="button" className="btn btn-outline btn-sm" disabled={pending === c.id} aria-label={t('admin.captures.retryOne', { host: c.host })} onClick={() => retry(c)}>{t('admin.captures.retry')}</button>
                      )}
                      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>{t('admin.captures.history')}</button>
                    </div>
                  </td>
                </tr>
                {open === c.id && (
                  <tr>
                    <td colSpan={6}>
                      <Async q={hist}>
                        {(h) => h.events.length ? (
                          <ul className="flex flex-col gap-1 text-[13px]">
                            {h.events.map((e) => (
                              <li key={e.id}><span className="whitespace-nowrap">{fmtDateTime(e.created_at, locale)}</span> · <span className="font-mono">{e.action}</span> ({e.actor_kind}) {e.meta.result ? `· ${String(e.meta.result)}` : ''}
                                {Array.isArray(e.meta.fields) && e.meta.fields.length ? ` · ${(e.meta.fields as string[]).join(', ')}` : ''}</li>
                            ))}
                          </ul>
                        ) : <p className="text-sub text-[13px]">{t('admin.captures.noHistory')}</p>}
                      </Async>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </Table>
        )}
      </Async>
    </>
  );
}
