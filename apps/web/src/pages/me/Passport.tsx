import { useState } from 'react';
import { Link } from 'react-router';
import { BookHeart, Download, Link2, Link2Off, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { PASSPORT_KINDS } from '@openpride/shared';
import { ApiError, del, patch, post, put } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDate } from '../../lib/format';
import type { PassportEntry, PassportKind, PassportSettings } from '../../lib/types';
import { Async, CopyButton, Dialog, Empty, Field } from '../../components/ui';

type Data = { settings: PassportSettings; entries: PassportEntry[] };
const RETENTION = [null, 30, 90, 180, 365, 730] as const;

export function refLink(kind: string | null, id: string | null, slug?: string | null) {
  if (!kind || !id) return null;
  const k = slug ?? id;
  if (kind === 'event') return `/events/${k}`;
  if (kind === 'place') return `/places/${k}`;
  if (kind === 'plan') return `/me/plans/${id}`;
  if (kind === 'organization' && slug) return `/organizations/${slug}`;
  return null;
}

export function KindBadge({ kind }: { kind: string }) {
  const { t } = useApp();
  return <span className={`badge ${kind === 'checkin_self' ? 'badge-warn' : kind === 'milestone' ? 'badge-accent' : ''}`}>{t(`passport.kind.${kind}`)}</span>;
}

/** "Add to my Passport" for a public event/place. Private; never shared unless the member creates a link. */
export function AddToPassport({ refKind, refId, title, className = 'btn btn-sm btn-outline' }: { refKind: 'event' | 'place'; refId: string; title: string; className?: string }) {
  const { t, user, toast, errorText } = useApp();
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  return (
    <button type="button" className={className} disabled={busy} onClick={async () => {
      setBusy(true);
      try { await post('/me/passport', { kind: 'saved', title, refKind, refId }); toast(t('passport.added')); }
      catch (e) { toast(e instanceof ApiError && e.code === 'passport_paused' ? t('passport.pausedError') : errorText(e), 'error'); }
      finally { setBusy(false); }
    }}><BookHeart size={16} aria-hidden />{t('passport.addThis')}</button>
  );
}

function Settings({ s, onChange }: { s: PassportSettings; onChange: (s: PassportSettings) => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const save = async (body: Record<string, unknown>) => {
    const r = await run('settings', () => put<{ settings: PassportSettings }>('/me/passport/settings', body), t('passport.settingsSaved'));
    if (r) onChange(r.settings);
  };
  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="pp-settings">
      <h2 id="pp-settings" className="font-bold text-[17px]">{t('passport.settingsTitle')}</h2>
      <label className="check"><input type="checkbox" checked={s.enabled} disabled={pending === 'settings'} onChange={(e) => save({ enabled: e.target.checked })} />
        <span>{t('passport.enabled')}<span className="block hint">{t('passport.enabledHint')}</span></span></label>
      <label className="check"><input type="checkbox" checked={s.paused} disabled={pending === 'settings' || !s.enabled} onChange={(e) => save({ paused: e.target.checked })} />
        <span>{t('passport.paused')}<span className="block hint">{t('passport.pausedHint')}</span></span></label>
      <Field label={t('passport.retention')} hint={t('passport.retentionHint')}>
        {(p) => (
          <select {...p} className="input" value={s.retention_days ?? ''} disabled={pending === 'settings'} onChange={(e) => save({ retentionDays: e.target.value ? Number(e.target.value) : null })}>
            {RETENTION.map((d) => <option key={d ?? 'none'} value={d ?? ''}>{d ? t('passport.retentionDays', { n: d }) : t('passport.retentionForever')}</option>)}
          </select>
        )}
      </Field>
      {s.updated_at && <p className="hint">{t('passport.settingsUpdated', { date: fmtDate(s.updated_at, locale) })}</p>}
    </section>
  );
}

