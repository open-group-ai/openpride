import { TravelInfo } from '../components/TravelInfo';
import { eventLinks } from '../lib/eventLinks';
import { SeriesPlanner } from '../components/SeriesPlanner';
import { useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ChevronDown, Accessibility, ArrowLeft, Bell, BellRing, Bookmark, BookmarkCheck, CalendarPlus, Clock, ExternalLink, Globe2, MapPin, Share2, ShieldCheck, Ticket, Users } from 'lucide-react';
import { del, get, post, put, uuid } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtCountry, fmtDate, fmtDateTime, fmtLanguages, fmtRange, rangeWord } from '../lib/format';
import type { AccessQuestions, EventDetail as Ev, Post, SeriesDate, SeriesSummary, VolunteerRole } from '../lib/types';
import { EventBadges, EventCover, priceLabel, sourceName } from '../components/EventCard';
import { PostCard } from '../components/PostCard';
import { ReportButton } from '../components/ReportDialog';
import { ProvenancePanel, TrustBadge, eventProvenance } from '../components/Provenance';
import { AddToPassport } from './me/Passport';
import { Async, ErrorState, Loading, SignInPrompt } from '../components/ui';
import { track } from '../lib/analytics';
import { googleCalendarUrl } from '../lib/calendarLinks';
import { MapLinks } from './cities/shared';
import { BeforeYouGo } from '../components/BeforeYouGo';
import { CompareToggle } from './Compare';
import { AttendOptions } from '../components/AttendOptions';

type Detail = { event: Ev; series?: SeriesSummary | null; viewer: { rsvp: string | null; isOrganizer: boolean; saved: boolean; followingSeries?: boolean; access?: AccessQuestions | null }; waitlist: number; volunteerRoles: VolunteerRole[] };

const ACCESS_IDS = ['step_free', 'accessible_toilet', 'sign_language', 'quiet_space', 'seating', 'captions'];

type RsvpResult = { status: string; going_count?: number; waitlist?: number };
function RsvpBox({ d, onChange }: { d: Detail; onChange: (result: RsvpResult) => void }) {
  const { t, user } = useApp();
  const { run, pending } = useAction();
  // One idempotency key per intended change, so a double-tap or retry never double-books.
  const keyRef = useRef<{ want: string; key: string } | null>(null);
  const e = d.event;
  const rsvp = d.viewer.rsvp;
  const external = e.source_kind !== 'organizer';
  const extUrl = e.ticket_url || e.source_url;

  if (e.status === 'cancelled') return <div className="notice notice-danger" role="status"><p className="font-semibold">{t('event.cancelledNotice')}</p>{e.cancel_reason && <p className="mt-1">{t('event.cancelReason', { reason: e.cancel_reason })}</p>}</div>;
  if (new Date(e.ends_at ?? e.starts_at) < new Date()) return <p className="notice">{t('event.past')}</p>;
  if (external) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[14px] text-sub">{t('event.externalRsvp', { source: sourceName(e.source_kind) })}</p>
        {extUrl ? <a href={extUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">{t('event.rsvpOn', { source: sourceName(e.source_kind) })}<ExternalLink size={16} aria-hidden /></a>
          : <p className="hint">{t('event.noExternalLink')}</p>}
      </div>
    );
  }
  if (!user) return <SignInPrompt text={t('event.signInToRsvp')} />;

  async function change(want: 'going' | 'cancelled') {
    if (!keyRef.current || keyRef.current.want !== want) keyRef.current = { want, key: uuid() };
    const r = await run('rsvp', () => post<RsvpResult>(`/events/${e.id}/rsvp`, { status: want }, { 'Idempotency-Key': keyRef.current!.key }));
    if (r) {
      keyRef.current = null;
      onChange(r);
    }
  }
  const full = e.capacity != null && e.going_count >= e.capacity;
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      {rsvp === 'going' && <p className="notice notice-ok font-semibold">{t('event.youreGoingLong')}</p>}
      {rsvp === 'waitlist' && <p className="notice notice-warn font-semibold">{t('event.onWaitlistLong')}</p>}
      {rsvp === 'going' || rsvp === 'waitlist' ? (
        <button type="button" className="btn btn-outline" disabled={!!pending} onClick={() => change('cancelled')}>{rsvp === 'going' ? t('event.cancelRsvp') : t('event.leaveWaitlist')}</button>
      ) : (
        <button type="button" className="btn btn-primary" disabled={!!pending} onClick={() => change('going')}>{pending ? t('common.sending') : full ? t('event.joinWaitlist') : t('event.rsvp')}</button>
      )}
      {full && !rsvp && <p className="hint">{t('event.fullHint', { n: d.waitlist })}</p>}
    </div>
  );
}

