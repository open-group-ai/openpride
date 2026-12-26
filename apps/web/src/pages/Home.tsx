import { PHOTOS } from '../lib/photos';
import { inboxAlertLink } from '../lib/inbox-alert';
import { Anywhere } from '../components/Anywhere';
import { prepareQuestion } from '../lib/conciergeHandoff';
import { useState } from 'react';
import { put, qs } from '../lib/api';
import { Link, useNavigate } from 'react-router';
import { ArrowDown, ArrowRight, BellRing, CalendarHeart, CalendarPlus, EyeOff, HeartHandshake, Inbox, Link2, Lock, Megaphone, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { likelyMember, useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import type { EventItem, NewsItem, Notification, Resource } from '../lib/types';
import { EventGrid } from '../components/EventCard';
import { CityTile } from '../components/CityTile';
import { NewsCard } from './News';
import { InstallApp } from '../components/InstallApp';
import { ResourceTile, nearestResources } from '../components/ResourceTile';
import { SourceCover } from '../components/SourceCover';
import { Async, Empty, Section } from '../components/ui';
import { fmtDate, fmtRelative } from '../lib/format';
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
      <p className="mt-2 text-[20px] font-extrabold">{t('home.conciergeTitle')}</p>
      <p className="text-sub mt-0.5 text-[15px]">{t('home.conciergeBody')}</p>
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

type Org = { id: string; slug: string; name: string; logo_url: string | null; city: string | null; is_demo: boolean };

function LandingAsk() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const [msg, setMsg] = useState('');
  return (
    <form role="search" aria-label={t('landing.askLabel')} data-testid="hero-search"
      className="mt-6 flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 max-[379px]:pl-3.5 shadow-[0_12px_40px_rgba(0,0,0,.25)] max-w-xl"
      onSubmit={(e) => { e.preventDefault(); const m = msg.trim(); if (m) nav('/concierge', { state: prepareQuestion(m, user?.id ?? null) }); else nav('/discover?real=true'); }}>
      <Sparkles size={20} aria-hidden className="text-[#5b21b6] shrink-0" />
      <label htmlFor="hero-ask" className="sr-only">{t('landing.askLabel')}</label>
      <input id="hero-ask" className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-[#0a0a0a] placeholder:text-[#56616c] min-h-[44px]"
        placeholder={t('landing.askPlaceholder')} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={2000} autoComplete="off" />
      <button type="submit" className="btn !bg-[#5b21b6] !text-white shrink-0 !px-5 max-[379px]:!px-3.5"><span className="max-[400px]:sr-only">{t('landing.ask')}</span><ArrowRight size={18} aria-hidden /></button>
    </form>
  );
}

/** What the product does, shown rather than described. Clearly labelled as a sample; nothing here is a listed event. */
function SamplePlan() {
  const { t } = useApp();
  const steps = [{ icon: Inbox, k: '1' }, { icon: Sparkles, k: '2' }, { icon: CalendarHeart, k: '3' }];
  const done = [{ icon: CalendarPlus, k: 'sampleA' }, { icon: UserPlus, k: 'sampleB' }, { icon: BellRing, k: 'sampleC' }];
  return (
    <section className="mt-12 card overflow-hidden grid lg:grid-cols-2" aria-labelledby="drop-h">
      <div className="p-6 sm:p-10 flex flex-col justify-center">
        <h2 id="drop-h" className="text-[26px] sm:text-[34px] font-extrabold text-balance">{t('home.heroTitle')}</h2>
        <ol className="mt-6 flex flex-col gap-4">
          {steps.map((s) => (
            <li key={s.k} className="flex items-center gap-4">
              <span className="w-11 h-11 shrink-0 rounded-[14px] bg-accent-soft text-accent flex items-center justify-center" aria-hidden><s.icon size={20} /></span>
              <span><span className="block font-bold text-[16px]">{t(`landing.step${s.k}`)}</span><span className="block text-sub text-[14px]">{t(`landing.step${s.k}Body`)}</span></span>
            </li>
          ))}
        </ol>
        <Link to="/me/inbox" className="btn btn-primary mt-7 self-start"><Link2 size={18} aria-hidden />{t('inbox.drop')}</Link>
      </div>
      <figure className="m-0 bg-accent-soft p-6 sm:p-10 flex flex-col items-center justify-center gap-3" data-testid="sample-plan">
        <div className="w-full max-w-[340px] card px-4 py-3 flex items-center gap-3 text-[14px] text-sub">
          <Link2 size={18} aria-hidden className="text-accent shrink-0" /><span className="truncate">{t('landing.sampleLink')}</span>
        </div>
        <ArrowDown size={20} aria-hidden className="text-accent" />
        <div className="w-full max-w-[340px] card card-shadow overflow-hidden">
          <div className="pride-bar" aria-hidden />
          <div className="p-5">
            <div className="flex items-center justify-between gap-2"><p className="text-[13px] font-semibold text-accent">{t('landing.samplePlan')}</p><span className="badge badge-warn">{t('landing.sample')}</span></div>
            <p className="mt-1 text-[20px] font-extrabold leading-tight">{t('landing.sampleEvent')}</p>
            <p className="text-sub text-[14px] mt-0.5">{t('landing.sampleWhen')}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {done.map((d) => (
                <li key={d.k} className="flex items-center gap-2.5 text-[14px] font-medium">
                  <span className="w-8 h-8 shrink-0 rounded-full bg-ok-soft text-ok flex items-center justify-center" aria-hidden><d.icon size={16} /></span>{t(`landing.${d.k}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </figure>
    </section>
  );
}

const seeAll = 'link text-[15px] inline-flex items-center min-h-[44px] -my-2.5 shrink-0';

/** Newest story from each source first, so one busy publisher never fills the row. */
function onePerSource(all: NewsItem[], n: number) {
  const seen = new Set<string>();
  const first = all.filter((x) => !seen.has(x.source_name) && seen.add(x.source_name));
  return [...first, ...all.filter((x) => !first.includes(x))].slice(0, n);
}

function Landing() {
  const { t, locale } = useApp();
  useDocumentTitle(t('home.landingTitle'));
  const region = locale.startsWith('pt') ? 'pt' : locale.startsWith('es') ? 'es' : '';
  const news = useQuery<{ news: NewsItem[] }>(`/news${qs({ limit: 40, region })}`);
  const events = useQuery<{ events: EventItem[] }>('/events?dates=first&limit=6&real=true');
  const cities = useQuery<{ cities: { city: string; country: string; events: number }[]; hubs?: { slug: string }[] }>('/cities?real=true');
  const orgs = useQuery<{ organizations: Org[] }>('/organizations');
  const resources = useQuery<{ resources: Resource[] }>('/resources');
  const count = (c: string) => cities.data?.cities.find((x) => x.city === c)?.events ?? 0;
  const live = (slug: string) => !!cities.data?.hubs?.some((h) => h.slug === slug);
  const realOrgs = (orgs.data?.organizations ?? []).filter((o) => !o.is_demo);
  const support = nearestResources(resources.data?.resources ?? [], locale, 6);
  const upcoming = events.data?.events ?? [];
  const headlines = onePerSource((news.data?.news ?? []).filter((n) => n.language.slice(0, 2) === locale.slice(0, 2)), 4);
  const promises = [{ icon: ShieldCheck, k: 'p1' }, { icon: EyeOff, k: 'p2' }, { icon: Lock, k: 'p3' }, { icon: HeartHandshake, k: 'p4' }];
  return (
    <div>
      {/* Hero: the photo stays clear of the text, so both are readable at any width. */}
      <section className="relative isolate overflow-hidden bg-[#1a0b3d] text-white min-[900px]:min-h-[600px] min-[900px]:flex min-[900px]:items-center">
        <div className="relative h-[200px] max-[379px]:h-[150px] min-[600px]:h-[300px] min-[900px]:absolute min-[900px]:inset-y-0 min-[900px]:right-0 min-[900px]:h-auto min-[900px]:w-[54%]">
          <picture>
            <source media="(min-width: 600px)" srcSet={PHOTOS.hero.src2} />
            <img src={PHOTOS.hero.src} alt={t('landing.heroAlt')} width={860} height={708} fetchPriority="high" decoding="async" className="w-full h-full object-cover object-[30%_45%] min-[900px]:object-[20%_60%]" />
          </picture>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_60%,#1a0b3d_100%)] min-[900px]:bg-[linear-gradient(90deg,#1a0b3d_0%,transparent_22%)]" aria-hidden />
        </div>
        <div className="container-op relative pt-3 pb-9 min-[900px]:py-16">
          <div className="min-[900px]:w-[47%]">
            <h1 className="text-[36px] max-[379px]:text-[30px] sm:text-[52px] min-[1200px]:text-[60px] font-extrabold leading-[1.04] tracking-tight text-balance hyphens-none">{t('landing.title')}</h1>
            <p className="mt-3 sm:mt-5 max-w-lg text-[17px] sm:text-[19px] leading-snug text-white/85">{t('landing.sub')}</p>
            <LandingAsk />
            <InstallApp className="mt-4" />
          </div>
        </div>
      </section>

      <div className="container-op">
        {upcoming.length > 0 ? (
          <Section title={t('landing.soon')} action={<Link to="/discover?real=true" className={seeAll}>{t('common.seeAll')}</Link>}>
            <EventGrid events={upcoming} />
          </Section>
        ) : !events.loading && (
          <div className="mt-6 card p-4 sm:p-5 flex items-center gap-3 sm:gap-4 bg-accent-soft border-accent-line" data-testid="event-alert">
            <span className="w-11 h-11 shrink-0 rounded-full bg-accent text-accent-ink flex items-center justify-center" aria-hidden><BellRing size={20} /></span>
            <p className="font-semibold text-[15px] sm:text-[17px] leading-snug min-w-0 flex-1">{t('landing.emptyAlert')}</p>
            <Link to={`/signup?next=${encodeURIComponent('/discover?real=true')}`} className="btn btn-primary shrink-0">{t('landing.getAlerts')}</Link>
          </div>
        )}

        {support.length > 0 && (
          <Section title={t('landing.support')} action={<Link to="/resources" className={seeAll}>{t('common.seeAll')}</Link>}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{support.map((r, i) => <li key={r.id} className={i > 3 ? 'max-sm:hidden' : ''}><ResourceTile r={r} /></li>)}</ul>
          </Section>
        )}

        <SamplePlan />

        {headlines.length > 0 && (
          <Section title={t('landing.news')} action={<Link to="/news" className={seeAll}>{t('common.seeAll')}</Link>}>
            {headlines.length === 1 ? <NewsCard n={headlines[0]} lead /> : <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 -mx-4 px-4 pb-2 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] sm:overflow-visible">
              {headlines.map((n) => (
                <li key={n.id} className="snap-start shrink-0 w-[78%] sm:w-auto">
                  <Link to={`/news/${n.id}`} className="card h-full overflow-hidden flex flex-col hover:border-sub/40 transition-colors">
                    <SourceCover name={n.source_name} />
                    <span className="p-4 flex flex-1 flex-col gap-3">
                      <span className="font-bold text-[16px] leading-snug line-clamp-3 [overflow-wrap:anywhere]">{n.title}</span>
                      <time dateTime={n.published_at} className="text-sub text-[13px] mt-auto">{fmtRelative(n.published_at, locale)}</time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>}
          </Section>
        )}

        <Section title={t('landing.cities')}>
          <ul className="grid gap-4 sm:grid-cols-2">
            {(['lisboa', 'porto'] as const).map((c) => (
              <li key={c}><CityTile city={c} to={`/cities/${c}`} note={count(PHOTOS[c].name) ? t('landing.cityEvents', { n: count(PHOTOS[c].name) }) : live(c) ? t('landing.explore') : t('cities.guideSoon')} /></li>
            ))}
          </ul>
        </Section>

        {realOrgs.length > 0 && (
          <Section title={t('landing.orgs')} action={<Link to="/organizations" className={seeAll}>{t('common.seeAll')}</Link>}>
            <ul className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x" role="list">
              {realOrgs.slice(0, 12).map((o) => (
                <li key={o.id} className="snap-start shrink-0">
                  <Link to={`/organizations/${o.slug}`} className="card w-[148px] h-[120px] p-3 flex flex-col items-center justify-center gap-2 text-center hover:border-sub/40 transition-colors">
                    {o.logo_url
                      ? <span className="w-14 h-14 rounded-[12px] bg-white flex items-center justify-center overflow-hidden ring-1 ring-line"><img src={o.logo_url} alt="" loading="lazy" className="max-w-[88%] max-h-[88%] object-contain" /></span>
                      : <span className="w-14 h-14 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center font-extrabold text-[20px]" aria-hidden>{o.name.slice(0, 1)}</span>}
                    <span className="text-[13px] font-semibold leading-tight line-clamp-2">{o.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title={t('landing.safe')} action={<Link to="/safety" className={seeAll}>{t('home.readSafety')}</Link>}>
          <ul className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            {promises.map((p) => (
              <li key={p.k} className="card p-4 flex max-sm:flex-col sm:items-center gap-3">
                <span className="w-10 h-10 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center shrink-0" aria-hidden><p.icon size={20} /></span>
                <span className="font-semibold text-[15px] leading-snug">{t(`landing.${p.k}`)}</span>
              </li>
            ))}
          </ul>
        </Section>

        <section className="mt-12 relative overflow-hidden rounded-[24px] bg-[#1a0b3d] text-white p-7 sm:p-10 flex flex-col md:flex-row md:items-center gap-5 justify-between">
          <div className="pride-bar absolute inset-x-0 top-0" aria-hidden />
          <div>
            <h2 className="text-[24px] sm:text-[28px] font-extrabold">{t('landing.orgTitle')}</h2>
            <p className="text-white/80 mt-1 text-[16px]">{t('landing.orgBody')}</p>
          </div>
          <Link to="/organize/events/new" className="btn !bg-white !text-[#1a0b3d] self-start md:self-auto shrink-0"><Megaphone size={18} aria-hidden />{t('home.organiserCta')}</Link>
        </section>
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
      </header>
      <div className="mt-3"><ConciergeBox /></div>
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
            {d.going.length > 0 && <Section title={t('home.yourUpcoming')} action={<Link to="/me" className="link text-[15px]">{t('nav.myLife')}</Link>}>
              <EventGrid events={d.going} compact />
            </Section>}
            {d.saved.length > 0 && <Section title={t('home.saved')}><EventGrid events={d.saved} compact /></Section>}
            <Section title={d.city ? t('home.nearYou', { city: d.city }) : t('home.upcoming')} action={<Link to="/discover?real=true" className="link text-[15px]">{t('common.seeAll')}</Link>}>
              {!d.city && <p className="notice mb-3 text-[14px]">{t('home.setCity')} <Link to="/welcome?next=%2F" className="link">{t('home.personaliseCta')}</Link></p>}
              <Async q={nearby}>{(n) => n.events.length ? <EventGrid events={n.events} /> : <><Empty title={t('home.noEventsTitle')} body={t('home.noEventsBody')} action={<Link to="/discover" className="btn btn-outline">{t('home.ctaDiscover')}</Link>} /><Anywhere />{d.city && <CityRecovery city={d.city} />}</>}</Async>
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
    <div className="mt-3 flex flex-wrap justify-center gap-2" data-testid="home-recovery">
      {online && <Link className="btn btn-outline btn-sm" to={`/discover?city=${encodeURIComponent(city)}&alsoOnline=true`}>{t('discover.recovery.online', { n: online.count })}</Link>}
      {r.data?.resources && <Link className="btn btn-outline btn-sm" to={`/cities/${encodeURIComponent(r.data.resources.city)}`}>{t('discover.recoveryResources', { n: r.data.resources.count })}</Link>}
    </div>
  );
}
