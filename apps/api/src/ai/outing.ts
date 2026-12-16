// A scheduling allowance, never an estimate of travel time.
export const bufferMinutes = 30;
type Stop = {
  id: string; starts_at: Date | string; ends_at?: Date | string | null;
  status: string; is_demo: boolean; visibility: string; is_free: boolean;
  cost_max?: number | null; currency: string | null;
  matched_mode?: string;
  attendance_options?: { mode: string; status: string; cutoff_at?: string | null }[];
};

export function itinerary<T extends Stop>(rows: T[], budget?: number | null, now = Date.now()): T[] {
  const stops: T[] = [];
  let earliest = now;
  let remaining = budget == null ? Infinity : Math.floor(budget * 100 + 1e-8);
  for (const row of [...rows].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at) || a.id.localeCompare(b.id))) {
    if (row.status !== 'published' || row.visibility !== 'public' || row.is_demo !== false || stops.some(s => s.id === row.id)) continue;
    if (row.attendance_options?.length && !row.attendance_options.some(o =>
      (!row.matched_mode || row.matched_mode === o.mode) && o.status === 'scheduled' && (!o.cutoff_at || +new Date(o.cutoff_at) > now))) continue;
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
