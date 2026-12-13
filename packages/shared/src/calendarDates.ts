/** DATE values have an exclusive, local calendar end even on 23/25-hour days. */
export function calendarDates(e: { starts_at: string | Date; ends_at?: string | Date | null; all_day?: boolean; timezone?: string }) {
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : null;
  const compact = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  if (!e.all_day) return [compact(start), compact(end && end > start ? end : new Date(+start + 7200000))];
  const formatter = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  let fmt: Intl.DateTimeFormat;
  try { fmt = formatter(e.timezone || 'UTC'); }
  catch { fmt = formatter('UTC'); } // Older imports may contain an unsupported zone.
  const date = (d: Date) => {
    const parts = Object.fromEntries(fmt.formatToParts(d).map(p => [p.type, p.value]));
    return [parts.year, parts.month, parts.day].join('-');
  };
  const first = date(start);
  const last = end && date(end);
  const next = new Date(first + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  return [first.replaceAll('-', ''), last && last > first ? last.replaceAll('-', '') : compact(next).slice(0, 8)];
}
