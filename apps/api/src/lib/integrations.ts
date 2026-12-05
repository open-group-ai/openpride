import { config } from '../config.ts';
import { pool, q } from '../db.ts';
import { aiConfigured } from '../ai/gateway.ts';
import { uniqueSlug } from './security.ts';

/**
 * Integration registry with honest capability status. Every app owns its data; we only use
 * verified public contracts. Nothing is reported as connected unless a live check passed.
 */
async function getJson(url: string, ms = 8000) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json', 'user-agent': 'OpenPride/1.0' } });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json().catch(() => null) : null };
  } catch { return { ok: false, status: 0, body: null }; } finally { clearTimeout(t); }
}

async function setStatus(app: string, status: string, capabilities: Record<string, string>, detail: string) {
  await pool.query(`INSERT INTO integrations(app, status, capabilities, detail, checked_at) VALUES ($1,$2,$3,$4,now())
    ON CONFLICT (app) DO UPDATE SET status = $2, capabilities = $3, detail = $4, checked_at = now()`, [app, status, capabilities, detail]);
}

export async function checkIntegrations() {
  const op = await getJson(`${config.openparty.baseUrl}/health`);
  const opEvents = op.ok ? await getJson(`${config.openparty.baseUrl}/events?limit=1`) : { ok: false };
  await setStatus('openparty', op.ok && opEvents.ok ? 'partial' : 'unavailable', {
    event_discovery: op.ok && opEvents.ok ? 'available' : 'unavailable',
    event_detail: op.ok ? 'available' : 'unavailable',
    rsvp: 'unavailable', tickets: 'unavailable', waitlist: 'unavailable', webhooks: 'unavailable',
  }, 'Public read-only event API verified. RSVP/tickets require an OpenParty member session; no service-to-service contract exists yet.');

  const om = await getJson(`${config.openmedia.baseUrl}/health`);
  await setStatus('openmedia', om.ok ? 'partial' : 'unavailable', {
    profiles: 'unavailable', posts: 'unavailable', messaging: 'unavailable', creator_marketplace: 'unavailable', deep_links: om.ok ? 'available' : 'unavailable',
  }, 'OpenMedia is live, but its API only accepts OpenMedia member sessions. Server-side integration awaits a scoped, consented contract.');

  await setStatus('inference', aiConfigured() ? 'available' : 'not_configured', {
    concierge: aiConfigured() ? 'available' : 'unavailable', extraction: aiConfigured() ? 'available' : 'unavailable',
  }, 'Shared Open Group In-Apps-Inference gateway with a dedicated openpride project.');

  for (const [app, detail] of [
    ['opencare', 'Optional chosen-family circles. No member-consented linking contract verified yet.'],
    ['openclone', 'Optional personal assistant via delegated scopes. Not connected.'],
    ['openlove', 'Separate product. OpenPride never imports dating data.'],
    ['payments', 'No approved payment provider configured for OpenPride. Paid plans are not on sale.'],
  ] as const) await setStatus(app, 'not_configured', {}, detail);
}

/** IANA timezone → ISO country for zones OpenParty currently serves; unknown zones return null (never guessed). */
const TZ_COUNTRY: Record<string, string> = {
  'Europe/Lisbon': 'PT', 'Atlantic/Madeira': 'PT', 'Atlantic/Azores': 'PT', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE', 'Europe/Rome': 'IT', 'Europe/Zurich': 'CH', 'Europe/Vienna': 'AT', 'America/Sao_Paulo': 'BR',
};
export function countryForTimezone(tz: unknown): string | null { return typeof tz === 'string' ? TZ_COUNTRY[tz] ?? null : null; }

const LGBTQ_TERMS = ['pride', 'queer', 'lgbt', 'lgbtq', 'lgbti', 'drag', 'gay', 'lesbian', 'lésbica', 'trans', 'bissexual', 'arco-íris', 'orgulho', 'orgullo'];

/** Import OpenParty public events that match LGBTQ+ terms, with source attribution and licence. */
export async function syncOpenPartyEvents() {
  let imported = 0;
  const seen = new Set<string>();
  for (const term of LGBTQ_TERMS) {
    const r = await getJson(`${config.openparty.baseUrl}/events?q=${encodeURIComponent(term)}&limit=50`, 10000);
    for (const e of (r.body?.items ?? []) as any[]) {
      if (seen.has(e.id) || e.is_demo || e.status !== 'published') continue;
      const text = `${e.title} ${e.description ?? ''}`.toLowerCase();
      if (!LGBTQ_TERMS.some((t) => new RegExp(`\\b${t}\\b`, 'i').test(text))) continue;
      // OpenParty exposes no country field; derive it from the source event's IANA timezone and skip events we cannot place.
      const country = countryForTimezone(e.timezone);
      if (!country) continue;
      seen.add(e.id);
      currentTz = e.timezone ?? 'Europe/Lisbon';
      const res = await pool.query(
        `INSERT INTO events(slug, title, summary, description, category, starts_at, ends_at, timezone, venue_name, city, country, lat, lng,
            visibility, status, is_free, cost_min, cost_max, currency, source_url, source_kind, image_url, last_verified_at, ticket_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$20,$11,$12,'public','published',$13,$14,$15,$16,$17,'openparty',$18,now(),$19)
         ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title, starts_at=EXCLUDED.starts_at, ends_at=EXCLUDED.ends_at, timezone=EXCLUDED.timezone, country=EXCLUDED.country, ticket_url=EXCLUDED.ticket_url, last_verified_at=now()
         RETURNING (xmax = 0) AS inserted`,
        [`op-${e.id}`, e.title, (e.description ?? '').slice(0, 280), `${e.description ?? ''}\n\n${e.source_license ?? ''}`.trim(), mapCategory(e.category),
         toIso(e.starts_at), e.ends_at ? toIso(e.ends_at) : null, e.timezone ?? 'Europe/Lisbon', e.venue, e.city,
         e.city_latitude ?? null, e.city_longitude ?? null, !!e.is_free, e.price_min_minor != null ? e.price_min_minor / 100 : null,
         e.price_max_minor != null ? e.price_max_minor / 100 : null, e.price_currency ?? 'EUR', e.source_url ?? null, e.image_url, `${config.openparty.webUrl}/events/${encodeURIComponent(e.slug)}`, country]);
      if (res.rows[0]?.inserted) imported++;
    }
  }
  return { imported, matched: seen.size };
}
/** Convert a wall-clock "YYYY-MM-DD HH:mm:ss" in an IANA zone to a UTC ISO string (timezone-safe). */
export function zonedToUtc(local: string, tz: string): string {
  const asUtc = new Date(`${local.replace(' ', 'T')}Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(asUtc).map((p) => [p.type, p.value]));
  const seen = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(asUtc.getTime() - (seen - asUtc.getTime())).toISOString();
}
let currentTz = 'Europe/Lisbon';
const toIso = (s: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? new Date(s).toISOString() : zonedToUtc(s, currentTz));
const mapCategory = (c: string) => ({ arts: 'arts', music: 'culture', sports: 'sports', party: 'party', nightlife: 'party', family: 'family', education: 'education', community: 'community' } as Record<string, string>)[c] ?? 'culture';

export async function listIntegrations() {
  return q('SELECT app, status, capabilities, detail, checked_at FROM integrations ORDER BY app');
}
void uniqueSlug;
