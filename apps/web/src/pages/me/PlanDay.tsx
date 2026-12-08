import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, MapPin, Navigation, WifiOff } from 'lucide-react';
import { dayItinerary, directionsUrl, offlineExpiry, offlineViewUsable, type DayStop } from '@openpride/shared';
import { useApp } from '../../lib/app';
import { browserTz, fmtDateTime, fmtRelative, fmtTime } from '../../lib/format';
import type { PlanDetail, PlanItem } from '../../lib/types';

/**
 * Day-of companion (OP-EVO-2026-12-08-01): the next stop of a confirmed plan, with one action per state,
 * plus a memory-only offline view. Nothing is written to browser storage: browser storage cannot meet the
 * account-isolation boundary, so the view lasts only while this tab keeps the plan loaded.
 */

type Stop = DayStop<{ id: string; starts_at: string | null; ends_at: string | null; timezone: string; state: string; item: PlanItem }>;

export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

/** Re-check the plan when the connection returns and say whether it changed meanwhile. */
export function useReconnect(d: PlanDetail | null, reload: () => void, toast: (m: string, k?: 'ok' | 'error') => void, t: (k: string) => string) {
  const online = useOnline();
  const was = useRef(online);
  const revAtDrop = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!online && was.current) revAtDrop.current = d?.plan.revision;
    if (online && !was.current) reload();
    was.current = online;
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!online || revAtDrop.current === undefined || !d) return;
    toast(d.plan.revision !== revAtDrop.current ? t('day.changedSince') : t('day.backOnline'), 'ok');
    revAtDrop.current = undefined;
  }, [d, online]); // eslint-disable-line react-hooks/exhaustive-deps
  return online;
}

const statusKey: Record<Stop['status'], string> = { past: 'day.statusPast', now: 'day.statusNow', next: 'day.statusNext', later: 'day.statusLater', cancelled: 'day.statusCancelled', untimed: 'plan.noTime' };

function stopsOf(d: PlanDetail): Stop[] {
  const tz = d.plan.timezone || browserTz();
  return dayItinerary(d.items.map((i) => ({
    id: i.id, starts_at: i.starts_at ?? i.event_starts_at, ends_at: i.ends_at ?? i.event_ends_at, timezone: i.timezone || tz,
    state: i.event_status === 'cancelled' ? 'cancelled' : (i.continuity?.state ?? 'ok'), item: i,
  })), Date.now()).stops as Stop[];
}

export function OfflineBanner({ d, online }: { d: PlanDetail; online: boolean }) {
  const { t, locale } = useApp();
  if (online) return null;
  const checked = d.checked_at ?? new Date().toISOString();
  return (
    <div role="status" className="card p-3 mt-4 flex items-start gap-2 border-warn bg-warn-soft text-[14px]">
      <WifiOff size={18} className="shrink-0 mt-0.5" aria-hidden />
      <span>{t('day.offline', { time: fmtTime(checked, locale) })}</span>
    </div>
  );
}

/** Whether a memory-only offline view may still be shown (server time window, safe against clock changes). */
export function offlineStillUsable(d: PlanDetail) {
  const checkedAt = Date.parse(d.checked_at ?? '');
  const stops = stopsOf(d);
  return offlineViewUsable({ checkedAt, expiresAt: offlineExpiry(stops, checkedAt) }, Date.now());
}

