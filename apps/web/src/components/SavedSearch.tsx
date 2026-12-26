import { Fragment, useId, useRef, useState } from 'react';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { EventGrid } from './EventCard';
import type { EventItem } from '../lib/types';
import { Link, useLocation } from 'react-router';
import { Bell } from 'lucide-react';
import { ApiError, del, patch, post } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useQuery } from '../lib/hooks';
import { fmtDate } from '../lib/format';
import { ErrorState, Loading, Section } from './ui';

type Scope = { city: string | null; windowDays: number; category: string | null; attend: string | null; free: boolean; maxCost: number | null; real?: boolean };
type Saved = { id: string; revision: number; status: 'active' | 'paused' | 'expired' | 'silent'; expires_at: string; scope: Scope; matches: number };

function ScopeList({ s }: { s: Scope }) {
  const { t } = useApp();
  const rows: [string, string][] = [
    [t('watch.city'), s.attend === 'online' ? t('watch.online') : s.city ?? ''],
    [t('watch.category'), s.category ? t(`categories.${s.category}`) : t('watch.any')],
    [t('watch.attend'), s.attend ? t(`attend.format.${s.attend}`) : t('watch.any')],
    [t('watch.budget'), s.free ? t('watch.free') : s.maxCost != null ? t('watch.upTo', { n: s.maxCost }) : t('watch.any')],
    ...(s.real ? [[t('watch.listings'), t('watch.realOnly')] as [string, string]] : []),
    [t('watch.window'), t('watch.days', { n: s.windowDays })],
  ];
  return <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">{rows.map(([k, v]) => <Fragment key={k}><dt className="text-sub">{k}</dt><dd>{v}</dd></Fragment>)}</dl>;
}

/** Same filters, whatever the look-ahead window: one alert is enough, and its window can be changed in My life. */
const sameFilters = (a: Scope, b: Scope) => (a.city ?? '').toLowerCase() === (b.city ?? '').toLowerCase() && a.category === b.category
  && a.attend === b.attend && a.free === b.free && a.maxCost === b.maxCost && !!a.real === !!b.real;

/**
 * §3.2 "Get a private alert for this search" on Discover. Only coarse, structured filters are offered for saving; the
 * search words and personal filters stay in memory on this device. Nothing is saved until the member confirms.
 */
