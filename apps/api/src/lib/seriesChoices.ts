import { createHash } from 'node:crypto';
import { rankByNeeds, seriesSearchSchema, workflowInputSchemas } from '@openpride/shared';
import type { z } from 'zod';
import { isProd } from '../config.ts';
import { one, q, type Q } from '../db.ts';
import { conflicts } from './planContinuity.ts';
import { practicalFor } from './practical.ts';

type Search = z.infer<typeof seriesSearchSchema>;
type Selection = z.infer<typeof workflowInputSchemas.series_date>;

// Search criteria are ephemeral. Only a concrete selection and its evidence fingerprint
// enter the durable workflow. No plan titles, notes or imported descriptions are read.
export async function seriesChoices(c: Q, user: string, i: Search | Selection, lock = false) {
  const plan = await one(`SELECT revision, travel_buffer_min FROM plans WHERE id=$1 AND owner_id=$2 ${lock ? 'FOR UPDATE' : ''}`, [i.planId, user], c);
  if (!plan) return null;
  if (lock) {
    await c.query('SELECT id FROM plan_items WHERE plan_id=$1 ORDER BY id FOR UPDATE', [i.planId]);
    await c.query(`SELECT id FROM events WHERE id=ANY($1::uuid[]) OR id IN
      (SELECT ref_id FROM plan_items WHERE plan_id=$2 AND kind='event') ORDER BY id FOR SHARE`,
      [[i.sourceId, 'eventId' in i ? i.eventId : i.sourceId], i.planId]);
  }
  const source = await one(`SELECT series_id, timezone, revision FROM events WHERE id=$1 AND series_id IS NOT NULL
    AND visibility='public' AND status IN ('published','cancelled') AND stale_hidden_at IS NULL AND NOT ($2 AND is_demo)`, [i.sourceId, isProd], c);
  if (!source || source.timezone !== i.timezone) return null;
  const items = await q(`SELECT i.id, i.ref_id, coalesce(i.starts_at,e.starts_at) starts_at, coalesce(i.ends_at,e.ends_at) ends_at,
    e.status='cancelled' AS skip FROM plan_items i LEFT JOIN events e ON i.kind='event' AND e.id=i.ref_id WHERE i.plan_id=$1`, [i.planId], c);
  const search = 'from' in i;
  const rows = await q(`SELECT e.id,e.slug,e.revision,e.starts_at,e.ends_at,e.source_kind,e.last_verified_at,e.accessibility,
      e.source_url,e.ticket_url,e.price_status,e.currency,e.cost_min,e.cost_max
    FROM events e WHERE e.series_id=$1 AND e.id<>$2 AND e.timezone=$3 AND e.status='published' AND e.visibility='public'
      AND e.stale_hidden_at IS NULL AND NOT ($4 AND e.is_demo) AND e.starts_at>clock_timestamp() AND NOT coalesce(e.all_day,false)
      AND (e.capacity IS NULL OR e.capacity>(SELECT count(*) FROM rsvps r WHERE r.event_id=e.id AND r.status='going'))
      AND ${search ? `(e.starts_at AT TIME ZONE $3)::date BETWEEN $5 AND $6
        AND ($7::time IS NULL OR (e.starts_at AT TIME ZONE $3)::time > $7)` : 'e.id=$5'}
    ORDER BY e.starts_at,e.id LIMIT 501`, [source.series_id,i.sourceId,i.timezone,isProd,...(search ? [i.from,i.to,i.after ?? null] : [i.eventId])], c);
  if (rows.length > 500) return { narrow: true, choices: [] };
  const options = await q(`SELECT event_id,mode,revision,price_status,cost_min,currency,
      status='scheduled' AND (cutoff_at IS NULL OR cutoff_at>clock_timestamp()) AS available
      FROM event_attendance_options WHERE event_id=ANY($1::uuid[]) ORDER BY event_id, mode ${lock ? 'FOR SHARE' : ''}`, [rows.map(e => e.id)], c);
  const practical = await practicalFor(rows, new Date(), c);
  const buffer = plan.travel_buffer_min ?? 15;
  const eligible = rows.flatMap(e => {
    if (items.some(x => x.ref_id === e.id) || conflicts([...items,e],buffer).has(e.id)) return [];
    const ways = options.filter(o => o.event_id === e.id);
    const prices = (ways.length ? ways.filter(o => o.available) : [e]).map(o => ({
      mode: o.mode ?? null, status: o.price_status, currency: o.currency,
      min: o.cost_min == null ? null : Number(o.cost_min), max: o.cost_max == null ? null : Number(o.cost_max),
    }));
    if (!prices.length) return [];
    const facts = practical.get(e.id);
    if (!facts) return [];
    const snapshot = createHash('sha256').update(JSON.stringify([user,i.planId,plan.revision,source,e,ways,facts,buffer])).digest('hex');
    if (search && i.maxEUR !== undefined && !prices.some(p => p.status === 'free' ||
      (p.status === 'paid' && p.currency === 'EUR' && p.min != null && p.min >= 0 && p.min <= i.maxEUR!))) return [];
    if (!search && i.snapshot !== snapshot) return [];
    const selection = { planId:i.planId, sourceId:i.sourceId, timezone:i.timezone, eventId:e.id, snapshot };
    return [{ starts_at:e.starts_at, practical:facts, choice: { selection, startsAt:e.starts_at.toISOString(), endsAt:e.ends_at?.toISOString() ?? null,
      slug:e.slug, revision:e.revision, planRevision:plan.revision, prices, source:e.source_kind, verifiedAt:e.last_verified_at?.toISOString() ?? null,
      buffer, reason:'fits_plan' as const } }];
  });
  return { narrow:false, choices:rankByNeeds(eligible, search ? i.needs : []).filter(r => !r.uncertain).slice(0,3).map(r => r.event.choice) };
}
