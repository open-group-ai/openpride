import { Anywhere } from '../../components/Anywhere';
import { PortugalContext } from '../../components/PortugalContext';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ApiError, del, put } from '../../lib/api';
import { PHOTOS, isPhotoCity, type PhotoCity } from '../../lib/photos';
import NotFound from '../NotFound';
import { Accessibility, ArrowRight, Bell, BellRing, CalendarSearch, ExternalLink, Gauge, LifeBuoy, List, Map as MapIcon, Sparkles } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import { fmtRelative } from '../../lib/format';
import { resourceText } from '../../lib/resourceText';
import type { CityHub as Hub, MapPoint } from '../../lib/types';
import { EventGrid } from '../../components/EventCard';
import { ExploreNav } from '../../components/ExploreNav';
import { SuggestCorrection, TrustBadge } from '../../components/Provenance';
import { Async, DemoBadge, Empty, Section } from '../../components/ui';
import { LaunchBadge } from './Cities';
import { PlaceCard, PointsMap } from './shared';

const pct = (x: number) => `${Math.round(x * 100)}%`;

function QualityCard({ d }: { d: Hub }) {
  const { t, locale } = useApp();
  const q = d.quality; const f = d.freshness;
  return (
    <section className="card p-5 grid gap-5 md:grid-cols-2" aria-labelledby="quality-h">
      <div className="flex flex-col gap-2">
        <h2 id="quality-h" className="font-bold text-[17px] flex items-center gap-2"><Gauge size={18} className="text-accent" aria-hidden />{t('cities.quality.title')}</h2>
        <p className="text-[32px] font-extrabold leading-none">{q.score}<span className="text-[16px] text-sub font-semibold">/100</span></p>
        <p className="text-[14px]">{t('cities.quality.explain', { c: pct(q.completeness), f: pct(q.freshness), s: pct(q.sourceConfidence), n: q.listings })}</p>
        <p className="hint">{t('cities.quality.notMembers')}</p>
        {!q.meetsMinimumDensity && <p className="notice notice-warn text-[14px]">{t('cities.quality.lowDensity', { n: q.listings, min: q.minimumListings })}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="font-bold text-[17px]">{t('cities.fresh.title')}</h2>
        <ul className="text-[14px] flex flex-col gap-1">
          <li>{t('cities.fresh.fresh', { n: f.fresh })}</li>
          {f.aging > 0 && <li>{t('cities.fresh.aging', { n: f.aging })}</li>}
          {f.stale > 0 && <li className="text-warn font-semibold">{t('cities.fresh.stale', { n: f.stale })}</li>}
          {f.unknown > 0 && <li>{t('cities.fresh.unknown', { n: f.unknown })}</li>}
        </ul>
        {f.lastCheckedAt && <p className="hint">{t('cities.fresh.last', { when: fmtRelative(f.lastCheckedAt, locale) })}</p>}
        <p className="hint">{t('cities.fresh.policy', { e: f.policyDays.event ?? 14, p: f.policyDays.place ?? 180 })}</p>
      </div>
    </section>
  );
}

function MapView({ slug, name }: { slug: string; name: string }) {
  const { t } = useApp();
  const q = useQuery<{ points: MapPoint[] }>(`/cities/${slug}/map`);
  return (
    <Async q={q}>
      {(d) => (
        <div className="flex flex-col gap-3">
          <PointsMap points={d.points} label={t('cities.mapLabel', { city: name })} />
          <p className="hint">{t('cities.mapPrivacy')}</p>
        </div>
      )}
    </Async>
  );
}

/** Follow a city (topic follow). Guests get a sign-in link; the state comes from the member's own follows. */
function FollowCity({ slug }: { slug: string }) {
  const { t, user, toast, errorText } = useApp();
  const follows = useQuery<{ cities: { slug: string }[] }>(user ? '/me/follows' : null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (follows.data) setOn(follows.data.cities.some((c) => c.slug === slug)); }, [follows.data, slug]);
  if (!user) return <Link to={`/signin?next=${encodeURIComponent(`/cities/${slug}`)}`} className="chip"><Bell size={16} aria-hidden />{t('cities.followSignIn')}</Link>;
  return (
    <button type="button" className="chip" aria-pressed={on} disabled={busy || follows.loading} onClick={async () => {
      setBusy(true);
      try { if (on) await del(`/me/follows/city/${encodeURIComponent(slug)}`); else await put(`/me/follows/city/${encodeURIComponent(slug)}`); setOn(!on); }
      catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); }
    }}>{on ? <BellRing size={16} aria-hidden /> : <Bell size={16} aria-hidden />}{on ? t('cities.following') : t('cities.follow')}</button>
  );
}

