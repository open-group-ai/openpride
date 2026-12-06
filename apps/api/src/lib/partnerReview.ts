import { one, q, tx } from '../db.ts';
import { audit } from './audit.ts';
import { STALE_DAYS } from './partner.ts';

/**
 * Organizer review queue (OP-EVO-2026-12-06-02 B2). Organizers confirm listings in bulk, apply or dispute member
 * corrections, and can undo any batch. Every batch keeps exact before/after values; undo refuses if the listing
 * changed since. Event changes flow into plans through the event revision trigger (migration 0013).
 */
export const CONFIRM_DAYS = STALE_DAYS; // same threshold as the partner overview's "not updated" count
export const MAX_BATCH = 50;

// Column whitelist and SQL types for reversible fields.
const FIELDS: Record<string, string> = { starts_at: 'timestamptz', ends_at: 'timestamptz', venue_name: 'text', last_verified_at: 'timestamptz' };
const snap = (cols: string[], alias = 'e') => `jsonb_build_object(${cols.map((c) => `'${c}', ${alias}.${c}`).join(', ')})`;

export async function reviewQueue(orgId: string) {
  const toConfirm = await q<any>(`SELECT e.id, e.slug, e.title, e.starts_at, e.timezone, e.venue_name, e.city, e.last_verified_at, e.updated_at,
      floor(extract(epoch FROM now() - greatest(e.updated_at, coalesce(e.last_verified_at, e.updated_at))) / 86400)::int AS days_since_check
    FROM events e WHERE e.org_id = $1 AND e.status = 'published' AND e.starts_at > now()
      AND greatest(e.updated_at, coalesce(e.last_verified_at, e.updated_at)) < now() - make_interval(days => ${CONFIRM_DAYS})
    ORDER BY e.starts_at LIMIT ${MAX_BATCH}`, [orgId]);
  const corrections = await q<any>(`SELECT c.id, c.kind, c.body, c.created_at, c.organizer_note, c.organizer_noted_at, e.id AS event_id, e.slug AS event_slug, e.title AS event_title,
      e.starts_at, e.ends_at, e.venue_name, e.timezone
    FROM corrections c JOIN events e ON c.entity_kind = 'event' AND e.id = c.entity_id
    WHERE c.status = 'open' AND e.org_id = $1 ORDER BY c.created_at LIMIT 50`, [orgId]);
  const batches = await q<any>(`SELECT b.id, b.kind, b.created_at, b.undone_at, b.correction_id, (b.actor_id IS NOT NULL) AS has_actor,
      (SELECT count(*)::int FROM listing_review_changes ch WHERE ch.batch_id = b.id) AS changes,
      (SELECT string_agg(e.title, ' · ' ORDER BY e.starts_at) FROM listing_review_changes ch JOIN events e ON e.id = ch.event_id WHERE ch.batch_id = b.id) AS titles
    FROM listing_review_batches b WHERE b.org_id = $1 ORDER BY b.created_at DESC LIMIT 20`, [orgId]);
  // B2: another listed source disagrees with one of the org's upcoming events (start, venue, price, cancelled).
  const sourceMismatches = await q<any>(`SELECT e.id AS event_id, e.slug AS event_slug, e.title AS event_title, e.starts_at, e.timezone, s.name AS source_name,
      l.source_url, l.mismatch, l.mismatch_checked_at
    FROM event_source_links l JOIN events e ON e.id = l.event_id JOIN graph_sources s ON s.id = l.graph_source_id
    WHERE e.org_id = $1 AND s.enabled AND e.status <> 'draft' AND e.starts_at > now() AND l.mismatch <> '[]'::jsonb
    ORDER BY e.starts_at LIMIT 50`, [orgId]);
  return { toConfirm, corrections, batches, sourceMismatches, confirmDays: CONFIRM_DAYS };
}

type Err = { error: string; status: number };

