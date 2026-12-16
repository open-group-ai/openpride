import { createHash, createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { request } from 'node:https';
import type { PoolClient } from 'pg';
import { guardedLookup } from './safeFetch.ts';

export function planReceiver() {
  const secret = process.env.PLAN_HOOK_SECRET ?? '';
  if (Buffer.byteLength(secret) < 32) return;
  try {
    const url = new URL(process.env.PLAN_HOOK_URL ?? '');
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.port ||
        !url.hostname.includes('.') || isIP(url.hostname) || url.hostname.includes(':')) return;
    return { url, secret, target: createHash('sha256').update(url.href).digest('hex') };
  } catch { return; }
}

export async function queuePlanHooks(c: PoolClient, user: string, plan: string) {
  const receiver = planReceiver();
  if (!receiver) return;
  await c.query(`INSERT INTO outbox(topic,payload)
    SELECT 'plan.changed',jsonb_build_object('subscription',plan_hook,'delivery',gen_random_uuid(),'plan',$2::uuid)
    FROM agent_tokens WHERE user_id=$1 AND plan_hook IS NOT NULL AND hook_target=$3
    AND revoked_at IS NULL AND expires_at>now() AND 'member:read'=ANY(scopes)`, [user,plan,receiver.target]);
}

function post(url: URL, body: string, signature: string) {
  return new Promise<void>((resolve,reject) => {
    const req = request(url, { method: 'POST', agent: false, lookup: guardedLookup as any,
      signal: AbortSignal.timeout(4000), headers: { 'Content-Type': 'application/json', 'X-OpenPride-Signature': signature } }, res => {
      res.destroy();
      if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) resolve();
      else reject();
    });
    req.on('error', reject);
    req.end(body);
  });
}

export async function deliverPlanHook(c: PoolClient, payload: {subscription:string; delivery:string; plan:string}, send = post) {
  const receiver = planReceiver();
  if (!receiver) return;
  const active = await c.query(`SELECT 1 FROM agent_tokens t JOIN users u ON u.id=t.user_id
    JOIN plan_alert_subs s ON s.user_id=t.user_id JOIN plans p ON p.id=s.plan_id
    WHERE t.plan_hook=$1 AND t.hook_target=$2 AND t.revoked_at IS NULL AND t.expires_at>clock_timestamp()
    AND 'member:read'=ANY(t.scopes) AND u.suspended_at IS NULL AND p.id=$3
    AND (p.owner_id=u.id OR EXISTS (SELECT 1 FROM plan_members WHERE plan_id=p.id AND user_id=u.id AND status='accepted'))`,
    [payload.subscription,receiver.target,payload.plan]);
  if (!active.rowCount) return;
  const body = JSON.stringify({ type:'plan.changed', subscription:payload.subscription, delivery:payload.delivery, timestamp:Date.now() });
  const signature = createHmac('sha256', receiver.secret).update(body).digest('hex');
  try { await send(receiver.url, body, signature); }
  catch { throw new Error('plan_webhook_failed'); }
}
