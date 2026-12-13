import { config } from '../config.ts';
import { pool, q } from '../db.ts';
import { aiConfigured, inferenceDisabled } from '../ai/gateway.ts';
import { pushConfigured } from './push.ts';
import { safeGetText } from './safeFetch.ts';
import { eventbriteCapability } from './eventbrite.ts';
import { googleCalendarCapability } from './googleCalendar.ts';

/**
 * Integration registry with honest capability status. Every app owns its data; we only use
 * verified public contracts. Nothing is reported as connected unless a live check passed.
 */
async function getJson(url: string, ms = 8000) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, redirect: 'error', headers: { accept: 'application/json', 'user-agent': 'OpenPride/1.0' } });
    return { ok: r.ok, status: r.status, body: r.ok ? await r.json().catch(() => null) : null };
  } catch { return { ok: false, status: 0, body: null }; } finally { clearTimeout(t); }
}

async function setStatus(app: string, status: string, capabilities: Record<string, string>, detail: string) {
  await pool.query(`INSERT INTO integrations(app, status, capabilities, detail, checked_at) VALUES ($1,$2,$3,$4,now())
    ON CONFLICT (app) DO UPDATE SET status = $2, capabilities = $3, detail = $4, checked_at = now()`, [app, status, capabilities, detail]);
}

export type CapabilityRow = { capability: string; status: CapabilityStatus; detail: string; error?: string | null; contractUrl?: string | null };
type CapabilityStatus = 'available' | 'partial' | 'unavailable' | 'not_configured' | 'degraded';

/** Per-capability registry row. last_success_at only moves when the capability is actually working. */
export async function setCapability(app: string, c: CapabilityRow) {
  const working = c.status === 'available' || c.status === 'partial';
  await pool.query(`INSERT INTO integration_capabilities(app, capability, status, detail, last_success_at, last_error, contract_url, checked_at)
      VALUES ($1,$2,$3,$4, CASE WHEN $5 THEN now() END, $6, $7, now())
    ON CONFLICT (app, capability) DO UPDATE SET status = $3, detail = $4,
      last_success_at = CASE WHEN $5 THEN now() ELSE integration_capabilities.last_success_at END,
      last_error = $6, contract_url = coalesce($7, integration_capabilities.contract_url), checked_at = now()`,
    [app, c.capability, c.status, c.detail, working, working ? null : (c.error ?? null), c.contractUrl ?? null]);
}

async function writeApp(app: string, status: string, rows: CapabilityRow[], detail: string) {
  for (const r of rows) await setCapability(app, r);
  await setStatus(app, status, Object.fromEntries(rows.map((r) => [r.capability, r.status])), detail);
}

type Probe = { ok: boolean; status: number; body?: any };

export async function probeOpenParty(health: Probe, events: Probe, read = safeGetText) {
  const healthy = { ...health, ok: health.ok && health.body?.status === 'ok' };
  const items = events.body?.items;
  const sample = Array.isArray(items) ? items[0] : null;
  const listed = events.ok && Array.isArray(items) && (items.length === 0 ||
    (typeof sample?.id === 'string' && !!sample.id && typeof sample.title === 'string' && !!sample.title.trim() &&
      typeof sample.slug === 'string' && /^[a-zA-Z0-9_-]{1,255}$/.test(sample.slug) &&
      sample.status === 'published' && (sample.is_demo === 0 || sample.is_demo === false)));
  let evidence = 'no_public_sample';
  if (healthy.ok && listed && sample) {
    const url = `${config.openparty.webUrl}/events/${sample.slug}`;
    const page = await read(url, { httpsOnly: true, maxRedirects: 0, timeoutMs: 5000, maxBytes: 512_000 });
    // A successful generic SPA shell, redirect or wrong event is not an event hand-off.
    evidence = page?.status === 200 && page.contentType.split(';')[0].trim() === 'text/html' &&
      page.body.includes(`<link rel="canonical" href="${url}"`) ? 'verified' : `event_page_unverified_${page?.status ?? 0}`;
  }
  return openPartyCapabilities(healthy, { ok: listed, status: events.status }, evidence);
}

