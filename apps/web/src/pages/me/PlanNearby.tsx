import { useState } from 'react';
import { Link } from 'react-router';
import { MapPin, Plus } from 'lucide-react';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import type { Place } from '../../lib/types';
import { TrustBadge } from '../../components/Provenance';
import { Async, DemoBadge, Dialog } from '../../components/ui';
import { AccessList, placeKind } from '../cities/shared';

type Nearby = { places: (Place & { near: string | null })[]; nightlifeHidden: boolean; hasCity: boolean };

/** Opens only when asked. Nothing enters the plan until someone chooses a place. */
export function NearbyPlaces({ planId, onAdded }: { planId: string; onAdded: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const list = useQuery<Nearby>(open ? `/plans/${planId}/nearby` : null);
  const add = async (p: Place) => {
    if (await run(p.id, () => post(`/plans/${planId}/items`, { kind: 'place', refId: p.id }), t('plan.added'))) { list.reload(); onAdded(); }
  };
  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setOpen(true)}><MapPin size={18} aria-hidden />{t('plan.nearby.open')}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('plan.nearby.title')}>
        <Async q={list} rows={3}>
          {(d) => (
            <div className="flex flex-col gap-4">
              {d.places.length > 0 && <p className="hint">{t('places.hoursNotVerified')}</p>}
              {d.nightlifeHidden && <p className="hint">{t('plan.nearby.noNightlife')}</p>}
              {d.places.length === 0 ? <p className="text-sub">{t(d.hasCity ? 'plan.nearby.empty' : 'plan.nearby.noCity')}</p> : (
                <ul className="flex flex-col gap-3">
                  {d.places.map((p) => (
                    <li key={p.id} className="card p-4 flex flex-col gap-2 min-w-0">
                      <div className="flex flex-wrap gap-1.5"><span className="badge">{placeKind(p.kind, t)}</span><TrustBadge p={p.provenance} /><DemoBadge show={p.is_demo} /></div>
                      <h3 className="font-bold text-[17px] break-words"><Link to={`/places/${p.slug}`} className="hover:underline">{p.name}</Link></h3>
                      {(p.neighborhood || p.address) && <p className="text-sub text-[14px]">{[p.address, p.neighborhood].filter(Boolean).join(' · ')}</p>}
                      {p.near && <p className="text-[14px]">{t('plan.nearby.near', { stop: p.near })}</p>}
                      {Object.values(p.accessibility ?? {}).some((a) => a?.value) ? <AccessList attrs={p.accessibility} compact /> : <p className="text-sub text-[14px]">{t('plan.nearby.accessUnknown')}</p>}
                      <button type="button" className="btn btn-outline self-start" disabled={!!pending} aria-label={t('plan.nearby.addNamed', { name: p.name })} onClick={() => void add(p)}><Plus size={18} aria-hidden />{t('plan.nearby.add')}</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Async>
      </Dialog>
    </>
  );
}
