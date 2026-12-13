import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Accessibility, Baby, Columns3, CupSoda, Globe2, MapPin } from 'lucide-react';
import { useApp } from '../lib/app';
import { dayParts, fmtDateTime, fmtMoney } from '../lib/format';
import type { EventItem } from '../lib/types';
import { DemoBadge } from './ui';
import { toggleCompare, useCompare } from '../lib/compare';

export function priceLabel(e: Pick<EventItem, 'is_free' | 'cost_min' | 'cost_max' | 'currency'> & { price_status?: string }, locale: string, t: (k: string, v?: any) => string) {
  // Only an explicit free status reads as free; legacy rows without price_status fall back to is_free.
  if (e.price_status ? e.price_status === 'free' : e.is_free) return t('event.free');
  const min = fmtMoney(e.cost_min, e.currency, locale);
  const max = fmtMoney(e.cost_max, e.currency, locale);
  if (min && max && min !== max) return `${min}–${max}`;
  if (min) return t('event.fromPrice', { price: min });
  return t('event.checkPrice');
}

export function EventBadges({ e }: { e: EventItem }) {
  const { t } = useApp();
  return (
    <div className="flex flex-wrap gap-1.5">
      <DemoBadge show={e.is_demo} />
      {e.status === 'cancelled' && <span className="badge badge-danger">{t('event.cancelled')}</span>}
      {e.rescheduled_from && e.status !== 'cancelled' && <span className="badge badge-warn">{t('event.rescheduled')}</span>}
      {e.source_kind !== 'organizer' && <span className="badge">{t('event.sourceLabel', { source: sourceName(e.source_kind) })}</span>}
      {e.rsvp === 'going' && <span className="badge badge-ok">{t('event.youreGoing')}</span>}
      {e.rsvp === 'waitlist' && <span className="badge badge-warn">{t('event.onWaitlist')}</span>}
    </div>
  );
}

export const sourceName = (k: string) => (k === 'openparty' ? 'OpenParty' : k.charAt(0).toUpperCase() + k.slice(1));

export function EventCard({ e, compact, note }: { e: EventItem; compact?: boolean; note?: ReactNode }) {
  const { t, locale } = useApp();
  const d = dayParts(e.starts_at, locale, e.timezone);
  return (
    <article className="card group relative flex gap-4 p-4 hover:border-sub/40 transition-colors">
      <div className="flex flex-col items-center justify-center shrink-0 w-14 h-16 rounded-[14px] bg-accent-soft text-accent" aria-hidden>
        <span className="text-[11px] font-bold uppercase tracking-wide">{d.month}</span>
        <span className="text-[22px] font-extrabold leading-none">{d.day}</span>
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <EventBadges e={e} />
        <h3 className="text-[17px] font-bold leading-snug">
          <Link to={`/events/${e.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {e.title}
          </Link>
        </h3>
        <p className="text-sub text-[14px]">
          {e.series_public_id && <span className="block text-accent">{t('event.seriesListed')}</span>}
          <time dateTime={e.starts_at}>{fmtDateTime(e.starts_at, locale, e.timezone)}</time>
        </p>
        <p className="text-sub text-[14px] flex items-center gap-1 min-w-0">
          {/* A remote result ("Also look online") never shows the host's venue as a place to go. */}
          {e.city && !e.remote && e.matched_mode !== 'online' ? <MapPin size={14} aria-hidden className="shrink-0" /> : <Globe2 size={14} aria-hidden className="shrink-0" />}
          <span className="truncate">{e.city && !e.remote && e.matched_mode !== 'online' ? [e.venue_name, e.city].filter(Boolean).join(' · ') : t('attend.placeOnline')}</span>
        </p>
        {!compact && e.summary && <p className="text-[14px] line-clamp-2 mt-1">{e.summary}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[13px] text-sub">
          <span className="font-semibold text-ink">{priceLabel(e, locale, t)}</span>
          {e.matched_mode && <span>{t(`attend.format.${e.matched_mode}`)}</span>}
          <span>{t(`categories.${e.category}`)}</span>
          {e.family_friendly && <span className="inline-flex items-center gap-1"><Baby size={14} aria-hidden />{t('event.familyFriendly')}</span>}
          {e.alcohol_free && <span className="inline-flex items-center gap-1"><CupSoda size={14} aria-hidden />{t('event.alcoholFree')}</span>}
          {e.accessibility?.length > 0 && <span className="inline-flex items-center gap-1"><Accessibility size={14} aria-hidden />{t('event.accessible')}</span>}
          {e.org_name && <span className="truncate">{e.org_name}</span>}
        </div>
        {note && <p className="text-[13px] text-accent font-semibold mt-1 break-words">{note}</p>}
        {!compact && e.status === 'published' && <CardCompare e={e} />}
      </div>
    </article>
  );
}

/* QA-20261209-OP-WEB-007: compare straight from result cards (same tray and 3-event limit as the event page). */
function CardCompare({ e }: { e: EventItem }) {
  const { t, toast } = useApp();
  const ids = useCompare();
  const on = ids.includes(e.id);
  return (
    <div className="relative z-10 flex flex-wrap items-center gap-2 mt-1.5">
      <button type="button" className="btn btn-sm btn-ghost !px-2 !min-h-[36px]" aria-pressed={on}
        onClick={() => { const r = toggleCompare(e.id); if (r === 'full') toast(t('practical.compareFull'), 'error'); }}>
        <Columns3 size={15} aria-hidden />{on ? t('practical.inCompare') : t('practical.compare')}<span className="sr-only">: {e.title}</span>
      </button>
      {on && ids.length > 1 && <Link to={`/compare?ids=${ids.join(',')}`} className="link text-[13px]">{t('practical.compareGo', { n: ids.length })}</Link>}
    </div>
  );
}

export function EventGrid<E extends EventItem>({ events, compact, note, balanced }: { events: E[]; compact?: boolean; note?: (e: E) => ReactNode; balanced?: boolean }) {
  // QA-20261209-OP-LP-005: a balanced grid never leaves an empty slot (3 or 6 cards → 3 columns on wide screens).
  const cols = balanced && events.length % 3 === 0 ? 'lg:grid-cols-3' : balanced && events.length === 1 ? '' : 'md:grid-cols-2';
  return (
    <ul className={`grid grid-cols-1 gap-3 ${cols}`} role="list">
      {events.map((e) => <li key={e.id}><EventCard e={e} compact={compact} note={note?.(e)} /></li>)}
    </ul>
  );
}
