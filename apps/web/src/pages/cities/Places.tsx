import { useSearchParams } from 'react-router';
import { Accessibility, Building2 } from 'lucide-react';
import { PLACE_KINDS } from '@openpride/shared';
import { qs } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import type { CityHubSummary, Place } from '../../lib/types';
import { ExploreNav } from '../../components/ExploreNav';
import { SupportNearby } from '../../components/SupportNearby';
import { Async, Empty, PageHeader } from '../../components/ui';
import { PlaceCard, placeKind } from './shared';

export default function Places() {
  const { t } = useApp();
  useDocumentTitle(t('places.title'));
  const [sp, setSp] = useSearchParams();
  const city = sp.get('city') ?? ''; const kind = sp.get('kind') ?? ''; const accessible = sp.get('accessible') === 'true';
  const cities = useQuery<{ hubs: CityHubSummary[] }>('/cities');
  const q = useQuery<{ places: Place[] }>(`/places${qs({ city, kind, accessible })}`);
  const filtered = !!(city || kind || accessible);
  const unlisted = !!q.data && !q.data.places.length && !filtered;
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('places.title')} subtitle={t('places.subtitle')} />
      {!unlisted && <div className="flex flex-wrap items-end gap-3 mb-6">
        <label className="field !w-auto min-w-[160px]"><span className="label">{t('common.city')}</span>
          <select className="input" value={city} onChange={(e) => set('city', e.target.value || null)}>
            <option value="">{t('common.all')}</option>
            {cities.data?.hubs.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </label>
        <label className="field !w-auto min-w-[160px]"><span className="label">{t('places.kindLabel')}</span>
          <select className="input" value={kind} onChange={(e) => set('kind', e.target.value || null)}>
            <option value="">{t('common.all')}</option>
            {PLACE_KINDS.map((k) => <option key={k} value={k}>{placeKind(k, t)}</option>)}
          </select>
        </label>
        <button type="button" className="chip" aria-pressed={accessible} onClick={() => set('accessible', accessible ? null : 'true')}><Accessibility size={16} aria-hidden />{t('cities.accessibleOnly')}</button>
      </div>}
      <Async q={q}>
        {(d) => d.places.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{d.places.map((p) => <PlaceCard key={p.id} p={p} />)}</ul>
        ) : <Empty icon={<Building2 size={28} />} title={t(filtered ? 'places.empty' : 'places.emptyNone')} body={t(filtered ? 'places.emptyBody' : 'places.emptyNoneBody')} />}
      </Async>
      {unlisted ? <div className="mt-8"><SupportNearby title={t('landing.support')} /></div> : <p className="hint mt-6 max-w-2xl">{t('places.listNote')}</p>}
    </div>
  );
}