/** Mark listings as still accurate (one reversible batch). All ids must be published events of this org. */
export async function confirmListings(orgId: string, actorId: string, eventIds: string[]): Promise<Err | { batchId: string; confirmed: number }> {
  const ids = [...new Set(eventIds)];
  const r = await tx(async (c) => {
    const rows = (await c.query(`SELECT id FROM events WHERE id = ANY($1::uuid[]) AND org_id = $2 AND status = 'published' FOR UPDATE`, [ids, orgId])).rows;
    if (rows.length !== ids.length) return { error: 'not_in_org', status: 404 } as Err;
    const b = (await c.query(`INSERT INTO listing_review_batches(org_id, actor_id, kind) VALUES ($1,$2,'confirm') RETURNING id`, [orgId, actorId])).rows[0].id as string;
    await c.query(`INSERT INTO listing_review_changes(batch_id, event_id, before, after)
      SELECT $1, e.id, ${snap(['last_verified_at'])}, jsonb_build_object('last_verified_at', now()) FROM events e WHERE e.id = ANY($2::uuid[])`, [b, ids]);
    await c.query(`UPDATE events SET last_verified_at = now() WHERE id = ANY($1::uuid[])`, [ids]);
    return { batchId: b, confirmed: ids.length };
  });
  if (!('error' in r)) await audit(actorId, 'listing.confirmed', { kind: 'organization', id: orgId }, { batch: r.batchId, count: r.confirmed });
  return r;
}

export type CorrectionPatch = { startsAt?: string; endsAt?: string | null; venueName?: string | null };

/** Accept a member correction on one of the org's events, optionally applying a field patch (reversible). */
export async function applyCorrection(orgId: string, actorId: string, correctionId: string, patch: CorrectionPatch, resolution: string, attendeeNotify?: (eventId: string, title: string, startsAt: string) => Promise<unknown>): Promise<Err | { batchId: string; changed: string[] }> {
  const sets: Record<string, unknown> = {};
  if (patch.startsAt !== undefined) sets.starts_at = patch.startsAt;
  if (patch.endsAt !== undefined) sets.ends_at = patch.endsAt;
  if (patch.venueName !== undefined) sets.venue_name = patch.venueName;
  let moved: { id: string; title: string; starts_at: string } | null = null;
  const r = await tx(async (c) => {
    const row = (await c.query(`SELECT c.id, e.id AS event_id, e.title, e.status, e.starts_at, e.ends_at FROM corrections c JOIN events e ON c.entity_kind = 'event' AND e.id = c.entity_id
      WHERE c.id = $1 AND c.status = 'open' AND e.org_id = $2 FOR UPDATE OF c, e`, [correctionId, orgId])).rows[0];
    if (!row) return { error: 'not_found', status: 404 } as Err;
    const start = new Date((sets.starts_at as string) ?? row.starts_at);
    const end = 'ends_at' in sets ? (sets.ends_at ? new Date(sets.ends_at as string) : null) : row.ends_at;
    if (end && end <= start) return { error: 'ends_before_start', status: 400 } as Err;
    const cols = Object.keys(sets);
    const b = (await c.query(`INSERT INTO listing_review_batches(org_id, actor_id, kind, correction_id) VALUES ($1,$2,'correction',$3) RETURNING id`, [orgId, actorId, correctionId])).rows[0].id as string;
    const all = [...cols, 'last_verified_at'];
    const before = (await c.query(`SELECT ${snap(all)} AS s FROM events e WHERE e.id = $1`, [row.event_id])).rows[0].s;
    const assign = cols.map((k, i) => `${k} = $${i + 2}::${FIELDS[k]}`);
    await c.query(`UPDATE events SET ${[...assign, 'last_verified_at = now()', 'updated_at = now()'].join(', ')} WHERE id = $1`, [row.event_id, ...cols.map((k) => sets[k])]);
    const after = (await c.query(`SELECT ${snap(all)} AS s FROM events e WHERE e.id = $1`, [row.event_id])).rows[0].s;
    await c.query(`INSERT INTO listing_review_changes(batch_id, event_id, before, after) VALUES ($1,$2,$3,$4)`, [b, row.event_id, before, after]);
    await c.query(`UPDATE corrections SET status = 'accepted', resolution = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1`, [correctionId, resolution, actorId]);
    if (row.status === 'published' && 'starts_at' in sets && new Date(row.starts_at).getTime() !== start.getTime()) {
      await c.query('UPDATE events SET rescheduled_from = $2 WHERE id = $1', [row.event_id, row.starts_at]);
      moved = { id: row.event_id, title: row.title, starts_at: start.toISOString() };
    }
    return { batchId: b, changed: cols };
  });
  if ('error' in r) return r;
  await audit(actorId, 'correction.applied_by_organizer', { kind: 'correction', id: correctionId }, { batch: r.batchId, fields: r.changed, org: orgId });
  const m = moved as { id: string; title: string; starts_at: string } | null;
  if (m && attendeeNotify) await attendeeNotify(m.id, m.title, m.starts_at);
  return r;
}

