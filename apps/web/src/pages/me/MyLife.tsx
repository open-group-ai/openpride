import { inboxAlertLink } from '../../lib/inbox-alert';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Bell, CalendarDays, Download } from 'lucide-react';
import { del, patch, post, qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { fmtDate, fmtDateTime, fmtRelative } from '../../lib/format';
import type { EventItem, Notification, SeriesFollow } from '../../lib/types';
import { Async, Empty, Field, PageHeader, RequireAuth, Section, Tabs } from '../../components/ui';
import { EventCard, EventGrid } from '../../components/EventCard';
import { GuestTab } from '../../components/GuestTab';
import { SavedSearches } from '../../components/SavedSearch';
import { PlansTab } from './Plans';
import { PassportTab } from './Passport';
import { notificationText } from '../../lib/notifications';
import { ProfileTab } from './Profile';
import { BlocksTab, ModerationTab, PrivacyTab } from './Privacy';
import { CalendarFeedPanel, PushPanel } from './Connectors';

const TABS = ['overview', 'saved', 'passport', 'plans', 'calendar', 'notifications', 'profile', 'privacy', 'blocks', 'moderation'] as const;
type Tab = (typeof TABS)[number];

export default function MyLife() {
  const { tab } = useParams();
  const guest = !tab || tab === 'saved' ? 'me' : tab === 'plans' || tab === 'calendar' ? 'plan' : null;
  return <RequireAuth guest={guest && <GuestTab kind={guest} />}><MyLifeInner /></RequireAuth>;
}

function MyLifeInner() {
  const { t, user } = useApp();
  const params = useParams();
  const nav = useNavigate();
  const tab: Tab = (TABS as readonly string[]).includes(params.tab ?? '') ? (params.tab as Tab) : 'overview';
  useDocumentTitle(t(`me.tabs.${tab}`));
  return (
    <div className="container-op pb-10">
      <PageHeader eyebrow={t('nav.myLife')} title={t('me.title', { name: user?.chosen_name || user?.display_name || '' })} subtitle={t('me.subtitle')} />
      <Tabs<Tab> label={t('me.tabsLabel')} value={tab} onChange={(v) => nav(v === 'overview' ? '/me' : `/me/${v}`)}
        items={TABS.map((id) => ({ id, label: t(`me.tabs.${id}`), count: id === 'notifications' ? user?.unreadNotifications : undefined }))} />
      <div className="mt-6" role="tabpanel">
        {tab === 'overview' && <Overview />}
        {tab === 'saved' && <Saved />}
        {tab === 'passport' && <PassportTab />}
        {tab === 'plans' && <PlansTab />}
        {tab === 'calendar' && <Calendar />}
        {tab === 'notifications' && <Notifications />}
        {tab === 'profile' && <ProfileTab />}
        {tab === 'privacy' && <PrivacyTab />}
        {tab === 'blocks' && <BlocksTab />}
        {tab === 'moderation' && <ModerationTab />}
      </div>
    </div>
  );
}

type Home = {
  city: string | null; going: EventItem[]; saved: EventItem[]; plans: { id: string; title: string; starts_on: string | null; items: number | null }[];
  followedOrgEvents: EventItem[]; groupsActivity: { id: string; body: string; kind: string; created_at: string; group_name: string; group_slug: string; author: string }[];
  notifications: Notification[];
};

function Overview() {
  const { t, locale } = useApp();
  const q = useQuery<Home>('/me/home');
  return (
    <Async q={q}>
      {(d) => (
        <div>
          <Section className="!mt-0" title={t('me.overview.going')} action={<Link to="/me/calendar" className="link text-[15px]">{t('me.tabs.calendar')}</Link>}>
            {d.going.length ? <EventGrid events={d.going} compact /> : (
              <Empty title={t('me.overview.noGoing')} body={t('me.overview.noGoingBody')} action={<Link to="/discover" className="btn btn-primary">{t('me.overview.discover')}</Link>} />
            )}
          </Section>
          <Section title={t('me.overview.saved')} action={<Link to="/me/saved" className="link text-[15px]">{t('common.seeAll')}</Link>}>
            {d.saved.length ? <EventGrid events={d.saved} compact /> : <Empty title={t('me.overview.noSaved')} />}
          </Section>
          <Section title={t('me.overview.plans')} action={<Link to="/me/plans" className="link text-[15px]">{t('common.seeAll')}</Link>}>
            {d.plans.length ? (
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {d.plans.map((p) => (
                  <li key={p.id} className="card p-4">
                    <Link to={`/me/plans/${p.id}`} className="font-semibold hover:underline">{p.title}</Link>
                    <p className="text-sub text-[14px]">
                      {p.starts_on ? fmtDate(p.starts_on, locale, 'UTC') : t('me.plans.noDate')} · {t('me.plans.itemCount', { n: p.items ?? 0 })}
                    </p>
                  </li>
                ))}
              </ul>
            ) : <Empty title={t('me.overview.noPlans')} body={t('me.overview.noPlansBody')} action={<Link to="/concierge" className="btn btn-outline">{t('nav.concierge')}</Link>} />}
          </Section>
          {d.followedOrgEvents.length > 0 && (
            <Section title={t('me.overview.followed')}><EventGrid events={d.followedOrgEvents} compact /></Section>
          )}
          <Section title={t('me.overview.groups')} action={<Link to="/community" className="link text-[15px]">{t('nav.community')}</Link>}>
            {d.groupsActivity.length ? (
              <ul className="flex flex-col gap-3">
                {d.groupsActivity.map((p) => (
                  <li key={p.id} className="card p-4">
                    <p className="text-[13px] text-sub">
                      <Link to={`/groups/${p.group_slug}`} className="font-semibold text-ink hover:underline">{p.group_name}</Link> · {p.author} · {fmtRelative(p.created_at, locale)}
                    </p>
                    <p className="mt-1 line-clamp-3 whitespace-pre-line">{p.body}</p>
                  </li>
                ))}
              </ul>
            ) : <Empty title={t('me.overview.noGroups')} action={<Link to="/community" className="btn btn-outline">{t('me.overview.findGroups')}</Link>} />}
          </Section>
        </div>
      )}
    </Async>
  );
}

type SavedData = {
  wallets?: { apple: boolean; google: boolean };
  events: (EventItem & { wallet_eligible?: boolean })[]; organizations: { id: string; slug: string; name: string; kind: string; city: string | null }[];
  news: { id: string; title: string; url: string; published_at: string; source_name: string }[];
  resources: { id: string; slug: string; name: string; provider: string; category: string; url: string }[];
};

/** Private list of followed recurring series. Renders nothing until the member follows one. */
function SeriesUpdates() {
  const { t, locale } = useApp();
  const location = useLocation();
  const [closed, close] = useState<string | null>(null);
  const series = location.state?.seriesId;
  const show = typeof series === 'string' && /^s[0-9a-f]{20}$/.test(series) && closed !== location.key;
  const q = useQuery<{ dates: Pick<EventItem, 'id' | 'slug' | 'title' | 'status' | 'starts_at' | 'timezone' | 'all_day'>[] }>(
    show ? `/me/series-follows/${series}/updates` : null);
  if (!show) return null;
  return <Section className="!mt-0 mb-8" title={t('me.saved.seriesUpdates')}
    action={<button className="btn btn-ghost btn-sm" type="button" onClick={() => close(location.key)}>{t('common.close')}</button>}>
    <Async q={q}>{({ dates }) => dates.length ? <ul className="flex flex-col gap-2">{dates.map(d =>
      <li key={d.id} className="card p-3">
        <Link className="link" to={`/events/${d.slug}`}>{d.title} · {d.all_day ? fmtDate(d.starts_at, locale, d.timezone) : fmtDateTime(d.starts_at, locale, d.timezone)}</Link>
        {d.status === 'cancelled' && <span className="badge badge-danger ml-2">{t('event.cancelled')}</span>}
      </li>)}</ul> : <p role="status">{t('me.saved.noUpcoming')}</p>}</Async>
  </Section>;
}

function FollowingSeries({ onChange }: { onChange: () => void }) {
  const { t, locale } = useApp();
  const [pages, setPages] = useState<string[]>([]);
  const q = useQuery<{ follows: SeriesFollow[]; next_cursor: string | null }>(`/me/series-follows${qs({ cursor: pages.at(-1) })}`);
  const { pending, run } = useAction();
  const follows = q.data?.follows ?? [];
  if (q.loading || q.error) return <Async q={q}>{() => null}</Async>;
  if (!follows.length && !pages.length) return null;
  const unfollow = async (id: string) => {
    if (await run(`u:${id}`, () => del(`/me/series-follows/${id}`), t('event.seriesUnfollowed'))) {
      onChange();
      q.setData((d) => d && ({ ...d, follows: d.follows.filter((f) => f.public_id !== id) }));
    }
  };
  const mute = async (f: SeriesFollow) => {
    const r = await run(`m:${f.public_id}`, () => patch<{ muted: boolean }>(`/me/series-follows/${f.public_id}`, { muted: !f.muted }));
    if (r) {
      onChange();
      q.setData((d) => d && ({ ...d, follows: d.follows.map((x) => (x.public_id === f.public_id ? { ...x, muted: r.muted } : x)) }));
    }
  };
  return (
    <Section className="!mt-0 mb-8" title={t('me.saved.following')}>
      <p className="hint mb-3">{t('me.saved.followingHint')}</p>
      <ul className="flex flex-col gap-2">
        {follows.map((f) => (
          <li key={f.public_id} className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              {f.next ? <Link to={`/events/${f.next.slug}`} className="font-semibold hover:underline">{f.title}</Link> : <span className="font-semibold">{f.title || t('event.seriesTitle')}</span>}
              {f.muted && <span className="badge ml-2">{t('me.saved.muted')}</span>}
              <p className="text-sub text-[14px]">{f.next ? t('me.saved.nextDate', { date: f.next.all_day ? fmtDate(f.next.starts_at, locale, f.next.timezone) : fmtDateTime(f.next.starts_at, locale, f.next.timezone) }) : t('me.saved.noUpcoming')}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="btn btn-sm btn-ghost" aria-pressed={f.muted} disabled={pending === `m:${f.public_id}`} onClick={() => mute(f)}>{f.muted ? t('me.saved.unmute') : t('me.saved.mute')}</button>
              <button type="button" className="btn btn-sm btn-ghost text-sub" disabled={pending === `u:${f.public_id}`} onClick={() => unfollow(f.public_id)}>{t('me.saved.unfollow')}</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {pages.length > 0 && <button type="button" disabled={!!pending} className="btn btn-outline btn-sm" onClick={() => setPages(pages.slice(0,-1))}>{t('common.previous')}</button>}
        {q.data?.next_cursor && <button type="button" disabled={!!pending} className="btn btn-outline btn-sm" onClick={() => setPages([...pages,q.data!.next_cursor!])}>{t('common.next')}</button>}
      </div>
    </Section>
  );
}

function Saved() {
  const location = useLocation();
  const [dismissed, dismiss] = useState<string>();
  const { t, locale } = useApp();
  const q = useQuery<SavedData>('/me/saved');
  const { pending, run } = useAction();
  const unsave = async (kind: string, id: string) => {
    const r = await run(`${kind}:${id}`, () => del(`/me/saved/${kind}/${id}`), t('me.saved.removed'));
    if (r) q.setData((d) => d && ({
      ...d, events: d.events.filter((x) => x.id !== id), organizations: d.organizations.filter((x) => x.id !== id),
      news: d.news.filter((x) => x.id !== id), resources: d.resources.filter((x) => x.id !== id),
    }));
  };
  const Unsave = ({ kind, id }: { kind: string; id: string }) => (
    <button type="button" className="btn btn-sm btn-ghost text-sub relative z-10" disabled={pending === `${kind}:${id}`} onClick={() => unsave(kind, id)}>{t('me.saved.unsave')}</button>
  );
  return (
    <>
    {dismissed !== location.key && <SeriesUpdates key={location.key} />}
    <SavedSearches />
    <FollowingSeries onChange={() => dismiss(location.key)} />
    <Async q={q}>
      {(d) => {
        const empty = !d.events.length && !d.organizations.length && !d.news.length && !d.resources.length;
        if (empty) return <Empty title={t('me.saved.empty')} body={t('me.saved.emptyBody')} action={<Link to="/discover" className="btn btn-primary">{t('me.overview.discover')}</Link>} />;
        return (
          <div>
            {d.events.length > 0 && (
              <Section className="!mt-0" title={t('me.saved.events')}>
                <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {d.events.map((e) => <li key={e.id} className="flex flex-col gap-1"><EventCard e={e} compact />
                    {e.wallet_eligible && (d.wallets?.apple || d.wallets?.google) && (
                      <div className="flex flex-wrap gap-2 px-2">
                        <p className="w-full text-sm text-sub">{locale === 'es'
                          ? 'El proveedor recibirá los datos públicos del evento. Es un recordatorio sin actualizaciones y no sirve de entrada.'
                          : locale.startsWith('pt') ? 'O fornecedor recebe os dados públicos do evento. O lembrete não é atualizado e não serve de bilhete.'
                          : 'The provider receives public event details. This reminder won’t update or grant admission.'}</p>
                        {d.wallets.apple && <a className="btn btn-outline btn-sm" href={`/api/v1/me/saved/event/${e.id}/wallet/apple`}>Apple Wallet</a>}
                        {d.wallets.google && <button type="button" className="btn btn-outline btn-sm" disabled={!!pending}
                          onClick={() => run('wallet:' + e.id, async () => {
                            const { url } = await post<{ url: string }>(`/me/saved/event/${e.id}/wallet/google`);
                            if (url.startsWith('https://pay.google.com/gp/v/save/')) window.location.assign(url);
                          })}>Google Wallet</button>}
                      </div>
                    )}
                    <div className="self-end"><Unsave kind="event" id={e.id} /></div></li>)}
                </ul>
              </Section>
            )}
            {d.organizations.length > 0 && (
              <Section title={t('me.saved.orgs')}>
                <ul className="flex flex-col gap-2">
                  {d.organizations.map((o) => (
                    <li key={o.id} className="card p-4 flex items-center justify-between gap-3">
                      <div><Link to={`/organizations/${o.slug}`} className="font-semibold hover:underline">{o.name}</Link><p className="text-sub text-[14px]">{o.city}</p></div>
                      <Unsave kind="organization" id={o.id} />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {d.news.length > 0 && (
              <Section title={t('me.saved.news')}>
                <ul className="flex flex-col gap-2">
                  {d.news.map((n) => (
                    <li key={n.id} className="card p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0"><Link to={`/news/${n.id}`} className="font-semibold hover:underline">{n.title}</Link>
                        <p className="text-sub text-[14px]">{n.source_name} · {fmtDate(n.published_at, locale)}</p></div>
                      <Unsave kind="news" id={n.id} />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {d.resources.length > 0 && (
              <Section title={t('me.saved.resources')}>
                <ul className="flex flex-col gap-2">
                  {d.resources.map((r) => (
                    <li key={r.id} className="card p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0"><a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">{r.name}</a>
                        <p className="text-sub text-[14px]">{r.provider}</p></div>
                      <Unsave kind="resource" id={r.id} />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        );
      }}
    </Async>
    </>
  );
}

function Calendar() {
  const { t, locale } = useApp();
  const q = useQuery<{ events: EventItem[] }>('/me/calendar');
  return (
    <div className="flex flex-col gap-6">
      <div className="card p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3 items-start">
          <CalendarDays className="text-accent shrink-0 mt-1" aria-hidden />
          <div>
            <p className="font-semibold">{t('me.calendar.icsTitle')}</p>
            <p className="text-sub text-[14px] max-w-xl">{t('me.calendar.icsBody')}</p>
          </div>
        </div>
        <a href="/api/v1/me/calendar.ics" className="btn btn-outline" download><Download size={18} aria-hidden />{t('me.calendar.icsDownload')}</a>
      </div>
      <CalendarFeedPanel />
      <Async q={q}>
        {(d) => {
          if (!d.events.length) return <Empty title={t('me.calendar.empty')} body={t('me.calendar.emptyBody')} action={<Link to="/discover" className="btn btn-primary">{t('me.overview.discover')}</Link>} />;
          const groups = new Map<string, EventItem[]>();
          for (const e of d.events) {
            const k = fmtDate(e.starts_at, locale, e.timezone, { dateStyle: 'full' });
            groups.set(k, [...(groups.get(k) ?? []), e]);
          }
          const past = (e: EventItem) => new Date(e.ends_at ?? e.starts_at).getTime() < Date.now();
          return (
            <ol className="flex flex-col gap-6">
              {[...groups.entries()].map(([day, evs]) => (
                <li key={day}>
                  <h2 className="text-[16px] font-bold mb-2 capitalize">{day}</h2>
                  <ul className="flex flex-col gap-2">
                    {evs.map((e) => (
                      <li key={e.id} className={`card p-4 flex flex-wrap items-center gap-3 justify-between ${past(e) ? 'opacity-70' : ''}`}>
                        <div className="min-w-0">
                          <Link to={`/events/${e.slug}`} className="font-semibold hover:underline">{e.title}</Link>
                          <p className="text-sub text-[14px]">{fmtDateTime(e.starts_at, locale, e.timezone)} · {e.city ?? t('attend.placeOnline')}</p>
                        </div>
                        <div className="flex gap-1.5 flex-wrap">
                          {past(e) && <span className="badge">{t('me.calendar.past')}</span>}
                          {e.status === 'cancelled' && <span className="badge badge-danger">{t('me.calendar.cancelled')}</span>}
                          {e.rsvp === 'going' && <span className="badge badge-ok">{t('me.calendar.going')}</span>}
                          {e.rsvp === 'waitlist' && <span className="badge badge-warn">{t('me.calendar.waitlist')}</span>}
                          {e.saved && <span className="badge badge-accent">{t('common.saved')}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          );
        }}
      </Async>
    </div>
  );
}


function notificationLink(n: Notification): string | null {
  if (n.kind === 'inbox.changed') return inboxAlertLink(n);
  const p = n.payload ?? {};
  if (n.kind === 'saved_search.match' || n.kind === 'event.series_update') return '/me/saved';
  if (n.kind === 'event.access_asked') return `/organize/events/${p.eventId}`;
  if (p.eventId) return `/events/${p.eventId}`;
  if (p.planId) return `/me/plans/${p.planId}`;
  if (n.kind === 'moderation.overdue') return '/admin/moderation';
  if (n.kind.startsWith('moderation') || n.kind.startsWith('appeal')) return '/me/moderation';
  if (p.orgId) return '/organize';
  if (p.groupId) return '/community';
  return null;
}

function Notifications() {
  const { t, locale, refreshMe } = useApp();
  const [category, setCategory] = useState<'all' | 'plans' | 'events' | 'community' | 'safety'>('all');
  const [planId, setPlanId] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const filtered = category !== 'all' || !!planId || onlyUnread;
  const q = useQuery<{ notifications: Notification[]; plans?: { id: string; title: string }[] }>(
    `/me/notifications${qs({ category: category === 'all' ? undefined : category, planId: category === 'plans' && planId ? planId : undefined, unread: onlyUnread ? '1' : undefined })}`);
  const { pending, run } = useAction();
  const [plans, setPlans] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => { if (q.data?.plans) setPlans(q.data.plans); }, [q.data]);
  const unread = q.data?.notifications.filter((n) => !n.read_at).length ?? 0;
  const markAll = async () => {
    const r = await run('read', () => post('/me/notifications/read'), t('me.notifications.allRead'));
    if (r) {
      const now = new Date().toISOString();
      q.setData((d) => d && ({ notifications: d.notifications.map((n) => ({ ...n, read_at: n.read_at ?? now })) }));
      void refreshMe();
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <PushPanel />
      <div className="flex items-center justify-between gap-3">
        <p className="text-sub">{unread ? t('me.notifications.unread', { n: unread }) : t('me.notifications.noneUnread')}</p>
        <button type="button" className="btn btn-sm btn-outline" disabled={!unread || pending === 'read'} onClick={markAll}>{t('me.notifications.markAll')}</button>
      </div>
      <fieldset className="flex flex-wrap items-end gap-3">
        <legend className="sr-only">{t('me.notifications.filters')}</legend>
        <div className="w-full sm:w-56"><Field label={t('me.notifications.category')}>{(p) => (
          <select {...p} className="input" value={category} onChange={(e) => { setCategory(e.target.value as typeof category); setPlanId(''); }}>
            {(['all', 'plans', 'events', 'community', 'safety'] as const).map((c) => <option key={c} value={c}>{t(`me.notifications.cat.${c}`)}</option>)}
          </select>)}</Field></div>
        {category === 'plans' && plans.length > 0 && <div className="w-full sm:w-64"><Field label={t('me.notifications.plan')}>{(p) => (
          <select {...p} className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">{t('me.notifications.allPlans')}</option>
            {plans.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>)}</Field></div>}
        <label className="check min-h-[44px]"><input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} />{t('me.notifications.onlyUnread')}</label>
      </fieldset>
      {category === 'plans' && <p className="hint">{t('me.notifications.planHint')}</p>}
      <Async q={q}>
        {(d) => d.notifications.length ? (
          <ul className="flex flex-col gap-2" aria-live="polite">
            {d.notifications.map((n) => {
              const link = notificationLink(n);
              const text = notificationText(n, t, locale);
              return (
                <li key={n.id} className={`card p-4 flex gap-3 items-start ${n.read_at ? '' : 'border-accent-line bg-accent-soft'}`}>
                  <Bell size={18} className={`mt-1 shrink-0 ${n.read_at ? 'text-sub' : 'text-accent'}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    {!n.read_at && <span className="sr-only">{t('me.notifications.new')}: </span>}
                    {link ? <Link to={link} state={n.kind === 'saved_search.match' ? { searchId: n.payload?.searchId } : n.kind === 'event.series_update' ? { seriesId: n.payload?.seriesId } : undefined} className="hover:underline">{text}</Link> : <span>{text}</span>}
                    <p className="text-[13px] text-sub mt-0.5"><time dateTime={n.created_at}>{fmtRelative(n.created_at, locale)}</time></p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : filtered ? <Empty icon={<Bell size={28} />} title={t('me.notifications.emptyFiltered')} body={t('me.notifications.emptyFilteredBody')} />
          : <Empty icon={<Bell size={28} />} title={t('me.notifications.empty')} body={t('me.notifications.emptyBody')} />}
      </Async>
    </div>
  );
}
