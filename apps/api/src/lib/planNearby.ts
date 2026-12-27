import { isProd } from '../config.ts';
import { q } from '../db.ts';
import { PLACE_COLS, publicPlace } from './cityGraph.ts';
import { calendarEventAllowed } from './calendarVisibility.ts';

const NEAR_KM = 2;
const LIMIT = 20;
const NIGHTLIFE = ['bar', 'club'];
const live = (alias: string) => (isProd ? `${alias}.is_demo = false` : 'true');

type Point = { lat: number | null; lng: number | null };
export type NearbyStop = Point & { title: string | null; category?: string | null; alcohol_free?: boolean | null; family_friendly?: boolean | null };

/** Straight-line distance in km. Precise enough to order places within a city. */
export function distanceKm(a: Point, b: Point): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Youth and support events have no category of their own, so titles are read too. A wrong match only hides bars and clubs.
const CARE_WORDS = /support|recover|sober|alcohol[ -]?free|dry (bar|event|night)|youth|teen|under[ -]?18|apoio|recupera|s[óo]bri|sem [áa]lcool|jove[nm]|j[óo]venes|juven|adolesc|apoyo|sin alcohol|menores/i;

/** True when a stop makes bars and clubs an unwelcome suggestion for the whole plan. */
export function leavesOutNightlife(stops: NearbyStop[], planTitle = ''): boolean {
  return CARE_WORDS.test(planTitle) || stops.some((s) => s.alcohol_free === true || s.family_friendly === true
    || s.category === 'family' || s.category === 'wellbeing' || CARE_WORDS.test(s.title ?? ''));
}

/** Closest first, then by name. `near` names the closest stop only when it is a short trip away. */
export function orderNearby<P extends Point & { name: string }>(places: P[], stops: NearbyStop[]): (P & { near: string | null })[] {
  return places.map((place) => {
    let best: { km: number; title: string | null } | null = null;
    for (const s of stops) {
      const km = distanceKm(place, s);
      if (km != null && (!best || km < best.km)) best = { km, title: s.title };
    }
    return { place, km: best?.km ?? Infinity, near: best && best.km <= NEAR_KM ? best.title : null };
  }).sort((a, b) => (a.km === b.km ? a.place.name.localeCompare(b.place.name) : a.km - b.km))
    .map(({ place, near }) => ({ ...place, near }));
}

/** Source-checked places in the cities of a plan. Reads only: nothing is added to the plan. */
export async function nearbyPlaces(plan: { id: string; title: string; city_id: string | null }, viewerId: string) {
  // Event coordinates are rounded as in public listings, and never used when the organiser keeps the address private.
  const stops = await q(`SELECT coalesce(e.title, pl.name) AS title, e.category, e.alcohol_free, e.family_friendly,
      coalesce(e.city_id, pl.city_id) AS city_id, lower(e.city) AS city,
      CASE WHEN pl.id IS NOT NULL THEN pl.lat::float WHEN coalesce(e.address_private, '') = '' THEN round(e.lat::numeric, 2)::float END AS lat,
      CASE WHEN pl.id IS NOT NULL THEN pl.lng::float WHEN coalesce(e.address_private, '') = '' THEN round(e.lng::numeric, 2)::float END AS lng
    FROM plan_items i
    LEFT JOIN events e ON i.kind = 'event' AND e.id = i.ref_id AND ${calendarEventAllowed('$2')}
    LEFT JOIN places pl ON i.kind = 'place' AND pl.id = i.ref_id AND pl.status = 'active' AND ${live('pl')}
    WHERE i.plan_id = $1 AND (e.id IS NOT NULL OR pl.id IS NOT NULL)`, [plan.id, viewerId]);
  const cityIds = [...new Set([plan.city_id, ...stops.map((s) => s.city_id)].filter(Boolean))];
  const cityNames = [...new Set(stops.filter((s) => !s.city_id && s.city).map((s) => s.city))];
  const nightlifeHidden = leavesOutNightlife(stops, plan.title);
  if (!cityIds.length && !cityNames.length) return { places: [], nightlifeHidden, hasCity: false };
  const rows = await q(`SELECT ${PLACE_COLS} FROM places p LEFT JOIN neighborhoods n ON n.id = p.neighborhood_id
    WHERE p.status = 'active' AND ${live('p')} AND p.trust_status = 'source_verified' AND p.verified_at IS NOT NULL
      AND p.city_id IN (SELECT c.id FROM cities c WHERE c.id = ANY($1::uuid[]) OR lower(c.name) = ANY($2::text[])
        OR EXISTS (SELECT 1 FROM unnest(c.aliases) a WHERE lower(a) = ANY($2::text[])))
      AND NOT (p.kind = ANY($3::text[]))
      AND NOT EXISTS (SELECT 1 FROM plan_items i WHERE i.plan_id = $4 AND i.kind = 'place' AND i.ref_id = p.id)
    ORDER BY p.name LIMIT 500`, [cityIds, cityNames, nightlifeHidden ? NIGHTLIFE : [], plan.id]);
  const places = orderNearby(rows as (Point & { name: string })[], stops as NearbyStop[]).slice(0, LIMIT)
    .map(({ near, ...r }) => ({ ...publicPlace(r), near }));
  return { places, nightlifeHidden, hasCity: true };
}
