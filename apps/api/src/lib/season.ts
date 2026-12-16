// Staff-only research. Never feed this list to public search, counts or publication.
export const turin = 'https://www.europride2027.eu/en/';
const melbourne = 'https://www.midsumma.org.au/support/midsumma-volunteer-hub/';
const sydney = 'https://www.mardigras.org.au/ways-to-contribute/apply-to-perform/2027-parade-applications/';
const ukDates = [
  { title: 'Birmingham Pride', city: 'Birmingham', source: 'https://birminghampride.com/',
    first: '2027-05-28', last: '2027-05-30', month: '05',
    heading: /Birmingham Pride Friday (\d{1,2})\w{2}, Saturday \d{1,2}\w{2} & Sunday (\d{1,2})\w{2} May 2027\b/i },
  { title: 'Pride in London', city: 'London', source: 'https://prideinlondon.org/',
    first: '2027-07-03', last: '2027-07-03', month: '07',
    heading: /Returning (\d{1,2})(?:st|nd|rd|th) July 2027\b/i },
  { title: 'Bristol Pride Day', city: 'Bristol', source: 'https://bristolpride.co.uk/',
    first: '2027-07-10', last: '2027-07-10', month: '07',
    heading: /2027: \d{1,2} June [-–] \d{1,2} July Pride Day: Sat (\d{1,2}) July\b/i },
  { title: 'Leeds Pride Festival', city: 'Leeds', source: 'https://leedspride.com/',
    first: '2027-07-17', last: '2027-07-18', month: '07',
    heading: /Save the date • Sat (\d{1,2})\w{2} & Sun (\d{1,2})\w{2} July 2027\b/i },
];
export const seasonDrafts = [{
  title: 'Torino EuroPride', source: turin, checked: '2026-12-16',
  first: '2027-06-18', last: '2027-06-26', zone: 'Europe/Rome',
}, {
  title: 'Midsumma Pride March', source: melbourne, checked: '2026-12-16',
  first: '2027-01-31', last: '2027-01-31', zone: 'Australia/Melbourne',
}, {
  title: 'Sydney Gay and Lesbian Mardi Gras Parade', source: sydney, checked: '2026-12-16',
  first: '2027-03-06', last: '2027-03-06', zone: 'Australia/Sydney',
}, ...ukDates.map(({ title, source, first, last }) => ({
  title, source, first, last, checked: '2026-12-16', zone: 'Europe/London',
}))];

export function isSeasonSource(url: string | null) {
  return seasonDrafts.some(row => row.source === url);
}

// The organizer publishes a date range, without times or Event JSON-LD.
// Only recognize the explicit June heading. Do not infer dates from news or footer text.
export function seasonRange(url: string, body: string) {
  if (url !== turin) {
    const row = seasonDrafts.find(entry => entry.source === url);
    if (!row) return null;
    const uk = ukDates.find(entry => entry.source === url);
    if (uk) {
      const heading = body.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
      const match = heading.match(uk.heading);
      if (!match) return null;
      const first = Number(match[1]), last = Number(match[2] ?? match[1]);
      if (first < 1 || last < first || last > 31) return null;
      const day = (n: number) => '2027-' + uk.month + '-' + String(n).padStart(2, '0');
      return { title: row.title, city: uk.city, timezone: row.zone,
        starts_at: day(first), ends_at: match[2] ? day(last) : null };
    }
    const text = body.replace(/<[^>]{1,3000}>/g, '').replace(/&nbsp;|\s+/g, ' ');
    const match = url === melbourne
      ? text.match(/Midsumma Pride March \(\w+, (\d{1,2}) (January|February) 2027 at /i)
      : text.match(/Sydney Gay and Lesbian Mardi Gras Parade returns to [^.]{1,160} on \w+ (\d{1,2}) (February|March) 2027\b/i);
    if (!match) return null;
    const month = ['january','february','march'].indexOf(match[2].toLowerCase()) + 1;
    const day = Number(match[1]);
    if (day < 1 || day > (month === 2 ? 28 : 31)) return null;
    return { title: row.title, city: url === melbourne ? 'Melbourne' : 'Sydney', timezone: row.zone,
      starts_at: '2027-0' + month + '-' + String(day).padStart(2, '0'), ends_at: null };
  }
  const match = body.match(/<span[^>]{0,300}class="elementor-heading-title[^"]*"[^>]*>\s*June\s+(\d{1,2})\s*[-–—]\s*(\d{1,2}),\s*2027\s*<\/span>/i);
  if (!match) return null;
  const first = Number(match[1]), last = Number(match[2]);
  if (first < 1 || last < first || last > 30) return null;
  const day = (d: number) => '2027-06-' + String(d).padStart(2, '0');
  return { title: seasonDrafts[0].title, city: 'Torino', timezone: 'Europe/Rome',
    starts_at: day(first), ends_at: day(last) };
}
