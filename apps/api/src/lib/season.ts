// Staff-only research. Never feed this list to public search, counts or publication.
export const turin = 'https://www.europride2027.eu/en/';
const melbourne = 'https://www.midsumma.org.au/support/midsumma-volunteer-hub/';
const sydney = 'https://www.mardigras.org.au/ways-to-contribute/apply-to-perform/2027-parade-applications/';
export const seasonDrafts = [{
  title: 'Torino EuroPride', source: turin, checked: '2026-12-16',
  first: '2027-06-18', last: '2027-06-26', zone: 'Europe/Rome',
}, {
  title: 'Midsumma Pride March', source: melbourne, checked: '2026-12-16',
  first: '2027-01-31', last: '2027-01-31', zone: 'Australia/Melbourne',
}, {
  title: 'Sydney Gay and Lesbian Mardi Gras Parade', source: sydney, checked: '2026-12-16',
  first: '2027-03-06', last: '2027-03-06', zone: 'Australia/Sydney',
}];

export function isSeasonSource(url: string | null) {
  return seasonDrafts.some(row => row.source === url);
}

// The organizer publishes a date range, without times or Event JSON-LD.
// Only recognize the explicit June heading. Do not infer dates from news or footer text.
export function seasonRange(url: string, body: string) {
  if (url !== turin) {
    const row = seasonDrafts.find(entry => entry.source === url);
    if (!row) return null;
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
