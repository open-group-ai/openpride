import { pool, type Q } from '../db.ts';
import { pushForNotification } from './push.ts';

const REDACT = /(password|token|secret|body|message|email|phone|address)/i;

/** Append-only audit trail. Never stores message bodies, credentials or contact details. */
export async function audit(
  actorId: string | null, action: string, target?: { kind: string; id: string } | null,
  meta: Record<string, unknown> = {}, actorKind: 'user' | 'agent' | 'system' | 'admin' = 'user', client: Q = pool,
) {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) safe[k] = REDACT.test(k) ? '[redacted]' : v;
  await client.query(
    'INSERT INTO audit_events(actor_id, actor_kind, action, target_kind, target_id, meta) VALUES ($1,$2,$3,$4,$5,$6)',
    [actorId, actorKind, action, target?.kind ?? null, target?.id ?? null, safe],
  );
}

export async function notify(userId: string, kind: string, payload: Record<string, unknown>, client: Q = pool) {
  await client.query('INSERT INTO notifications(user_id, kind, payload) VALUES ($1,$2,$3)', [userId, kind, payload]);
  // Also deliver to the member's Web Push subscriptions (if any), fire-and-forget; generic copy only.
  pushForNotification(userId, kind);
}