export function WatchSearch({ sp, primary = false }: { sp: URLSearchParams; primary?: boolean }) {
  const { t, user, locale } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [windowDays, setWindowDays] = useState(30);
  const [expires, setExpires] = useState(90);
  const heading = useId();
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const [created, setSaved] = useState<Saved | null>(null);
  const attend = ['online', 'in_person', 'hybrid'].includes(sp.get('attend') ?? '') ? sp.get('attend') : null;
  const city = attend === 'online' ? null : sp.get('city');
  const watchable = !!city || attend === 'online';
  const existing = useQuery<{ searches: Saved[] }>(user && watchable ? '/me/saved-searches' : null);
  if (!watchable) return null;
  const maxCost = sp.get('free') !== 'true' && sp.get('maxCost') && Number.isFinite(Number(sp.get('maxCost'))) ? Number(sp.get('maxCost')) : null;
  const free = sp.get('free') === 'true' && maxCost == null;
  const scope: Scope = { city, windowDays, category: sp.get('category'), attend, free, maxCost, ...(sp.get('real') === 'true' ? { real: true } : {}) };
  const saved = created ?? existing.data?.searches.find((s) => s.status === 'active' && sameFilters(s.scope, scope)) ?? null;
  if (!user) {
    return <p className="mt-4 text-[14px]"><Link className={primary ? 'btn btn-primary btn-sm' : 'link'} to={`/signin?next=${encodeURIComponent(`/discover?${sp}`)}`}><Bell size={14} className="inline mr-1" aria-hidden />{t('watch.guestCta')}</Link></p>;
  }
  if (saved) return (
    <div className="mt-4 notice text-[14px] flex flex-wrap gap-2 items-center">
      <span role="status">{t(created ? 'watch.saved' : 'watch.already')} {t('watch.expiresOn', { date: fmtDate(saved.expires_at, locale) })}</span>
      <Link className="link" to="/me/saved">{t('watch.sectionTitle')}</Link>
      <button type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={async () => {
        if (await run('revoke', () => del(`/me/saved-searches/${saved.id}`), t('watch.deleted'))) {
          attempt.current = null; setSaved(null); setOpen(false); existing.reload();
        }
      }}>{t('watch.revoke')}</button>
    </div>
  );
  async function save() {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const payload = { ...scope, expiresInDays: expires, locale, ...(tz ? { timezone: tz } : {}) };
    const body = JSON.stringify(payload);
    if (attempt.current?.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    const key = attempt.current.key;
    const r = await run('watch', () => post<{ search: Saved }>('/me/saved-searches', payload, { 'Idempotency-Key': key }));
    if (r) setSaved(r.search);
  }
  if (!open) return <div className="mt-4"><button type="button" className={primary ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} data-testid="watch-open" onClick={() => setOpen(true)}><Bell size={16} aria-hidden />{t('watch.cta')}</button></div>;
  return (
    <section className="mt-4 card p-4" aria-labelledby={heading} data-testid="watch-form">
      <h2 id={heading} className="font-bold text-[15px] mb-2">{t('watch.title')}</h2>
      <p className="text-[14px] font-semibold mb-1">{t('watch.scope')}</p>
      <ScopeList s={scope} />
      <div className="flex flex-wrap gap-3 mt-3">
        <label className="text-[14px]">{t('watch.window')}{' '}
          <select className="input !w-auto" value={windowDays} disabled={!!pending} onChange={(e) => setWindowDays(Number(e.target.value))}>{[7, 14, 30, 60].map((n) => <option key={n} value={n}>{t('watch.days', { n })}</option>)}</select>
        </label>
        <label className="text-[14px]">{t('watch.expires')}{' '}
          <select className="input !w-auto" value={expires} disabled={!!pending} onChange={(e) => setExpires(Number(e.target.value))}>{[30, 90, 180].map((n) => <option key={n} value={n}>{t('watch.days', { n })}</option>)}</select>
        </label>
      </div>
      <p className="hint mt-3">{t('watch.notSaved')}</p>
      <p className="hint mt-1" data-testid="watch-preview">{t('watch.preview', { text: t('me.notif.saved_search_match', { n: 2 }) })}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary btn-sm" data-testid="watch-save" disabled={pending === 'watch'} onClick={save}>{t('watch.save')}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!!pending} onClick={() => setOpen(false)}>{t('common.cancel')}</button>
      </div>
    </section>
  );
}

function CurrentMatches({ search, refresh }: { search: Saved; refresh: () => void }) {
  const { t } = useApp();
  const [offset, setOffset] = useState(0);
  const q = useQuery<{ events: EventItem[]; nextOffset: number | null }>(
    `/me/saved-searches/${search.id}/matches?revision=${search.revision}&offset=${offset}`);
  if (q.error instanceof ApiError && [404, 409, 410].includes(q.error.status)) return (
    <p role="status">{t('watch.changed')} <button type="button" className="link" onClick={refresh}>{t('common.retry')}</button></p>
  );
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (q.loading || !q.data) return <Loading />;
  const { events, nextOffset } = q.data;
  return <div className="mt-3">
    {events.length ? <EventGrid events={events} compact /> : <p role="status">{t('watch.matches', { n: 0 })}</p>}
    {offset > 0 && <button type="button" className="btn btn-sm btn-outline" onClick={() => setOffset(offset - 20)}>{t('common.previous')}</button>}
    {nextOffset != null && <button type="button" className="btn btn-sm btn-outline" onClick={() => setOffset(nextOffset)}>{t('common.next')}</button>}
  </div>;
}

function EditScope({ scope, busy, save, cancel }: { scope: Scope; busy: boolean; save: (s: Scope) => void; cancel: () => void }) {
  const { t } = useApp();
  const [draft, setDraft] = useState(scope);
  const online = draft.attend === 'online';
  const proposal = { ...draft, city: online ? null : draft.city?.trim() || null };
  return <form onSubmit={e => { e.preventDefault(); if (!busy && (online || proposal.city)) save(proposal); }}>
    <fieldset className="grid gap-3 mt-3 sm:grid-cols-2" disabled={busy}>
      <label>{t('watch.attend')}<select className="input" value={draft.attend ?? ''} onChange={e => setDraft({ ...draft, attend: e.target.value || null })}>
        <option value="">{t('watch.any')}</option>
        {['online','in_person','hybrid'].map(v => <option key={v} value={v}>{t(`attend.format.${v}`)}</option>)}
      </select></label>
      {!online && <label>{t('watch.city')}<input className="input" required maxLength={80} value={draft.city ?? ''} onChange={e => setDraft({ ...draft, city: e.target.value })} /></label>}
      <label>{t('watch.category')}<select className="input" value={draft.category ?? ''} onChange={e => setDraft({ ...draft, category: e.target.value || null })}>
        <option value="">{t('watch.any')}</option>
        {EVENT_CATEGORIES.map(v => <option key={v} value={v}>{t(`categories.${v}`)}</option>)}
      </select></label>
      <label>{t('watch.window')}<select className="input" value={draft.windowDays} onChange={e => setDraft({ ...draft, windowDays: Number(e.target.value) })}>
        {[7, 14, 30, 60].map(n => <option key={n} value={n}>{t('watch.days', { n })}</option>)}
      </select></label>
      <label><input type="checkbox" checked={draft.free} onChange={e => setDraft({ ...draft, free: e.target.checked, maxCost: null })} /> {t('watch.free')}</label>
      {!draft.free && <label>{t('watch.budget')} (€)<input className="input" type="number" min="0" max="10000" step="0.01" value={draft.maxCost ?? ''}
        onChange={e => setDraft({ ...draft, maxCost: e.target.value === '' ? null : Number(e.target.value) })} /></label>}
    </fieldset>
    <h3 className="font-bold mt-3">{t('watch.scope')}</h3>
    <ScopeList s={proposal} />
    <button className="btn btn-sm btn-primary" type="submit" disabled={busy || (!online && !proposal.city)}>{t('common.save')}</button>
    <button className="btn btn-sm btn-ghost" type="button" disabled={busy} onClick={cancel}>{t('common.cancel')}</button>
  </form>;
}

/** My life → Saved: the member's saved searches with pause, extend, open and delete. Renders nothing when there are none. */
export function SavedSearches() {
  const { t, locale } = useApp();
  const q = useQuery<{ searches: Saved[] }>('/me/saved-searches');
  const { pending, run } = useAction();
  const location = useLocation();
  const [selected, select] = useState<string | null>(location.state?.searchId ?? null);
  const [editing, edit] = useState<string | null>(null);
  if (q.loading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const list = q.data?.searches ?? [];
  if (selected && !list.some(s => s.id === selected)) return <p role="status">{t('watch.changed')} <button className="link" onClick={() => select(null)}>{t('common.close')}</button></p>;
  if (!list.length) return null;
  const update = async (s: Saved, body: Record<string, unknown>, key: string) => {
    const r = await run(`${key}:${s.id}`, () => patch<{ search: Saved }>(`/me/saved-searches/${s.id}`, { ...body, revision: s.revision }));
    if (!r) { q.reload(); return; }
    edit(null);
    q.setData((d) => d && ({ searches: d.searches.map((x) => (x.id === s.id ? r.search : x)) }));
  };
  const remove = async (s: Saved) => {
    if (await run(`d:${s.id}`, () => del(`/me/saved-searches/${s.id}`), t('watch.deleted'))) { select(null); edit(null); q.setData((d) => d && ({ searches: d.searches.filter((x) => x.id !== s.id) })); }
  };
  return (
    <Section className="!mt-0 mb-8" title={t('watch.sectionTitle')}>
      <p className="hint mb-3">{t('watch.sectionHint')}</p>
      <ul className="flex flex-col gap-2" data-testid="saved-searches">
        {list.map((s) => (
          <li key={s.id} className="card p-4">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="badge">{t(`watch.status_${s.status}`)}</span>
              <span className="text-sub text-[14px]">{t('watch.expiresOn', { date: fmtDate(s.expires_at, locale) })} · {t('watch.matches', { n: s.matches })}</span>
            </div>
            <ScopeList s={s.scope} />
            <div className="flex flex-wrap gap-1 mt-3">
              {s.status !== 'expired' && <button type="button" className="btn btn-sm btn-outline" aria-expanded={selected === s.id}
                onClick={() => { edit(null); select(selected === s.id ? null : s.id); }}>{selected === s.id ? t('common.close') : t('watch.open')}</button>}
              <button type="button" className="btn btn-sm btn-ghost" aria-expanded={editing === s.id}
                onClick={() => { select(null); edit(editing === s.id ? null : s.id); }}>{t('common.edit')}</button>
              {s.status !== 'expired' && s.status !== 'silent' && <button type="button" className="btn btn-sm btn-ghost" aria-pressed={s.status === 'paused'} disabled={!!pending}
                onClick={() => update(s, { paused: s.status !== 'paused' }, 'p')}>{s.status === 'paused' ? t('watch.resume') : t('watch.pause')}</button>}
              <button type="button" className="btn btn-sm btn-ghost" disabled={!!pending} onClick={() => update(s, { expiresInDays: 90 }, 'e')}>{t('watch.extend')}</button>
              <button type="button" className="btn btn-sm btn-ghost text-sub" disabled={!!pending} onClick={() => remove(s)}>{t('watch.delete')}</button>
            </div>
            {selected === s.id && s.status !== 'expired' && <CurrentMatches key={s.revision} search={s} refresh={q.reload} />}
            {editing === s.id && <EditScope scope={s.scope} busy={!!pending} cancel={() => edit(null)}
              save={scope => update(s, scope, 'edit')} />}
          </li>
        ))}
      </ul>
    </Section>
  );
}