/** Pure mapping from live checks to OpenParty capability rows (unit-tested). */
export function openPartyCapabilities(health: Probe, events: Probe, evidence = 'no_public_sample'): { status: string; rows: CapabilityRow[] } {
  const contract = `${config.openparty.baseUrl}/events`;
  const discovery: CapabilityStatus = health.ok && events.ok ? 'available' : health.ok ? 'degraded' : 'unavailable';
  const verified = discovery === 'available' && evidence === 'verified';
  const noContract = 'No authenticated service-to-service contract (auth, scopes, idempotency, webhooks, fixtures) is documented yet.';
  const rows: CapabilityRow[] = [
    { capability: 'event_discovery', status: discovery, detail: 'Public read-only event list.', error: discovery === 'available' ? null : `health_${health.status}_events_${events.status}`, contractUrl: contract },
    { capability: 'event_detail', status: verified ? 'available' : health.ok ? 'degraded' : 'unavailable', detail: 'Public hand-off checked against the listed event’s canonical page.', error: verified ? null : evidence },
    { capability: 'rsvp', status: 'unavailable', detail: noContract },
    { capability: 'tickets', status: 'unavailable', detail: noContract },
    { capability: 'waitlist', status: 'unavailable', detail: noContract },
    { capability: 'webhooks', status: 'unavailable', detail: noContract },
    { capability: 'organizer_publish', status: 'unavailable', detail: noContract },
  ];
  return { status: verified ? 'partial' : health.ok ? 'degraded' : 'unavailable', rows };
}

/** OpenMedia: only health is checked; a healthy app does not mean any member is connected. */
export function openMediaCapabilities(health: { ok: boolean; status: number }): { status: string; rows: CapabilityRow[] } {
  const why = 'No user-consented account-linking contract or scoped API access is configured for OpenPride.';
  return {
    status: health.ok ? 'partial' : 'unavailable',
    rows: [
      { capability: 'health', status: health.ok ? 'available' : 'unavailable', detail: 'Public health endpoint only.', error: health.ok ? null : `health_${health.status}`, contractUrl: `${config.openmedia.baseUrl}/health` },
      ...['account_linking', 'profiles', 'campaigns', 'publishing', 'messaging', 'payments'].map((capability) => ({ capability, status: 'not_configured' as const, detail: why })),
    ],
  };
}

/** Pure mapping for OpenPride's own standards-based connectors (unit-tested). */
export function connectorCapabilities(vapidConfigured: boolean): { status: string; rows: CapabilityRow[] } {
  const apple = 'Needs Apple Developer credentials (APNs key / Sign in with Apple service ID) that are not configured.';
  return {
    status: vapidConfigured ? 'available' : 'partial',
    rows: [
      { capability: 'calendar_feed', status: 'available', detail: 'Private, revocable iCalendar subscription URL per member (webcal / Google Calendar / Apple Calendar).' },
      { capability: 'web_push', status: vapidConfigured ? 'available' : 'not_configured',
        detail: vapidConfigured ? 'Web Push via VAPID; generic notification copy only.' : 'VAPID keys (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT) are not configured.' },
      { capability: 'apple_push', status: 'not_configured', detail: apple },
      { capability: 'apple_sign_in', status: 'not_configured', detail: apple },
    ],
  };
}

export async function checkIntegrations() {
  const op = await getJson(`${config.openparty.baseUrl}/health`);
  const opEvents = op.ok ? await getJson(`${config.openparty.baseUrl}/events?limit=1`) : { ok: false, status: 0 };
  const opc = await probeOpenParty(op, opEvents);
  await writeApp('openparty', opc.status, opc.rows,
    'Public read-only event API. RSVP/tickets/waitlist/webhooks require an OpenParty contract that does not exist yet; external events hand off to OpenParty.');

  const om = await getJson(`${config.openmedia.baseUrl}/health`);
  const omc = openMediaCapabilities({ ok: om.ok && om.body?.data?.status === 'ok', status: om.status });
  await writeApp('openmedia', omc.status, omc.rows,
    'OpenMedia health is checked only. Account linking, profiles and campaigns are not configured; nothing is sent, published or paid from OpenPride.');

  const configured = aiConfigured();
  const off = configured && (await inferenceDisabled());
  const st = !configured ? 'not_configured' : off ? 'unavailable' : 'available';
  const why = off ? OFF_NOTE : '';
  await writeApp('inference', st, [
    { capability: 'concierge', status: st, detail: `Intent and explanation; deterministic fallback otherwise.${why}` },
    { capability: 'extraction', status: st, detail: `Event draft extraction; manual form otherwise.${why}` },
  ], `Shared Open Group In-Apps-Inference gateway with a dedicated openpride project. Member calls are capped per user per day.${why}`);

  const cc = connectorCapabilities(pushConfigured());
  await writeApp('connectors', cc.status, cc.rows,
    'Standards-based member connectors: private calendar subscription (iCalendar) and Web Push (VAPID). Apple services need Apple credentials that are not configured.');

  const eb = eventbriteCapability(!!config.eventbrite.token, null);
  await writeApp('eventbrite', eb.status, [{ capability: 'org_events_read', status: eb.status, detail: eb.detail }],
    'Read-only Eventbrite organization events for steward source imports. Unlisted, private, password or invite-only events are excluded.');

  const gc = config.googleCalendar;
  const gcal = googleCalendarCapability(!!(gc.clientId && gc.clientSecret && gc.refreshToken), null);
  await writeApp('google_calendar', gcal.status, [{ capability: 'organizer_calendar_read', status: gcal.status, detail: gcal.detail }],
    'Read-only events of organizer calendars a steward selected. Attendees, conference links and non-public descriptions are never read.');

  for (const [app, detail] of [
    ['opencare', 'Optional chosen-family circles. No member-consented linking contract verified yet.'],
    ['openclone', 'Optional personal assistant via delegated scopes. Not connected.'],
    ['openlove', 'Separate product. OpenPride never imports dating data.'],
    ['payments', 'No approved payment provider configured for OpenPride. Paid plans are not on sale.'],
  ] as const) await setStatus(app, 'not_configured', {}, detail);
}

