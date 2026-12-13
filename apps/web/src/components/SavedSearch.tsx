import { Fragment, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Bell } from 'lucide-react';
import { del, patch, post } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useQuery } from '../lib/hooks';
import { fmtDate } from '../lib/format';
import { Section } from './ui';

type Scope = { city: string | null; windowDays: number; category: string | null; attend: string | null; free: boolean; maxCost: number | null };
type Saved = { id: string; status: 'active' | 'paused' | 'expired' | 'silent'; expires_at: string; scope: Scope; matches: number };

/** URL parameters for Discover that reproduce a saved search's scope. */
export function discoverUrl(s: Scope) {
  const p = new URLSearchParams();
  if (s.city) p.set('city', s.city);
  if (s.category) p.set('category', s.category);
  if (s.attend) p.set('attend', s.attend);
  if (s.free) p.set('free', 'true');
  if (s.maxCost != null) p.set('maxCost', String(s.maxCost));
  return `/discover?${p}`;
}

function ScopeList({ s }: { s: Scope }) {
  const { t } = useApp();
  const rows: [string, string][] = [
    [t('watch.city'), s.attend === 'online' ? t('watch.online') : s.city ?? ''],
    [t('watch.category'), s.category ? t(`categories.${s.category}`) : t('watch.any')],
    [t('watch.attend'), s.attend ? t(`attend.format.${s.attend}`) : t('watch.any')],
    [t('watch.budget'), s.free ? t('watch.free') : s.maxCost != null ? t('watch.upTo', { n: s.maxCost }) : t('watch.any')],
    [t('watch.window'), t('watch.days', { n: s.windowDays })],
  ];
  return <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">{rows.map(([k, v]) => <Fragment key={k}><dt className="text-sub">{k}</dt><dd>{v}</dd></Fragment>)}</dl>;
}

/**
 * §3.2 "Get a private alert for this search" on Discover. Only coarse, structured filters are offered for saving; the
 * search words and personal filters stay in the URL on this device. Nothing is saved until the member confirms.
 */
export function WatchSearch({ sp }: { sp: URLSearchParams }) {
  const { t, user, locale } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [windowDays, setWindowDays] = useState(30);
  const [expires, setExpires] = useState(90);
  const heading = useId();
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const attend = ['online', 'in_person', 'hybrid'].includes(sp.get('attend') ?? '') ? sp.get('attend') : null;
  const city = attend === 'online' ? null : sp.get('city');
  if (!city && attend !== 'online') return null;
  const maxCost = sp.get('free') !== 'true' && sp.get('maxCost') && Number.isFinite(Number(sp.get('maxCost'))) ? Number(sp.get('maxCost')) : null;
  const free = sp.get('free') === 'true' && maxCost == null;
  const scope: Scope = { city, windowDays, category: sp.get('category'), attend, free, maxCost };
  if (!user) {
    return <p className="mt-4 text-[14px]"><Link className="link" to={`/signin?next=${encodeURIComponent(`/discover?${sp}`)}`}><Bell size={14} className="inline mr-1" aria-hidden />{t('watch.guestCta')}</Link></p>;
  }
  if (saved) return (
    <div className="mt-4 notice text-[14px] flex flex-wrap gap-2 items-center">
      <span role="status">{t('watch.saved')} {t('watch.expiresOn', { date: fmtDate(saved.expires_at, locale) })}</span>
      <Link className="link" to="/me/saved">{t('watch.sectionTitle')}</Link>
      <button type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={async () => {
        if (await run('revoke', () => del(`/me/saved-searches/${saved.id}`), t('watch.deleted'))) {
          attempt.current = null; setSaved(null); setOpen(false);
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
  if (!open) return <div className="mt-4"><button type="button" className="btn btn-outline btn-sm" data-testid="watch-open" onClick={() => setOpen(true)}><Bell size={16} aria-hidden />{t('watch.cta')}</button></div>;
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

/** My life → Saved: the member's saved searches with pause, extend, open and delete. Renders nothing when there are none. */
export function SavedSearches() {
  const { t, locale } = useApp();
  const q = useQuery<{ searches: Saved[] }>('/me/saved-searches');
  const { pending, run } = useAction();
  const list = q.data?.searches ?? [];
  if (!list.length) return null;
  const update = async (s: Saved, body: Record<string, unknown>, key: string) => {
    const r = await run(`${key}:${s.id}`, () => patch<{ search: Saved }>(`/me/saved-searches/${s.id}`, body));
    if (r) q.setData((d) => d && ({ searches: d.searches.map((x) => (x.id === s.id ? r.search : x)) }));
  };
  const remove = async (s: Saved) => {
    if (await run(`d:${s.id}`, () => del(`/me/saved-searches/${s.id}`), t('watch.deleted'))) q.setData((d) => d && ({ searches: d.searches.filter((x) => x.id !== s.id) }));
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
              <Link className="btn btn-sm btn-ghost" to={discoverUrl(s.scope)}>{t('watch.open')}</Link>
              <button type="button" className="btn btn-sm btn-ghost" aria-pressed={s.status === 'paused'} disabled={pending === `p:${s.id}`}
                onClick={() => update(s, { paused: s.status !== 'paused' }, 'p')}>{s.status === 'paused' ? t('watch.resume') : t('watch.pause')}</button>
              <button type="button" className="btn btn-sm btn-ghost" disabled={pending === `e:${s.id}`} onClick={() => update(s, { expiresInDays: 90 }, 'e')}>{t('watch.extend')}</button>
              <button type="button" className="btn btn-sm btn-ghost text-sub" disabled={pending === `d:${s.id}`} onClick={() => remove(s)}>{t('watch.delete')}</button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
