import { queuePlanHooks } from "./planHooks.ts";
import { one, pool, q, tx, type Q } from '../db.ts';
import { claimOccurrence } from './occurrenceInbox.ts';
import { pushForNotification } from './push.ts';
import { STALE_DAYS } from './partner.ts';

/**
 * Plan continuity (OP-EVO-2026-12-06-02 B1). Deterministic only: states, diffs, time overlap and
 * travel buffers are computed from published facts. No inference and no identity signals.
 */
export type ContinuityState = 'ok' | 'changed' | 'cancelled' | 'stale' | 'past' | 'unavailable';
export type FieldChange = { field: string; before: unknown; after: unknown };

const DAY = 86_400_000;
const DEFAULT_LEN_MS = 2 * 3_600_000; // events without an end are treated as two hours long for overlap checks

export function continuityState(it: {
  kind: string; title?: string | null; event_status?: string | null; revision?: number | null; ack_revision?: number | null;
  event_starts_at?: Date | string | null; event_ends_at?: Date | string | null; last_verified_at?: Date | string | null; updated_at?: Date | string | null;
}, now = new Date()): ContinuityState {
  if (it.kind !== 'event') return 'ok';
  if (!it.title) return 'unavailable'; // event removed or no longer public
  if (it.event_status === 'cancelled') return 'cancelled';
  if ((it.revision ?? 1) > (it.ack_revision ?? it.revision ?? 1)) return 'changed';
  const end = it.event_ends_at ? new Date(it.event_ends_at) : it.event_starts_at ? new Date(new Date(it.event_starts_at).getTime() + DEFAULT_LEN_MS) : null;
  if (end && end < now) return 'past';
  const seen = Math.max(it.last_verified_at ? new Date(it.last_verified_at).getTime() : 0, it.updated_at ? new Date(it.updated_at).getTime() : 0);
  if (seen && now.getTime() - seen > STALE_DAYS * DAY) return 'stale';
  return 'ok';
}

/** Collapse revision rows (ascending) into one before→after per field. */
export function mergeChanges(rows: { changes: Record<string, [unknown, unknown]> }[]): FieldChange[] {
  const m = new Map<string, FieldChange>();
  for (const r of rows) for (const [field, [before, after]] of Object.entries(r.changes ?? {})) {
    const prev = m.get(field);
    m.set(field, { field, before: prev ? prev.before : before, after });
  }
  const order = ['status', 'starts_at', 'ends_at', 'venue_name', 'city', 'location', 'cost'];
  return [...m.values()].filter((c) => c.field === 'location' || JSON.stringify(c.before) !== JSON.stringify(c.after))
    .sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field));
}

type Span = { id: string; start: number; end: number };
const spanOf = (id: string, s?: Date | string | null, e?: Date | string | null): Span | null => {
  if (!s) return null;
  const start = new Date(s).getTime();
  return { id, start, end: e ? new Date(e).getTime() : start + DEFAULT_LEN_MS };
};

/** Pairs of items whose times overlap once the plan's travel buffer is added between them. */
export function conflicts(items: { id: string; starts_at?: Date | string | null; ends_at?: Date | string | null; skip?: boolean }[], bufferMin: number) {
  const spans = items.filter((i) => !i.skip).map((i) => spanOf(i.id, i.starts_at, i.ends_at)).filter((s): s is Span => !!s).sort((a, b) => a.start - b.start);
  const buf = bufferMin * 60_000;
  const out = new Map<string, string[]>();
  for (let a = 0; a < spans.length; a++) for (let b = a + 1; b < spans.length; b++) {
    if (spans[b].start >= spans[a].end + buf) break;
    out.set(spans[a].id, [...(out.get(spans[a].id) ?? []), spans[b].id]);
    out.set(spans[b].id, [...(out.get(spans[b].id) ?? []), spans[a].id]);
  }
  return out;
}

/** Unacknowledged changes per event item (revision > ack_revision). */
export async function changesFor(items: { id: string; kind: string; ref_id: string | null; ack_revision: number | null; revision: number | null }[], c: Q = pool) {
  const need = items.filter((i) => i.kind === 'event' && i.ref_id && (i.revision ?? 1) > (i.ack_revision ?? i.revision ?? 1));
  const out = new Map<string, { changes: FieldChange[]; changed_at: Date | null }>();
  for (const i of need) {
    const rows = await q<{ changes: Record<string, [unknown, unknown]>; changed_at: Date }>('SELECT changes, changed_at FROM event_revisions WHERE event_id = $1 AND revision > $2 ORDER BY revision', [i.ref_id, i.ack_revision ?? 0], c);
    out.set(i.id, { changes: mergeChanges(rows), changed_at: rows.at(-1)?.changed_at ?? null });
  }
  return out;
}

