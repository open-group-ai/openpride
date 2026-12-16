// A scheduling allowance, never an estimate of travel time.
export const bufferMinutes = 30;
type Stop = {
  id: string; starts_at: Date | string; ends_at?: Date | string | null;
  status: string; is_demo: boolean; visibility: string; is_free: boolean;
  cost_max?: number | null; currency: string | null;
  matched_mode?: string;
  attendance_options?: { mode: string; status: string; cutoff_at?: string | null }[];
};

// Recheck the same mode at confirmation. Deadlines can pass without a revision change.
export function canAttend(options: Stop['attendance_options'], mode: string | undefined, now: number) {
  if (!options?.length) return !mode;
  return options.some(o => (!mode || mode === o.mode) && o.status === 'scheduled' &&
    (!o.cutoff_at || +new Date(o.cutoff_at) > now));
}

export function itinerary<T extends Stop>(rows: T[], budget?: number | null, now = Date.now()): T[] {
  const stops: T[] = [];
  let earliest = now;
  let remaining = budget == null ? Infinity : Math.floor(budget * 100 + 1e-8);
  for (const row of [...rows].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at) || a.id.localeCompare(b.id))) {
    if (row.status !== 'published' || row.visibility !== 'public' || row.is_demo !== false || stops.some(s => s.id === row.id)) continue;
    if (!canAttend(row.attendance_options, row.matched_mode, now)) continue;
    const start = +new Date(row.starts_at);
    const end = row.ends_at == null ? Infinity : +new Date(row.ends_at);
    if (!(start >= earliest && end > start)) continue;
    if (budget != null && !row.is_free) {
      if (row.currency !== 'EUR' || row.cost_max == null || !Number.isFinite(row.cost_max) || row.cost_max < 0) continue;
      const cents = Math.ceil(row.cost_max * 100 - 1e-8);
      if (cents > remaining) continue;
      remaining -= cents;
    }
    stops.push(row);
    if (stops.length === 4 || !Number.isFinite(end)) break;
    earliest = end + bufferMinutes * 60_000;
  }
  return stops;
}

type Point = { directionsAvailable: boolean; lat: number; lng: number };
function publicPoint(stop?: Point) {
  if (!stop?.directionsAvailable || !Number.isFinite(stop.lat) || Math.abs(stop.lat) > 90 ||
      !Number.isFinite(stop.lng) || Math.abs(stop.lng) > 180) return null;
  return [Number(stop.lat.toFixed(2)), Number(stop.lng.toFixed(2))];
}

// Use only approximate public areas. Two venues can share a discovery cell.
export function travelLeg(previous: Point | undefined, current: Point) {
  const a = publicPoint(previous), b = publicPoint(current);
  if (!a || !b || String(a) === String(b)) return null;
  const rad = Math.PI / 180;
  const h = Math.sin((a[0] - b[0]) * rad / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((a[1] - b[1]) * rad / 2) ** 2;
  const params = new URLSearchParams({ api: '1', origin: a.join(','), destination: b.join(',') });
  return {
    straightLineKm: Math.round(12742 * Math.asin(Math.min(1, Math.sqrt(h)))),
    directionsUrl: 'https://www.google.com/maps/dir/?' + params,
  };
}
