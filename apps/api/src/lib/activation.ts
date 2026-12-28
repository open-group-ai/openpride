import { notificationPrefsSchema, t, type NotificationPrefs } from '@openpride/shared';
import { config } from '../config.ts';
import { one, pool, q } from '../db.ts';
import { notify } from './audit.ts';
import { PUBLIC_EVENT_COLS } from './discovery.ts';
import { EVENT_IN_CITY } from './cityGraph.ts';
import { compose, mailEnabled, queueMail, type Mail } from './mail.ts';
import { token } from './security.ts';

/**
 * Member activation (OP-EVO-2026-12-06-01 §2.2). Recommendations are explained only by what the member chose
 * explicitly (followed cities, categories and organizations, accessibility needs) — never by inferred traits.
 * Every alert is opt-in, idempotent (alert_deliveries) and respects quiet hours for push.
 */

const DEFAULT_PREFS: NotificationPrefs = { quietStart: null, quietEnd: null, digest: 'off', reminders: false, eventChanges: true };
export function prefsOf(raw: unknown): NotificationPrefs {
  const p = notificationPrefsSchema.safeParse({ ...DEFAULT_PREFS, ...(raw && typeof raw === 'object' ? raw : {}) });
  return p.success ? p.data : DEFAULT_PREFS;
}

/** Local wall-clock parts in a time zone. */
export function localParts(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const g = Object.fromEntries(f.formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${g.year}-${g.month}-${g.day}`, hhmm: `${g.hour}:${g.minute}`, hour: Number(g.hour), weekday: g.weekday as string };
}

/** Quiet hours may wrap midnight (22:00–08:00). Missing either bound disables them. */
export function inQuietHours(prefs: Pick<NotificationPrefs, 'quietStart' | 'quietEnd'>, now: Date, tz: string) {
  const { quietStart: s, quietEnd: e } = prefs;
  if (!s || !e || s === e) return false;
  const cur = localParts(now, tz).hhmm;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

/** ISO-8601 week label for a local calendar date, e.g. 2027-W23. */
export function isoWeek(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day + 3); // Thursday of this week decides the year
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d.getTime() - firstThu.getTime()) / 86400000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

const USER_TZ = `coalesce((SELECT c.timezone FROM cities c WHERE lower(c.name) = lower(u.city) OR lower(c.slug) = lower(u.city) LIMIT 1), 'Europe/Lisbon')`;
const demoFilter = () => (config.env === 'production' ? 'e.is_demo = false' : 'true');

export type WhyReason = 'org' | 'city' | 'category' | 'accessible';
/**
 * Upcoming public events matching the member's explicit follows: followed organizations always; in followed cities
 * either everything or only followed categories; without a followed city, followed categories anywhere.
 */
export async function forYou(userId: string, days = 14, limit = 12) {
  const rows = await q<any>(`
    WITH f AS (SELECT coalesce(array_agg(key) FILTER (WHERE kind = 'city'), '{}') AS cities, coalesce(array_agg(key) FILTER (WHERE kind = 'category'), '{}') AS cats
               FROM topic_follows WHERE user_id = $1),
         fc AS (SELECT c.id FROM cities c, f WHERE c.slug = ANY(f.cities)),
         fo AS (SELECT target_id FROM follows WHERE user_id = $1 AND target_kind = 'organization'),
         acc AS (SELECT coalesce(array(SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(onboarding->'accessibility') = 'array' THEN onboarding->'accessibility' ELSE '[]' END)), '{}') AS needs FROM users WHERE id = $1)
    SELECT * FROM (
      SELECT ${PUBLIC_EVENT_COLS},
        (e.org_id IS NOT NULL AND e.org_id IN (SELECT target_id FROM fo)) AS why_org,
        EXISTS (SELECT 1 FROM fc WHERE ${EVENT_IN_CITY('fc.id')}) AS why_city,
        (SELECT e.category = ANY(f.cats) FROM f) AS why_category,
        (cardinality((SELECT needs FROM acc)) > 0 AND e.accessibility && (SELECT needs FROM acc)) AS why_accessible
      FROM events e LEFT JOIN organizations o ON o.id = e.org_id
      WHERE e.status = 'published' AND e.visibility = 'public' AND ${demoFilter()}
        AND e.starts_at > now() AND e.starts_at < now() + make_interval(days => $2::int)
        AND NOT EXISTS (SELECT 1 FROM rsvps r WHERE r.event_id = e.id AND r.user_id = $1 AND r.status IN ('going','waitlist'))
    ) x
    WHERE why_org OR (why_city AND (cardinality((SELECT cats FROM f)) = 0 OR why_category)) OR (NOT EXISTS (SELECT 1 FROM fc) AND why_category)
    ORDER BY why_org DESC, why_accessible DESC, starts_at LIMIT $3`, [userId, days, limit]);
  return rows.map(({ why_org, why_city, why_category, why_accessible, ...e }) => ({
    ...e, why: ([why_org && 'org', why_city && 'city', why_category && 'category', why_accessible && 'accessible'].filter(Boolean)) as WhyReason[],
  }));
}

/** Whether a push for this notification kind may be sent now (per-member prefs + quiet hours). In-app copies are always kept. */
export async function pushAllowed(userId: string, kind: string, now = new Date()) {
  const u = await one<{ prefs: unknown; tz: string }>(`SELECT u.notification_prefs AS prefs, ${USER_TZ} AS tz FROM users u WHERE u.id = $1`, [userId]);
  if (!u) return false;
  const p = prefsOf(u.prefs);
  if (['event.cancelled', 'event.rescheduled', 'event.details_changed', 'event.announcement'].includes(kind) && !p.eventChanges) return false;
  return !inQuietHours(p, now, u.tz);
}

/** 24-hour reminders for events a member is going to; only for members who turned reminders on. */
export async function runReminders() {
  const rows = await q<{ user_id: string; id: string; title: string; starts_at: Date }>(`
    SELECT r.user_id, e.id, e.title, e.starts_at FROM rsvps r JOIN events e ON e.id = r.event_id JOIN users u ON u.id = r.user_id
    WHERE r.status = 'going' AND e.status = 'published' AND u.suspended_at IS NULL AND u.notification_prefs->>'reminders' = 'true'
      AND e.starts_at BETWEEN now() + interval '30 minutes' AND now() + interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM alert_deliveries d WHERE d.user_id = r.user_id AND d.kind = 'event.reminder' AND d.ref = e.id::text)
    ORDER BY e.starts_at LIMIT 500`);
  let sent = 0;
  for (const r of rows) {
    const claimed = await one(`INSERT INTO alert_deliveries(user_id, kind, ref, items, channels) VALUES ($1,'event.reminder',$2,1,'{in_app}') ON CONFLICT DO NOTHING RETURNING 1`, [r.user_id, r.id]);
    if (!claimed) continue;
    await notify(r.user_id, 'event.reminder', { eventId: r.id, title: r.title, startsAt: r.starts_at });
    sent++;
  }
  return sent;
}

async function ensureUnsubscribeToken(userId: string) {
  const u = await one<{ unsubscribe_token: string }>(`UPDATE users SET unsubscribe_token = coalesce(unsubscribe_token, $2) WHERE id = $1 RETURNING unsubscribe_token`, [userId, token(24)]);
  return u!.unsubscribe_token;
}

/** Upcoming events, each with its date as a calendar tile, in the time of the place where it happens. */
export function digestMail(locale: string, tz: string, events: any[], token: string, weekend = false): Mail {
  const stop = encodeURIComponent(token);
  const list = events.map((e) => {
    const parts = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: e.timezone || tz, ...o }).format(new Date(e.starts_at)).replace(/\.$/, '');
    return {
      weekday: parts({ weekday: 'short' }).slice(0, 3), day: parts({ day: 'numeric' }), month: parts({ month: 'short' }), title: e.title,
      line: [e.all_day ? null : parts({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), e.venue_name, e.city].filter(Boolean).join(' · '), url: `${config.publicUrl}/events/${e.slug}`,
    };
  });
  const subject = weekend ? t(locale, 'digest.weekend') : t(locale, 'digest.subject', { n: events.length });
  return {
    ...compose({
      lang: locale, subject, peek: [...new Set(list.map((e) => `${e.weekday} ${e.day} ${e.month}`))].join(' · '), title: subject, events: list,
      button: { label: t(locale, 'digest.more'), url: `${config.publicUrl}/events` },
      links: [{ label: t(locale, 'digest.settings'), url: `${config.publicUrl}/me/profile#alerts` }, { label: t(locale, 'digest.unsubscribe'), url: `${config.publicUrl}/unsubscribe?token=${stop}` }],
    }),
    stop: `${config.publicUrl}/api/v1/unsubscribe/mail?token=${stop}`,
  };
}

