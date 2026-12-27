import { Link, useParams } from 'react-router';
import { ArrowLeft, Globe2, Languages, MapPin } from 'lucide-react';
import { useApp } from '../../lib/app';
import { fmtLanguages } from '../../lib/format';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import type { EventItem, Place } from '../../lib/types';
import { EventGrid } from '../../components/EventCard';
import { ProvenancePanel } from '../../components/Provenance';
import { Async, CopyButton, DemoBadge, Section } from '../../components/ui';
import { AccessList, MapLinks, placeKind } from './shared';
import { AddPlaceToPlan } from '../../components/AddPlaceToPlan';
import { AddToPassport } from '../me/Passport';

type Detail = {
  place: Place;
  neighbours: { rel: string; direction: 'out' | 'in'; kind: string; id: string; slug: string | null; name: string }[];
  events: EventItem[];
};

const linkFor = (kind: string, slug: string | null) => {
  if (!slug) return null;
  switch (kind) {
    case 'place': return `/places/${slug}`;
    case 'event': return `/events/${slug}`;
    case 'organization': return `/organizations/${slug}`;
    case 'city': return `/cities/${slug}`;
    default: return null;
  }
};

export default function PlaceDetail() {
  const { slug = '' } = useParams();
  const { t, locale } = useApp();
  const q = useQuery<Detail>(`/places/${encodeURIComponent(slug)}`);
  useDocumentTitle(q.data?.place.name ?? t('places.title'));
  return (
    <div className="container-op max-w-5xl">
      <Async q={q} rows={3}>
        {({ place: p, neighbours, events }) => (
          <div className="pt-6 sm:pt-8">
            <Link to={p.city_slug ? `/cities/${p.city_slug}` : '/places'} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"><ArrowLeft size={16} aria-hidden />{p.city_name ?? t('places.title')}</Link>
            <div className="mt-3 flex flex-wrap gap-1.5"><span className="badge">{placeKind(p.kind, t)}</span>{p.queer_owned && <span className="badge badge-accent">{t('orgs.queerOwned')}</span>}<DemoBadge show={p.is_demo} /></div>
            <h1 className="text-[28px] sm:text-[38px] font-extrabold mt-2 break-words">{p.name}</h1>
            {p.description && <p className="text-[16px] mt-2 max-w-2xl whitespace-pre-line">{p.description}</p>}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr] mt-6 items-start">
              <div className="flex flex-col gap-6 min-w-0">
                <div className="card p-5 flex flex-col gap-3 text-[15px]">
                  {(p.address || p.neighborhood) && (
                    <p className="flex gap-2"><MapPin size={18} className="text-accent shrink-0 mt-0.5" aria-hidden />
                      <span>{[p.address, p.neighborhood, p.city_name].filter(Boolean).join(' · ')}
                        {p.lat != null && p.lng != null && <MapLinks lat={p.lat} lng={p.lng} label={p.name} className="mt-1" />}</span></p>
                  )}
                  {p.website && <p className="flex gap-2 min-w-0"><Globe2 size={18} className="text-accent shrink-0 mt-0.5" aria-hidden /><a href={p.website} target="_blank" rel="noopener noreferrer" className="link break-all">{p.website.replace(/^https?:\/\//, '')}</a></p>}
                  {p.languages.length > 0 && <p className="flex gap-2"><Languages size={18} className="text-accent shrink-0 mt-0.5" aria-hidden />{fmtLanguages(p.languages, locale)}</p>}
                  <p className="hint">{t('places.hoursNotVerified')}</p>
                  <div className="flex flex-wrap gap-2"><AddPlaceToPlan placeId={p.id} name={p.name} /><CopyButton text={window.location.href} label={t('places.share')} className="btn btn-sm btn-outline" /><AddToPassport refKind="place" refId={p.id} title={p.name} /></div>
                </div>

                <section>
                  <h2 className="text-[20px] font-bold mb-3">{t('places.accessTitle')}</h2>
                  <AccessList attrs={p.accessibility} />
                </section>

                {events.length > 0 && <Section title={t('places.events')} className="!mt-0"><EventGrid events={events} compact /></Section>}

                {neighbours.length > 0 && (
                  <section>
                    <h2 className="text-[20px] font-bold mb-3">{t('places.related')}</h2>
                    <ul className="flex flex-col gap-2">
                      {neighbours.map((n) => {
                        const to = linkFor(n.kind, n.slug);
                        return (
                          <li key={`${n.rel}-${n.kind}-${n.id}`} className="card px-4 py-3 flex flex-wrap items-center gap-2 text-[15px]">
                            <span className="badge">{t(`places.rel.${n.rel}`) === `places.rel.${n.rel}` ? n.rel : t(`places.rel.${n.rel}`)}</span>
                            {to ? <Link to={to} className="font-semibold hover:underline">{n.name}</Link> : <span className="font-semibold">{n.name}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
              </div>
              <ProvenancePanel p={p.provenance} kind="place" entityId={p.id} title={p.name} />
            </div>
          </div>
        )}
      </Async>
    </div>
  );
}