export function NextStop({ d, online }: { d: PlanDetail; online: boolean }) {
  const { t, locale } = useApp();
  const [tick, setTick] = useState(0);
  // Re-derive statuses every minute so "now" and "next" advance without a refetch.
  useEffect(() => { const h = window.setInterval(() => setTick((x) => x + 1), 60_000); return () => window.clearInterval(h); }, []);
  const stops = useMemo(() => stopsOf(d), [d, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const timed = stops.filter((s) => s.start != null);
  if (!d.items.length) return null;
  const focus = stops.find((s) => s.status === 'now') ?? stops.find((s) => s.status === 'next') ?? null;
  const previous = [...stops].reverse().find((s) => s.status === 'past') ?? null;
  const night = focus?.day ?? previous?.day ?? null;
  const tonight = night ? timed.filter((s) => s.day === night) : [];
  const userTz = browserTz();

  const scrollTo = (id: string) => document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

  let body;
  if (!timed.length) body = <p className="text-sub">{t('day.nothingTimed')}</p>;
  else if (!focus) body = <p className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} className="text-ok" aria-hidden />{t('day.allDone')}</p>;
  else {
    const i = focus.item;
    const to = i.kind === 'event' && i.slug ? `/events/${i.slug}` : i.kind === 'place' && i.slug ? `/places/${i.slug}` : null;
    const venue = i.venue_name ?? i.place_address;
    const dir = directionsUrl({ venue, city: i.city });
    const changed = focus.state === 'changed';
    const checked = i.last_verified_at;
    body = (
      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-bold uppercase tracking-wide text-accent">{focus.status === 'now' ? t('day.now') : t('day.title')}</p>
        <p className="text-[22px] font-extrabold leading-tight break-words">{to ? <Link to={to} className="hover:underline">{i.title}</Link> : (i.title ?? i.note)}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
          <span className="inline-flex items-center gap-1 font-semibold"><Clock size={15} aria-hidden />{fmtDateTime(focus.starts_at, locale, focus.timezone)}</span>
          {focus.timezone !== userTz && <span className="text-sub text-[13px]">{t('day.tzNote', { tz: focus.timezone })}</span>}
        </p>
        <p className="text-[15px] inline-flex items-start gap-1 min-w-0">
          <MapPin size={15} className="shrink-0 mt-0.5" aria-hidden />
          <span className="break-words">{venue ? [venue, i.city].filter(Boolean).join(', ') : t('day.locationUnknown')}</span>
        </p>
        {changed && <p className="inline-flex items-center gap-1 text-[14px] font-semibold text-warn"><AlertTriangle size={15} aria-hidden />{t('plan.continuity.stateChanged')}</p>}
        <p className="text-sub text-[13px] flex flex-wrap gap-x-3">
          <span>{checked ? t('day.sourceChecked', { when: fmtRelative(checked, locale) }) : t('day.notChecked')}</span>
          {i.source_url && <a href={i.source_url} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1">{t('day.source')}<ExternalLink size={12} aria-hidden /></a>}
        </p>
        <div className="flex flex-wrap gap-2 mt-1">
          {changed && online
            ? <button type="button" className="btn btn-primary" onClick={() => scrollTo(i.id)}><AlertTriangle size={18} aria-hidden />{t('day.reviewChange')}</button>
            : dir
              ? <a href={dir} target="_blank" rel="noopener noreferrer" className="btn btn-primary"><Navigation size={18} aria-hidden />{t('day.directions')}</a>
              : i.source_url && <a href={i.source_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary"><ExternalLink size={18} aria-hidden />{t('day.source')}</a>}
        </div>
      </div>
    );
  }

  return (
    <section id="next-stop" aria-labelledby="next-stop-h" className="card p-5 mb-6 flex flex-col gap-4 scroll-mt-20">
      <h2 id="next-stop-h" className="sr-only">{t('day.title')}</h2>
      {body}
      {tonight.length > 1 && (
        <div className="border-t border-line pt-3">
          <p className="label mb-2">{t('day.night')}</p>
          <ol className="flex flex-col gap-1">
            {tonight.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => scrollTo(s.id)} aria-current={s.id === focus?.id ? 'step' : undefined}
                  className={`w-full text-left flex items-center gap-2 sm:gap-3 rounded-lg px-2 py-1.5 hover:bg-bg2 ${s.id === focus?.id ? 'bg-bg2 font-semibold' : ''}`}>
                  <span className="tabular-nums text-[14px] whitespace-nowrap shrink-0 min-w-[3.25rem]">{fmtTime(s.starts_at, locale, s.timezone)}</span>
                  <span className={`flex-1 min-w-0 truncate text-[15px] ${s.status === 'cancelled' || s.status === 'past' ? 'text-sub' : ''} ${s.status === 'cancelled' ? 'line-through' : ''}`}>{s.item.title ?? s.item.note}</span>
                  <span className={`badge shrink-0 ${s.status === 'now' || s.status === 'next' ? 'badge-accent' : s.status === 'cancelled' ? 'badge-danger' : ''}`}>{t(statusKey[s.status])}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
