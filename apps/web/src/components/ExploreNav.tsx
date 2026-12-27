import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { useT } from '../lib/app';

/** Explore sections (spec §5): events, cities, places, organisations, resources and news under one roof. */
export const EXPLORE = [
  { to: '/discover', key: 'events' },
  { to: '/cities', key: 'cities' },
  { to: '/places', key: 'places' },
  { to: '/organizations', key: 'organizations' },
  { to: '/resources', key: 'resources' },
  { to: '/community', key: 'community' },
  { to: '/news', key: 'news' },
] as const;

export const isExplorePath = (p: string) => p.startsWith('/events/') || EXPLORE.some((x) => x.to !== '/news' && (p === x.to || p.startsWith(`${x.to}/`)));

/** Active Explore tab for a path (event detail pages belong to Events). Exported for reuse. */
export const exploreActive = (to: string, p: string) => p === to || p.startsWith(`${to}/`) || (to === '/discover' && p.startsWith('/events/'));

export function ExploreNav() {
  const t = useT();
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = nav.current; const chip = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && chip) row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.clientWidth) / 2;
  }, [pathname]);
  return (
    <nav ref={nav} aria-label={t('explore.label')} className="tabbar tabbar-scroll pt-4 -mb-2">
      {EXPLORE.map((x) => (
        <Link key={x.to} to={x.to} aria-current={exploreActive(x.to, pathname) ? 'page' : undefined}
          className={`chip ${exploreActive(x.to, pathname) ? 'is-active' : ''}`}>{t(x.key === 'community' ? 'nav.community' : `explore.${x.key}`)}</Link>
      ))}
    </nav>
  );
}
