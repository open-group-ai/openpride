import type { PracticalField } from '@openpride/shared';
import { one, pool, q, type Q } from '../db.ts';
import { notify } from './audit.ts';

/* Private questions about one access detail of an event. What someone needs is never put in a notification, log, audit or URL. */

/** The people who can answer: the organisation's editors, or whoever created a personal event. */
const ORGANISERS = `SELECT u.id FROM events e JOIN users u ON u.suspended_at IS NULL AND (
    (e.org_id IS NULL AND u.id = e.created_by)
    OR EXISTS (SELECT 1 FROM org_members m WHERE m.org_id = e.org_id AND m.user_id = u.id AND m.role IN ('owner','admin','editor')))
  WHERE e.id = $1 AND e.source_kind = 'organizer' AND e.status = 'published' AND e.visibility <> 'private' AND e.starts_at > now()`;

/** Whether somebody else can answer, and what this member already asked. */
export async function accessQuestionsFor(eventId: string, userId: string | null) {
  const organisers = await q<{ id: string }>(ORGANISERS, [eventId]);
  const canAsk = organisers.length > 0 && !organisers.some((o) => o.id === userId);
  const asked = userId && canAsk ? (await q<{ field: PracticalField }>('SELECT field FROM event_access_questions WHERE event_id = $1 AND user_id = $2 ORDER BY field', [eventId, userId])).map((r) => r.field) : [];
  return { canAsk, asked };
}

/** Saves the question once. The organisers hear about it once until they read it, however many people ask. */
export async function askAccess(eventId: string, title: string, field: PracticalField, userId: string) {
  const added = await one('INSERT INTO event_access_questions(event_id, field, user_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1', [eventId, field, userId]);
  if (!added) return;
  const waiting = await one<{ n: number }>('SELECT count(*)::int AS n FROM event_access_questions WHERE event_id = $1 AND field = $2', [eventId, field]);
  if (waiting!.n > 1) return;
  const organisers = await q<{ id: string }>(`${ORGANISERS} AND NOT EXISTS (SELECT 1 FROM notifications n
    WHERE n.user_id = u.id AND n.kind = 'event.access_asked' AND n.read_at IS NULL AND n.payload->>'eventId' = e.id::text)`, [eventId]);
  for (const o of organisers) await notify(o.id, 'event.access_asked', { eventId, title });
}

/** The details people are waiting for. No count and no names. */
export async function askedFields(eventId: string) {
  return (await q<{ field: PracticalField }>('SELECT DISTINCT field FROM event_access_questions WHERE event_id = $1 ORDER BY field', [eventId])).map((r) => r.field);
}

/** Closes answered questions and returns who was waiting, so they hear about it after the change is saved. */
export async function closeAccessQuestions(eventId: string, fields: string[], c: Q) {
  if (!fields.length) return [];
  const r = await c.query<{ user_id: string }>('DELETE FROM event_access_questions WHERE event_id = $1 AND field = ANY($2::text[]) RETURNING user_id', [eventId, fields]);
  return [...new Set(r.rows.map((x) => x.user_id))];
}

export async function notifyAccessAnswered(eventId: string, title: string, users: string[]) {
  for (const id of users) await notify(id, 'event.access_answered', { eventId, title });
}

/** Questions about events that started, were cancelled or closed have no further use. */
export async function pruneAccessQuestions() {
  return (await pool.query(`DELETE FROM event_access_questions a USING events e WHERE e.id = a.event_id AND (e.starts_at < now() OR e.status <> 'published')`)).rowCount ?? 0;
}