/** Current status of one capability (defaults to not_configured when never checked). */
export async function capabilityStatus(app: string, capability: string): Promise<CapabilityStatus> {
  const r = await q<{ status: CapabilityStatus }>('SELECT status FROM integration_capabilities WHERE app = $1 AND capability = $2', [app, capability]);
  return r[0]?.status ?? 'not_configured';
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
            visibility, status, is_free, cost_min, cost_max, currency, source_url, source_kind, image_url, last_verified_at, ticket_url, source_id, source_attribution, trust_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$20,$11,$12,'public','published',$13,$14,$15,$16,$17,'openparty',$18,now(),$19,$21,'OpenParty public events API','source_verified')
         ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title, starts_at=EXCLUDED.starts_at, ends_at=EXCLUDED.ends_at, timezone=EXCLUDED.timezone, country=EXCLUDED.country, ticket_url=EXCLUDED.ticket_url, last_verified_at=now()
         RETURNING (xmax = 0) AS inserted`,
        [`op-${e.id}`, e.title, (e.description ?? '').slice(0, 280), `${e.description ?? ''}\n\n${e.source_license ?? ''}`.trim(), mapCategory(e.category),
         toIso(e.starts_at), e.ends_at ? toIso(e.ends_at) : null, e.timezone ?? 'Europe/Lisbon', e.venue, e.city,
         e.city_latitude ?? null, e.city_longitude ?? null, !!e.is_free, e.price_min_minor != null ? e.price_min_minor / 100 : null,
         e.price_max_minor != null ? e.price_max_minor / 100 : null, e.price_currency ?? 'EUR', e.source_url ?? null, e.image_url, `${config.openparty.webUrl}/events/${encodeURIComponent(e.slug)}`, country, String(e.id)]);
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

/* The kill switch takes effect immediately in what we show, not only at the next 15-minute check. */
const OFF_NOTE = ' Disabled by an operator (kill switch); deterministic fallback in use.';
export async function listIntegrations() {
  const rows: any[] = await q('SELECT app, status, capabilities, detail, checked_at FROM integrations ORDER BY app');
  if (!(await inferenceDisabled())) return rows;
  return rows.map((r) => r.app !== 'inference' || r.status === 'not_configured' ? r : {
    ...r, status: 'unavailable', capabilities: Object.fromEntries(Object.keys(r.capabilities ?? {}).map((k) => [k, 'unavailable'])),
    detail: r.detail.includes('kill switch') ? r.detail : r.detail + OFF_NOTE,
  });
}
/** Capability registry. Public view omits internal error details. */
export async function listCapabilities(opts: { includeErrors?: boolean } = {}) {
  const rows: any[] = await q(`SELECT app, capability, status, detail, last_success_at, ${opts.includeErrors ? 'last_error,' : ''} contract_url, checked_at
    FROM integration_capabilities ORDER BY app, capability`);
  if (!(await inferenceDisabled())) return rows;
  return rows.map((r) => r.app !== 'inference' || r.status === 'not_configured' ? r : { ...r, status: 'unavailable', detail: r.detail.includes('kill switch') ? r.detail : r.detail + OFF_NOTE });
}