function EntryEditor({ entry, onClose, onSaved }: { entry: PassportEntry | null; onClose: () => void; onSaved: (e: PassportEntry, isNew: boolean) => void }) {
  const { t, errorText } = useApp();
  const [kind, setKind] = useState<PassportKind>(entry?.kind ?? 'experience');
  const [title, setTitle] = useState(entry?.title ?? '');
  const [body, setBody] = useState(entry?.body ?? '');
  const [date, setDate] = useState(entry?.occurred_on?.slice(0, 10) ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} title={entry ? t('passport.editTitle') : t('passport.newTitle')}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" form="pp-form" className="btn btn-primary" disabled={busy || !title.trim()}>{busy ? t('common.saving') : t('common.save')}</button>
      </>}>
      <form id="pp-form" className="flex flex-col gap-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr(null);
        try {
          if (entry) {
            const r = await patch<{ entry: PassportEntry }>(`/me/passport/${entry.id}`, { title: title.trim(), body, occurredOn: date || null });
            onSaved(r.entry, false);
          } else {
            const r = await post<{ entry: PassportEntry }>('/me/passport', { kind, title: title.trim(), body, occurredOn: date || null });
            onSaved(r.entry, true);
          }
        } catch (x) { setErr(x instanceof ApiError && x.code === 'passport_paused' ? t('passport.pausedError') : errorText(x)); } finally { setBusy(false); }
      }}>
        {!entry && (
          <Field label={t('passport.kindLabel')} hint={kind === 'checkin_self' ? t('passport.checkinHint') : undefined}>
            {(p) => <select {...p} className="input" value={kind} onChange={(e) => setKind(e.target.value as PassportKind)}>
              {PASSPORT_KINDS.map((k) => <option key={k} value={k}>{t(`passport.kind.${k}`)}</option>)}
            </select>}
          </Field>
        )}
        <Field label={t('passport.titleLabel')} required>
          {(p) => <input {...p} className="input" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label={t('passport.bodyLabel')}>
          {(p) => <textarea {...p} className="input" rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />}
        </Field>
        <Field label={t('passport.dateLabel')} error={err}>
          {(p) => <input {...p} type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <p className="hint flex gap-1.5"><Lock size={14} className="shrink-0 mt-0.5" aria-hidden />{t('passport.privateNote')}</p>
      </form>
    </Dialog>
  );
}

function EntryCard({ e, onEdit, onChange, onRemove }: { e: PassportEntry; onEdit: () => void; onChange: (e: PassportEntry) => void; onRemove: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [shared, setShared] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const link = refLink(e.ref_kind, e.ref_id);
  return (
    <li className="card p-4 flex flex-col gap-2 min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <KindBadge kind={e.kind} />
        {e.kind === 'checkin_self' && <span className="text-[12px] text-sub">{t('passport.selfReportedNote')}</span>}
        {e.shared && <span className="badge badge-accent"><Link2 size={12} aria-hidden />{t('passport.sharedBadge')}</span>}
        <span className="text-[13px] text-sub ml-auto">{fmtDate(e.occurred_on ?? e.created_at, locale)}</span>
      </div>
      <h3 className="font-bold text-[17px] break-words">{link ? <Link to={link} className="hover:underline">{e.title}</Link> : e.title}</h3>
      {e.body && <p className="whitespace-pre-line text-[15px] break-words">{e.body}</p>}
      <div className="flex flex-wrap gap-2 mt-1">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onEdit}><Pencil size={14} aria-hidden />{t('common.edit')}</button>
        {e.shared ? (
          <button type="button" className="btn btn-sm btn-ghost" disabled={pending === 'unshare'} onClick={async () => {
            if (await run('unshare', () => del(`/me/passport/${e.id}/share`), t('passport.revoked'))) onChange({ ...e, shared: false });
          }}><Link2Off size={14} aria-hidden />{t('passport.revoke')}</button>
        ) : (
          <button type="button" className="btn btn-sm btn-ghost" disabled={pending === 'share'} onClick={async () => {
            const r = await run('share', () => post<{ token: string; url: string }>(`/me/passport/${e.id}/share`));
            if (r) { setShared(`${window.location.origin}/passport/shared/${r.token}`); onChange({ ...e, shared: true, shared_at: new Date().toISOString() }); }
          }}><Link2 size={14} aria-hidden />{t('passport.share')}</button>
        )}
        <button type="button" className="btn btn-sm btn-ghost text-danger" onClick={() => setConfirmDel(true)}><Trash2 size={14} aria-hidden />{t('common.delete')}</button>
      </div>
      <Dialog open={!!shared} onClose={() => setShared(null)} title={t('passport.shareTitle')} footer={<button type="button" className="btn btn-primary" onClick={() => setShared(null)}>{t('common.close')}</button>}>
        <div className="flex flex-col gap-3">
          <p>{t('passport.shareBody')}</p>
          <input className="input font-mono text-[13px]" readOnly value={shared ?? ''} onFocus={(x) => x.currentTarget.select()} aria-label={t('passport.shareTitle')} />
          {shared && <CopyButton text={shared} className="btn btn-outline self-start" />}
          <p className="hint">{t('passport.shareOnce')}</p>
        </div>
      </Dialog>
      <Dialog open={confirmDel} onClose={() => setConfirmDel(false)} title={t('passport.deleteTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmDel(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-danger" disabled={pending === 'del'} onClick={async () => {
            if (await run('del', () => del(`/me/passport/${e.id}`), t('passport.deleted'))) { setConfirmDel(false); onRemove(); }
          }}>{t('common.delete')}</button>
        </>}>
        <p>{t('passport.deleteBody', { title: e.title })}</p>
      </Dialog>
    </li>
  );
}

