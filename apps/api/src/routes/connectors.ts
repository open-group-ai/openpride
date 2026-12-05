import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { t } from '@openpride/shared';
import { config } from '../config.ts';
import { one, pool, q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { icsForEvents } from '../lib/ics.ts';
import { hashLinkToken, isLinkToken, newLinkToken } from '../lib/linkTokens.ts';
import { rateLimit } from '../lib/security.ts';
import { pushConfigured, sendPushToUser } from '../lib/push.ts';
import { memberCalendarEvents } from './member.ts';

/** URLs for a calendar subscription token. The raw token only exists in this response, never in the database. */
export function calendarFeedUrls(raw: string) {
  const url = `${config.publicUrl}/api/v1/calendar/${raw}.ics`;
  const webcalUrl = url.replace(/^https?:\/\//, 'webcal://');
  return { url, webcalUrl, googleUrl: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}` };
}

/**
 * Push endpoints must belong to a known browser push service. Arbitrary URLs are refused so the server can never
 * be used to POST to internal or attacker-chosen hosts (SSRF).
 */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/i;
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname); } catch { return false; }
}
const b64url = z.string().regex(/^[A-Za-z0-9_-]+=*$/);
const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isAllowedPushEndpoint, 'endpoint_not_allowed'),
  keys: z.object({ p256dh: b64url.min(40).max(200), auth: b64url.min(8).max(64) }),
});
const MAX_SUBSCRIPTIONS = 10;

/** OP-EVO-015: private calendar subscription feed and standards-based Web Push. */
export function connectorRoutes(app: FastifyInstance) {
  /* ---------------- Calendar subscription feed ---------------- */
  app.get('/api/v1/me/calendar-feed', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const f = await one<{ created_at: string; rotated_at: string }>('SELECT created_at, rotated_at FROM calendar_feeds WHERE user_id = $1', [u.id]);
    return { enabled: !!f, createdAt: f?.created_at ?? null, rotatedAt: f?.rotated_at ?? null };
  });

  /** Create or rotate. Rotation invalidates the previous link immediately. The URL is returned once. */
  app.post('/api/v1/me/calendar-feed', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    if (!(await rateLimit(`calfeed:${u.id}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const t = newLinkToken();
    const row = await one<{ created_at: string; rotated_at: string; rotated: boolean }>(`INSERT INTO calendar_feeds(user_id, token_hash) VALUES ($1,$2)
      ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, rotated_at = now()
      RETURNING created_at, rotated_at, (xmax <> 0) AS rotated`, [u.id, t.hash]);
    await audit(u.id, row!.rotated ? 'calendar_feed.rotated' : 'calendar_feed.created', { kind: 'user', id: u.id });
    return { enabled: true, createdAt: row!.created_at, rotatedAt: row!.rotated_at, rotated: row!.rotated, ...calendarFeedUrls(t.raw) };
  });

  app.delete('/api/v1/me/calendar-feed', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const r = await pool.query('DELETE FROM calendar_feeds WHERE user_id = $1', [u.id]);
    if (r.rowCount) await audit(u.id, 'calendar_feed.revoked', { kind: 'user', id: u.id });
    return { enabled: false };
  });

  /** Public, session-less feed for calendar apps. Unknown or revoked tokens are indistinguishable (404). */
  app.get('/api/v1/calendar/:file', async (req, reply) => {
    const file = String((req.params as any).file ?? '');
    const raw = file.endsWith('.ics') ? file.slice(0, -4) : '';
    if (!isLinkToken(raw)) return reply.code(404).send({ error: 'not_found' });
    const f = await one<{ user_id: string }>(`SELECT f.user_id FROM calendar_feeds f JOIN users u ON u.id = f.user_id
      WHERE f.token_hash = $1 AND u.suspended_at IS NULL`, [hashLinkToken(raw)]);
    if (!f) return reply.code(404).send({ error: 'not_found' });
    const events = await memberCalendarEvents(f.user_id);
    reply.header('content-type', 'text/calendar; charset=utf-8').header('content-disposition', 'inline; filename="openpride.ics"')
      .header('X-Robots-Tag', 'noindex, nofollow');
    return icsForEvents(events, 'My OpenPride');
  });

  /* ---------------- Web Push ---------------- */
  app.get('/api/v1/push/public-key', async (_req, reply) => {
    if (!pushConfigured()) return reply.code(404).send({ error: 'not_configured' });
    return { publicKey: config.vapid.publicKey };
  });

  app.get('/api/v1/me/push-subscriptions', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const subs = await q<{ endpoint: string; created_at: string; last_success_at: string | null; failures: number }>(
      'SELECT endpoint, created_at, last_success_at, failures FROM push_subscriptions WHERE user_id = $1 ORDER BY created_at', [u.id]);
    return { configured: pushConfigured(), subscriptions: subs.map((s) => ({ ...s, endpointHost: new URL(s.endpoint).host })) };
  });

  app.post('/api/v1/me/push-subscriptions', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    if (!pushConfigured()) return reply.code(404).send({ error: 'not_configured' });
    const p = subscriptionSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: p.error.issues.some((i) => i.message === 'endpoint_not_allowed') ? 'endpoint_not_allowed' : 'invalid' });
    if (!(await rateLimit(`pushsub:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const n = (await one<{ n: number }>('SELECT count(*)::int AS n FROM push_subscriptions WHERE user_id = $1 AND endpoint <> $2', [u.id, p.data.endpoint]))!.n;
    if (n >= MAX_SUBSCRIPTIONS) return reply.code(409).send({ error: 'too_many_subscriptions' });
    // An endpoint belongs to one browser profile: re-subscribing moves it to the signed-in member.
    await pool.query(`INSERT INTO push_subscriptions(user_id, endpoint, keys) VALUES ($1,$2,$3)
      ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, keys = EXCLUDED.keys, failures = 0`, [u.id, p.data.endpoint, p.data.keys]);
    await audit(u.id, 'push.subscribed', { kind: 'user', id: u.id });
    return reply.code(201).send({ subscribed: true });
  });

  app.delete('/api/v1/me/push-subscriptions', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ endpoint: z.string().max(1000) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [u.id, p.data.endpoint]);
    if (r.rowCount) await audit(u.id, 'push.unsubscribed', { kind: 'user', id: u.id });
    return { subscribed: false, removed: r.rowCount ?? 0 };
  });

  /** Sends a real push through the browser's push service and reports exactly what the service answered. */
  app.post('/api/v1/me/push-subscriptions/test', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    if (!pushConfigured()) return reply.code(404).send({ error: 'not_configured' });
    if (!(await rateLimit(`pushtest:${u.id}`, 10, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const has = await one('SELECT 1 FROM push_subscriptions WHERE user_id = $1', [u.id]);
    if (!has) return reply.code(409).send({ error: 'no_subscriptions' });
    const l = u.locale ?? 'pt-PT';
    const results = await sendPushToUser(u.id, { title: t(l, 'push.testTitle'), body: t(l, 'push.testBody'), url: '/me/privacy', tag: 'test' });
    const delivered = results.filter((r) => r.ok).length;
    return reply.code(delivered ? 200 : 502).send({ delivered, attempted: results.length, results });
  });
}
