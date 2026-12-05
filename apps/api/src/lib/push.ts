import webpush from 'web-push';
import { t } from '@openpride/shared';
import { config } from '../config.ts';
import { one, pool, q } from '../db.ts';
import { pushAllowed } from './activation.ts';

/** Standards-based Web Push (RFC 8030 + VAPID). Enabled only when all three VAPID values are configured. */
export const pushConfigured = () => !!(config.vapid.publicKey && config.vapid.privateKey && config.vapid.subject);

let vapidSet = false;
function ensureVapid() {
  if (!vapidSet) { webpush.setVapidDetails(config.vapid.subject!, config.vapid.publicKey!, config.vapid.privateKey!); vapidSet = true; }
}

export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type PushResult = { endpointHost: string; ok: boolean; statusCode: number | null; removed: boolean; error?: string };

/**
 * Push copy is deliberately generic: no names, event titles, group names or message text, because notifications
 * can appear on a lock screen. The member opens the app (behind their session) to see the details.
 */
export function payloadForNotification(kind: string, locale: string | null): PushPayload {
  const l = locale ?? 'pt-PT';
  return { title: t(l, 'push.title'), body: t(l, 'push.body'), url: '/me/notifications', tag: kind.split('.')[0] };
}

const hostOf = (endpoint: string) => { try { return new URL(endpoint).host; } catch { return 'invalid'; } };

/** Send to every subscription of a member. Deletes subscriptions the push service reports as gone (404/410). */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<PushResult[]> {
  if (!pushConfigured()) return [];
  ensureVapid();
  const subs = await q<{ id: string; endpoint: string; keys: { p256dh: string; auth: string } }>('SELECT id, endpoint, keys FROM push_subscriptions WHERE user_id = $1', [userId]);
  const body = JSON.stringify(payload);
  return Promise.all(subs.map(async (s): Promise<PushResult> => {
    try {
      const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 3600, timeout: 10_000 });
      await pool.query('UPDATE push_subscriptions SET last_success_at = now(), failures = 0 WHERE id = $1', [s.id]);
      return { endpointHost: hostOf(s.endpoint), ok: true, statusCode: r.statusCode, removed: false };
    } catch (e: any) {
      const code: number | null = typeof e?.statusCode === 'number' ? e.statusCode : null;
      const gone = code === 404 || code === 410;
      if (gone) await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [s.id]);
      else await pool.query('UPDATE push_subscriptions SET failures = failures + 1 WHERE id = $1', [s.id]);
      return { endpointHost: hostOf(s.endpoint), ok: false, statusCode: code, removed: gone, error: code ? `push_service_${code}` : 'network_error' };
    }
  }));
}

/** Fire-and-forget push for a freshly created in-app notification. Never throws, never blocks the caller. */
export function pushForNotification(userId: string, kind: string): void {
  if (!pushConfigured()) return;
  (async () => {
    const u = await one<{ locale: string | null }>('SELECT u.locale FROM users u WHERE u.id = $1 AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = u.id)', [userId]);
    // Member alert settings and quiet hours apply to push only; the in-app notification is always kept.
    if (u && (await pushAllowed(userId, kind))) await sendPushToUser(userId, payloadForNotification(kind, u.locale));
  })().catch(() => {});
}