function DeleteAll({ count, onDone }: { count: number; onDone: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const close = () => { setOpen(false); setWord(''); };
  return (
    <>
      <button type="button" className="btn btn-sm btn-danger-outline" disabled={!count} onClick={() => setOpen(true)}><Trash2 size={16} aria-hidden />{t('passport.deleteAll')}</button>
      <Dialog open={open} onClose={close} title={t('passport.deleteAllTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-danger" disabled={word.trim().toUpperCase() !== 'DELETE' || pending === 'all'} onClick={async () => {
            const r = await run('all', () => post<{ deleted: number }>('/me/passport/delete-all', { confirm: 'DELETE' }));
            if (r) { close(); onDone(); }
          }}>{t('passport.deleteAllConfirm', { n: count })}</button>
        </>}>
        <div className="flex flex-col gap-3">
          <p>{t('passport.deleteAllBody', { n: count })}</p>
          <Field label={t('passport.typeDelete')}>{(p) => <input {...p} className="input font-mono" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />}</Field>
        </div>
      </Dialog>
    </>
  );
}

export function PassportTab() {
  const { t, toast } = useApp();
  const q = useQuery<Data>('/me/passport');
  const [filter, setFilter] = useState<PassportKind | 'all'>('all');
  const [editing, setEditing] = useState<PassportEntry | 'new' | null>(null);
  const setEntries = (fn: (e: PassportEntry[]) => PassportEntry[]) => q.setData((d) => d && { ...d, entries: fn(d.entries) });
  return (
    <Async q={q}>
      {(d) => {
        const list = filter === 'all' ? d.entries : d.entries.filter((e) => e.kind === filter);
        const canAdd = d.settings.enabled && !d.settings.paused;
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr] items-start">
            <div className="flex flex-col gap-4 min-w-0">
              <div className="notice flex gap-2 text-[14px]"><Lock size={16} className="shrink-0 mt-0.5" aria-hidden /><span>{t('passport.intro')}</span></div>
              {!d.settings.enabled && <p className="notice notice-warn">{t('passport.disabledNotice')}</p>}
              {d.settings.enabled && d.settings.paused && <p className="notice notice-warn">{t('passport.pausedNotice')}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="tabbar" role="group" aria-label={t('passport.filter')}>
                  {(['all', ...PASSPORT_KINDS] as const).map((k) => (
                    <button key={k} type="button" className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === 'all' ? t('common.all') : t(`passport.kind.${k}`)}</button>
                  ))}
                </div>
                <button type="button" className="btn btn-primary" disabled={!canAdd} onClick={() => setEditing('new')}><Plus size={18} aria-hidden />{t('passport.add')}</button>
              </div>
              {list.length ? (
                <ul className="flex flex-col gap-3">
                  {list.map((e) => (
                    <EntryCard key={e.id} e={e} onEdit={() => setEditing(e)}
                      onChange={(n) => setEntries((xs) => xs.map((x) => (x.id === n.id ? n : x)))}
                      onRemove={() => setEntries((xs) => xs.filter((x) => x.id !== e.id))} />
                  ))}
                </ul>
              ) : <Empty icon={<BookHeart size={28} />} title={t('passport.empty')} body={t('passport.emptyBody')} />}
            </div>
            <aside className="flex flex-col gap-4">
              <Settings s={d.settings} onChange={(s) => q.setData((x) => x && { ...x, settings: s, entries: s.enabled ? x.entries : x.entries.map((e) => ({ ...e, shared: false })) })} />
              <section className="card p-5 flex flex-col gap-3">
                <h2 className="font-bold text-[17px]">{t('passport.dataTitle')}</h2>
                <p className="text-sub text-[14px]">{t('passport.dataBody')}</p>
                <div className="flex flex-wrap gap-2">
                  <a href="/api/v1/me/passport/export" download className="btn btn-sm btn-outline"><Download size={16} aria-hidden />{t('passport.export')}</a>
                  <DeleteAll count={d.entries.length} onDone={() => { setEntries(() => []); toast(t('passport.deletedAll')); }} />
                </div>
              </section>
            </aside>
            {editing && <EntryEditor entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
              onSaved={(e, isNew) => { setEditing(null); setEntries((xs) => (isNew ? [e, ...xs] : xs.map((x) => (x.id === e.id ? e : x)))); toast(t('passport.saved')); }} />}
          </div>
        );
      }}
    </Async>
  );
}
