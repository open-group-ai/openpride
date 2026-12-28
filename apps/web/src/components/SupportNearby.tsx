import { Link } from 'react-router';
import { useApp } from '../lib/app';
import { useQuery } from '../lib/hooks';
import type { Resource } from '../lib/types';
import { ResourceTile, nearestResources } from './ResourceTile';

/** Real support organisations, nearest first, for pages whose own list is still empty. */
export function SupportNearby({ title, count = 3 }: { title: string; count?: number }) {
  const { t, locale } = useApp();
  const resources = useQuery<{ resources: Resource[] }>('/resources');
  const near = nearestResources(resources.data?.resources ?? [], locale, count);
  if (!near.length) return null;
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-[20px] font-bold">{title}</h2>
        <Link to="/resources" className="link shrink-0 text-[15px] font-semibold">{t('common.seeAll')}</Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{near.map((r) => <li key={r.id}><ResourceTile r={r} /></li>)}</ul>
    </section>
  );
}