/** Daily (09:00 local) or weekly (first run from Monday 09:00 local) digest of followed topics. Sent only when something matches. */
export async function runDigests(now = new Date()) {
  const users = await q<{ id: string; email: string; locale: string | null; email_verified_at: Date | null; prefs: unknown; tz: string }>(`
    SELECT u.id, u.email, u.locale, u.email_verified_at, u.notification_prefs AS prefs, ${USER_TZ} AS tz FROM users u
    WHERE u.suspended_at IS NULL AND u.account_type NOT IN ('demo','ai') AND u.notification_prefs->>'digest' IN ('daily','weekly','weekend')`);
  let sent = 0;
  for (const u of users) {
    const p = prefsOf(u.prefs);
    const lp = localParts(now, u.tz);
    if (lp.hour < 9 || inQuietHours(p, now, u.tz)) continue;
    const weekend = p.digest === 'weekend';
    if (p.digest === 'off' || (weekend && !['Fri', 'Sat', 'Sun'].includes(lp.weekday))) continue;
    const weekly = weekend || p.digest === 'weekly';
    const ref = weekly ? isoWeek(lp.date) : lp.date;
    const claimed = await one(`INSERT INTO alert_deliveries(user_id, kind, ref) VALUES ($1,'digest',$2) ON CONFLICT DO NOTHING RETURNING 1`, [u.id, ref]);
    if (!claimed) continue;
    const events = weekend ? await (await import('./savedSearches.ts')).weekendMatches(u.id, now, u.tz)
      : await forYou(u.id, weekly ? 7 : 1, 8);
    if (!events.length) continue; // nothing relevant: record the check, send nothing
    const channels = ['in_app'];
    await notify(u.id, 'digest.ready', { count: events.length, period: ref, eventIds: events.map((e) => e.id) });
    if (mailEnabled() && u.email_verified_at) {
      const tok = await ensureUnsubscribeToken(u.id);
      await queueMail(u.email, digestMail(u.locale ?? 'pt-PT', u.tz, events, tok, weekend));
      channels.push('email');
    }
    await pool.query(`UPDATE alert_deliveries SET items = $3, channels = $4 WHERE user_id = $1 AND kind = 'digest' AND ref = $2`, [u.id, ref, events.length, channels]);
    sent++;
  }
  return sent;
}
