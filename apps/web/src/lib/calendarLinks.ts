/** "Add to Google Calendar" template link (no account linking; Google shows a prefilled form the member can discard). */
const gdate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export function googleCalendarUrl(e: { title: string; starts_at: string; ends_at?: string | null; summary?: string | null; venue_name?: string | null; city?: string | null; slug: string }, origin = window.location.origin) {
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : new Date(start.getTime() + 2 * 3600_000); // same default as the .ics export
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: e.title, dates: `${gdate(start)}/${gdate(end)}`,
    details: [e.summary, `${origin}/events/${e.slug}`].filter(Boolean).join('\n\n'),
    location: [e.venue_name, e.city].filter(Boolean).join(', '),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
