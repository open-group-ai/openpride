// Staff-only research. Never feed this list to public search, counts or publication.
export const turin = 'https://www.europride2027.eu/en/';
export const seasonDrafts = [{
  title: 'Torino EuroPride', source: turin, checked: '2026-12-16',
  first: '2027-06-18', last: '2027-06-26', zone: 'Europe/Rome',
}];

// The organizer publishes a date range, without times or Event JSON-LD.
// Only recognize the explicit June heading. Do not infer dates from news or footer text.
export function seasonRange(url: string, body: string) {
  if (url !== turin) return null;
  const match = body.match(/<span[^>]{0,300}class="elementor-heading-title[^"]*"[^>]*>\s*June\s+(\d{1,2})\s*[-–—]\s*(\d{1,2}),\s*2027\s*<\/span>/i);
  if (!match) return null;
  const first = Number(match[1]), last = Number(match[2]);
  if (first < 1 || last < first || last > 30) return null;
  const day = (d: number) => '2027-06-' + String(d).padStart(2, '0');
  return { title: seasonDrafts[0].title, city: 'Torino', timezone: 'Europe/Rome',
    starts_at: day(first), ends_at: day(last) };
}
