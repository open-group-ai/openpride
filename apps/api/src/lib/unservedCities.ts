import { q } from '../db.ts';
import { LAUNCH_GATE } from './cityReadiness.ts';
import { K_MIN } from './pilotMetrics.ts';

/**
 * §3.4 Unserved-city queue for admins. Demand comes only from members who saved a city-scoped search and consented to
 * analytics (synthetic and demo accounts excluded). Counts are per city, distinct members, bucketed down to multiples of
 * K_MIN, and any city below K_MIN is left out entirely, so nobody can be singled out and no searcher is ever named.
 * Supply is the public, non-demo upcoming inventory in the next 30 days, compared with the launch gate.
 */
export type UnservedCity = {
  city: string; slug: string | null; launchStatus: string | null;
  members: string; upcomingEvents30d: number; categories30d: number; gate: number; gap: number;
};

const bucket = (n: number) => `${Math.floor(n / K_MIN) * K_MIN}+`;

export async function unservedCities(): Promise<{ kMin: number; cities: UnservedCity[]; computedAt: string }> {
  const rows = await q<{ key: string; label: string; members: number }>(`
    SELECT lower(btrim(s.city)) AS key, mode() WITHIN GROUP (ORDER BY btrim(s.city)) AS label, count(DISTINCT s.user_id)::int AS members
    FROM saved_searches s JOIN users u ON u.id = s.user_id
    WHERE s.city IS NOT NULL AND s.expires_at > now()
      AND u.suspended_at IS NULL AND u.account_type = 'real'
      AND u.email !~* '(\\.invalid$|@(example\\.(com|org)|test\\.openpride\\.run)$)'
      AND (SELECT c.granted FROM consents c WHERE c.user_id = u.id AND c.kind = 'analytics' ORDER BY c.created_at DESC LIMIT 1) IS TRUE
    GROUP BY 1 HAVING count(DISTINCT s.user_id) >= $1`, [K_MIN]);
  const out: UnservedCity[] = [];
  for (const r of rows) {
    const city = (await q<{ slug: string; name: string; launch_status: string; names: string[] }>(`
      SELECT slug, name, launch_status, array_append(array(SELECT lower(a) FROM unnest(aliases) a), lower(name)) AS names
      FROM cities WHERE is_demo = false AND (lower(name) = $1 OR $1 = ANY(array(SELECT lower(a) FROM unnest(aliases) a))) LIMIT 1`, [r.key]))[0];
    const names = city?.names ?? [r.key];
    const supply = (await q<{ upcoming: number; categories: number }>(`
      SELECT count(*)::int AS upcoming, count(DISTINCT category)::int AS categories FROM events
      WHERE lower(btrim(city)) = ANY($1::text[]) AND status = 'published' AND visibility = 'public' AND is_demo = false
        AND stale_hidden_at IS NULL AND starts_at BETWEEN now() AND now() + interval '30 days'`, [names]))[0];
    const gap = Math.max(0, LAUNCH_GATE.upcomingEvents30d - supply.upcoming);
    if (gap === 0 && supply.categories >= LAUNCH_GATE.eventCategories) continue; // served
    out.push({ city: city?.name ?? r.label, slug: city?.slug ?? null, launchStatus: city?.launch_status ?? null,
      members: bucket(r.members), upcomingEvents30d: supply.upcoming, categories30d: supply.categories, gate: LAUNCH_GATE.upcomingEvents30d, gap,
      _n: r.members } as UnservedCity & { _n: number });
  }
  out.sort((a: any, b: any) => b._n - a._n || b.gap - a.gap || a.city.localeCompare(b.city));
  return { kMin: K_MIN, cities: out.map(({ _n, ...c }: any) => c), computedAt: new Date().toISOString() };
}
