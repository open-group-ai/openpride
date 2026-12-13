import { calendarDates } from '@openpride/shared';
import { config } from '../config.ts';

const esc = (s: string) => (s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n');
const dt = (d: string | Date) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function fold(line: string) {
  let out = '', bytes = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > 75) { out += '\r\n '; bytes = 1; }
    out += char;
    bytes += size;
  }
  return out;
}

/** RFC 5545 calendar. Private addresses are never included. */
export function icsForEvents(events: any[], name = 'OpenPride') {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpenPride//openpride.run//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    const [start, end] = calendarDates(e);
    const kind = e.all_day ? ';VALUE=DATE' : '';
    lines.push('BEGIN:VEVENT', `UID:${e.id}@openpride.run`, `DTSTAMP:${dt(new Date())}`,
      `SEQUENCE:${e.revision ?? 1}`, `DTSTART${kind}:${start}`, `DTEND${kind}:${end}`,
      fold(`SUMMARY:${esc(e.title)}${e.status === 'cancelled' ? ' (cancelled)' : ''}`),
      fold(`LOCATION:${esc([e.venue_name, e.city].filter(Boolean).join(', ') || 'Online')}`),
      fold(`DESCRIPTION:${esc(`${e.summary ?? ''}\n${config.publicUrl}/events/${e.slug}`)}`),
      fold(`URL:${config.publicUrl}/events/${encodeURIComponent(e.slug)}`), `STATUS:${e.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

/**
 * Calendar for a shared plan: only timed items; public venue names only, never private addresses,
 * member names or notes. UIDs are stable per plan item, SEQUENCE follows the event revision and a
 * cancelled event is exported as STATUS:CANCELLED, so re-importing updates entries instead of duplicating them.
 */
export function icsForPlan(plan: { id: string; title: string }, items: { id: string; title: string; starts_at: string | Date | null; ends_at: string | Date | null; location?: string | null; url?: string | null; note?: string | null; sequence?: number; cancelled?: boolean; updated_at?: string | Date | null }[]) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OpenPride//openpride.run//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(plan.title)}`];
  for (const i of items) {
    if (!i.starts_at) continue;
    const start = new Date(i.starts_at);
    const end = i.ends_at && new Date(i.ends_at) > start ? new Date(i.ends_at) : new Date(start.getTime() + 2 * 3600_000);
    lines.push('BEGIN:VEVENT', `UID:plan-${plan.id}-${i.id}@openpride.run`, `DTSTAMP:${dt(new Date())}`, `DTSTART:${dt(start)}`, `DTEND:${dt(end)}`,
      `SEQUENCE:${Math.max(0, Math.floor(i.sequence ?? 0))}`, `STATUS:${i.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
      fold(`SUMMARY:${esc(i.title)}${i.cancelled ? ' (cancelled)' : ''}`));
    if (i.updated_at) lines.push(`LAST-MODIFIED:${dt(i.updated_at)}`);
    if (i.location) lines.push(fold(`LOCATION:${esc(i.location)}`));
    if (i.note || i.url) lines.push(fold(`DESCRIPTION:${esc([i.note, i.url].filter(Boolean).join('\n'))}`));
    if (i.url) lines.push(`URL:${i.url}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