function VolunteerRoles({ roles, cap, closed, onChange }: { roles: VolunteerRole[]; cap?: number | null; closed: boolean; onChange: () => void }) {
  const { t, user, locale } = useApp();
  const { run, pending } = useAction();
  const loc = useLocation();
  if (!roles.length) return null;
  return (
    <section className="mt-10">
      <h2 className="text-[20px] font-bold mb-1">{t('event.volunteer')}</h2>
      <p className="text-[14px] text-sub mb-3">{cap ? t('event.volunteerCap', { n: cap }) : t('event.volunteerNoOverlap')}</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {roles.map((r) => (
          <li key={r.id} className="card p-4 flex flex-col gap-2">
            <p className="font-bold">{r.title}</p>
            {r.description && <p className="text-[14px] text-sub">{r.description}</p>}
            {r.shift_start && <p className="text-[13px] text-sub">{fmtDateTime(r.shift_start, locale)}{r.shift_end ? ` ${rangeWord(locale)} ${fmtDateTime(r.shift_end, locale)}` : ''}</p>}
            <p className="text-[13px]">{t('event.slots', { filled: r.filled, slots: r.slots })}</p>
            {user ? (
              r.mine ? <button type="button" className="btn btn-sm btn-outline self-start" disabled={!!pending} onClick={async () => { if (await run(r.id, () => post(`/volunteer-roles/${r.id}/signup`, { leave: true }), t('event.volunteerLeft'))) onChange(); }}>{t('event.volunteerLeave')}</button>
                : !closed && <button type="button" className="btn btn-sm btn-dark self-start" disabled={!!pending || r.filled >= r.slots} onClick={async () => { if (await run(r.id, () => post(`/volunteer-roles/${r.id}/signup`, {}), t('event.volunteerJoined'))) onChange(); }}>{r.filled >= r.slots ? t('event.volunteerFull') : t('event.volunteerJoin')}</button>
            ) : !closed && <Link to={`/signin?next=${encodeURIComponent(loc.pathname)}`} className="link text-[14px]">{t('event.signInToVolunteer')}</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Discussion({ eventId, published }: { eventId: string; published: boolean }) {
  const { t, user } = useApp();
  const q = useQuery<{ posts: Post[] }>(`/events/${eventId}/discussion`);
  const { run, pending } = useAction();
  const [body, setBody] = useState('');
  return (
    <section className="mt-10" aria-labelledby="disc-h">
      <h2 id="disc-h" className="text-[20px] font-bold mb-3">{t('event.discussion')}</h2>
      {user && published && (
        <form className="card p-4 flex flex-col gap-2 mb-4" onSubmit={async (e) => {
          e.preventDefault(); if (!body.trim()) return;
          if (await run('post', () => post(`/events/${eventId}/discussion`, { body: body.trim() }), t('event.posted'))) { setBody(''); q.reload(); }
        }}>
          <label htmlFor="disc-body" className="label">{t('event.askOrganiser')}</label>
          <textarea id="disc-body" className="input" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
          <p className="hint">{t('event.discussionHint')}</p>
          <button className="btn btn-dark self-end" disabled={!!pending || !body.trim()}>{t('common.send')}</button>
        </form>
      )}
      {!user && <div className="mb-4"><SignInPrompt text={t('event.signInToDiscuss')} /></div>}
      <Async q={q}>
        {(d) => d.posts.length ? (
          <div className="flex flex-col gap-3">{d.posts.map((p) => <PostCard key={p.id} p={p} canWrite={false} interactive={false} onChange={q.reload} />)}</div>
        ) : <p className="text-sub">{t('event.noDiscussion')}</p>}
      </Async>
    </section>
  );
}

function dateLabel(d: Pick<SeriesDate, 'starts_at' | 'timezone' | 'all_day'>, locale: string, t: (k: string) => string) {
  return d.all_day ? `${fmtDate(d.starts_at, locale, d.timezone)} · ${t('event.allDay')}` : fmtDateTime(d.starts_at, locale, d.timezone);
}

/** Other eligible dates of a recurring series, plus a private follow toggle. Each date keeps its own event URL. */
function SeriesPanel({ timezone, currentId, s, following, onFollow, cancelled }: { timezone: string; currentId: string; s: SeriesSummary; following: boolean; onFollow: (v: boolean) => void; cancelled: boolean }) {
  const { t, locale, user } = useApp();
  const { run, pending } = useAction();
  const [extra, setExtra] = useState<SeriesDate[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const shown = [...s.other_dates, ...extra];
  async function more() {
    const r = await run('more', () => get<{ dates: SeriesDate[]; next_cursor: string | null }>(`/series/${s.public_id}/dates${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`));
    if (!r) return;
    const seen = new Set([currentId, ...shown.map((x) => x.id)]);
    setExtra((x) => [...x, ...r.dates.filter((d) => !seen.has(d.id))]);
    setCursor(r.next_cursor);
  }
  async function toggle() {
    const was = following;
    onFollow(!was);
    const r = await run('follow', () => (was ? del(`/me/series-follows/${s.public_id}`) : put(`/me/series-follows/${s.public_id}`, { alerts: 'in_app' })), was ? t('event.seriesUnfollowed') : t('event.seriesFollowed'));
    if (!r) onFollow(was);
  }
  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="series-h">
      <div><h2 id="series-h" className="text-[17px] font-bold">{t('event.seriesTitle')}</h2>
        <p className="text-[13px] text-sub">{t('event.seriesUpcoming', { n: s.upcoming_count } as any)}</p></div>
      {cancelled && s.nearest_eligible && <p className="notice notice-warn text-[14px]" role="status">{t('event.seriesNearest', { date: dateLabel(s.nearest_eligible, locale, t) } as any)}{' '}
        <Link to={`/events/${s.nearest_eligible.slug}`} className="link">{t('common.open')}</Link></p>}
      {shown.length > 0 && <ul className="flex flex-col gap-1">
        {shown.map((d) => <li key={d.id}><Link to={`/events/${d.slug}`} className="link text-[15px]">{dateLabel(d, locale, t)}</Link></li>)}
      </ul>}
      {(cursor === undefined ? (s.has_more ?? s.upcoming_count > shown.length + (cancelled ? 0 : 1)) : !!cursor) && <button type="button" className="btn btn-sm btn-ghost self-start" disabled={pending === 'more'} onClick={more}>{t('event.seriesMore')}</button>}
      {user ? <>
        <button type="button" className="btn btn-sm btn-outline self-start" aria-pressed={following} disabled={pending === 'follow'} onClick={toggle}>
          {following ? <BellRing size={16} aria-hidden /> : <Bell size={16} aria-hidden />}{following ? t('event.seriesFollowing') : t('event.seriesFollow')}</button>
        <p className="hint">{t('event.seriesFollowHint')}</p>
        <SeriesPlanner sourceId={currentId} timezone={timezone} />
      </> : null}
    </section>
  );
}

export default function EventDetail() {
  const { slug } = useParams();
  const { t, locale, user, toast } = useApp();
  const q = useQuery<Detail>(`/events/${encodeURIComponent(slug ?? '')}`);
  const { run, pending } = useAction();
  useDocumentTitle(q.data?.event.title);

  if (q.loading && !q.data) return <div className="container-op py-8"><Loading rows={4} /></div>;
  if (q.error && !q.data) return <div className="container-op py-8"><ErrorState error={q.error} onRetry={q.reload} /><Link to="/discover" className="link mt-4 inline-block">{t('event.backToDiscover')}</Link></div>;
  if (!q.data) return null;
  const d = q.data; const e = d.event;
  const setViewer = (patch: Partial<Detail['viewer']>) => q.setData((x) => (x ? { ...x, viewer: { ...x.viewer, ...patch } } : x));

  async function toggleSave() {
    const was = d.viewer.saved;
    setViewer({ saved: !was });
    const r = await run('save', () => (was ? del(`/me/saved/event/${e.id}`) : put(`/me/saved/event/${e.id}`)), was ? t('event.unsaved') : t('event.savedToast'));
    if (!r) setViewer({ saved: was });
    else if (!was) track('event_saved');
  }
  const { url, whatsapp } = eventLinks(window.location.origin, e.slug);
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: e.title, url }); } catch { /* dismissed */ } return; }
    try { await navigator.clipboard.writeText(url); toast(t('common.linkCopied')); } catch { toast(t('common.copyFailed'), 'error'); }
  }

  // Only known tags have a translated label; unknown machine tags (e.g. from imports or old seeds) are hidden, never shown raw.
  const accessLabels = e.accessibility.filter((a) => ACCESS_IDS.includes(a)).map((a) => t(`organize.access.${a}`));

  return (
    <div className="container-op pb-6">
      <Link to="/discover" className="inline-flex items-center gap-1 text-sub hover:text-ink mt-5 min-h-[44px] text-[15px]"><ArrowLeft size={16} aria-hidden />{t('event.backToDiscover')}</Link>
      {/* Phones: title, then the when/where/register card, then details. Desktop: details left, card sticky right. */}
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[1fr_360px] lg:grid-rows-[auto_1fr] mt-2">
        <header className="min-w-0 lg:col-start-1 lg:row-start-1">
          <div className="rounded-[22px] overflow-hidden aspect-[2/1] sm:aspect-[21/9] mb-5 bg-bg3"><EventCover e={e} /></div>
          <EventBadges e={{ ...e, rsvp: d.viewer.rsvp ?? undefined }} />
          <h1 className="text-[30px] sm:text-[40px] font-extrabold mt-2 leading-tight">{e.title}</h1>
          <TrustBadge p={eventProvenance(e)} className="mt-2" />
          {e.summary && <p className="text-[18px] text-sub mt-3">{e.summary}</p>}
          {e.is_demo && <p className="notice notice-warn mt-4">{t('event.demoNotice')}</p>}
          {e.stale_unlisted && <p className="notice notice-warn mt-4" role="status">{t('event.staleUnlisted')}</p>}
          {e.rescheduled_from && e.status !== 'cancelled' && <p className="notice notice-warn mt-4">{t('event.rescheduledFrom', { date: fmtDateTime(e.rescheduled_from, locale, e.timezone) })}</p>}
        </header>

        <aside className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-24 self-start flex flex-col gap-4">
          <div className="card card-shadow p-5 flex flex-col gap-4">
            <div className="flex gap-3"><Clock size={20} className="text-accent shrink-0 mt-0.5" aria-hidden />
              <div><p className="font-semibold">{fmtRange(e.starts_at, e.ends_at, locale, e.timezone)}</p><p className="text-[13px] text-sub">{t('event.timezone', { tz: e.timezone })}</p></div></div>
            {!e.city ? <div className="flex gap-3"><Globe2 size={20} className="text-accent shrink-0 mt-0.5" aria-hidden />
              <p className="font-semibold">{t('attend.placeOnline')}</p></div>
            : <div className="flex gap-3"><MapPin size={20} className="text-accent shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="font-semibold">{e.venue_name || e.city}</p>
                <p className="text-[14px] text-sub">{e.city}, {fmtCountry(e.country, locale)}</p>
                {e.lat != null && e.lng != null && <MapLinks lat={e.lat} lng={e.lng} label={e.venue_name || e.city} className="mt-1" />}
                {e.address_private ? <p className="text-[14px] mt-1"><span className="badge badge-ok mr-1">{t('event.privateAddress')}</span>{e.address_private}</p>
                  : e.has_private_address ? <p className="hint mt-1">{t('event.addressHidden')}</p> : null}
              </div></div>}
            <div className="flex gap-3"><Ticket size={20} className="text-accent shrink-0 mt-0.5" aria-hidden /><p className="font-semibold">{priceLabel(e, locale, t)}</p></div>
            <div className="flex gap-3"><Users size={20} className="text-accent shrink-0 mt-0.5" aria-hidden />
              <p aria-live="polite" className="text-[15px]">{e.capacity ? t('event.goingOfCapacity', { n: e.going_count, cap: e.capacity }) : t('event.goingCount', { n: e.going_count })}{d.waitlist > 0 ? ` · ${t('event.waitlistCount', { n: d.waitlist })}` : ''}</p></div>
            <RsvpBox d={d} onChange={(r) => {
              q.setData(x => x && x.event.id === e.id ? {
                ...x, viewer: { ...x.viewer, rsvp: r.status === 'cancelled' ? null : r.status },
                event: { ...x.event, going_count: r.going_count ?? x.event.going_count },
                waitlist: r.waitlist ?? x.waitlist,
              } : x);
              q.reload();
            }} />
            {e.status === 'published' && e.ticket_url && e.source_kind === 'organizer' && <a href={e.ticket_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline">{t('event.tickets')}<ExternalLink size={16} aria-hidden /></a>}
            <div className="flex flex-wrap gap-2">
              {user && (e.status !== 'cancelled' || d.viewer.saved) && <button type="button" className="btn btn-sm btn-outline" aria-pressed={d.viewer.saved} disabled={pending === 'save'} onClick={toggleSave}>
                {d.viewer.saved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />}{d.viewer.saved ? t('event.saved') : t('event.save')}</button>}
              {e.status === 'published' && <>
                <a href={`/api/v1/events/${e.id}/calendar.ics`} className="btn btn-sm btn-outline" title={t('event.calendarCopy')} download><CalendarPlus size={16} aria-hidden />{t('event.addToCalendar')}</a>
                <button type="button" className="btn btn-sm btn-outline" onClick={share}><Share2 size={16} aria-hidden />{t('common.share')}</button>
              </>}
            </div>
            <details className="group -my-2">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[14px] font-semibold text-sub hover:text-ink [&::-webkit-details-marker]:hidden">{t('event.moreActions')}<ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180" /></summary>
              <div className="flex flex-wrap gap-2 pb-2">
                {e.status === 'published' && <>
                  <a href={googleCalendarUrl(e)} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline"><CalendarPlus size={16} aria-hidden />{t('event.addToGoogle')}<ExternalLink size={14} aria-hidden /></a>
                  <a className="btn btn-sm btn-outline" href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp<ExternalLink size={14} aria-hidden /></a>
                </>}
                {e.practical && e.status === 'published' && <CompareToggle id={e.id} />}
                {e.status !== 'cancelled' && <AddToPassport refKind="event" refId={e.id} title={e.title} />}
                <ReportButton kind="event" id={e.id} />
                {e.status === 'published' && <p className="basis-full text-[13px] text-sub">{t('event.calendarCopy')}</p>}
              </div>
            </details>
            {d.viewer.isOrganizer && e.source_kind === 'organizer' && <Link to={`/organize/events/${e.id}`} className="btn btn-dark">{t('event.manage')}</Link>}
          </div>
          <div className="card p-5 flex flex-col gap-2 text-[14px]">
            {e.org_name && <p><span className="text-sub">{t('event.organisedBy')}</span>{' '}
              <Link to={`/organizations/${e.org_slug}`} className="link">{e.org_name}</Link>
              {e.org_verification === 'verified' && <span className="badge badge-ok ml-2"><ShieldCheck size={12} aria-hidden />{t('orgs.verified')}</span>}</p>}
            {e.source_kind !== 'organizer' && <p className="text-sub">{t('event.importedFrom', { source: sourceName(e.source_kind) })}</p>}
            {!!e.also_listed_by?.length && <p className="text-sub">{t('event.alsoListedBy')}{' '}
              {e.also_listed_by.map((s, i) => <span key={s.name}>{i > 0 && ', '}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="link">{s.name}</a> : s.name}</span>)}</p>}
            <p className="text-sub">{t('event.safetyHint')} <Link to="/safety" className="link">{t('footer.safety')}</Link></p>
          </div>
          {e.status === 'published' && <AttendOptions eventId={e.id} startsAt={e.starts_at} eventTz={e.timezone} format={e.format ?? 'unknown'} options={e.attendance_options ?? []} withdrawn={e.withdrawn_options ?? []} />}
          {d.series && <SeriesPanel timezone={e.timezone} key={e.id + (user?.id ?? '')} currentId={e.id} s={d.series} following={!!d.viewer.followingSeries} cancelled={e.status === 'cancelled'} onFollow={(v) => setViewer({ followingSeries: v })} />}
          <ProvenancePanel p={eventProvenance(e)} kind="event" entityId={e.id} title={e.title} />
        </aside>

        <article className="min-w-0 lg:col-start-1 lg:row-start-2">
          {e.description && e.description.trim() !== (e.summary ?? '').trim() ? <div className="mt-6 text-[16px] leading-relaxed whitespace-pre-line break-words">{e.description}</div> : null}

          <dl className="mt-2 grid gap-4 sm:grid-cols-2">
            <div><dt className="label flex items-center gap-2"><Accessibility size={16} aria-hidden />{t('event.accessibility')}</dt><dd className="text-[15px] mt-1">{accessLabels.length ? accessLabels.join(' · ') : <span className="text-sub">{t('event.accessibilityUnknown')}</span>}</dd></div>
            {e.languages.length > 0 && <div><dt className="label flex items-center gap-2"><Globe2 size={16} aria-hidden />{t('event.languages')}</dt><dd className="text-[15px] mt-1">{fmtLanguages(e.languages, locale)}</dd></div>}
            <div><dt className="label">{t('event.age')}</dt><dd className="text-[15px] mt-1">{t(`event.ageValues.${e.age_suitability}`)}</dd></div>
            {(e.family_friendly || e.alcohol_free) && <div><dt className="label">{t('event.options')}</dt><dd className="text-[15px] mt-1">
              {[e.family_friendly && t('event.familyFriendly'), e.alcohol_free && t('event.alcoholFree')].filter(Boolean).join(' · ')}</dd></div>}
          </dl>

          {(e.forecast || e.metro) && <div className="mt-6 grid gap-4"><TravelInfo e={e} /></div>}
          {e.practical && <BeforeYouGo p={e.practical} ask={d.viewer.access ? { eventId: e.id, access: d.viewer.access, onAsked: (access) => setViewer({ access }) } : undefined} />}

          <VolunteerRoles closed={e.status !== 'published' || new Date(e.ends_at ?? e.starts_at) < new Date()} roles={d.volunteerRoles} cap={e.volunteer_shift_cap} onChange={q.reload} />
          {e.visibility !== 'private' && <Discussion eventId={e.id} published={e.status === 'published'} />}
        </article>

      </div>
    </div>
  );
}
