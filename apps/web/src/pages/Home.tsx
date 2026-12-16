import { inboxAlertLink } from '../lib/inbox-alert';
import { Anywhere } from '../components/Anywhere';
import { discoveryCity } from '@openpride/shared';
import { prepareQuestion } from '../lib/conciergeHandoff';
import { useState } from 'react';
import { put } from '../lib/api';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, CalendarHeart, Link2, Megaphone, Search, Compass, EyeOff, HeartHandshake, Lock, MessageCircle, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { likelyMember, useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import type { EventItem, Notification } from '../lib/types';
import { EventGrid } from '../components/EventCard';
import { Async, Empty, Section } from '../components/ui';
import { fmtDate, fmtRelative, presetRange } from '../lib/format';
import { notificationText } from '../lib/notifications';

function ConciergeBox() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const [msg, setMsg] = useState('');
  const examples = ['home.conciergeEx1', 'home.conciergeEx2', 'home.conciergeEx3'];
  const go = (m: string) => nav('/concierge', { state: prepareQuestion(m, user?.id ?? null) });
  return (
    <div className="card card-shadow p-5 relative overflow-hidden">
      <div className="pride-bar absolute inset-x-0 top-0" aria-hidden />
      <div className="flex items-center gap-2 text-accent font-bold"><Sparkles size={18} aria-hidden />{t('nav.concierge')}</div>
      <p className="mt-2 text-[17px] font-bold">{t('home.conciergeTitle')}</p>
      <p className="text-sub mt-1 text-[15px]">{t('home.conciergeBody')}</p>
      <form className="mt-4 flex flex-col sm:flex-row gap-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) go(msg.trim()); }}>
        <label htmlFor="home-concierge" className="sr-only">{t('concierge.inputLabel')}</label>
        <input id="home-concierge" className="input flex-1" placeholder={t('concierge.shortPrompt')} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={2000} />
        <button className="btn btn-primary" type="submit">{t('home.ask')}<ArrowRight size={16} aria-hidden /></button>
      </form>
      <div className="flex flex-wrap gap-2 mt-3">
        {examples.map((k) => <button key={k} type="button" className="chip !whitespace-normal text-left max-w-full" onClick={() => go(t(k))}>{t(k)}</button>)}
      </div>
    </div>
  );
}

/** One clear discovery action: where and when, straight into Explore with shareable filters. */
function HeroSearch() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const cities = useQuery<{ cities: { city: string; country: string; events: number }[] }>('/cities?real=true');
  const [city, setCity] = useState('');
  const [when, setWhen] = useState<'any' | 'today' | 'weekend'>('any');
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams({ real: "true" });
    if (city.trim()) p.set('city', discoveryCity(city));
    const r = presetRange(when);
    if (r.from) p.set('from', r.from);
    if (r.to) p.set('to', r.to);
    nav(`/discover?${p}`);
  }
  return (
    <form className="mt-7 card p-3 flex flex-col gap-3" onSubmit={submit} role="search" aria-label={t('home.search.label')} data-testid="hero-search">
      <div className="flex flex-col sm:flex-row gap-2">
        <label htmlFor="hero-city" className="sr-only">{t('common.city')}</label>
        <input id="hero-city" className="input flex-1" list="hero-city-list" autoComplete="off" placeholder={t('home.search.cityPlaceholder')} value={city} onChange={(e) => setCity(e.target.value)} />
        <datalist id="hero-city-list">{cities.data?.cities.map((c) => <option key={`${c.city}-${c.country}`} value={c.city}>{`${c.city} (${c.events})`}</option>)}</datalist>
        <button type="submit" className="btn btn-dark"><Search size={16} aria-hidden />{t('home.ctaDiscover')}</button>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t('home.search.when')}</legend>
        {(['any', 'today', 'weekend'] as const).map((w) => (
          <label key={w} className={`chip cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${when === w ? 'is-active' : ''}`}>
            <input type="radio" name="hero-when" value={w} className="sr-only" checked={when === w} onChange={() => setWhen(w)} />
            {t(`home.search.${w}`)}
          </label>
        ))}
      </fieldset>
      <button type="button" className="btn btn-primary" onClick={() => {
        const question = t('home.weekendPrompt', { city: city.trim() || 'Lisboa' });
        nav('/concierge', { state: prepareQuestion(question, user?.id ?? null) });
      }}>
        <CalendarHeart size={18} aria-hidden />{t('home.planWeekend')}
        {!city.trim() && <span>· Lisboa</span>}
      </button>
    </form>
  );
}

