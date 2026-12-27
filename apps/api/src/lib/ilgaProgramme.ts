import { safeGetText } from './safeFetch.ts';
import { decodeHtml, zonedToUtc, type PageFetcher, type Row } from './sourceImport.ts';

/**
 * ILGA Portugal's Centro LGBTI+ programme, read from the public JSON the site itself publishes (robots.txt allows it).
 * Each post ends with labelled facts ("Quando", "Hora", "Onde"). Only those facts, the title and the link are kept.
 * The posts name a weekday, a day and a month without a year, so the weekday has to agree with the calendar. When it
 * does not, or when several dates are given, the record is held for a person instead of guessed.
 */
export const ILGA_PROGRAMME_URL = 'https://ilga-portugal.pt/centro-lgbti/programacao/';
const PAGE_SIZE = 100;
const DAY = 86400_000;
const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const CENTRE = 'Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, Lisboa';
const tidy = (v: string) => { const s = v.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').slice(0, 200); return s[0].toUpperCase() + s.slice(1); };
const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** "Label: value" lines, keyed by the folded label. The first value of a repeated label wins. */
function facts(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of html.split(/<\/?(?:li|p|br|h\d|ul|ol|div)\b[^>]*>/i).map(decodeHtml)) {
    const m = /^([^:]{3,24}?)\s*:\s*(.+)$/.exec(line);
    if (m && !out.has(plain(m[1]))) out.set(plain(m[1]), m[2].trim());
  }
  return out;
}

/** The one calendar date a post states, as YYYY-MM-DD, or null when it is missing, ambiguous or contradicts its weekday. */
export function ilgaDate(value: string, posted: string): string | null {
  const v = plain(value);
  if ((v.match(new RegExp(`\\d{1,2}º?\\s+(?:de\\s+)?(?:${MONTHS.join('|')})\\b`, 'g')) ?? []).length !== 1) return null;
  const m = new RegExp(`^(${WEEKDAYS.join('|')})(?:-feira)?,?\\s+(?:dia\\s+)?(\\d{1,2})º?\\s+(?:de\\s+)?(${MONTHS.join('|')})\\b(?:\\s+(?:de\\s+)?(20\\d\\d)\\b)?`).exec(v);
  if (!m) return null;
  const from = Date.parse(posted.slice(0, 10));
  if (!Number.isFinite(from)) return null;
  const first = new Date(from).getUTCFullYear();
  for (const year of m[4] ? [+m[4]] : [first, first + 1]) {
    const at = new Date(Date.UTC(year, MONTHS.indexOf(m[3]), +m[2]));
    if (at.getUTCDate() !== +m[2] || at.getUTCDay() !== WEEKDAYS.indexOf(m[1])) continue;
    if (at.getTime() >= from && at.getTime() <= from + 400 * DAY) return at.toISOString().slice(0, 10);
  }
  return null;
}

type Clock = [number, number];
/** "19h30", "15h00 às 18h00", "a partir das 18h" → start and optional end. */
export function ilgaTime(value: string): { start: Clock; end: Clock | null } | null {
  const m = /^(?:a partir das\s+|das\s+|as\s+)?(\d{1,2})[h:](\d{2})?(?:\s*(?:as|ate as|a|-|–)\s*(\d{1,2})[h:](\d{2})?)?(?![\dhº])/.exec(plain(value));
  if (!m) return null;
  const clock = (h: string, min?: string): Clock | null => (+h < 24 && +(min ?? 0) < 60 ? [+h, +(min ?? 0)] : null);
  const start = clock(m[1], m[2]);
  return start && { start, end: m[3] ? clock(m[3], m[4]) : null };
}

const CATEGORIES: [RegExp, string][] = [
  [/orgulho|\bpride\b/, 'pride'], [/marcha|vigilia/, 'activism'], [/oficina|workshop|formacao/, 'workshop'], [/roda de conversa|debate|palestra/, 'education'],
  [/leitura|livro|cinema|screening|concerto|karaoke|teatro/, 'culture'], [/exposicao|pintura|arts & crafts/, 'arts'], [/grupo de apoio|luto|morte|saude|yoga/, 'wellbeing'],
];
// Cities where ILGA also runs activities. A post that ends its address with one of these does not belong to Lisboa.
const ELSEWHERE = /\b(faro|loule|albufeira|portimao|olhao|tavira|porto|braga|coimbra|aveiro|setubal|evora|leiria)\s*\)?\.?$/;

