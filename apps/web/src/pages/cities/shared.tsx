import { Link } from 'react-router';
import { Accessibility, ExternalLink, MapPin } from 'lucide-react';
import { useApp } from '../../lib/app';
import { fmtDate, fmtDateTime } from '../../lib/format';
import type { AccessAttr, MapPoint, Place } from '../../lib/types';
import { TrustBadge } from '../../components/Provenance';
import { DemoBadge } from '../../components/ui';

export const osmUrl = (lat: number, lng: number, zoom = 17) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${zoom}/${lat}/${lng}`;
export const appleMapsUrl = (lat: number, lng: number, label?: string | null) => `https://maps.apple.com/?ll=${lat},${lng}${label ? `&q=${encodeURIComponent(label)}` : ''}`;
export const googleMapsUrl = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** Public venue map links (OpenStreetMap, Apple Maps, Google Maps). Opening one is the member's choice; nothing is shared from OpenPride. */
export function MapLinks({ lat, lng, label, className = '' }: { lat: number; lng: number; label?: string | null; className?: string }) {
  const { t } = useApp();
  const links: [string, string][] = [[osmUrl(lat, lng), t('maps.osm')], [appleMapsUrl(lat, lng, label), t('maps.apple')], [googleMapsUrl(lat, lng), t('maps.google')]];
  return (
    <span className={`flex flex-wrap gap-x-3 gap-y-1 text-[14px] ${className}`} aria-label={t('maps.label')} role="group">
      {links.map(([href, text]) => <a key={text} href={href} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1">{text}<ExternalLink size={12} aria-hidden /></a>)}
    </span>
  );
}

export function placeKind(kind: string, t: (k: string) => string) {
  const k = `places.kind.${kind}`; const v = t(k);
  return v === k ? kind : v;
}

/** Evidence-backed accessibility attributes only (each carries what was checked and when). */
export function AccessList({ attrs, compact }: { attrs: Record<string, AccessAttr> | null | undefined; compact?: boolean }) {
  const { t, locale } = useApp();
  // Unknown attribute keys have no translated label: hide them rather than show raw machine keys.
  const items = Object.entries(attrs ?? {}).filter(([k, a]) => a && a.value && t(`organize.access.${k}`) !== `organize.access.${k}`);
  if (!items.length) return compact ? null : <p className="text-sub text-[14px]">{t('places.noAccessEvidence')}</p>;
  if (compact) return (
    <span className="flex flex-wrap gap-1.5">
      {items.map(([k, a]) => <span key={k} className="badge badge-ok" title={a.evidence}><Accessibility size={12} aria-hidden />{t(`organize.access.${k}`)}</span>)}
    </span>
  );
  return (
    <ul className="flex flex-col gap-2">
      {items.map(([k, a]) => (
        <li key={k} className="flex gap-2 text-[15px]">
          <Accessibility size={18} className="text-ok shrink-0 mt-0.5" aria-hidden />
          <span><span className="font-semibold">{t(`organize.access.${k}`)}</span>
            <span className="block text-sub text-[13px]">{t('places.evidence', { evidence: a.evidence })}{a.checkedAt ? ` · ${fmtDate(a.checkedAt, locale)}` : ''}</span></span>
        </li>
      ))}
    </ul>
  );
}

export function PlaceCard({ p }: { p: Place }) {
  const { t } = useApp();
  return (
    <li className="card p-4 flex flex-col gap-2 relative hover:border-accent-line min-w-0">
      <div className="flex flex-wrap gap-1.5"><span className="badge">{placeKind(p.kind, t)}</span>{p.queer_owned && <span className="badge badge-accent">{t('orgs.queerOwned')}</span>}<DemoBadge show={p.is_demo} /></div>
      <h3 className="font-bold text-[17px] break-words"><Link to={`/places/${p.slug}`} className="after:absolute after:inset-0 hover:underline">{p.name}</Link></h3>
      {(p.neighborhood || p.address) && <p className="text-sub text-[14px] flex items-center gap-1.5"><MapPin size={14} className="shrink-0" aria-hidden /><span className="truncate">{p.neighborhood ?? p.address}</span></p>}
      <AccessList attrs={p.accessibility} compact />
      <TrustBadge p={p.provenance} />
    </li>
  );
}

/**
 * Lightweight map view without tiles or API keys: public event/place coordinates plotted relative to each other,
 * each linked to OpenStreetMap. Never shows member locations.
 */
export function PointsMap({ points, label }: { points: MapPoint[]; label: string }) {
  const { t, locale } = useApp();
  const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (!pts.length) return <p className="text-sub">{t('cities.mapEmpty')}</p>;
  const lats = pts.map((p) => p.lat); const lngs = pts.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const pad = 0.004;
  const W = 600; const H = 360;
  const x = (lng: number) => ((lng - (minLng - pad)) / (maxLng - minLng + 2 * pad)) * W;
  const y = (lat: number) => H - ((lat - (minLat - pad)) / (maxLat - minLat + 2 * pad)) * H;
  const bbox = `${minLng - pad},${minLat - pad},${maxLng + pad},${maxLat + pad}`;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
      <figure className="card p-2 overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-bg2 rounded-[14px]" role="img" aria-label={label}>
          {pts.map((p, i) => (
            <a key={`${p.kind}-${p.id}`} href={p.kind === 'event' ? `/events/${p.slug}` : `/places/${p.slug}`} aria-label={p.name}>
              <circle cx={x(p.lng)} cy={y(p.lat)} r={11} fill={p.kind === 'event' ? 'var(--accent)' : 'var(--ok)'} opacity={0.9} />
              <text x={x(p.lng)} y={y(p.lat) + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--bg)">{i + 1}</text>
            </a>
          ))}
        </svg>
        <figcaption className="hint px-2 pt-2 flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-accent inline-block" aria-hidden />{t('cities.mapEvent')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-ok inline-block" aria-hidden />{t('cities.mapPlace')}</span>
          <a className="link inline-flex items-center gap-1" href={`https://www.openstreetmap.org/?box=${bbox}#map=14/${(minLat + maxLat) / 2}/${(minLng + maxLng) / 2}`} target="_blank" rel="noopener noreferrer">{t('cities.openOsm')}<ExternalLink size={12} aria-hidden /></a>
        </figcaption>
      </figure>
      <ol className="flex flex-col gap-1.5 text-[14px] min-w-0">
        {pts.map((p, i) => (
          <li key={`${p.kind}-${p.id}`} className="flex items-start gap-2 min-w-0">
            <span className={`shrink-0 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center text-bg ${p.kind === 'event' ? 'bg-accent' : 'bg-ok'}`} aria-hidden>{i + 1}</span>
            <span className="min-w-0 flex-1">
              <Link to={p.kind === 'event' ? `/events/${p.slug}` : `/places/${p.slug}`} className="font-semibold hover:underline break-words">{p.name}</Link>
              <span className="block text-sub text-[13px]">
                {p.kind === 'event' && p.starts_at ? `${fmtDateTime(p.starts_at, locale)} · ${t('cities.coarse')}` : t('cities.mapPlace')}
                {' · '}<a href={osmUrl(p.lat, p.lng)} target="_blank" rel="noopener noreferrer" className="link">{t('cities.osm')}</a>
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
