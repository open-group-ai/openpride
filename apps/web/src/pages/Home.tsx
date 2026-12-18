import { inboxAlertLink } from '../lib/inbox-alert';
import { Anywhere } from '../components/Anywhere';
import { prepareQuestion } from '../lib/conciergeHandoff';
import { useState } from 'react';
import { put } from '../lib/api';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, ArrowUpRight, Baby, CalendarHeart, Globe2, Inbox, Link2, MapPin, Megaphone, PartyPopper, Search, Compass, EyeOff, HeartHandshake, Lock, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { likelyMember, useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import type { EventItem, NewsItem, Notification } from '../lib/types';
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

/** Real, freely licensed photos (credited on the page). Files are pre-cropped WebP in /public/img. */
export const PHOTOS = {
  hero: { src: '/img/hero.webp', src2: '/img/hero-1600.webp', credit: 'Dale Cruse · CC BY 4.0', href: 'https://commons.wikimedia.org/wiki/File:Modern_Porto_Facade_with_Pride_Flags_and_Azure_Tiles_(54822992312).jpg' },
  lisboa: { src: '/img/lisboa.webp', credit: 'August Dominus · CC0', href: 'https://commons.wikimedia.org/wiki/File:Panorama_Lisabona_27.8.2024.jpg' },
  porto: { src: '/img/porto.webp', credit: 'Daniel Villafruela · CC BY-SA 4.0', href: 'https://commons.wikimedia.org/wiki/File:Porto-Panorama_de_Ribeira-20120910.jpg' },
};

type Org = { id: string; slug: string; name: string; logo_url: string | null; city: string | null; is_demo: boolean };

function LandingAsk() {
  const { t, user } = useApp();
  const nav = useNavigate();
  const [msg, setMsg] = useState('');
  return (
    <form role="search" aria-label={t('landing.askLabel')} data-testid="hero-search"
      className="mt-7 flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-[0_12px_40px_rgba(0,0,0,.25)] max-w-xl"
      onSubmit={(e) => { e.preventDefault(); const m = msg.trim(); if (m) nav('/concierge', { state: prepareQuestion(m, user?.id ?? null) }); else nav('/discover?real=true'); }}>
      <Sparkles size={20} aria-hidden className="text-[#5b21b6] shrink-0" />
      <label htmlFor="hero-ask" className="sr-only">{t('landing.askLabel')}</label>
      <input id="hero-ask" className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-[#0a0a0a] placeholder:text-[#56616c] min-h-[44px]"
        placeholder={t('landing.askPlaceholder')} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={2000} autoComplete="off" />
      <button type="submit" className="btn !bg-[#5b21b6] !text-white shrink-0 !px-5"><span className="max-[400px]:sr-only">{t('landing.ask')}</span><ArrowRight size={18} aria-hidden /></button>
    </form>
  );
}

function QuickChips() {
  const { t } = useApp();
  const today = presetRange('today'), weekend = presetRange('weekend');
  const chips: [string, string, typeof Search][] = [
    ['landing.today', `/discover?real=true&from=${today.from}&to=${today.to}`, CalendarHeart],
    ['landing.weekend', `/discover?real=true&from=${weekend.from}&to=${weekend.to}`, PartyPopper],
    ['landing.free', '/discover?real=true&free=true', Ticket],
    ['landing.family', '/discover?real=true&family=true', Baby],
    ['landing.online', '/discover?real=true&attend=online', Globe2],
  ];
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label={t('landing.quick')}>
      {chips.map(([k, to, Icon]) => (
        <li key={k}><Link to={to} className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[14px] font-semibold backdrop-blur-sm border border-white/25 transition-colors">
          <Icon size={16} aria-hidden />{t(k)}</Link></li>
      ))}
    </ul>
  );
}

function Landing() {
  const { t, locale } = useApp();
  useDocumentTitle(t('home.landingTitle'));
  const region = locale.startsWith('pt') ? 'pt' : locale.startsWith('es') ? 'es' : 'global';
  const news = useQuery<{ news: NewsItem[] }>(`/news?limit=4&region=${region}`);
  const events = useQuery<{ events: EventItem[] }>('/events?dates=first&limit=6&real=true');
  const cities = useQuery<{ cities: { city: string; country: string; events: number }[]; hubs?: { slug: string }[] }>('/cities?real=true');
  const orgs = useQuery<{ organizations: Org[] }>('/organizations');
  const count = (c: string) => cities.data?.cities.find((x) => x.city === c)?.events ?? 0;
  // A hub page exists only once the city passes its launch gate; until then the tile opens Discover for that city.
  const cityHref = (slug: string, name: string) => cities.data?.hubs?.some((h) => h.slug === slug) ? `/cities/${slug}` : `/discover?city=${name}&real=true`;
  const realOrgs = (orgs.data?.organizations ?? []).filter((o) => !o.is_demo);
  const steps = [{ icon: Compass, k: '1' }, { icon: Inbox, k: '2' }, { icon: Sparkles, k: '3' }];
  const promises = [{ icon: ShieldCheck, k: 'p1' }, { icon: EyeOff, k: 'p2' }, { icon: Lock, k: 'p3' }, { icon: HeartHandshake, k: 'p4' }];
  return (
    <div>
      {/* Hero: one real photo, one question, one-tap filters. */}
      <section className="relative isolate overflow-hidden bg-[#1a0b3d] text-white">
        <picture>
          <source media="(min-width: 900px)" srcSet={PHOTOS.hero.src2} />
          <img src={PHOTOS.hero.src} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 -z-10 w-full h-full object-cover object-center" />
        </picture>
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(26,11,61,.2)_0%,rgba(26,11,61,.6)_35%,rgba(26,11,61,.92)_75%)] sm:bg-[linear-gradient(100deg,rgba(26,11,61,.94)_0%,rgba(26,11,61,.74)_45%,rgba(26,11,61,.15)_100%)]" aria-hidden />
        <div className="container-op pt-16 pb-14 sm:pt-24 sm:pb-20 min-h-[520px] sm:min-h-[600px] flex flex-col justify-center">
          <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[13px] font-semibold backdrop-blur-sm">
            <MapPin size={14} aria-hidden />Lisboa · Porto</p>
          <h1 className="mt-4 max-w-2xl text-[40px] min-[400px]:text-[46px] sm:text-[64px] font-extrabold leading-[1.02] tracking-tight text-balance hyphens-none">{t('landing.title')}</h1>
          <p className="mt-4 max-w-lg text-[18px] sm:text-[20px] text-white/85">{t('landing.sub')}</p>
          <LandingAsk />
          <QuickChips />
        </div>
        {PHOTOS.hero.credit && <a href={PHOTOS.hero.href} target="_blank" rel="noreferrer" className="absolute right-3 bottom-3 rounded-full bg-black/55 backdrop-blur-sm px-2.5 py-1 text-[11px] text-white/90 hover:text-white underline-offset-2 hover:underline">{t('landing.photo')}: {PHOTOS.hero.credit}</a>}
      </section>

      <div className="container-op">
        <Section title={t('landing.soon')} action={<Link to="/discover?real=true" className="link text-[15px] inline-flex items-center gap-1">{t('common.seeAll')}<ArrowRight size={16} aria-hidden /></Link>}>
          <Async q={events} rows={2}>
            {(d) => d.events.length ? <EventGrid events={d.events} /> : (
              <div className="card p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between bg-accent-soft border-accent-line">
                <p className="font-semibold text-[17px] flex items-center gap-2"><CalendarHeart size={22} aria-hidden className="text-accent shrink-0" />{t('landing.empty')}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Link to="/concierge" className="btn btn-primary"><Sparkles size={16} aria-hidden />{t('nav.concierge')}</Link>
                  <Link to="/discover?real=true&attend=online" className="link text-[15px]">{t('landing.online')}</Link>
                </div>
              </div>
            )}
          </Async>
        </Section>

        <Section title={t('landing.cities')}>
          <ul className="grid gap-4 sm:grid-cols-2">
            {(['lisboa', 'porto'] as const).map((c) => {
              const name = c === 'lisboa' ? 'Lisboa' : 'Porto';
              return (
                <li key={c}>
                  <Link to={cityHref(c, name)} className="group relative block overflow-hidden rounded-[22px] aspect-[16/9] bg-bg3">
                    <img src={PHOTOS[c].src} alt={name} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" aria-hidden />
                    <span className="absolute left-5 bottom-4 text-white">
                      <span className="block text-[28px] font-extrabold leading-tight">{name}</span>
                      <span className="text-[14px] text-white/85">{count(name) ? t('landing.cityEvents', { n: count(name) }) : t('landing.explore')}</span>
                    </span>
                    <ArrowRight size={22} aria-hidden className="absolute right-5 bottom-5 text-white transition-transform group-hover:translate-x-1" />
                  </Link>
                  {PHOTOS[c].credit && <a href={PHOTOS[c].href} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-sub hover:underline">{t('landing.photo')}: {PHOTOS[c].credit}</a>}
                </li>
              );
            })}
          </ul>
        </Section>

        {(news.data?.news.length ?? 0) > 0 && (
          <Section title={t('landing.news')} action={<Link to="/news" className="link text-[15px]">{t('common.seeAll')}</Link>}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {news.data!.news.slice(0, 4).map((n) => (
                <li key={n.id}>
                  <Link to={`/news/${n.id}`} className="card group h-full p-4 flex flex-col gap-3 hover:border-sub/40 transition-colors">
                    <span className="flex items-center gap-2 text-[13px] min-w-0">
                      <span className="w-7 h-7 shrink-0 rounded-full bg-accent-soft text-accent font-extrabold flex items-center justify-center" aria-hidden>{n.source_name.slice(0, 1)}</span>
                      <span className="font-bold truncate">{n.source_name}</span>
                      <time dateTime={n.published_at} className="text-sub shrink-0">· {fmtRelative(n.published_at, locale)}</time>
                    </span>
                    <span className="font-bold text-[16px] leading-snug line-clamp-3 [overflow-wrap:anywhere]">{n.title}</span>
                    <ArrowUpRight size={18} aria-hidden className="mt-auto text-sub transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {realOrgs.length > 0 && (
          <Section title={t('landing.orgs')} action={<Link to="/organizations" className="link text-[15px]">{t('common.seeAll')}</Link>}>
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

        <Section title={t('landing.how')}>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.k} className="card p-6 flex items-start gap-4">
                <span className="relative w-12 h-12 shrink-0 rounded-[14px] bg-accent text-accent-ink flex items-center justify-center" aria-hidden>
                  <s.icon size={22} /><span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-card border border-line text-ink text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                </span>
                <div><h3 className="font-bold text-[17px]">{t(`landing.step${s.k}`)}</h3><p className="text-sub text-[15px] mt-0.5">{t(`landing.step${s.k}Body`)}</p></div>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={t('landing.safe')} action={<Link to="/safety" className="link text-[15px]">{t('home.readSafety')}</Link>}>
          <ul className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            {promises.map((p) => (
              <li key={p.k} className="card p-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-[12px] bg-accent-soft text-accent flex items-center justify-center shrink-0" aria-hidden><p.icon size={20} /></span>
                <span className="font-semibold text-[14px] sm:text-[15px] leading-snug">{t(`landing.${p.k}`)}</span>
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
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link to="/organize/events/new" className="btn !bg-white !text-[#1a0b3d]"><Megaphone size={18} aria-hidden />{t('home.organiserCta')}</Link>
            <Link to="/me/inbox" className="btn !text-white !border-white/40 border"><Link2 size={18} aria-hidden />{t('inbox.drop')}</Link>
          </div>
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
