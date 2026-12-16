import { travelLeg } from './outing.ts';
import { q } from '../db.ts';
import { eventForecast } from '../lib/forecast.ts';
import { nearbyMetro } from '../lib/lisbonMetro.ts';
import { practicalEnabled, practicalFor } from '../lib/practical.ts';
import { optionsFor } from '../lib/attendance.ts';

// Discovery rows contain rounded public coordinates. Check for restricted venues
// without loading private addresses into the planner or its saved transcript.
export async function describeStops(events: any[]) {
  if (!events.length) return [];
  const ids = events.map(e => e.id);
  const [venues, options, practical] = await Promise.all([
    q<{ id: string; outdoor: boolean }>(`SELECT id, outdoor FROM events WHERE id = ANY($1::uuid[]) AND status='published'
      AND visibility='public' AND NOT is_demo AND stale_hidden_at IS NULL AND address_private IS NULL
      AND venue_name IS NOT NULL`, [ids]),
    optionsFor(ids),
    practicalEnabled().then(on => on ? practicalFor(events) : null),
  ]);
  const publicVenues = new Map(venues.map(v => [v.id, v.outdoor]));
  const stops = await Promise.all(events.map(async (event, i) => {
    const modes = options.get(event.id) ?? [];
    const physical = publicVenues.has(event.id) && event.matched_mode !== 'online' &&
      (!modes.length || modes.some(o => o.mode === 'in_person' && o.status === 'scheduled'));
    const gapMinutes = i ? Math.floor((Date.parse(event.starts_at) - Date.parse(events[i - 1].ends_at)) / 60000) : null;
    return { ...event, gapMinutes, practical: practical?.get(event.id),
      directionsAvailable: physical && Number.isFinite(event.lat) && Number.isFinite(event.lng),
      metro: nearbyMetro(event, physical), forecast: await eventForecast({ ...event, outdoor: publicVenues.get(event.id) === true }, physical) };
  }));
  return stops.map((stop, i) => ({ ...stop, leg: travelLeg(stops[i - 1], stop) }));
}
