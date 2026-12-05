import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CalendarSearch, SlidersHorizontal } from 'lucide-react';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { get, qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import type { EventItem } from '../lib/types';
import { EventGrid } from '../components/EventCard';
import { Empty, ErrorState, Loading, PageHeader } from '../components/ui';
import { ExploreNav } from '../components/ExploreNav';
import { track } from '../lib/analytics';

const PAGE = 24;
const BOOL_KEYS = ['free', 'family', 'alcoholFree', 'accessible'] as const;

export default function Discover() {
  const { t } = useApp();
  useDocumentTitle(t('discover.title'));
  const [sp, setSp] = useSearchParams();
  const [qText, setQText] = useState(sp.get('q') ?? '');
  const debouncedQ = useDebounced(qText, 350);
  const [showFilters, setShowFilters] = useState(false);
  const cities = useQuery<{ cities: { city: string; country: string; events: number }[] }>('/cities');

  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    setSp(n, { replace: true });
  };
  useEffect(() => { if ((sp.get('q') ?? '') !== debouncedQ) { set('q', debouncedQ || null); if (debouncedQ.trim()) track('search_performed'); } /* eslint-disable-next-line */ }, [debouncedQ]);

  const from = sp.get('from'); const to = sp.get('to');
  const params = {
    q: sp.get('q'), city: sp.get('city'), category: sp.get('category'),
    from: from ? new Date(`${from}T00:00:00`).toISOString() : null,
    to: to ? new Date(`${to}T23:59:59`).toISOString() : null,
    maxCost: sp.get('maxCost'),
    ...Object.fromEntries(BOOL_KEYS.map((k) => [k, sp.get(k) === 'true'])),
  };
  const key = qs(params);

  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setLoading(true); setError(null);
    get<{ events: EventItem[] }>(`/events${key}${key ? '&' : '?'}limit=${PAGE}`, ac.signal)
      .then((d) => { setEvents(d.events); setMore(d.events.length === PAGE); setLoading(false); })
      .catch((e) => { if (e.name !== 'AbortError') { setError(e); setLoading(false); } });
    return () => ac.abort();
  }, [key, n]);

  async function loadMore() {
    if (!events) return;
    try {
      const d = await get<{ events: EventItem[] }>(`/events${key}${key ? '&' : '?'}limit=${PAGE}&offset=${events.length}`);
      setEvents([...events, ...d.events]); setMore(d.events.length === PAGE);
    } catch (e) { setError(e); }
  }

  const activeCount = ['city', 'category', 'from', 'to', 'maxCost', ...BOOL_KEYS].filter((k) => sp.get(k)).length;

  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('discover.title')} subtitle={t('discover.subtitle')}
        actions={<Link to="/organizations" className="btn btn-outline btn-sm">{t('discover.organizations')}</Link>} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="disc-q" className="sr-only">{t('discover.search')}</label>
        <input id="disc-q" type="search" className="input sm:max-w-md" placeholder={t('discover.searchPlaceholder')} value={qText} onChange={(e) => setQText(e.target.value)} />
        <button type="button" className="btn btn-outline min-[900px]:hidden" aria-expanded={showFilters} aria-controls="disc-filters" onClick={() => setShowFilters((s) => !s)}>
          <SlidersHorizontal size={18} aria-hidden />{t('common.filters')}{activeCount > 0 && <span className="badge badge-accent">{activeCount}</span>}
        </button>
      </div>
      <div className="grid gap-6 min-[900px]:grid-cols-[280px_1fr] mt-5">
        <aside id="disc-filters" className={`${showFilters ? 'block' : 'hidden'} min-[900px]:block`} aria-label={t('common.filters')}>
          <form className="card p-4 flex flex-col gap-4 min-[900px]:sticky min-[900px]:top-24" onSubmit={(e) => e.preventDefault()}>
            <div className="field">
              <label className="label" htmlFor="f-city">{t('common.city')}</label>
              <input id="f-city" className="input" list="city-list" value={sp.get('city') ?? ''} onChange={(e) => set('city', e.target.value || null)} placeholder={t('discover.anyCity')} />
              <datalist id="city-list">{cities.data?.cities.map((c) => <option key={`${c.city}-${c.country}`} value={c.city}>{`${c.city} (${c.events})`}</option>)}</datalist>
            </div>
            <div className="field">
              <label className="label" htmlFor="f-cat">{t('discover.category')}</label>
              <select id="f-cat" className="input" value={sp.get('category') ?? ''} onChange={(e) => set('category', e.target.value || null)}>
                <option value="">{t('common.all')}</option>
                {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
              </select>
            </div>
            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="label mb-1.5">{t('discover.dates')}</legend>
              <div className="field"><label className="hint" htmlFor="f-from">{t('discover.from')}</label>
                <input id="f-from" type="date" className="input !px-2" value={from ?? ''} onChange={(e) => set('from', e.target.value || null)} /></div>
              <div className="field"><label className="hint" htmlFor="f-to">{t('discover.to')}</label>
                <input id="f-to" type="date" className="input !px-2" value={to ?? ''} min={from ?? undefined} onChange={(e) => set('to', e.target.value || null)} /></div>
            </fieldset>
            <div className="field">
              <label className="label" htmlFor="f-cost">{t('discover.maxCost')}</label>
              <input id="f-cost" type="number" min={0} step={1} inputMode="numeric" className="input" value={sp.get('maxCost') ?? ''} onChange={(e) => set('maxCost', e.target.value || null)} />
            </div>
            <fieldset className="flex flex-col">
              <legend className="label mb-1">{t('discover.options')}</legend>
              {BOOL_KEYS.map((k) => (
                <label key={k} className="check">
                  <input type="checkbox" checked={sp.get(k) === 'true'} onChange={(e) => set(k, e.target.checked ? 'true' : null)} />
                  {t(`discover.opt.${k}`)}
                </label>
              ))}
            </fieldset>
            {activeCount > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQText(''); setSp(new URLSearchParams(), { replace: true }); }}>{t('common.clearFilters')}</button>}
          </form>
        </aside>
        <section aria-live="polite" aria-busy={loading}>
          {loading && !events ? <Loading rows={4} /> : error && !events ? <ErrorState error={error} onRetry={() => setN((x) => x + 1)} /> : events && events.length ? (
            <>
              <p className="text-sub text-[14px] mb-3">{t('discover.count', { n: events.length })}{more ? '+' : ''}</p>
              <EventGrid events={events} />
              {more && <div className="mt-5 text-center"><button type="button" className="btn btn-outline" onClick={loadMore}>{t('common.showMore')}</button></div>}
            </>
          ) : (
            <Empty icon={<CalendarSearch size={28} />} title={activeCount || sp.get('q') ? t('discover.noMatch') : t('home.noEventsTitle')}
              body={t('discover.noMatchBody')}
              action={<div className="flex flex-wrap gap-2 justify-center">
                {(activeCount > 0 || sp.get('q')) && <button type="button" className="btn btn-outline" onClick={() => { setQText(''); setSp(new URLSearchParams(), { replace: true }); }}>{t('common.clearFilters')}</button>}
                <Link to="/concierge" className="btn btn-outline">{t('discover.askConcierge')}</Link>
                <Link to="/organize/events/new" className="btn btn-primary">{t('home.organiserCta')}</Link>
              </div>} />
          )}
        </section>
      </div>
    </div>
  );
}