/** A city we know but have not opened yet: say so plainly and lead to what already works there. */
function GuideSoon({ city }: { city: PhotoCity }) {
  const { t } = useApp();
  const { name, src } = PHOTOS[city];
  const links = [
    { to: `/discover?city=${name}&real=true`, icon: CalendarSearch, label: t('landing.soonEvents', { city: name }) },
    { to: '/resources', icon: LifeBuoy, label: t('landing.support') },
    { to: `/concierge?workflow=explore_city&city=${name}`, icon: Sparkles, label: t('cities.askConcierge') },
  ];
  return (
    <div className="mt-6" data-testid="guide-soon">
      <header className="relative isolate overflow-hidden rounded-[24px] min-h-[260px] sm:min-h-[340px] flex flex-col justify-end p-6 sm:p-9 text-white bg-[#1a0b3d]">
        <img src={src} alt="" className="absolute inset-0 -z-10 w-full h-full object-cover" />
        <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/45 via-50% to-transparent" aria-hidden />
        <h1 className="text-[36px] sm:text-[52px] font-extrabold">{name}</h1>
        <p className="mt-1 max-w-xl text-[16px] sm:text-[18px] text-white/95">{t('landing.soonBody', { city: name })}</p>
      </header>
      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {links.map((l) => (
          <li key={l.to}><Link to={l.to} className="card h-full p-4 flex items-center gap-3 font-semibold hover:border-sub/40 transition-colors">
            <span className="w-11 h-11 shrink-0 rounded-[14px] bg-accent-soft text-accent flex items-center justify-center" aria-hidden><l.icon size={20} /></span>
            <span className="min-w-0 flex-1">{l.label}</span><ArrowRight size={18} className="text-sub shrink-0" aria-hidden />
          </Link></li>
        ))}
      </ul>
    </div>
  );
}

