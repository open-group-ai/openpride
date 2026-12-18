import { Link } from 'react-router';
import { ArrowRight, Building2, CalendarDays, MapPin } from 'lucide-react';
import { PHOTOS } from '../../lib/photos';
import { useApp } from '../../lib/app';
import { fmtCountry } from '../../lib/format';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import type { CityHubSummary } from '../../lib/types';
import { ExploreNav } from '../../components/ExploreNav';
import { Async, DemoBadge, PageHeader } from '../../components/ui';

export function LaunchBadge({ s }: { s: string }) {
  const { t } = useApp();
  return <span className={`badge ${s === 'live' ? 'badge-ok' : s === 'pilot' ? 'badge-accent' : 'badge-warn'}`} title={t(`cities.launchHint.${s}`)}>{t(`cities.launch.${s}`)}</span>;
}

export default function Cities() {
  const { t, locale } = useApp();
  useDocumentTitle(t('cities.title'));
  const q = useQuery<{ hubs: CityHubSummary[] }>('/cities');
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('cities.title')} subtitle={t('cities.subtitle')} />
      <Async q={q}>
        {(d) => d.hubs.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.hubs.map((c) => (
              <li key={c.id} className="card p-5 flex flex-col gap-3 relative hover:border-accent-line">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[20px] font-bold"><Link to={`/cities/${c.slug}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link></h2>
                  <span className="flex gap-1.5 flex-wrap justify-end"><LaunchBadge s={c.launch_status} /><DemoBadge show={c.is_demo} /></span>
                </div>
                <p className="text-sub text-[14px] flex items-center gap-1.5"><MapPin size={14} aria-hidden />{fmtCountry(c.country, locale)} · {c.timezone}</p>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} className="text-accent" aria-hidden />{t('cities.upcomingCount', { n: c.upcoming_events })}</span>
                  <span className="inline-flex items-center gap-1.5"><Building2 size={15} className="text-accent" aria-hidden />{t('cities.placesCount', { n: c.places })}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {(['lisboa', 'porto'] as const).map((c) => {
              const name = c === 'lisboa' ? 'Lisboa' : 'Porto';
              return (
                <li key={c}>
                  <Link to={`/discover?city=${name}&real=true`} className="group relative block overflow-hidden rounded-[22px] aspect-[16/9] bg-bg3">
                    <img src={PHOTOS[c].src} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" aria-hidden />
                    <span className="absolute left-5 bottom-4 text-white">
                      <span className="block text-[28px] font-extrabold leading-tight">{name}</span>
                      <span className="text-[14px] text-white/85">{t('cities.guideSoon')}</span>
                    </span>
                    <ArrowRight size={22} aria-hidden className="absolute right-5 bottom-5 text-white transition-transform group-hover:translate-x-1" />
                  </Link>
                  <a href={PHOTOS[c].href} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-sub hover:underline">{t('landing.photo')}: {PHOTOS[c].credit}</a>
                </li>
              );
            })}
          </ul>
        )}
      </Async>
    </div>
  );
}
