type Option = {
  mode: 'online' | 'in_person'; status: string; price_status: 'paid' | 'unknown' | 'free';
  currency: string | null; cost_min: number | null; accessibility: string[]; language: string | null;
};
type Criteria = {
  attend?: 'in_person' | 'online' | 'hybrid'; accessible?: boolean; language?: string;
  free?: boolean; maxCost?: number;
};

/** Select one evidenced way to attend. Never borrow a price or access fact from the other mode. */
export function listingFacts<T extends { attendance_options?: Option[]; remote?: boolean; languages: string[]; accessibility: string[] }>(
  event: T, f: Criteria,
): T | null {
  const options = event.attendance_options ?? [];
  if (!options.length) return f.accessible && !event.accessibility?.length ? null : event;
  if (!event.remote && !f.attend && !f.accessible && !f.free && f.maxCost == null && !f.language) return event;
  const matches = options.filter(o => o.status !== 'cancelled' &&
    (!f.accessible || o.accessibility?.length) &&
    (!f.language || (o.language == null ? event.languages.includes(f.language) : o.language === f.language)) &&
    (!f.free || o.price_status === 'free') &&
    (f.maxCost == null || o.price_status === 'free' ||
      (o.price_status === 'paid' && o.currency?.toUpperCase() === 'EUR' && o.cost_min != null && o.cost_min <= f.maxCost)));
  const online = matches.find(o => o.mode === 'online');
  const venue = matches.find(o => o.mode === 'in_person');
  if (f.attend === 'hybrid' && (!online || !venue)) return null;
  const choice = event.remote || f.attend === 'online' ? online : f.attend === 'in_person' ? venue : venue ?? online;
  if (!choice) return null;
  return { ...event, matched_mode: choice.mode, accessibility: choice.accessibility,
    is_free: choice.price_status === 'free', price_status: choice.price_status,
    cost_min: choice.price_status === 'paid' && choice.currency ? choice.cost_min : null,
    cost_max: null, currency: choice.currency };
}
