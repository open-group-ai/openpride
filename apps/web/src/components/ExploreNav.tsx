import { NavLink } from 'react-router';
import { useT } from '../lib/app';

/** Explore sections (spec §5): events, cities, places, organisations, resources and news under one roof. */
export const EXPLORE = [
  { to: '/discover', key: 'events' },
  { to: '/cities', key: 'cities' },
  { to: '/places', key: 'places' },
  { to: '/organizations', key: 'organizations' },
  { to: '/resources', key: 'resources' },
  { to: '/news', key: 'news' },
] as const;

export const isExplorePath = (p: string) => p.startsWith('/events/') || EXPLORE.some((x) => x.to !== '/news' && (p === x.to || p.startsWith(`${x.to}/`)));

export function ExploreNav() {
  const t = useT();
  return (
    <nav aria-label={t('explore.label')} className="tabbar pt-4 -mb-2">
      {EXPLORE.map((x) => (
        <NavLink key={x.to} to={x.to} className={({ isActive }) => `chip ${isActive ? 'is-active' : ''}`}>{t(`explore.${x.key}`)}</NavLink>
      ))}
    </nav>
  );
}