/** Organizer disagrees: the correction stays open for moderators, with the organizer's note. */
export async function disputeCorrection(orgId: string, actorId: string, correctionId: string, note: string) {
  const r = await one(`UPDATE corrections c SET organizer_note = $3, organizer_noted_at = now() FROM events e
    WHERE c.id = $1 AND c.status = 'open' AND c.entity_kind = 'event' AND e.id = c.entity_id AND e.org_id = $2 RETURNING c.id`, [correctionId, orgId, note]);
  if (!r) return false;
  await audit(actorId, 'correction.disputed_by_organizer', { kind: 'correction', id: correctionId }, { org: orgId });
  return true;
}

/** Undo a batch exactly. Refuses if any listing changed after the batch (changed_since); reopens an applied correction. */
export async function undoBatch(orgId: string, actorId: string, batchId: string): Promise<Err | { undone: number }> {
  const r = await tx(async (c) => {
    const b = (await c.query(`SELECT id, kind, correction_id, undone_at FROM listing_review_batches WHERE id = $1 AND org_id = $2 FOR UPDATE`, [batchId, orgId])).rows[0];
    if (!b) return { error: 'not_found', status: 404 } as Err;
    if (b.undone_at) return { error: 'already_undone', status: 409 } as Err;
    const changes = (await c.query(`SELECT event_id, before, after FROM listing_review_changes WHERE batch_id = $1`, [batchId])).rows;
    for (const ch of changes) {
      const cols = Object.keys(ch.after).filter((k) => k in FIELDS);
      const cur = (await c.query(`SELECT ${snap(cols)} AS s FROM events e WHERE e.id = $1 FOR UPDATE`, [ch.event_id])).rows[0]?.s;
      if (!cur) return { error: 'changed_since', status: 409 } as Err;
      // Compare as instants/strings: jsonb from the same column type is byte-identical when unchanged.
      for (const k of cols) if (JSON.stringify(cur[k]) !== JSON.stringify(ch.after[k]) && !(FIELDS[k] === 'timestamptz' && cur[k] && ch.after[k] && new Date(cur[k]).getTime() === new Date(ch.after[k]).getTime()))
        return { error: 'changed_since', status: 409 } as Err;
    }
    for (const ch of changes) {
      const cols = Object.keys(ch.before).filter((k) => k in FIELDS);
      await c.query(`UPDATE events SET ${cols.map((k, i) => `${k} = $${i + 2}::${FIELDS[k]}`).join(', ')} WHERE id = $1`, [ch.event_id, ...cols.map((k) => ch.before[k])]);
    }
    if (b.correction_id) await c.query(`UPDATE corrections SET status = 'open', resolution = NULL, reviewed_by = NULL, reviewed_at = NULL WHERE id = $1`, [b.correction_id]);
    await c.query(`UPDATE listing_review_batches SET undone_at = now(), undone_by = $2 WHERE id = $1`, [batchId, actorId]);
    return { undone: changes.length };
  });
  if (!('error' in r)) await audit(actorId, 'listing.batch_undone', { kind: 'organization', id: orgId }, { batch: batchId, count: r.undone });
  return r;
}

