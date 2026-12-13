import { calendarDates } from '@openpride/shared';
/** "Add to Google Calendar" template link (no account linking; Google shows a prefilled form the member can discard). */
export function googleCalendarUrl(e: { all_day?: boolean; timezone?: string; title: string; starts_at: string; ends_at?: string | null; summary?: string | null; venue_name?: string | null; city?: string | null; slug: string }, origin = window.location.origin) {
  const [start, end] = calendarDates(e);
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: e.title, dates: `${start}/${end}`,
    details: [e.summary, `${origin}/events/${e.slug}`].filter(Boolean).join('\n\n'),
    location: [e.venue_name, e.city].filter(Boolean).join(', '),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
