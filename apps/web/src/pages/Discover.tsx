import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CalendarSearch, Globe2, Link2, MapPin, SlidersHorizontal, X } from 'lucide-react';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { get, qs } from '../lib/api';
import { browserTz, fmtDate, localInputToIso, TIMEZONES } from '../lib/format';
import { useApp } from '../lib/app';
import { useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import type { EventItem } from '../lib/types';
import { EventGrid } from '../components/EventCard';
import { Empty, ErrorState, Loading, PageHeader } from '../components/ui';
import { ExploreNav } from '../components/ExploreNav';
import { track } from '../lib/analytics';
import { WatchSearch } from '../components/SavedSearch';

const PAGE = 24;
const BOOL_KEYS = ['free', 'family', 'alcoholFree', 'accessible'] as const;
const ATTEND = ['in_person', 'online', 'hybrid'] as const;

export default function Discover() {
  const { t, locale } = useApp();
  useDocumentTitle(t('discover.title'));
  const day = (v: string) => fmtDate(`${v}T12:00:00Z`, locale, 'UTC', { dateStyle: undefined, day: 'numeric', month: 'short' }) || v;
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
  // Back/forward or a shared link can change ?q= while the page stays mounted: keep the box in step with the URL.
  const urlQ = sp.get('q') ?? '';
  useEffect(() => { if (urlQ !== debouncedQ) setQText(urlQ); /* eslint-disable-next-line */ }, [urlQ]);
  useEffect(() => { if ((sp.get('q') ?? '') !== debouncedQ) { set('q', debouncedQ || null); if (debouncedQ.trim()) track('search_performed'); } /* eslint-disable-next-line */ }, [debouncedQ]);

  const from = sp.get('from'); const to = sp.get('to');
  // Dates are read in an explicit time zone (manual choice, else the browser's); no location permission is ever requested.
  const tz = sp.get('tz') && TIMEZONES.includes(sp.get('tz')!) ? sp.get('tz')! : browserTz();
  const startAfter = sp.get('startAfter'); const startBefore = sp.get('startBefore');
  const params = {
    q: sp.get('q'), city: sp.get('city'), category: sp.get('category'),
    from: from ? localInputToIso(`${from}T00:00`, tz) : null,
    to: to ? localInputToIso(`${to}T23:59`, tz) : null,
    startAfter, startBefore,
    maxCost: sp.get('maxCost'),
    ...Object.fromEntries(BOOL_KEYS.map((k) => [k, sp.get(k) === 'true'])),
    // Ways to attend (§3). For online events, start-time windows are read in the viewer's zone (never sent elsewhere).
    attend: ATTEND.includes(sp.get('attend') as any) ? sp.get('attend') : null,
    ...(sp.get('attend') === 'online' ? { basis: 'viewer', tz } : {}),
    // "Also look online" (§3): an explicit widening of a city search; Back returns to the previous search.
    alsoOnline: sp.get('city') && sp.get('alsoOnline') === 'true' ? 'true' : null,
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

  // §3.1 Empty-search recovery: preview what one opt-in change would find. Nothing changes until the visitor chooses,
  // only that one condition changes, and Undo restores the previous search exactly.
  type Recovery = { total: number; options: { kind: string; count: number; patch: Record<string, string | null> }[]; kept: string[]; resources: { count: number; city: string } | null };
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [undo, setUndo] = useState<{ search: string; applied: string; label: string } | null>(null);
  const empty = !loading && !error && !!events && events.length === 0;
  useEffect(() => {
    if (!empty) { setRecovery(null); return; }
    track('zero_result_shown');
    const ac = new AbortController();
    get<Recovery>(`/events/recovery${key}`, ac.signal).then(setRecovery).catch(() => setRecovery(null));
    return () => ac.abort();
  }, [empty, key]);
  const applyRecovery = (o: Recovery['options'][number]) => {
    const prev = sp.toString(); const nx = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(o.patch)) { if (v === null) nx.delete(k); else nx.set(k, v); }
    if (o.patch.q === null) setQText('');
    setUndo({ search: prev, applied: nx.toString(), label: t(`discover.recovery.${o.kind}`, { n: o.count }) });
    track('zero_result_recovered');
    setSp(nx);
  };
  const undoRecovery = () => { if (!undo) return; const prev = new URLSearchParams(undo.search); setQText(prev.get('q') ?? ''); setSp(prev); setUndo(null); };

  const clearAll = () => { setQText(''); setSp(new URLSearchParams(), { replace: true }); };
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: t('discover.title'), url }); return; }
      await navigator.clipboard.writeText(url); setShared('copied');
    } catch (e) { if ((e as Error).name !== 'AbortError') setShared('failed'); }
    setTimeout(() => setShared(null), 2500);
  }
  // One removable chip per active filter, so each choice can be undone with one tap.
  const chips: { k: string; label: string }[] = [
    sp.get('q') && { k: 'q', label: `“${sp.get('q')}”` },
    sp.get('city') && { k: 'city', label: sp.get('city')! },
    sp.get('city') && sp.get('alsoOnline') === 'true' && { k: 'alsoOnline', label: t('discover.alsoOnlineChip') },
    sp.get('category') && { k: 'category', label: t(`categories.${sp.get('category')}`) },
    ATTEND.includes(sp.get('attend') as any) && { k: 'attend', label: t(`attend.format.${sp.get('attend')}`) },
    from && { k: 'from', label: `${t('discover.from')} ${day(from)}` },
    to && { k: 'to', label: `${t('discover.to')} ${day(to)}` },
    startAfter && { k: 'startAfter', label: `${t('discover.startAfter')} ${startAfter}` },
    startBefore && { k: 'startBefore', label: `${t('discover.startBefore')} ${startBefore}` },
    sp.get('maxCost') && { k: 'maxCost', label: t('discover.chip.maxCost', { n: sp.get('maxCost')! }) },
    ...BOOL_KEYS.map((k) => sp.get(k) === 'true' && { k, label: t(`discover.opt.${k}`) }),
    sp.get('tz') && { k: 'tz', label: tz },
  ].filter(Boolean) as { k: string; label: string }[];
  const removeChip = (k: string) => {
    if (k === 'q') setQText('');
    if (k === 'city') { const nx = new URLSearchParams(sp); nx.delete('city'); nx.delete('alsoOnline'); setSp(nx, { replace: true }); return; }
    set(k, null);
  };
  // Real alternatives when a chosen city has nothing: other cities with listed events, same country first.
  const cityQ = sp.get('city')?.trim().toLowerCase();
  // Defensive: never trust a row without a city name (online-only occurrences have none).
  const cityList = (cities.data?.cities ?? []).filter((c) => typeof c.city === 'string' && c.city);
  const homeCountry = cityList.find((c) => c.city.toLowerCase() === cityQ)?.country;
  const nearby = cityQ ? cityList.filter((c) => c.events > 0 && c.city.toLowerCase() !== cityQ)
    .sort((a, b) => Number(b.country === homeCountry) - Number(a.country === homeCountry) || b.events - a.events).slice(0, 5) : [];

  const activeCount = ['city', 'category', 'attend', 'from', 'to', 'startAfter', 'startBefore', 'maxCost', ...BOOL_KEYS].filter((k) => sp.get(k)).length;
  // Plain-language explanation of why these results are shown, built only from the filters the visitor chose.
  const why = [
    sp.get('city') && t('discover.why.city', { city: sp.get('city')! }),
    (from || to) && t('discover.why.dates', { tz }),
    (startAfter || startBefore) && t('discover.why.window', { from: startAfter ?? '00:00', to: startBefore ?? '23:59' }),
    sp.get('maxCost') && t('discover.why.budget', { n: sp.get('maxCost')! }),
    sp.get('accessible') === 'true' && t('discover.why.accessible'),
  ].filter(Boolean) as string[];

  // Offered only on a city search that is not already online-only; pushes a new history entry so Back restores the search.
  const alsoOnlineOffer = sp.get('city') && sp.get('attend') !== 'online' && sp.get('alsoOnline') !== 'true' ? (
    <div className="mt-5"><button type="button" className="btn btn-outline btn-sm" data-testid="also-online" onClick={() => { const nx = new URLSearchParams(sp); nx.set('alsoOnline', 'true'); if (empty) track('zero_result_recovered'); setSp(nx); }}>
      <Globe2 size={16} aria-hidden />{t('discover.alsoOnline')}</button></div>) : null;

  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('discover.title')} subtitle={t('discover.subtitle')} />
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
            {/* Format sits next to the date (§5): one compact, reversible radio group; "Any" clears it. */}
            <fieldset data-testid="format-control">
              <legend className="label mb-1.5">{t('attend.filter')}</legend>
              <div className="flex flex-wrap gap-2">
                {(['', ...ATTEND] as const).map((a) => {
                  const on = (sp.get('attend') ?? '') === a;
                  const Icon = a === 'online' ? Globe2 : a === 'in_person' ? MapPin : null;
                  return (
                    <label key={a || 'any'} className={`chip cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${on ? 'is-active' : ''}`}>
                      <input type="radio" name="f-attend" value={a} className="sr-only" checked={on} onChange={() => set('attend', a || null)} />
                      {Icon && <Icon size={14} aria-hidden />}{a ? t(`attend.format.${a}`) : t('attend.any')}
                    </label>
                  );
                })}
              </div>
              {sp.get('attend') === 'online' && <p className="hint mt-1">{t('attend.basisViewer')}</p>}
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-2 items-end">
              <legend className="label mb-1.5">{t('discover.window')}</legend>
              <div className="field"><label className="hint" htmlFor="f-after">{t('discover.startAfter')}</label>
                <input id="f-after" type="time" step={900} className="input !px-2" value={startAfter ?? ''} onChange={(e) => set('startAfter', e.target.value || null)} /></div>
              <div className="field"><label className="hint" htmlFor="f-before">{t('discover.startBefore')}</label>
                <input id="f-before" type="time" step={900} className="input !px-2" value={startBefore ?? ''} onChange={(e) => set('startBefore', e.target.value || null)} /></div>
              <p className="hint col-span-2">{t('discover.windowHint')}</p>
            </fieldset>
            <div className="field">
              <label className="label" htmlFor="f-tz">{t('discover.timezone')}</label>
              <select id="f-tz" className="input" value={tz} onChange={(e) => set('tz', e.target.value === browserTz() ? null : e.target.value)}>
                {(TIMEZONES.includes(tz) ? TIMEZONES : [tz, ...TIMEZONES]).map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
              <p className="hint">{t('discover.timezoneHint')}</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="f-cost">{t('discover.maxCost')}</label>
              <input id="f-cost" type="number" min={0} step={1} inputMode="numeric" className="input" aria-describedby="f-cost-hint" value={sp.get('maxCost') ?? ''} onChange={(e) => set('maxCost', e.target.value || null)} />
              <p id="f-cost-hint" className="hint">{t('discover.maxCostHint')}</p>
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
            {activeCount > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={clearAll}>{t('common.clearFilters')}</button>}
          </form>
        </aside>
        <section aria-busy={loading}>
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-3" data-testid="filter-chips">
              <ul className="contents" aria-label={t('discover.activeFilters')}>
                {chips.map((c) => (
                  <li key={c.k}>
                    <button type="button" className="chip" onClick={() => removeChip(c.k)} aria-label={t('discover.removeFilter', { label: c.label })}>
                      <span className="max-w-[16rem] truncate">{c.label}</span><X size={14} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearAll}>{t('discover.resetAll')}</button>
              <button type="button" className="btn btn-outline btn-sm ml-auto" onClick={share} data-testid="share-filters">
                <Link2 size={16} aria-hidden />{t('discover.shareLink')}
              </button>
              <span role="status" className="text-[14px] text-sub basis-full sm:basis-auto sm:order-last">{shared === 'copied' ? t('discover.linkCopied') : shared === 'failed' ? t('discover.linkFailed') : ''}</span>
            </div>
          )}
          <div aria-live="polite">
          {loading && !events ? <Loading rows={4} /> : error && !events ? <ErrorState error={error} onRetry={() => setN((x) => x + 1)} /> : events && events.length ? (
            <>
              <p className="text-sub text-[14px] mb-1">{t('discover.count', { n: events.length })}{more ? '+' : ''}</p>
              {why.length > 0 && <p className="text-[14px] mb-3" data-testid="why">{t('discover.why.lead')} {why.join(' · ')}. <span className="text-sub">{t('discover.why.unknowns')}</span></p>}
              {why.length === 0 && <p className="hint mb-3">{t('discover.guestHint')}</p>}
              <p className="text-[14px] mb-3"><Link to={`/concierge?tab=shortlist${sp.get('city') ? `&city=${encodeURIComponent(sp.get('city')!)}` : ''}`} className="link">{t('practical.shortlistTitle')}</Link></p>
              {(() => {
                const local = events.filter((e) => !e.remote); const remote = events.filter((e) => e.remote);
                return <>
                  {local.length > 0 && <EventGrid events={local} />}
                  {remote.length > 0 && <section className="mt-6" aria-labelledby="disc-remote-h" data-testid="remote-results">
                    <h2 id="disc-remote-h" className="font-bold text-[15px] mb-1 flex items-center gap-1.5"><Globe2 size={16} aria-hidden />{t('discover.remoteTitle')}</h2>
                    <p className="hint mb-3">{t('discover.remoteHint')}</p>
                    <EventGrid events={remote} />
                  </section>}
                </>;
              })()}
              {alsoOnlineOffer}
              {more && <div className="mt-5 text-center"><button type="button" className="btn btn-outline" onClick={loadMore}>{t('common.showMore')}</button></div>}
            </>
          ) : (
            <Empty icon={<CalendarSearch size={28} />} title={activeCount || sp.get('q') ? t('discover.noMatch') : t('home.noEventsTitle')}
              body={t('discover.noMatchBody')}
              action={<div className="flex flex-wrap gap-2 justify-center">
                {(activeCount > 0 || sp.get('q')) && <button type="button" className="btn btn-outline" onClick={clearAll}>{t('common.clearFilters')}</button>}
                <Link to="/concierge" className="btn btn-outline">{t('discover.askConcierge')}</Link>
                <Link to="/organize/events/new" className="btn btn-primary">{t('home.organiserCta')}</Link>
              </div>} />
          )}
          {undo && sp.toString() === undo.applied && <p role="status" className="text-[14px] mt-3 mb-1" data-testid="recovery-applied">{t('discover.recoveryApplied', { label: undo.label })}{' '}
            <button type="button" className="link" onClick={undoRecovery}>{t('discover.recoveryUndo')}</button></p>}
          {empty && recovery && (
            <div className="mt-5 card p-4" data-testid="recovery">
              {chips.length > 0 && <p className="text-[14px] mb-2">{t('discover.recoveryReason', { n: chips.length })}</p>}
              {recovery.options.length > 0 ? <>
                <p className="font-bold text-[15px] mb-2">{t('discover.recoveryPrimary')}</p>
                <button type="button" className="btn btn-primary btn-sm" data-testid="recovery-primary" onClick={() => applyRecovery(recovery.options[0])}>
                  {recovery.options[0].kind === 'online' && <Globe2 size={16} aria-hidden />}{t(`discover.recovery.${recovery.options[0].kind}`, { n: recovery.options[0].count })}</button>
                {recovery.options.length > 1 && <>
                  <p className="text-[14px] text-sub mt-3 mb-2">{t('discover.recoveryOther')}</p>
                  <ul className="flex flex-wrap gap-2">{recovery.options.slice(1).map((o) => (
                    <li key={o.kind}><button type="button" className="btn btn-outline btn-sm" data-testid={`recovery-${o.kind}`} onClick={() => applyRecovery(o)}>{t(`discover.recovery.${o.kind}`, { n: o.count })}</button></li>))}
                  </ul></>}
              </> : <p className="text-[14px]">{t('discover.recoveryNone')} <Link to="/capture" className="link">{t('discover.recoverySuggest')}</Link></p>}
              {recovery.kept.length > 0 && <p className="hint mt-3">{t('discover.recoveryKept')}</p>}
              {recovery.resources && <p className="text-[14px] mt-3"><Link to={`/cities/${encodeURIComponent(recovery.resources.city)}`} className="link" onClick={() => track('zero_result_recovered')}>{t('discover.recoveryResources', { n: recovery.resources.count })}</Link></p>}
            </div>
          )}
          {empty && !recovery && alsoOnlineOffer}
          {!loading && events && <WatchSearch key={key} sp={sp} />}
          {!loading && events && events.length === 0 && nearby.length > 0 && (
            <div className="mt-5" data-testid="nearby-cities">
              <p className="font-bold text-[15px] mb-2">{t('discover.nearbyTitle')}</p>
              <ul className="flex flex-wrap gap-2">
                {nearby.map((c) => (
                  <li key={`${c.city}-${c.country}`}>
                    <button type="button" className="chip" onClick={() => set('city', c.city)}>
                      <MapPin size={14} aria-hidden />{c.city} <span className="text-sub">({c.events})</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          </div>
        </section>
      </div>
    </div>
  );
}
