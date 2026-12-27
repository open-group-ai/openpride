import { Anywhere } from '../components/Anywhere';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { Bell, CalendarSearch, Globe2, Link2, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { EVENT_CATEGORIES } from '@openpride/shared';
import { ATTEND, PRIVATE_KEYS, changedFilters, loadResults, privateFilters, publicFilters, recover, rememberedFilters, type Recovery, type Results } from '../lib/discoveryFilters';
import { browserTz, fmtDate, presetRange, TIMEZONES } from '../lib/format';
import { useApp } from '../lib/app';
import { useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import { EventGrid } from '../components/EventCard';
import { Empty, ErrorState, Loading } from '../components/ui';
import { ExploreNav } from '../components/ExploreNav';
import { CityTile } from '../components/CityTile';
import { ResourceTile, nearestResources } from '../components/ResourceTile';
import type { Resource } from '../lib/types';
import { track } from '../lib/analytics';
import { WatchSearch } from '../components/SavedSearch';
import { SearchSuggest } from '../components/SearchSuggest';

const BOOL_KEYS = ['free', 'family', 'alcoholFree', 'accessible'] as const;

export default function Discover() {
  const { t, locale } = useApp();
  useDocumentTitle(t('discover.title'));
  const day = (v: string) => fmtDate(`${v}T12:00:00Z`, locale, 'UTC', { dateStyle: undefined, day: 'numeric', month: 'short' }) || v;
  const [url, writeUrl] = useSearchParams();
  const { key: entry, state } = useLocation();
  const arrival = useNavigationType();
  const remembered = rememberedFilters(state);
  // Honor older inbound links once, then remove private fields from the address bar.
  const [device, setDevice] = useState(() => new URLSearchParams(PRIVATE_KEYS.some(k => url.has(k)) ? url : remembered));
  const sp = publicFilters(url);
  for (const k of PRIVATE_KEYS) {
    const value = url.get(k) ?? device.get(k);
    if (value) sp.set(k, value);
  }
  useEffect(() => {
    if (PRIVATE_KEYS.some(k => url.has(k))) {
      setDevice(new URLSearchParams(url));
      writeUrl(publicFilters(url), { replace: true, preventScrollReset: true, state: { filters: privateFilters(url) } });
    }
  }, [url, writeUrl]);
  // Back, Forward and reload bring back what this entry was showing. Only the browser's own history holds it.
  useEffect(() => {
    if (arrival === 'POP' && !PRIVATE_KEYS.some(k => url.has(k))) setDevice(new URLSearchParams(remembered));
    // Only when the entry changes, so typing is never overwritten.
  }, [entry]);
  const chosen = privateFilters(sp);
  useEffect(() => {
    if (chosen === remembered || PRIVATE_KEYS.some(k => url.has(k))) return;
    const timer = setTimeout(() => writeUrl(publicFilters(url), { replace: true, preventScrollReset: true, state: { filters: chosen } }), 350);
    return () => clearTimeout(timer);
  }, [chosen, remembered, url, writeUrl]);
  const qText = sp.get('q') ?? '';
  const debouncedQ = useDebounced(qText, 350);
  useEffect(() => { if (debouncedQ.trim()) track('search_performed'); }, [debouncedQ]);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const results = useRef<HTMLElement>(null);
  const dismissFilters = (apply: boolean) => {
    setShowFilters(false);
    requestAnimationFrame(() => {
      const target = apply ? results.current : filterToggle.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start' });
    });
  };
  const [showFilters, setShowFilters] = useState(false);
  // Real listings only: suggest a city by its real events, or two empty cities keep pointing at each other.
  const cities = useQuery<{ cities: { city: string; country: string; events: number }[] }>(sp.get('real') === 'true' ? '/cities?real=true' : '/cities');

  const setSp = (next: URLSearchParams, opts?: { replace: boolean }) => {
    setDevice(next);
    const safe = publicFilters(next);
    if (safe.toString() !== url.toString()) writeUrl(safe, { ...opts, state: { filters: privateFilters(next) } });
  };
  const set = (k: string, v: string | null) => setSp(changedFilters(sp, {
    [k]: v || null, ...((k === 'attend' || (k === 'city' && !v)) ? { alsoOnline: null } : {}),
  }), { replace: true });
  const from = sp.get('from'); const to = sp.get('to');
  const tz = sp.get('tz') && TIMEZONES.includes(sp.get('tz')!) ? sp.get('tz')! : browserTz();
  const startAfter = sp.get('startAfter'); const startBefore = sp.get('startBefore');
  const key = sp.toString();
  const [result, setResult] = useState<{ key: string; data?: Results; error?: unknown }>();
  const [n, setN] = useState(0);
  const [paging, setPaging] = useState(false);
  const request = useRef<AbortController | null>(null);
  const current = result?.key === key ? result : undefined;
  const events = current?.data?.events;
  const more = current?.data?.more;
  const error = current?.error;
  const loading = !current;
  useEffect(() => {
    if (debouncedQ !== qText) return;
    const ac = new AbortController();
    request.current = ac;
    setResult(undefined);
    setPaging(false);
    loadResults(new URLSearchParams(key), ac.signal)
      .then(data => { if (!ac.signal.aborted) setResult({ key, data }); })
      .catch(error => { if (!ac.signal.aborted) setResult({ key, error }); });
    return () => ac.abort();
  }, [key, n, debouncedQ, qText]);

  async function loadMore() {
    const ac = request.current;
    if (paging || !current?.data || !ac || ac.signal.aborted) return;
    setPaging(true);
    try {
      const data = await loadResults(sp, ac.signal, current.data);
      if (!ac.signal.aborted) setResult({ key, data });
    } catch (error) {
      if (!ac.signal.aborted) setResult({ ...current, error });
    } finally {
      if (!ac.signal.aborted) setPaging(false);
    }
  }

  const [preview, setPreview] = useState<{ key: string; data?: Recovery; error?: unknown }>();
  const recovery = preview?.key === key ? preview.data : undefined;
  const [undo, setUndo] = useState<{ search: string; applied: string; label: string } | null>(null);
  const empty = !loading && !error && !more && !events?.some(e => e.status === 'published');
  useEffect(() => {
    if (!empty) { setPreview(undefined); return; }
    track('zero_result_shown');
    const ac = new AbortController();
    recover(new URLSearchParams(key), ac.signal)
      .then(data => { if (!ac.signal.aborted) setPreview({ key, data }); })
      .catch(error => { if (!ac.signal.aborted) setPreview({ key, error }); });
    return () => ac.abort();
  }, [empty, key]);
  const applyRecovery = (o: Recovery['options'][number]) => {
    const nx = changedFilters(sp, o.patch);
    setUndo({ search: key, applied: nx.toString(), label: t(`discover.recovery.${o.kind}`, { n: o.count }) });
    track('zero_result_recovered');
    setSp(nx);
  };
  const undoRecovery = () => { if (undo) setSp(new URLSearchParams(undo.search)); setUndo(null); };
  const clearAll = () => setSp(new URLSearchParams(), { replace: true });
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null);
  async function share() {
    const link = new URL(window.location.pathname, window.location.origin);
    link.search = publicFilters(sp).toString();
    const url = link.href;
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
    sp.get('cancelled') === 'true' && { k: 'cancelled', label: t('event.includeCancelled') },
    ...BOOL_KEYS.map((k) => sp.get(k) === 'true' && { k, label: t(`discover.opt.${k}`) }),
    sp.get('tz') && { k: 'tz', label: tz },
  ].filter(Boolean) as { k: string; label: string }[];
  const removeChip = (k: string) => {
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

  const activeCount = ['city', 'category', 'attend', 'from', 'to', 'startAfter', 'startBefore', 'maxCost', 'cancelled', ...BOOL_KEYS].filter((k) => sp.get(k)).length;
  // Plain-language explanation of why these results are shown, built only from the filters the visitor chose.
  const why = [
    sp.get('city') && t('discover.why.city', { city: sp.get('city')! }),
    (from || to) && t('discover.why.dates', { tz }),
    (startAfter || startBefore) && t('discover.why.window', { from: startAfter ?? '00:00', to: startBefore ?? '23:59' }),
    sp.get('maxCost') && t('discover.why.budget', { n: sp.get('maxCost')! }),
    sp.get('accessible') === 'true' && t('discover.why.accessible'),
  ].filter(Boolean) as string[];

  // Offered only on a city search that is not already online-only; pushes a new history entry so Back restores the search.
  const alsoOnlineOffer = sp.get('city') && !sp.get('attend') && sp.get('alsoOnline') !== 'true' ? (
    <div className="mt-5"><button type="button" className="btn btn-outline btn-sm" data-testid="also-online" onClick={() => { const nx = new URLSearchParams(sp); nx.set('alsoOnline', 'true'); if (empty) track('zero_result_recovered'); setSp(nx); }}>
      <Globe2 size={16} aria-hidden />{t('discover.alsoOnline')}</button></div>) : null;

  return (
    <div className="container-op">
      <ExploreNav />
      <header className="pt-5 pb-4 sm:pt-8">
        <h1 className="text-[28px] sm:text-[36px] font-extrabold">{t('discover.title')}</h1>
      </header>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1 sm:max-w-xl">
            <Search size={18} aria-hidden className="absolute z-10 left-4 top-1/2 -translate-y-1/2 text-sub pointer-events-none" />
            <label htmlFor="disc-q" className="sr-only">{t('discover.search')}</label>
            <SearchSuggest value={qText} onChange={(v) => set('q', v)} describedBy="disc-private" placeholder={t('discover.searchPlaceholder')}
              cities={cities.data?.cities.map((c) => c.city) ?? []} onApply={(patch) => setSp(changedFilters(sp, patch), { replace: true })} />
          </div>
          <button type="button" ref={filterToggle} className="btn btn-outline scroll-mt-24 !min-h-[48px]" aria-expanded={showFilters} aria-controls="disc-filters" onClick={() => setShowFilters((s) => !s)}>
            <SlidersHorizontal size={18} aria-hidden /><span className="max-[459px]:sr-only">{t('common.filters')}</span>{activeCount > 0 && <span className="badge badge-accent">{activeCount}</span>}
          </button>
        </div>
        <p id="disc-private" className="sr-only">{t('discover.onDevice')}</p>
        <QuickRow sp={sp} setSp={setSp} />
      </div>
      <div className="grid gap-6 mt-5">
        <aside id="disc-filters" onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) dismissFilters(false); }} className={showFilters ? 'block' : 'hidden'} aria-label={t('common.filters')}>
          <form className="card card-shadow p-5 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 items-start [&>*]:min-w-0" onSubmit={(e) => { e.preventDefault(); dismissFilters(true); }}>
            <button type="button" className="btn btn-outline justify-self-end sm:col-span-2 lg:col-span-3" onClick={() => dismissFilters(false)}>
              <X size={18} aria-hidden />{t('common.close')}
            </button>
            <div className="field">
              <label className="label" htmlFor="f-city">{t('common.city')}</label>
              <input id="f-city" className="input" list="city-list" maxLength={80} value={sp.get('city') ?? ''} onChange={(e) => set('city', e.target.value || null)} placeholder={t('discover.anyCity')} />
              <datalist id="city-list">{cities.data?.cities.map((c) => <option key={`${c.city}-${c.country}`} value={c.city}>{`${c.city} (${c.events})`}</option>)}</datalist>
            </div>
            <div className="field">
              <label className="label" htmlFor="f-cat">{t('discover.category')}</label>
              <select id="f-cat" className="input" value={sp.get('category') ?? ''} onChange={(e) => set('category', e.target.value || null)}>
                <option value="">{t('common.all')}</option>
                {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
              </select>
            </div>
            <fieldset className="grid min-w-0 grid-cols-1 gap-2">
              <legend className="label mb-1.5">{t('discover.dates')}</legend>
              <div className="field min-w-0"><label className="hint" htmlFor="f-from">{t('discover.from')}</label>
                <input id="f-from" type="date" className="input min-w-0 !px-2" value={from ?? ''} onChange={(e) => set('from', e.target.value || null)} /></div>
              <div className="field min-w-0"><label className="hint" htmlFor="f-to">{t('discover.to')}</label>
                <input id="f-to" type="date" className="input min-w-0 !px-2" value={to ?? ''} min={from ?? undefined} onChange={(e) => set('to', e.target.value || null)} /></div>
            </fieldset>
            <label className="flex gap-2 py-2 items-center">
              <input type="checkbox" checked={sp.get('dates') === 'all'} onChange={e => set('dates', e.target.checked ? 'all' : null)} />
              {t('event.allMatchingDates')}
            </label>
            <label className="flex gap-2 py-2 items-center">
              <input type="checkbox" checked={sp.get('cancelled') === 'true'} onChange={e => set('cancelled', e.target.checked ? 'true' : null)} />
              {t('event.includeCancelled')}
            </label>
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
            <fieldset className="grid min-w-0 grid-cols-1 gap-2 items-end">
              <legend className="label mb-1.5">{t('discover.window')}</legend>
              <div className="field min-w-0"><label className="hint" htmlFor="f-after">{t('discover.startAfter')}</label>
                <input id="f-after" type="time" step={900} className="input !px-2" value={startAfter ?? ''} onChange={(e) => set('startAfter', e.target.value || null)} /></div>
              <div className="field min-w-0"><label className="hint" htmlFor="f-before">{t('discover.startBefore')}</label>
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
              <input id="f-cost" type="number" min={0} max={10000} step={0.01} inputMode="decimal" className="input" aria-describedby="f-cost-hint" value={sp.get('maxCost') ?? ''} onChange={(e) => set('maxCost', e.target.value || null)} />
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
            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3 justify-end">
              {activeCount > 0 && <button type="button" className="btn btn-ghost" onClick={clearAll}>{t('common.clearFilters')}</button>}
              <button type="submit" className="btn btn-primary">{t('common.applyFilters')}</button>
            </div>
          </form>
        </aside>
        <section ref={results} tabIndex={-1} className="scroll-mt-24" aria-busy={loading || paging}>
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
              <button type="button" className="btn btn-outline btn-sm ml-auto" onClick={share} data-testid="share-filters" aria-describedby="disc-private" disabled={!publicFilters(sp).size}>
                <Link2 size={16} aria-hidden />{t('discover.shareLink')}
              </button>
              <span role="status" className="text-[14px] text-sub basis-full sm:basis-auto sm:order-last">{shared === 'copied' ? t('discover.linkCopied') : shared === 'failed' ? t('discover.linkFailed') : ''}</span>
            </div>
          )}
          <div aria-live="polite">
          {loading ? <Loading rows={4} /> : error && !events ? <ErrorState error={error} onRetry={() => setN((x) => x + 1)} /> : events && events.length ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
                <p className="font-semibold text-[15px]">{t('discover.count', { n: events.length })}{more ? '+' : ''}{why.length > 0 && <span className="font-normal text-sub text-[14px]" data-testid="why"> · {why.join(' · ')}</span>}</p>
                <Link to={`/concierge?tab=shortlist${sp.get('city') ? `&city=${encodeURIComponent(sp.get('city')!)}` : ''}`} className="link text-[14px]">{t('practical.shortlistTitle')}</Link>
              </div>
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
              {!empty && alsoOnlineOffer}

            </>
          ) : more ? <p role="status">{t('discover.morePages')}</p> : (
            activeCount || qText ? <Empty icon={<CalendarSearch size={28} />} title={t('discover.noMatch')} action={<Anywhere preview={false} />} /> : <NothingListed />
          )}
          {error && events ? <ErrorState error={error} onRetry={loadMore} /> : more && <div className="mt-5 text-center">
            <button type="button" className="btn btn-outline" disabled={paging} onClick={loadMore}>{t('common.showMore')}</button>
          </div>}
          {undo && sp.toString() === undo.applied && <p role="status" className="text-[14px] mt-3 mb-1" data-testid="recovery-applied">{t('discover.recoveryApplied', { label: undo.label })}{' '}
            <button type="button" className="link" onClick={undoRecovery}>{t('discover.recoveryUndo')}</button></p>}
          {empty && recovery && (recovery.options.length > 0 || !!recovery.resources) && (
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
              </> : null}
              {recovery.kept.length > 0 && <p className="hint mt-3">{t('discover.recoveryKept')}</p>}
              {recovery.resources && <p className="text-[14px] mt-3"><Link to={`/cities/${encodeURIComponent(recovery.resources.city)}`} className={recovery.options.length ? 'link' : 'btn btn-primary btn-sm'} onClick={() => track('zero_result_recovered')}>{t('discover.recoveryResources', { n: recovery.resources.count })}</Link></p>}
            </div>
          )}
          {empty && !recovery && (preview?.key === key && preview.error
            ? <ErrorState error={preview.error} onRetry={() => setN(x => x + 1)} /> : <Loading rows={1} />)}
          {!loading && events && <WatchSearch key={key} sp={publicFilters(sp)} primary={empty && !!recovery && !recovery.options.length && !recovery.resources} />}
          {empty && nearby.length > 0 && (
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

/** Nothing is listed anywhere yet: offer an alert and what already works, instead of an empty box. */
function NothingListed() {
  const { t, user, locale } = useApp();
  const resources = useQuery<{ resources: Resource[] }>('/resources');
  const near = nearestResources(resources.data?.resources ?? [], locale, 3);
  return (
    <div className="flex flex-col gap-8" data-testid="nothing-listed">
      <section className="card bg-accent-soft border-accent-line p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="w-14 h-14 shrink-0 rounded-[18px] bg-accent text-accent-ink flex items-center justify-center" aria-hidden><CalendarSearch size={26} /></span>
        <div className="min-w-0 flex-1"><h2 className="text-[20px] font-extrabold">{t('home.noEventsTitle')}</h2><p className="text-sub mt-0.5">{t('home.noEventsBody')}</p></div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link className="btn btn-primary" to={user ? '/welcome?next=%2Fdiscover' : `/signup?next=${encodeURIComponent('/discover')}`}><Bell size={18} aria-hidden />{t('landing.getAlerts')}</Link>
          <Link className="btn btn-outline" to="/me/inbox"><Link2 size={18} aria-hidden />{t('landing.dropChip')}</Link>
        </div>
      </section>
      {near.length > 0 && <section>
        <h2 className="text-[20px] font-bold mb-3">{t('landing.support')}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{near.map((r) => <li key={r.id}><ResourceTile r={r} /></li>)}</ul>
      </section>}
      <section>
        <h2 className="text-[20px] font-bold mb-3">{t('landing.cities')}</h2>
        <ul className="grid gap-4 sm:grid-cols-2">{(['lisboa', 'porto'] as const).map((c) => <li key={c}><CityTile city={c} to={`/cities/${c}`} note={t('cities.guideSoon')} /></li>)}</ul>
      </section>
    </div>
  );
}

/** One-tap city and date choices above results; each toggles a single filter and keeps the others. */
function QuickRow({ sp, setSp }: { sp: URLSearchParams; setSp: (n: URLSearchParams, o?: { replace: boolean }) => void }) {
  const { t } = useApp();
  const today = presetRange('today'), weekend = presetRange('weekend');
  const city = sp.get('city');
  const range = (r: { from?: string; to?: string }) => sp.get('from') === r.from && sp.get('to') === r.to;
  const toggle = (patch: Record<string, string | null>, on: boolean) => {
    const nx = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (on || v == null) nx.delete(k); else nx.set(k, v); }
    if ('city' in patch) nx.delete('alsoOnline');
    setSp(nx, { replace: true });
  };
  const items: { key: string; label: string; on: boolean; patch: Record<string, string | null>; icon?: typeof MapPin }[] = [
    { key: 'lisboa', label: 'Lisboa', on: city === 'Lisboa', patch: { city: 'Lisboa' }, icon: MapPin },
    { key: 'porto', label: 'Porto', on: city === 'Porto', patch: { city: 'Porto' }, icon: MapPin },
    { key: 'today', label: t('landing.today'), on: range(today), patch: { from: today.from!, to: today.to! } },
    { key: 'weekend', label: t('landing.weekend'), on: range(weekend), patch: { from: weekend.from!, to: weekend.to! } },
    { key: 'free', label: t('landing.free'), on: sp.get('free') === 'true', patch: { free: 'true' } },
    { key: 'online', label: t('landing.online'), on: sp.get('attend') === 'online', patch: { attend: 'online' }, icon: Globe2 },
  ];
  return (
    <ul className="tabbar -mx-4 px-4 sm:mx-0 sm:px-0" aria-label={t('landing.quick')}>
      {items.map((i) => (
        <li key={i.key}><button type="button" className="chip" aria-pressed={i.on} onClick={() => toggle(i.patch, i.on)}>
          {i.icon && <i.icon size={14} aria-hidden />}{i.label}</button></li>
      ))}
    </ul>
  );
}
