import { localInputToIso } from './format.ts';

// Use timed notes so existing native clients and plan views retain both endpoints.
export function travelLeg(from: string, to: string, departure: string, arrival: string, zone: string) {
  const startsAt = localInputToIso(departure, zone);
  const endsAt = localInputToIso(arrival, zone);
  if (!from.trim() || !to.trim() || !startsAt || !endsAt || !(Date.parse(endsAt) > Date.parse(startsAt))) return null;
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  // Reject skipped local times during a daylight-saving transition.
  const local = (instant: string) => {
    const parts = Object.fromEntries(clock.formatToParts(new Date(instant)).map(p => [p.type,p.value]));
    return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute;
  };
  if (local(startsAt) !== departure || local(endsAt) !== arrival) return null;
  return { kind: 'note', note: from.trim() + ' → ' + to.trim(), startsAt, endsAt };
}