export default function CityHub() {
  const { slug = '' } = useParams();
  const { t, locale } = useApp();
  const [sp, setSp] = useSearchParams();
  const accessible = sp.get('accessible') === 'true';
  const view = sp.get('view') === 'map' ? 'map' : 'list';
  const q = useQuery<Hub>(`/cities/${encodeURIComponent(slug)}${accessible ? '?accessible=true' : ''}`);
  useDocumentTitle(q.data?.city.name ?? (isPhotoCity(slug) ? PHOTOS[slug].name : t('cities.title')));
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };

  const missing = !q.data && q.error instanceof ApiError && q.error.status === 404;
  if (missing && !isPhotoCity(slug)) return <NotFound />;
  return (
    <div className="container-op">
      <ExploreNav />
      {missing && isPhotoCity(slug) ? <GuideSoon city={slug} /> : <Async q={q} rows={4}>
        {(d) => (
          <div>
            <header className="pt-6 pb-4 sm:pt-8 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Link to="/cities" className="text-sm font-semibold text-accent hover:underline">{t('cities.title')}</Link>
                <LaunchBadge s={d.city.launch_status} /><DemoBadge show={d.city.is_demo} />
              </div>
              <h1 className="text-[30px] sm:text-[40px] font-extrabold">{d.city.name}</h1>
              <p className="text-sub max-w-2xl">{t('cities.hubSubtitle', { city: d.city.name })}</p>
              {d.city.launch_status === 'development' && <p className="notice notice-warn text-[14px]">{t('cities.devNotice')}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <FollowCity slug={d.city.slug} />
                <button type="button" className="chip" aria-pressed={accessible} onClick={() => set('accessible', accessible ? null : 'true')}>
                  <Accessibility size={16} aria-hidden />{t('cities.accessibleOnly')}
                </button>
                <span className="flex gap-1" role="group" aria-label={t('cities.viewLabel')}>
                  <button type="button" className="chip" aria-pressed={view === 'list'} onClick={() => set('view', null)}><List size={16} aria-hidden />{t('cities.list')}</button>
                  <button type="button" className="chip" aria-pressed={view === 'map'} onClick={() => set('view', 'map')}><MapIcon size={16} aria-hidden />{t('cities.map')}</button>
                </span>
                <Link to={`/concierge?workflow=explore_city&city=${encodeURIComponent(d.city.name)}`} className="chip"><Sparkles size={16} aria-hidden />{t('cities.askConcierge')}</Link>
              </div>
              {accessible && <p className="hint">{t('cities.accessibleHint')}</p>}
            </header>

            {view === 'map' ? <MapView slug={d.city.slug} name={d.city.name} /> : (
              <>
                <nav aria-label={t('cities.jump')} className="tabbar tabbar-scroll mb-2">
                  {(['week', 'free', 'places', 'orgs', 'resources'] as const).map((k) => <a key={k} href={`#${k}`} className="chip">{t(`cities.sec.${k}`)}</a>)}
                </nav>
                <Section id="week" title={t('cities.sec.week')} className="!mt-6" action={<Link to={`/discover?city=${encodeURIComponent(d.city.name)}`} className="link text-[15px]">{t('common.seeAll')}</Link>}>
                  {d.thisWeek.length ? <EventGrid events={d.thisWeek} compact /> : <Empty title={t('cities.noWeek')} body={t('cities.noInvent')} />}
                </Section>
                <Anywhere />
                <Section id="free" title={t('cities.sec.free')}>
                  {d.free.length ? <EventGrid events={d.free} compact /> : <Empty title={t('cities.noFree')} />}
                </Section>
                <Section id="places" title={t('cities.sec.places')} action={<Link to={`/places?city=${d.city.slug}${accessible ? '&accessible=true' : ''}`} className="link text-[15px]">{t('common.seeAll')}</Link>}>
                  {d.places.length ? <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{d.places.map((p) => <PlaceCard key={p.id} p={p} />)}</ul>
                    : <Empty title={accessible ? t('cities.noAccessiblePlaces') : t('cities.noPlaces')} />}
                </Section>
                <Section id="orgs" title={t('cities.sec.orgs')}>
                  {d.organizations.length ? (
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {d.organizations.map((o) => (
                        <li key={o.id} className="card p-4 flex flex-col gap-2 relative hover:border-accent-line min-w-0">
                          <div className="flex flex-wrap gap-1.5"><span className="badge">{t(`organize.kinds.${o.kind}`) === `organize.kinds.${o.kind}` ? o.kind : t(`organize.kinds.${o.kind}`)}</span><DemoBadge show={o.is_demo} /></div>
                          <h3 className="font-bold text-[17px] break-words"><Link to={`/organizations/${o.slug}`} className="after:absolute after:inset-0 hover:underline">{o.name}</Link></h3>
                          {o.description && <p className="text-sub text-[14px] line-clamp-2">{o.description}</p>}
                          <TrustBadge p={o.provenance} />
                        </li>
                      ))}
                    </ul>
                  ) : <Empty title={t('cities.noOrgs')} />}
                </Section>
                <Section id="resources" title={t('cities.sec.resources')} action={<Link to="/resources" className="link text-[15px]">{t('common.seeAll')}</Link>}>
                  {d.city.country === "PT" && <div className="mb-3"><PortugalContext /></div>}
                  {d.resources.length ? (
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {d.resources.map((r) => (
                        <li key={r.id} className="card p-4 flex flex-col gap-2 min-w-0">
                          <p className="font-bold flex items-center gap-2 break-words"><LifeBuoy size={16} className="text-accent shrink-0" aria-hidden />{r.name}<DemoBadge show={r.is_demo} /></p>
                          <p className="text-sub text-[14px] line-clamp-2">{resourceText(r, locale)}</p>
                          <a href={r.url} target="_blank" rel="noopener noreferrer" className="link text-[14px] inline-flex items-center gap-1 self-start">{t('resources.visit')}<ExternalLink size={12} aria-hidden /></a>
                          <TrustBadge p={r.provenance} checkedOnly />
                        </li>
                      ))}
                    </ul>
                  ) : <Empty title={t('cities.noResources')} />}
                </Section>
                {d.news.length > 0 && (
                  <Section title={t('cities.sec.news')} action={<Link to="/news" className="link text-[15px]">{t('common.seeAll')}</Link>}>
                    <ul className="card divide-y divide-line">
                      {d.news.map((n) => <li key={n.id} className="p-3 text-[15px]"><Link to={`/news/${n.id}`} className="font-semibold hover:underline">{n.title}</Link><p className="text-sub text-[13px]">{n.source_name}</p></li>)}
                    </ul>
                  </Section>
                )}
              </>
            )}

            <Section title={t('cities.dataTitle')}>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
                <QualityCard d={d} />
                <div className="card p-5 text-[14px] flex flex-col gap-2">
                  <p className="font-bold">{t('cities.notesTitle')}</p>
                  <ul className="list-disc pl-5 flex flex-col gap-1 text-sub">
                    <li>{t('cities.note.accessibility')}</li><li>{t('cities.note.hours')}</li><li>{t('cities.note.safety')}</li>
                  </ul>
                  <SuggestCorrection kind="city" entityId={d.city.id} title={d.city.name} />
                </div>
              </div>
            </Section>
          </div>
        )}
      </Async>}
    </div>
  );
}
