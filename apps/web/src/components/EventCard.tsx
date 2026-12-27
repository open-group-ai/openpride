import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Accessibility, Baby, BookOpen, Columns3, CupSoda, Dumbbell, Flag, Globe2, HandHeart, HeartPulse, MapPin, Megaphone, Music, Palette, Sparkles, Theater, Users, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '../lib/app';
import { dayParts, fmtDateTime, fmtMoney, rangeWord } from '../lib/format';
import type { EventItem } from '../lib/types';
import { DemoBadge } from './ui';
import { toggleCompare, useCompare } from '../lib/compare';

export function priceLabel(e: Pick<EventItem, 'is_free' | 'cost_min' | 'cost_max' | 'currency'> & { price_status?: string }, locale: string, t: (k: string, v?: any) => string) {
  // Only an explicit free status reads as free; legacy rows without price_status fall back to is_free.
  if (e.price_status ? e.price_status === 'free' : e.is_free) return t('event.free');
  const min = fmtMoney(e.cost_min, e.currency, locale);
  const max = fmtMoney(e.cost_max, e.currency, locale);
  if (min && max && min !== max) return `${min} ${rangeWord(locale)} ${max}`;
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

/** Category art used when an event has no image of its own: a calm two-tone gradient and one familiar icon. */
const COVER: Record<string, [string, string, LucideIcon]> = {
  pride: ['#e40303', '#732982', Flag], party: ['#7c3aed', '#db2777', Music], culture: ['#1d4ed8', '#7c3aed', Theater],
  arts: ['#c2410c', '#be185d', Palette], sports: ['#047857', '#0e7490', Dumbbell], community: ['#6d28d9', '#2563eb', Users],
  workshop: ['#b45309', '#c2410c', Wrench], volunteering: ['#0f766e', '#15803d', HandHeart], family: ['#db2777', '#f59e0b', Sparkles],
  wellbeing: ['#0e7490', '#4f46e5', HeartPulse], education: ['#1e40af', '#0f766e', BookOpen], activism: ['#b91c1c', '#7c2d12', Megaphone],
};
export function EventCover({ e, className = '' }: { e: Pick<EventItem, 'image_url' | 'image_alt' | 'category'>; className?: string }) {
  const [a, b, Icon] = COVER[e.category] ?? COVER.community;
  if (e.image_url) return <img src={e.image_url} alt={e.image_alt ?? ''} loading="lazy" decoding="async" className={`w-full h-full object-cover ${className}`} />;
  return (
    <div className={`w-full h-full relative overflow-hidden ${className}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} aria-hidden>
      <div className="absolute -right-6 -bottom-8 opacity-25 text-white"><Icon size={132} strokeWidth={1.25} /></div>
      <div className="absolute left-4 top-4 w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white"><Icon size={20} /></div>
    </div>
  );
}

export function EventCard({ e, compact, note }: { e: EventItem; compact?: boolean; note?: ReactNode }) {
  const { t, locale } = useApp();
  const d = dayParts(e.starts_at, locale, e.timezone);
  const place = e.city && !e.remote && e.matched_mode !== 'online';
  if (!compact) return (
    <article className="card group relative overflow-hidden flex flex-col h-full transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow)]">
      <div className="relative aspect-[2/1] sm:aspect-[16/9] bg-bg3 overflow-hidden">
        <EventCover e={e} className="transition-transform duration-300 group-hover:scale-[1.03]" />
        <div className="absolute left-3 bottom-3 flex flex-col items-center justify-center w-12 h-14 rounded-[12px] bg-card/95 text-ink shadow-sm" aria-hidden>
          <span className="text-[10px] font-bold uppercase tracking-wide text-accent">{d.month}</span>
          <span className="text-[20px] font-extrabold leading-none">{d.day}</span>
        </div>
        <span className="absolute right-3 bottom-3 badge !bg-card/95 !text-ink !border-transparent font-bold">{priceLabel(e, locale, t)}</span>
      </div>
      <div className="p-4 flex flex-col gap-1.5 flex-1">
        <EventBadges e={e} />
        <h3 className="text-[17px] font-bold leading-snug line-clamp-2">
          <Link to={`/events/${e.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">{e.title}</Link>
        </h3>
        <p className="text-sub text-[14px]"><time dateTime={e.starts_at}>{fmtDateTime(e.starts_at, locale, e.timezone)}</time></p>
        <p className="text-sub text-[14px] flex items-center gap-1 min-w-0">
          {place ? <MapPin size={14} aria-hidden className="shrink-0" /> : <Globe2 size={14} aria-hidden className="shrink-0" />}
          <span className="truncate">{place ? [e.venue_name, e.city].filter(Boolean).join(' · ') : t('attend.placeOnline')}</span>
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-auto pt-1 text-[13px] text-sub">
          {e.family_friendly && <span className="inline-flex items-center gap-1"><Baby size={14} aria-hidden />{t('event.familyFriendly')}</span>}
          {e.alcohol_free && <span className="inline-flex items-center gap-1"><CupSoda size={14} aria-hidden />{t('event.alcoholFree')}</span>}
          {e.accessibility?.length > 0 && <span className="inline-flex items-center gap-1"><Accessibility size={14} aria-hidden />{t('event.accessible')}</span>}
          {e.org_name && <span className="truncate">{e.org_name}</span>}
        </div>
        {note && <p className="text-[13px] text-accent font-semibold break-words">{note}</p>}
        {e.status === 'published' && <CardCompare e={e} />}
      </div>
    </article>
  );
  return (
    <article className="card group relative flex gap-4 p-3 hover:border-sub/40 transition-colors">
      <div className="relative shrink-0 w-20 h-20 rounded-[14px] overflow-hidden" aria-hidden>
        <EventCover e={{ ...e, image_alt: '' }} />
        <div className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-center py-0.5">
          <span className="text-[11px] font-bold uppercase">{d.month} {d.day}</span>
        </div>
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1 py-0.5">
        <EventBadges e={e} />
        <h3 className="text-[16px] font-bold leading-snug line-clamp-2">
          <Link to={`/events/${e.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">{e.title}</Link>
        </h3>
        <p className="text-sub text-[13px] truncate">
          {e.series_public_id && <span className="text-accent">{t('event.seriesListed')} · </span>}
          <time dateTime={e.starts_at}>{fmtDateTime(e.starts_at, locale, e.timezone)}</time>
          {' · '}{place ? [e.venue_name, e.city].filter(Boolean).join(' · ') : t('attend.placeOnline')}
        </p>
        <p className="text-[13px]"><span className="font-semibold">{priceLabel(e, locale, t)}</span>{e.matched_mode && <span className="text-sub"> · {t(`attend.format.${e.matched_mode}`)}</span>}</p>
        {note && <p className="text-[13px] text-accent font-semibold break-words">{note}</p>}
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
  // Cover cards: 1 → 2 → 3 columns; compact rows: 1 → 2. `balanced` is kept for callers and needs no special case now.
  void balanced;
  const cols = compact ? 'md:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3';
  return (
    <ul className={`grid grid-cols-1 gap-4 ${cols}`} role="list">
      {events.map((e) => <li key={e.id}><EventCard e={e} compact={compact} note={note?.(e)} /></li>)}
    </ul>
  );
}