/** Deterministic replacement suggestions: public, upcoming, same city, near the original time, not already planned, no clash. */
export async function alternatives(planId: string, itemId: string, limit = 5) {
  const base = await one<any>(`SELECT i.id, i.ref_id, e.category, e.city, (e.id IS NOT NULL AND e.city IS NULL) AS online_only, e.starts_at, e.ends_at, p.starts_on, p.ends_on, p.travel_buffer_min, c.slug AS city_slug
    FROM plan_items i JOIN plans p ON p.id = i.plan_id LEFT JOIN events e ON e.id = i.ref_id LEFT JOIN cities c ON c.id = p.city_id
    WHERE i.id = $1 AND i.plan_id = $2 AND i.kind = 'event'`, [itemId, planId]);
  if (!base) return null;
  const others = await q<any>(`SELECT i.id, coalesce(i.starts_at, e.starts_at) AS starts_at, coalesce(i.ends_at, e.ends_at) AS ends_at FROM plan_items i LEFT JOIN events e ON i.kind = 'event' AND e.id = i.ref_id
    WHERE i.plan_id = $1 AND i.id <> $2 AND (e.status IS NULL OR e.status <> 'cancelled')`, [planId, itemId]);
  const anchor = base.starts_at ? new Date(base.starts_at) : base.starts_on ? new Date(base.starts_on) : new Date();
  const from = new Date(Math.max(Date.now(), anchor.getTime() - 3 * DAY));
  const to = base.ends_on ? new Date(new Date(base.ends_on).getTime() + DAY) : new Date(anchor.getTime() + 3 * DAY);
  const rows = await q<any>(`SELECT e.id, e.slug, e.title, e.category, e.starts_at, e.ends_at, e.venue_name, e.city, e.is_free, e.cost_min, e.currency, e.source_url, e.source_kind, e.accessibility
    FROM events e WHERE e.status = 'published' AND e.visibility = 'public' AND e.is_demo = false AND e.starts_at > now()
      AND e.starts_at BETWEEN $1 AND $2 AND (CASE WHEN $7::boolean THEN EXISTS (SELECT 1 FROM event_attendance_options o WHERE o.event_id = e.id AND o.mode = 'online' AND o.status = 'scheduled') ELSE ($3::text IS NULL OR lower(e.city) = lower($3)) END)
      AND NOT EXISTS (SELECT 1 FROM plan_items x WHERE x.plan_id = $4 AND x.kind = 'event' AND x.ref_id = e.id)
    ORDER BY (e.category = $5) DESC, abs(extract(epoch FROM e.starts_at - $6::timestamptz)) LIMIT 40`,
    [from, to, base.city ?? null, planId, base.category ?? null, anchor, !!base.online_only]);
  const out = [];
  for (const r of rows) {
    const clash = conflicts([...others, { id: 'cand', starts_at: r.starts_at, ends_at: r.ends_at }], base.travel_buffer_min ?? 15).has('cand');
    if (clash) continue;
    const why = [r.category === base.category && 'same_category', base.starts_at && new Date(r.starts_at).toDateString() === new Date(base.starts_at).toDateString() && 'same_day', base.city && 'same_city'].filter(Boolean);
    out.push({ ...r, why });
    if (out.length >= limit) break;
  }
  return out;
}

/** One in-app notice per plan item per unacknowledged change, only for participants who opted in. */
export async function runPlanChangeAlerts() {
  // A cancellation needs its own notice even when an earlier move still awaits acknowledgement.
  const receipt = `i.id::text || ':' || coalesce(i.ack_revision,1) ||
    CASE WHEN e.status='cancelled' THEN ':cancelled:' || e.revision ELSE '' END`;
  const selection = `
    SELECT s.user_id,i.plan_id,i.id AS item_id,${receipt} AS receipt,
      e.id AS event_id,e.revision,e.title,e.status
    FROM plan_items i JOIN events e ON e.id=i.ref_id JOIN plans p ON p.id=i.plan_id
    JOIN plan_alert_subs s ON s.plan_id=i.plan_id JOIN users u ON u.id=s.user_id
    WHERE i.kind='event' AND u.suspended_at IS NULL AND e.revision>coalesce(i.ack_revision,1)
      AND e.visibility='public' AND e.stale_hidden_at IS NULL AND e.status IN ('published','cancelled')
      AND coalesce(e.ends_at,e.starts_at+interval '2 hours')>now()-interval '1 day'
      AND (s.user_id=p.owner_id OR EXISTS (SELECT 1 FROM plan_members m WHERE m.plan_id=p.id AND m.user_id=s.user_id AND m.status='accepted'))
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id=s.user_id AND b.blocked_id=e.created_by)
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id=e.created_by AND b.blocked_id=s.user_id AND b.kind='block')
      AND NOT EXISTS (SELECT 1 FROM alert_deliveries d WHERE d.user_id=s.user_id AND d.kind='plan.event_changed'
        AND d.ref=${receipt})`;
  const rows = await q(selection + ' ORDER BY i.id,s.user_id LIMIT 500');
  let sent = 0;
  for (const candidate of rows) {
    const delivered = await tx(async c => {
      const r = await one(selection + ' AND i.id=$1 AND s.user_id=$2 FOR UPDATE OF s SKIP LOCKED FOR SHARE OF i,e,u',
        [candidate.item_id,candidate.user_id], c);
      if (!r) return false;
      const claimed = await one(`INSERT INTO alert_deliveries(user_id,kind,ref,items,channels)
        VALUES ($1,'plan.event_changed',$2,1,'{in_app}') ON CONFLICT DO NOTHING RETURNING 1`,
        [r.user_id,r.receipt], c);
      if (!claimed) return false;
      if (!await claimOccurrence(c, r.user_id, r.event_id, r.revision)) {
        await c.query(`UPDATE alert_deliveries SET items=0,channels='{}' WHERE user_id=$1 AND kind='plan.event_changed' AND ref=$2`,
          [r.user_id,r.receipt]);
        return false;
      }
      await c.query(`INSERT INTO notifications(user_id,kind,payload) VALUES ($1,'plan.event_changed',$2)`,
        [r.user_id,{ planId: r.plan_id, eventId: r.event_id, title: r.title, change: r.status === 'cancelled' ? 'cancelled' : 'changed' }]);
      await queuePlanHooks(c, r.user_id, r.plan_id);
      return true;
    });
    if (delivered) {
      sent++;
      pushForNotification(candidate.user_id, 'plan.event_changed');
    }
  }
  return sent;
}