function Landing() {
  const { t } = useApp();
  useDocumentTitle(t('home.landingTitle'));
  const events = useQuery<{ events: EventItem[] }>('/events?dates=first&limit=6&real=true');
  const promises = [
    { icon: ShieldCheck, k: 'p1' }, { icon: EyeOff, k: 'p2' }, { icon: Lock, k: 'p3' }, { icon: HeartHandshake, k: 'p4' },
  ];
  const pillars = [
    { icon: Compass, k: 'discover', to: '/discover' }, { icon: Users, k: 'community', to: '/community' },
    { icon: MessageCircle, k: 'news', to: '/news' }, { icon: CalendarHeart, k: 'mylife', to: '/me' },
  ];
  return (
    <div>
      <section className="border-b border-line bg-bg2">
        <div className="container-op py-12 sm:py-20 grid gap-10 lg:grid-cols-[1.1fr_1fr] items-center [&>*]:min-w-0">
          <div>
            <p className="badge badge-accent mb-4 !whitespace-normal">{t('home.eyebrow')}</p>
            <h1 className="text-[32px] min-[360px]:text-[36px] sm:text-[52px] break-words hyphens-none text-balance font-extrabold leading-[1.05] tracking-tight">{t('home.heroTitle')}</h1>
            <p className="text-sub text-[18px] mt-5 max-w-xl">{t('home.heroBody')}</p>
            <div className="mt-6 flex flex-wrap gap-4 items-center">
              <Link to="/me/inbox" className="btn btn-primary"><Link2 size={18} aria-hidden />{t('inbox.drop')}</Link>
              <Link to="/me/inbox#season" className="link">Pride 2027</Link>
            </div>
          </div>
          <figure className="relative overflow-hidden rounded-[24px] bg-bg lg:self-stretch min-h-56">
            <img src="/lisboa-august-dominus.jpg" width={960} height={1280} alt="" fetchPriority="high"
              className="absolute inset-0 w-full h-full object-cover object-[center_36%]" />
            <figcaption className="absolute bottom-3 left-3 right-3 w-fit rounded-xl bg-black/80 text-white text-[13px] px-3 py-2">
              <a className="underline underline-offset-2" href="https://commons.wikimedia.org/wiki/File:Panorama_Lisabona_27.8.2024.jpg" rel="noreferrer" target="_blank">Lisboa · August Dominus · Wikimedia Commons · CC0</a>
            </figcaption>
          </figure>
        </div>
      </section>

      <div className="container-op">
        <section className="max-w-3xl mx-auto">
            <HeroSearch />
            <details className="mt-4">
              <summary className="cursor-pointer font-bold text-accent">{t('home.conciergeTitle')}</summary>
              <div className="mt-3"><ConciergeBox /></div>
            </details>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-[15px]">
              <Link to="/discover?attend=online&real=true" className="link">{t("discover.alsoOnline")}</Link>
              <a href="/agents" className="link">{t('me.privacy.agents.start')}</a>
              <Link to="/signup" className="link">{t('home.ctaJoin')}</Link>
              <Link to="/organize" className="link inline-flex items-center gap-1.5"><Megaphone size={16} aria-hidden />{t('home.search.organizer')}</Link>
              <Link to="/capture" className="link inline-flex items-center gap-1.5"><Link2 size={16} aria-hidden />{t('home.captureLink')}</Link>
            </div>
            <p className="hint mt-2 flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden className="shrink-0" />{t('home.captureTrust')}</p>
        </section>
        <Section title={t('home.upcoming')} action={<Link to="/discover?real=true" className="link text-[15px]">{t('common.seeAll')}</Link>}>
          <Async q={events}>
            {(d) => d.events.length ? (
              <>
                <EventGrid events={d.events} balanced />
                {d.events.some((e) => e.is_demo) && <p className="hint mt-3">{t('home.demoNote')}</p>}
              </>
            ) : (
              <Empty icon={<CalendarHeart size={28} />} title={t('home.noEventsTitle')} body={t('home.noEventsBody')}
                action={<div className="flex flex-wrap justify-center gap-2"><Anywhere />
                  <Link to="/resources" className="btn btn-outline">{t('footer.resources')}</Link>
                  <Link to="/organize/events/new" className="btn btn-primary">{t('home.organiserCta')}</Link>
                  <Link to="/organize?calendar=1" className="btn btn-outline">{t("proposal.title")}</Link>
                </div>} />
            )}
          </Async>
        </Section>

        <Section title={t('home.pillarsTitle')}>
          {/* QA-20261209-OP-LP-005: original in-house illustration (no third-party rights), decorative. */}
          <img src="/illustrations/community.svg" alt="" width={960} height={240} loading="lazy" decoding="async" className="w-full h-auto rounded-[18px] mb-4 max-h-[200px] object-cover" />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {pillars.map((p) => (
              <li key={p.k}>
                <Link to={p.to} className="card p-5 flex flex-col gap-2 h-full hover:border-sub/40">
                  <p.icon size={22} className="text-accent" aria-hidden />
                  <span className="font-bold text-[17px]">{t(`home.pillars.${p.k}Title`)}</span>
                  <span className="text-sub text-[14px]">{t(`home.pillars.${p.k}Body`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={t('home.promiseTitle')}>
          <div className="card p-6 sm:p-8 grid gap-6 md:grid-cols-2">
            {promises.map((p) => (
              <div key={p.k} className="flex gap-4">
                <span className="w-11 h-11 rounded-[14px] bg-accent-soft text-accent flex items-center justify-center shrink-0" aria-hidden><p.icon size={22} /></span>
                <div>
                  <h3 className="font-bold text-[16px]">{t(`home.promise.${p.k}Title`)}</h3>
                  <p className="text-sub text-[15px] mt-1">{t(`home.promise.${p.k}Body`)}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[15px]"><Link to="/safety" className="link">{t('home.readSafety')}</Link> · <Link to="/privacy" className="link">{t('home.readPrivacy')}</Link></p>
        </Section>

        <Section title={t('home.organisersTitle')}>
          <div className="card p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-5 justify-between bg-accent-soft border-accent-line">
            <div className="max-w-2xl">
              <p className="text-[17px] font-semibold">{t('home.organisersBody')}</p>
              <p className="text-sub mt-1 text-[15px]">{t('home.organisersHint')}</p>
            </div>
            <Link to="/organize" className="btn btn-primary shrink-0">{t('home.organiserCta')}</Link>
          </div>
        </Section>
      </div>
    </div>
  );
}

type HomeData = {
  city: string | null; going: EventItem[]; saved: EventItem[]; plans: { id: string; title: string; starts_on: string | null; items: number | null }[];
  followedOrgEvents: EventItem[]; groupsActivity: { id: string; body: string; kind: string; created_at: string; group_name: string; group_slug: string; author: string }[];
  hasGroups?: boolean; suggestedGroups?: { id: string; slug: string; name: string; city: string | null; members: number }[];
  notifications: Notification[];
  forYou: (EventItem & { why: ('org' | 'city' | 'category' | 'accessible')[] })[];
};

function PersonaliseCard() {
  const { t, setUser, toast, errorText } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <section className="card p-5 mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="personalise-h">
      <div className="min-w-0">
        <h2 id="personalise-h" className="font-bold text-[18px]">{t('home.personalise')}</h2>
        <p className="text-sub text-[15px]">{t('home.personaliseBody')}</p>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        <Link to="/welcome?next=%2F" className="btn btn-primary">{t('home.personaliseCta')}</Link>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={async () => {
          setBusy(true);
          try { setUser((await put('/me/onboarding', { skipped: true })).user); } catch (e) { toast(errorText(e), 'error'); setBusy(false); }
        }}>{t('home.dismiss')}</button>
      </div>
    </section>
  );
}

function MemberHome() {
  const { t, user, locale } = useApp();
  useDocumentTitle(t('nav.home'));
  const home = useQuery<HomeData>('/me/home');
  const nearby = useQuery<{ events: EventItem[] }>(home.data ? `/events?dates=first&limit=6&real=true${home.data.city ? `&city=${encodeURIComponent(home.data.city)}` : ''}` : null);
  return (
    <div className="container-op">
      <header className="pt-6 pb-2 sm:pt-10">
        <h1 className="text-[28px] sm:text-[36px] font-extrabold">{t('home.hello', { name: user?.chosen_name || user?.display_name || '' })}</h1>
        <p className="text-sub mt-1">{t('home.memberSub')}</p>
      </header>
      <div className="mt-5"><ConciergeBox /></div>
      <Link to="/capture" className="card p-4 mt-3 flex items-center gap-3 hover:bg-bg2">
        <Link2 size={20} aria-hidden className="text-accent shrink-0" />
        <span className="min-w-0"><span className="block font-semibold">{t('home.captureLink')}</span><span className="hint">{t('home.captureTrust')}</span></span>
        <ArrowRight size={16} aria-hidden className="ml-auto shrink-0" />
      </Link>
      {user && !user.onboarding?.done && <PersonaliseCard />}
      <Async q={home}>
        {(d) => (
          <>
            {(d.forYou.length > 0 || user?.onboarding?.done) && (
              <Section title={t('home.forYou')} action={<Link to="/welcome?next=%2F" className="link text-[15px]">{t('home.editFollows')}</Link>}>
                {d.forYou.length ? <>
                  <p className="text-sub text-[14px] -mt-2 mb-3">{t('home.forYouHint')}</p>
                  <EventGrid events={d.forYou} compact note={(e) => e.why.map((w) => t(`home.why.${w}`, { city: e.city ?? '', topic: t(`categories.${e.category}`) })).join(' · ')} />
                </> : <p className="text-sub text-[15px]">{t('home.forYouEmpty')}</p>}
              </Section>
            )}
            <Section title={t('home.yourUpcoming')} action={<Link to="/me" className="link text-[15px]">{t('nav.myLife')}</Link>}>
              {d.going.length ? <EventGrid events={d.going} compact /> : <Empty title={t('home.noRsvps')} action={<Link to="/discover" className="btn btn-outline">{t('home.ctaDiscover')}</Link>} />}
            </Section>
            {d.saved.length > 0 && <Section title={t('home.saved')}><EventGrid events={d.saved} compact /></Section>}
            <Section title={d.city ? t('home.nearYou', { city: d.city }) : t('home.upcoming')} action={<Link to="/discover?real=true" className="link text-[15px]">{t('common.seeAll')}</Link>}>
              {!d.city && <p className="notice mb-3 text-[14px]">{t('home.setCity')} <Link to="/welcome?next=%2F" className="link">{t('home.personaliseCta')}</Link></p>}
              <Async q={nearby}>{(n) => n.events.length ? <EventGrid events={n.events} /> : <><Empty title={t('home.noEventsTitle')} body={t('home.noEventsBody')} /><Anywhere />{d.city && <CityRecovery city={d.city} />}</>}</Async>
            </Section>
            {d.followedOrgEvents.length > 0 && <Section title={t('home.fromFollowed')}><EventGrid events={d.followedOrgEvents} compact /></Section>}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mt-10">
              <section className="card p-5">
                <h2 className="font-bold text-[18px] mb-3">{t('home.plans')}</h2>
                {d.plans.length ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {d.plans.map((p) => <li key={p.id} className="py-2"><Link to="/me/plans" className="font-semibold hover:underline">{p.title}</Link>
                      <p className="text-sub text-[13px]">{p.starts_on ? fmtDate(p.starts_on, locale) : ''}{p.items ? ` · ${t('home.planItems', { n: p.items })}` : ''}</p></li>)}
                  </ul>
                ) : <p className="text-sub text-[15px]">{t('home.noPlans')}</p>}
                <Link to="/me/plans" className="btn btn-sm btn-outline mt-3">{t('home.managePlans')}</Link>
              </section>
              <section className="card p-5">
                <h2 className="font-bold text-[18px] mb-3">{t(d.hasGroups ? 'home.groupActivity' : d.suggestedGroups?.length ? 'home.suggestedGroups' : 'nav.community')}</h2>
                {d.hasGroups && d.groupsActivity.length ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {d.groupsActivity.map((p) => (
                      <li key={p.id} className="py-2">
                        <Link to={`/groups/${p.group_slug}`} className="font-semibold text-[14px] hover:underline">{p.group_name}</Link>
                        <p className="text-[14px] line-clamp-2">{p.body}</p>
                        <p className="text-sub text-[12px]">{p.author} · {fmtRelative(p.created_at, locale)}</p>
                      </li>
                    ))}
                  </ul>
                ) : !d.hasGroups && d.suggestedGroups?.length ? (
                  <div>
                    <p className="text-sub text-[14px] mb-2">{t('home.suggestedGroupsHint')}</p>
                    <ul className="flex flex-col divide-y divide-line">
                      {d.suggestedGroups.map((g) => (
                        <li key={g.id} className="py-2"><Link to={`/groups/${g.slug}`} className="font-semibold text-[14px] hover:underline">{g.name}</Link>
                          {g.city ? <p className="text-sub text-[12px]">{g.city}</p> : null}</li>
                      ))}
                    </ul>
                  </div>
                ) : <p className="text-sub text-[15px]">{t(d.hasGroups ? 'home.noGroupActivity' : 'community.noMyGroups')}</p>}
                <Link to="/community" className="btn btn-sm btn-outline mt-3">{t('nav.community')}</Link>
              </section>
              <section className="card p-5">
                <h2 className="font-bold text-[18px] mb-3">{t('nav.notifications')}</h2>
                {d.notifications.length ? (
                  <ul className="flex flex-col divide-y divide-line">
                    {d.notifications.map((n) => {
                      const link = inboxAlertLink(n);
                      const text = notificationText(n, t, locale);
                      return (
                      <li key={n.id} className="py-2 text-[14px]">
                        <span className={n.read_at ? 'text-sub' : 'font-semibold'}>{link ? <Link className="underline" to={link}>{text}</Link> : text}</span>
                        <p className="text-sub text-[12px]">{fmtRelative(n.created_at, locale)}</p>
                      </li>
                    );})}
                  </ul>
                ) : <p className="text-sub text-[15px]">{t('home.noNotifications')}</p>}
                <Link to="/me/notifications" className="btn btn-sm btn-outline mt-3">{t('common.seeAll')}</Link>
              </section>
            </div>
          </>
        )}
      </Async>
    </div>
  );
}


export default function Home() {
  const { user, ready } = useApp();
  if (!ready) return likelyMember() ? <div className="container-op py-10"><div className="skeleton h-64" /></div> : <Landing />;
  return user ? <MemberHome /> : <Landing />;
}

/** §3.1 on Home: when the member's city has nothing, preview the opt-in ways out (online sessions, reviewed resources). */
function CityRecovery({ city }: { city: string }) {
  const { t } = useApp();
  const r = useQuery<{ options: { kind: string; count: number }[]; resources: { count: number; city: string } | null }>(`/events/recovery?city=${encodeURIComponent(city)}`);
  const online = r.data?.options.find((o) => o.kind === 'online');
  if (!online && !r.data?.resources) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2" data-testid="home-recovery">
      {online && <Link className="btn btn-outline btn-sm" to={`/discover?city=${encodeURIComponent(city)}&alsoOnline=true`}>{t('discover.recovery.online', { n: online.count })}</Link>}
      {r.data?.resources && <Link className="btn btn-outline btn-sm" to={`/cities/${encodeURIComponent(r.data.resources.city)}`}>{t('discover.recoveryResources', { n: r.data.resources.count })}</Link>}
    </div>
  );
}