export function parseIlgaProgramme(items: unknown, timezone: string, defaultCategory: string, now = new Date(), horizonDays = 365): Row[] {
  const out: Row[] = [];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
  const until = new Date(now.getTime() + horizonDays * DAY).toISOString().slice(0, 10);
  for (const e of Array.isArray(items) ? items as any[] : []) {
    if (!e || typeof e !== 'object' || !Number.isInteger(e.id) || typeof e.date !== 'string') continue;
    const html = String(e.content?.rendered ?? '');
    const f = facts(html);
    const when = f.get('quando');
    if (!when) continue; // Opening hours and notices carry no date label.
    const access = plain([f.get('participacao'), f.get('entrada')].filter(Boolean).join(' '));
    if (/reservad|exclusiv|so para (?:pessoas )?(?:associad|soci)/.test(access)) continue; // Members only.
    const place = f.get('onde') ?? f.get('local') ?? f.get('ponto de encontro') ?? '';
    if (ELSEWHERE.test(plain(place))) continue;

    const rawTitle = decodeHtml(e.title?.rendered ?? '');
    const off = /\b(?:adiad[oa]|cancelad[oa]|anulad[oa])\b/i;
    const title = rawTitle.replace(/^(?:adiad[oa]|cancelad[oa]|anulad[oa])\s*[–—:-]\s*/i, '').replace(/\s*\((?:adiad[oa]|cancelad[oa]|anulad[oa])\)\s*$/i, '').slice(0, 200);
    const text = plain(`${title} ${decodeHtml(html)}`);
    const online = /^online\b/.test(plain(place));
    const base: Omit<Row, 'startsAt'> = {
      sourceRecordId: `ilga:${e.id}`, title, endsAt: null, timezone,
      venue: online || !place ? null : /^centro lgbti\+?/.test(plain(place)) ? CENTRE : tidy(place),
      url: typeof e.link === 'string' && e.link.startsWith(ILGA_PROGRAMME_URL) ? e.link : null,
      description: '', costMin: null, cancelled: off.test(rawTitle),
      category: CATEGORIES.find(([re]) => re.test(plain(title)))?.[1] ?? defaultCategory,
      isFree: /gratuit/.test(access) && !/associad|soci[oa]/.test(access) ? true : null,
      ...(online ? { attendance: 'online' as const } : {}),
      // The body is never stored, so say here that it needs a closer look.
      ...(/\bkink|k1nk|\bbdsm\b|\bfeti[cs]h|\bcruising\b|\+\s?1[68]\b|\b1[68]\s?\+|maiores de/.test(text) ? { warnings: ['age_review'] } : {}),
    };
    base.priceStatus = base.isFree ? 'free' : 'unknown';

    const date = ilgaDate(when, e.date);
    const time = ilgaTime(f.get('hora') ?? f.get('inicio') ?? '');
    if (!date || !time) {
      // Hold recent posts for a person. Old ones that never stated a usable date are finished.
      if (date ? date >= today : now.getTime() - Date.parse(e.date) < 45 * DAY) out.push({ ...base, startsAt: '', issues: ['time_not_stated'] });
      continue;
    }
    if (date < today || date > until) continue;
    const [y, mo, d] = date.split('-').map(Number);
    const at = ([h, min]: Clock, plus = 0) => zonedToUtc(y, mo, d + plus, h, min, 0, timezone).toISOString();
    const fim = f.has('hora') ? null : ilgaTime(f.get('fim') ?? '');
    const end = time.end ?? fim?.start ?? null;
    const past = end && (end[0] * 60 + end[1] <= time.start[0] * 60 + time.start[1]);
    out.push({ ...base, startsAt: at(time.start), endsAt: end ? at(end, past ? 1 : 0) : null });
  }
  return out;
}

/** Reads every programme post from the last year. A partial read is a failure, so it can never confirm or publish anything. */
export async function fetchIlgaProgramme(fetcher: PageFetcher = safeGetText, opts: { now?: Date; maxPages?: number; delayMs?: number } = {}) {
  const { now = new Date(), maxPages = 10, delayMs = 400 } = opts;
  const items: unknown[] = [];
  const failed = (error: string, pages: number, retryAfter?: string | null) => ({ ok: false as const, error, ...(retryAfter ? { retryAfter } : {}), items: [] as unknown[], pages });
  for (let page = 1; page <= maxPages; page++) {
    if (page > 1 && delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const u = new URL('/wp-json/wp/v2/lgbt_center_event', ILGA_PROGRAMME_URL);
    u.search = new URLSearchParams({ per_page: String(PAGE_SIZE), page: String(page), after: `${new Date(now.getTime() - 365 * DAY).toISOString().slice(0, 10)}T00:00:00`, _fields: 'id,date,link,title,content' }).toString();
    const res = await fetcher(u.toString(), { maxBytes: 2_000_000, timeoutMs: 20_000, accept: 'application/json' }).catch(() => null);
    if (!res || res.status !== 200) return failed(res ? `HTTP ${res.status}` : 'fetch_failed', page - 1, res?.retryAfter);
    let arr: unknown;
    try { arr = JSON.parse(res.body); } catch { return failed('invalid_json', page - 1); }
    if (!Array.isArray(arr)) return failed('invalid_page', page - 1);
    items.push(...arr);
    if (arr.length < PAGE_SIZE) return items.length ? { ok: true as const, items, pages: page } : failed('empty', page);
  }
  return failed('page_limit', maxPages);
}
