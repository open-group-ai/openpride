import { calendarEventAllowed } from '../lib/calendarVisibility.ts';
import { allowedSeriesEvent } from '../lib/occurrenceInbox.ts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { OWNED_TARGET, isBlockedBy, targetExists } from '../lib/moderation.ts';
import { reportInputSchema } from '@openpride/shared';
import { one, pool, q, tx, type Q } from '../db.ts';
import { requireUser } from '../auth.ts';
import { audit, notify } from '../lib/audit.ts';
import { isUuid, rateLimit, sha256, token } from '../lib/security.ts';
import { PUBLIC_EVENT_COLS } from '../lib/discovery.ts';
import { forYou } from '../lib/activation.ts';
import { icsForEvents } from '../lib/ics.ts';
import { triageReport } from '../ai/agents.ts';
import { trackServer } from '../lib/analytics.ts';
import { decodeCursor, encodeCursor, seriesByPublicId } from '../lib/series.ts';
import { applePass, googleSave, walletIssuers } from '../lib/wallet.ts';
import { config, isProd } from '../config.ts';
import { changesSince, optionsFor, seenOf, withdrawnFor, ATTEND_MODES } from '../lib/attendance.ts';

/** RSVP state machine with capacity + waitlist. Deterministic, transactional, idempotent. */
export async function rsvp(userId: string, eventId: string, want: 'going' | 'cancelled', client?: Q) {
  if (!client) return tx(c => applyRsvp(userId, eventId, want, c));
  return applyRsvp(userId, eventId, want, client);
}

async function applyRsvp(userId: string, eventId: string, want: 'going' | 'cancelled', c: Q) {
  const e = (await c.query(`SELECT id, capacity, status, visibility, source_kind, created_by, title, is_demo, stale_hidden_at, coalesce(ends_at,starts_at) < now() AS ended FROM events WHERE id = $1 FOR UPDATE`, [eventId])).rows[0];
  if (!e || e.status !== 'published' || (want === 'going' && (e.visibility !== 'public' || e.stale_hidden_at || e.ended || (isProd && e.is_demo)))) return { error: 'not_open' as const };
  if (e.source_kind !== 'organizer') return { error: 'external_provider' as const }; // RSVP lives with OpenParty/external source
  const cur = (await c.query('SELECT status FROM rsvps WHERE event_id = $1 AND user_id = $2', [eventId, userId])).rows[0]?.status ?? null;
  if (want === 'cancelled') {
    if (!cur || cur === 'cancelled') return { status: 'cancelled' as const };
    await c.query(`UPDATE rsvps SET status = 'cancelled', updated_at = now() WHERE event_id = $1 AND user_id = $2`, [eventId, userId]);
    if (cur === 'going' && e.capacity) { // promote first waitlisted person
      const next = (await c.query(`SELECT user_id FROM rsvps WHERE event_id = $1 AND status = 'waitlist' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`, [eventId])).rows[0];
      if (next) {
        await c.query(`UPDATE rsvps SET status = 'going', updated_at = now() WHERE event_id = $1 AND user_id = $2`, [eventId, next.user_id]);
        await notify(next.user_id, 'rsvp.promoted', { eventId, title: e.title }, c);
      }
    }
    return { status: 'cancelled' as const };
  }
  if (cur === 'going' || cur === 'waitlist') return { status: cur }; // idempotent repeat
  const going = (await c.query(`SELECT count(*)::int AS n FROM rsvps WHERE event_id = $1 AND status = 'going'`, [eventId])).rows[0].n;
  const status = e.capacity && going >= e.capacity ? 'waitlist' : 'going';
  await c.query(`INSERT INTO rsvps(event_id, user_id, status) VALUES ($1,$2,$3) ON CONFLICT (event_id, user_id) DO UPDATE SET status = $3, updated_at = now(), created_at = now()`, [eventId, userId, status]);
  return { status };
}

export async function saveItem(userId: string, kind: string, refId: string, c: Q = pool) {
  await c.query('INSERT INTO saved_items(user_id, kind, ref_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [userId, kind, refId]);
  return !!(await one('SELECT 1 FROM saved_items WHERE user_id = $1 AND kind = $2 AND ref_id = $3', [userId, kind, refId], c));
}

// A prior save grants no continuing access after withdrawal or a block.
const calendarVisible = `e.starts_at > now() - interval '30 days' AND ${calendarEventAllowed('$1')}`;

/** Events in a member's personal calendar (going + saved, last 30 days onward). Shared by .ics download and the subscription feed. */
export async function memberCalendarEvents(userId: string) {
  return q(`SELECT ${PUBLIC_EVENT_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id
    WHERE e.id IN (SELECT event_id FROM rsvps WHERE user_id = $1 AND status = 'going' UNION SELECT ref_id::uuid FROM saved_items WHERE user_id = $1 AND kind = 'event')
    AND ${calendarVisible} ORDER BY e.starts_at`, [userId]);
}

/** "Activity in your groups": posts only from groups where the member is ACTIVE (not pending/invited/banned/left), never from
 * moderation-hidden groups or demo groups in production, and never from authors in either direction of a block. */
export async function memberGroupActivity(userId: string, limit = 6) {
  return q(`SELECT p.id, p.body, p.kind, p.created_at, g.name AS group_name, g.slug AS group_slug, a.display_name AS author FROM posts p
     JOIN group_members m ON m.group_id = p.group_id AND m.user_id = $1 AND m.status = 'active' JOIN groups g ON g.id = p.group_id JOIN users a ON a.id = p.author_id
     WHERE p.deleted_at IS NULL AND p.hidden_at IS NULL AND g.hidden_at IS NULL ${isProd ? 'AND g.is_demo = false' : ''}
       AND p.author_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = $1) AND p.author_id NOT IN (SELECT user_id FROM blocks WHERE blocked_id = $1)
     ORDER BY p.created_at DESC LIMIT $2`, [userId, limit]);
}

/** Public groups to suggest to a member with no groups (labelled as suggestions in the UI). Excludes any group the member has a
 * membership row in (pending, invited, banned) so a ban or a pending request is never re-advertised. */
export async function suggestedPublicGroups(userId: string, city: string | null, limit = 4) {
  return q(`SELECT g.id, g.slug, g.name, g.city, g.topic, (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'active') AS members
     FROM groups g WHERE g.visibility = 'public' AND g.hidden_at IS NULL ${isProd ? 'AND g.is_demo = false' : ''}
       AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = $1)
     ORDER BY (lower(coalesce(g.city, '')) = lower(coalesce($2, ''))) DESC, members DESC, g.name LIMIT $3`, [userId, city, limit]);
}

const walletEligible = `e.status='published' AND NOT e.is_demo AND NOT COALESCE(o.is_demo,false)
  AND NOT e.all_day AND e.starts_at>now() AND ${calendarEventAllowed('$2')}`;

export function memberRoutes(app: FastifyInstance) {
  for (const provider of ['google', 'apple'] as const) {
    app.route({
      method: provider === 'google' ? 'POST' : 'GET',
      url: '/api/v1/me/saved/event/:id/wallet/' + provider,
      async handler(req, reply) {
        reply.header('Cache-Control', 'private, no-store').header('Referrer-Policy', 'no-referrer');
        const u = requireUser(req, reply); if (!u) return;
        const { id } = req.params as { id: string };
        const issuers = walletIssuers(process.env);
        if (!isUuid(id) || !issuers[provider]) return reply.code(404).send({ error: 'not_found' });
        if (!await rateLimit('wallet:' + u.id, 30, 3600)) return reply.code(429).send({ error: 'rate_limited' });
        const event = await one(`SELECT e.slug,e.title,e.starts_at,e.ends_at,e.timezone FROM events e
          JOIN saved_items s ON s.ref_id=e.id::text AND s.kind='event' AND s.user_id=$2
          LEFT JOIN organizations o ON o.id=e.org_id WHERE e.id=$1 AND ${walletEligible}`, [id, u.id]);
        if (!event) return reply.code(404).send({ error: 'not_found' });
        try {
          if (provider === 'google') return { url: googleSave(issuers.google!, event, config.publicUrl) };
          const pass = applePass(issuers.apple!, event, config.publicUrl);
          return reply.type('application/vnd.apple.pkpass').header('Content-Disposition', 'attachment; filename="OpenPride.pkpass"').send(pass);
        } catch {
          return reply.code(503).send({ error: 'wallet_unavailable' });
        }
      },
    });
  }
  app.get('/api/v1/me/home', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const me = await one<{ city: string | null; interests: string[] }>('SELECT city, interests FROM users WHERE id = $1', [u.id]);
    const [going, saved, plans, followedOrgEvents, groupsActivity, notifications, recommended] = await Promise.all([
      q(`SELECT ${PUBLIC_EVENT_COLS}, r.status AS rsvp FROM rsvps r JOIN events e ON e.id = r.event_id LEFT JOIN organizations o ON o.id = e.org_id
         WHERE r.user_id = $1 AND r.status IN ('going','waitlist') AND e.starts_at > now() - interval '6 hours' ORDER BY e.starts_at LIMIT 10`, [u.id]),
      q(`SELECT ${PUBLIC_EVENT_COLS} FROM saved_items s JOIN events e ON e.id::text = s.ref_id LEFT JOIN organizations o ON o.id = e.org_id
         WHERE s.user_id = $1 AND s.kind = 'event' AND e.starts_at > now() - interval '6 hours' AND (e.visibility = 'public' OR e.created_by = $1) ORDER BY e.starts_at LIMIT 10`, [u.id]),
      q(`SELECT id, title, starts_on, array_length(event_ids, 1) AS items FROM plans WHERE owner_id = $1 OR id IN (SELECT plan_id FROM plan_members WHERE user_id = $1 AND status <> 'declined') ORDER BY coalesce(starts_on, created_at::date) DESC LIMIT 5`, [u.id]),
      q(`SELECT ${PUBLIC_EVENT_COLS} FROM follows f JOIN events e ON e.org_id = f.target_id LEFT JOIN organizations o ON o.id = e.org_id
         WHERE f.user_id = $1 AND f.target_kind = 'organization' AND e.status = 'published' AND e.visibility = 'public' AND e.starts_at > now() ORDER BY e.starts_at LIMIT 8`, [u.id]),
      memberGroupActivity(u.id),
      q(`SELECT id, kind,
      CASE WHEN kind = 'saved_search.match' THEN payload - 'eventId' - 'title' ELSE payload END AS payload,
      read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`, [u.id]),
      forYou(u.id, 14, 8),
    ]);
    // Members with no active groups get clearly labelled public suggestions instead of an activity list (never other groups' posts).
    const hasGroups = !!(await one('SELECT 1 FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.user_id = $1 AND m.status = \'active\' AND g.hidden_at IS NULL LIMIT 1', [u.id]));
    const suggestedGroups = hasGroups ? [] : await suggestedPublicGroups(u.id, me?.city ?? null);
    return { city: me?.city ?? null, going, saved, plans, followedOrgEvents, groupsActivity, hasGroups, suggestedGroups, notifications, forYou: recommended };
  });

  app.get('/api/v1/me/saved', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const items = await q('SELECT kind, ref_id, created_at FROM saved_items WHERE user_id = $1 ORDER BY created_at DESC', [u.id]);
    const ids = (k: string) => items.filter((i) => i.kind === k).map((i) => i.ref_id).filter(isUuid);
    const [events, organizations, news, resources] = await Promise.all([
      q(`SELECT ${PUBLIC_EVENT_COLS}, (${walletEligible}) AS wallet_eligible FROM events e LEFT JOIN organizations o ON o.id = e.org_id WHERE e.id = ANY($1::uuid[]) AND (e.visibility <> 'private' OR e.created_by = $2) ORDER BY e.starts_at`, [ids('event'), u.id]),
      q('SELECT id, slug, name, kind, city, verification FROM organizations WHERE id = ANY($1::uuid[])', [ids('organization')]),
      q(`SELECT n.id, n.title, n.url, n.published_at, s.name AS source_name FROM news_items n JOIN news_sources s ON s.id = n.source_id WHERE n.id = ANY($1::uuid[]) AND n.status IN ('published','retracted')`, [ids('news')]),
      q('SELECT id, slug, name, provider, category, url FROM resources WHERE id = ANY($1::uuid[])', [ids('resource')]),
    ]);
    const issuers = walletIssuers(process.env);
    return { events, organizations, news, resources, wallets: { apple: !!issuers.apple, google: !!issuers.google } };
  });
  app.put('/api/v1/me/saved/:kind/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { kind, id } = req.params as any;
    if (!['event', 'news', 'organization', 'resource', 'group'].includes(kind) || !isUuid(id)) return reply.code(400).send({ error: 'invalid' });
    return { saved: await saveItem(u.id, kind, id) };
  });
  app.delete('/api/v1/me/saved/:kind/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { kind, id } = req.params as any;
    await pool.query('DELETE FROM saved_items WHERE user_id = $1 AND kind = $2 AND ref_id = $3', [u.id, kind, id]);
    return { saved: false };
  });

  app.put('/api/v1/me/follows/organization/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(400).send({ error: 'invalid' });
    await pool.query(`INSERT INTO follows(user_id, target_kind, target_id) VALUES ($1,'organization',$2) ON CONFLICT DO NOTHING`, [u.id, id]);
    return { following: true };
  });
  app.delete('/api/v1/me/follows/organization/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    await pool.query(`DELETE FROM follows WHERE user_id = $1 AND target_kind = 'organization' AND target_id = $2`, [u.id, (req.params as any).id]);
    return { following: false };
  });

  /*
   * Private series follows (§3). A follow grants no attendance, access, ticket, calendar entry, organizer contact or
   * group membership; it is visible only to its member and is never counted publicly. PUT/DELETE are idempotent.
   */
  app.put('/api/v1/me/series-follows/:publicId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const s = await seriesByPublicId((req.params as any).publicId);
    if (!s) return reply.code(404).send({ error: 'unavailable' });
    const p = z.object({ alerts: z.enum(['in_app', 'none']).optional() }).safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`series-follow:${u.id}`, 60, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const r = await one<{ alerts: string; muted_at: string | null; created_at: string }>(`INSERT INTO series_follows(user_id, series_id, alerts) VALUES ($1,$2,coalesce($3,'in_app'))
      ON CONFLICT (user_id, series_id) DO UPDATE SET alerts = coalesce($3, series_follows.alerts) RETURNING alerts, muted_at, created_at`, [u.id, s.id, p.data.alerts ?? null]);
    reply.header('cache-control', 'no-store');
    return { following: true, series: s.public_id, alerts: r!.alerts, muted: !!r!.muted_at };
  });
  app.patch('/api/v1/me/series-follows/:publicId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ muted: z.boolean().optional(), alerts: z.enum(['in_app', 'none']).optional() }).safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one<{ alerts: string; muted_at: string | null }>(`UPDATE series_follows f SET alerts = coalesce($3, f.alerts),
        muted_at = CASE WHEN $4::boolean IS NULL THEN f.muted_at WHEN $4 THEN coalesce(f.muted_at, now()) ELSE NULL END
      FROM event_series s WHERE s.id = f.series_id AND f.user_id = $1 AND s.public_id = $2 RETURNING f.alerts, f.muted_at`, [u.id, (req.params as any).publicId, p.data.alerts ?? null, p.data.muted ?? null]);
    if (!r) return reply.code(404).send({ error: 'not_following' });
    reply.header('cache-control', 'no-store');
    return { following: true, alerts: r.alerts, muted: !!r.muted_at };
  });
  app.delete('/api/v1/me/series-follows/:publicId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const publicId = (req.params as any).publicId;
    await tx(async c => {
      await c.query(`DELETE FROM series_follows f USING event_series s WHERE s.id=f.series_id AND f.user_id=$1 AND s.public_id=$2`, [u.id,publicId]);
      await c.query(`DELETE FROM notifications WHERE user_id=$1 AND kind='event.series_update' AND payload->>'seriesId'=$2`, [u.id,publicId]);
    });
    reply.header('cache-control', 'no-store');
    return { following: false };
  });
  /**
   * Private choice of how a member plans to attend (section 3). Owner-only, never shown to hosts or other members, never
   * counted, cached or logged. Revision-checked: a stale write gets 409 with the current choice.
   */
  const choiceView = async (userId: string, eventId: string) => {
    const c = await one<{ mode: string; seen: any; revision: number; updated_at: string }>('SELECT mode, seen, revision, updated_at FROM event_option_choices WHERE user_id = $1 AND event_id = $2', [userId, eventId]);
    if (!c) return null;
    const opt = ((await optionsFor([eventId])).get(eventId) ?? []).find((o) => o.mode === c.mode) ?? null;
    // A withdrawn option reads as "withdrawn", distinct from one that was never supplied.
    const withdrawn = !opt && ((await withdrawnFor([eventId])).get(eventId) ?? []).some((w) => w.mode === c.mode);
    const changes = changesSince(c.seen ?? {}, opt).map((d) => (withdrawn && d.field === 'status' && d.to === 'removed' ? { ...d, to: 'withdrawn' } : d));
    return { mode: c.mode, revision: c.revision, updated_at: c.updated_at, option: opt, withdrawn, changes };
  };
  const visibleEvent = (id: string) => one<{ id: string; venue_name: string | null }>(`SELECT id, venue_name FROM events WHERE id = $1 AND status IN ('published','cancelled') AND visibility <> 'private' ${isProd ? 'AND is_demo = false' : ''}`, [id]);
  app.get('/api/v1/me/event-options/:eventId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    reply.header('cache-control', 'private, no-store');
    const id = (req.params as any).eventId; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    return { choice: await choiceView(u.id, id) };
  });
  app.put('/api/v1/me/event-options/:eventId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    reply.header('cache-control', 'private, no-store');
    const id = (req.params as any).eventId; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ mode: z.enum(ATTEND_MODES), revision: z.number().int().min(1).optional(), acknowledge: z.boolean().optional() }).strict().safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`event-option:${u.id}`, 120, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const ev = await visibleEvent(id); if (!ev) return reply.code(404).send({ error: 'not_found' });
    const opts = (await optionsFor([id])).get(id) ?? [];
    const opt = opts.find((o) => o.mode === p.data.mode) ?? null;
    // Only an option the host offers (or the in-person default of a legacy event with a venue) can be chosen.
    const legacyInPerson = !opts.length && p.data.mode === 'in_person' && !!ev.venue_name;
    if (!opt && !legacyInPerson) return reply.code(422).send({ error: 'option_unavailable' });
    if (opt?.status === 'cancelled') return reply.code(422).send({ error: 'option_cancelled' });
    const seen = JSON.stringify(seenOf(opt));
    const r = await tx(async (c) => {
      const cur = (await c.query('SELECT revision FROM event_option_choices WHERE user_id = $1 AND event_id = $2 FOR UPDATE', [u.id, id])).rows[0];
      if (cur && p.data.revision !== cur.revision) return 'conflict' as const;
      if (!cur && p.data.revision != null) return 'conflict' as const;
      if (cur) await c.query('UPDATE event_option_choices SET mode = $3, seen = $4, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND event_id = $2', [u.id, id, p.data.mode, seen]);
      // A concurrent first write by the same member already inserted the row: this one is stale, not a server error.
      else if (!(await c.query('INSERT INTO event_option_choices(user_id, event_id, mode, seen) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [u.id, id, p.data.mode, seen])).rowCount) return 'conflict' as const;
      return 'ok' as const;
    });
    if (r === 'conflict') return reply.code(409).send({ error: 'stale', choice: await choiceView(u.id, id) });
    return { choice: await choiceView(u.id, id) };
  });
  app.delete('/api/v1/me/event-options/:eventId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    reply.header('cache-control', 'private, no-store');
    const id = (req.params as any).eventId; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const rev = (req.query as any)?.revision;
    if (rev != null) {
      const cur = await one<{ revision: number }>('SELECT revision FROM event_option_choices WHERE user_id = $1 AND event_id = $2', [u.id, id]);
      if (cur && cur.revision !== Number(rev)) return reply.code(409).send({ error: 'stale', choice: await choiceView(u.id, id) });
    }
    await pool.query('DELETE FROM event_option_choices WHERE user_id = $1 AND event_id = $2', [u.id, id]);
    return { choice: null };
  });
  // Open the notice against the current private follow and public occurrence, never a stored snapshot.
  app.get('/api/v1/me/series-follows/:publicId/updates', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const u = requireUser(req, reply); if (!u) return;
    const { publicId } = req.params as { publicId: string };
    const dates = await q(`SELECT e.id,e.slug,e.title,e.status,e.starts_at,e.timezone,e.all_day,
        max(d.delivered_at) AS updated
      FROM series_follows f JOIN event_series s ON s.id=f.series_id
      JOIN events e ON e.series_id=s.id JOIN occurrence_inbox d ON d.event_id=e.id AND d.user_id=f.user_id
      WHERE f.user_id=$1 AND s.public_id=$2 AND f.alerts='in_app' AND f.muted_at IS NULL
        AND d.delivered_at>=f.created_at AND e.status IN ('published','cancelled') AND ${allowedSeriesEvent}
      GROUP BY e.id ORDER BY updated DESC,e.starts_at,e.id LIMIT 50`, [u.id,publicId]);
    return { dates };
  });
  app.get('/api/v1/me/series-follows', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const qs = req.query as { cursor?: string; limit?: string };
    if (qs.limit !== undefined && !/^[1-9]\d?$/.test(qs.limit)) return reply.code(400).send({ error: 'invalid_limit' });
    const limit = Math.min(Number(qs.limit ?? 20), 50);
    const cur = qs.cursor ? decodeCursor(qs.cursor) : null;
    if (qs.cursor && !cur) return reply.code(400).send({ error: 'invalid_cursor' });
    const rows = await q<any>(`SELECT s.public_id,
        CASE WHEN EXISTS (SELECT 1 FROM events e WHERE e.series_id=s.id AND e.status IN ('published','cancelled') AND ${allowedSeriesEvent})
          THEN s.title ELSE '' END AS title, f.alerts, f.muted_at, f.created_at, f.series_id,
        to_char(f.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,
        (SELECT json_build_object('slug', e.slug, 'starts_at', e.starts_at, 'timezone', e.timezone, 'all_day', e.all_day, 'city', e.city) FROM events e
          WHERE e.series_id = s.id AND e.status = 'published' AND ${allowedSeriesEvent}
          ORDER BY e.starts_at, e.id LIMIT 1) AS next
      FROM series_follows f JOIN event_series s ON s.id = f.series_id WHERE f.user_id = $1
        ${cur ? 'AND (f.created_at, f.series_id) < ($2::timestamptz, $3::uuid)' : ''}
      ORDER BY f.created_at DESC, f.series_id DESC LIMIT ${limit + 1}`, cur ? [u.id, cur.t, cur.id] : [u.id]);
    const page = rows.slice(0, limit); const last = page[page.length - 1];
    reply.header('cache-control', 'no-store');
    return { follows: page.map(({ series_id, cursor_time, ...r }) => ({ ...r, muted: !!r.muted_at })),
      next_cursor: rows.length > limit && last ? encodeCursor({ t: last.cursor_time, id: last.series_id }) : null };
  });

  app.post('/api/v1/events/:id/rsvp', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    const p = z.object({ status: z.enum(['going', 'cancelled']) }).safeParse(req.body);
    if (!isUuid(id) || !p.success) return reply.code(400).send({ error: 'invalid' });
    const idem = req.headers['idempotency-key'];
    if (typeof idem === 'string' && idem.length <= 80) {
      const prev = await one<{ response: any }>('SELECT response FROM idempotency_keys WHERE user_id = $1 AND key = $2', [u.id, `rsvp:${idem}`]);
      if (prev) return prev.response;
    }
    const out = await tx(async c => {
      const r = await rsvp(u.id, id, p.data.status, c);
      if ('error' in r) return r;
      // Read both totals under the same event lock, after any waitlist promotion.
      const { going_count, waitlist } = (await c.query(`SELECT
        (count(*) FILTER (WHERE status = 'going'))::int AS going_count,
        (count(*) FILTER (WHERE status = 'waitlist'))::int AS waitlist
        FROM rsvps WHERE event_id = $1`, [id])).rows[0];
      return { status: r.status, going_count, waitlist };
    });
    if ('error' in out) return reply.code(409).send(out);
    if (typeof idem === 'string' && idem.length <= 80) await pool.query('INSERT INTO idempotency_keys(user_id, key, response) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [u.id, `rsvp:${idem}`, out]);
    await audit(u.id, `rsvp.${out.status}`, { kind: 'event', id });
    if (out.status !== 'cancelled') trackServer('rsvp_submitted', u.id, req);
    return out;
  });

  app.post('/api/v1/volunteer-roles/:id/signup', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(400).send({ error: 'invalid' });
    const leave = (req.body as any)?.leave === true;
    const r = await tx(async (c) => {
      const role = (await c.query(`SELECT r.id, r.slots, r.shift_start, r.shift_end, r.event_id FROM volunteer_roles r WHERE r.id = $1`, [id])).rows[0];
      if (!role) return { error: 'not_found' };
      if (leave) { await c.query('DELETE FROM volunteer_signups WHERE role_id = $1 AND user_id = $2', [id, u.id]); return { signedUp: false }; }
      // Lock the event so slot, per-person cap and overlap checks are consistent across all of its shifts.
      const ev = (await c.query(`SELECT status, starts_at, ends_at, created_by, volunteer_shift_cap FROM events WHERE id = $1 FOR UPDATE`, [role.event_id])).rows[0];
      if (await isBlockedBy(ev.created_by, u.id)) return { error: 'not_found' };
      if ((await c.query('SELECT 1 FROM volunteer_signups WHERE role_id = $1 AND user_id = $2', [id, u.id])).rowCount) return { signedUp: true };
      const endsAt = role.shift_end ?? role.shift_start ?? ev.ends_at ?? ev.starts_at;
      if (ev.status !== 'published' || (endsAt && new Date(endsAt) < new Date())) return { error: 'closed' };
      const n = (await c.query('SELECT count(*)::int AS n FROM volunteer_signups WHERE role_id = $1', [id])).rows[0].n;
      if (n >= role.slots) return { error: 'full' };
      if (ev.volunteer_shift_cap) {
        const mine = (await c.query(`SELECT count(*)::int AS n FROM volunteer_signups s JOIN volunteer_roles r ON r.id = s.role_id WHERE r.event_id = $1 AND s.user_id = $2`, [role.event_id, u.id])).rows[0].n;
        if (mine >= ev.volunteer_shift_cap) return { error: 'shift_cap', cap: ev.volunteer_shift_cap };
      }
      if (role.shift_start && role.shift_end) {
        // Nobody can be in two places at once: refuse shifts that overlap one already taken (any event).
        const clash = (await c.query(`SELECT r.title FROM volunteer_signups s JOIN volunteer_roles r ON r.id = s.role_id
          WHERE s.user_id = $1 AND r.shift_start IS NOT NULL AND r.shift_end IS NOT NULL
            AND tstzrange(r.shift_start, r.shift_end) && tstzrange($2::timestamptz, $3::timestamptz) LIMIT 1`, [u.id, role.shift_start, role.shift_end])).rows[0];
        if (clash) return { error: 'overlap', with: clash.title };
      }
      await c.query('INSERT INTO volunteer_signups(role_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, u.id]);
      return { signedUp: true };
    });
    if ('error' in r) return reply.code(r.error === 'not_found' ? 404 : 409).send(r);
    await audit(u.id, r.signedUp ? 'volunteer.signed_up' : 'volunteer.left', { kind: 'volunteer_role', id });
    return r;
  });

  /* Personal calendar & plans */
  app.get('/api/v1/me/calendar', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const events = await q(`SELECT DISTINCT ON (e.id) ${PUBLIC_EVENT_COLS}, r.status AS rsvp, (s.ref_id IS NOT NULL) AS saved FROM events e LEFT JOIN organizations o ON o.id = e.org_id
      LEFT JOIN rsvps r ON r.event_id = e.id AND r.user_id = $1 LEFT JOIN saved_items s ON s.kind = 'event' AND s.ref_id = e.id::text AND s.user_id = $1
      WHERE (r.status IN ('going','waitlist') OR s.ref_id IS NOT NULL) AND ${calendarVisible} ORDER BY e.id, e.starts_at`, [u.id]);
    events.sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
    return { events };
  });
  app.get('/api/v1/me/calendar.ics', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const events = await memberCalendarEvents(u.id);
    reply.header('content-type', 'text/calendar; charset=utf-8').header('content-disposition', 'attachment; filename="openpride-calendar.ics"');
    return icsForEvents(events, 'My OpenPride');
  });

  app.get('/api/v1/me/plans', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const plans = await q(`SELECT p.id, p.title, p.notes, p.starts_on, p.event_ids, p.created_at, (p.owner_id = $1) AS owner, p.created_by_agent_run IS NOT NULL AS by_assistant
      FROM plans p WHERE p.owner_id = $1 OR p.id IN (SELECT plan_id FROM plan_members WHERE user_id = $1 AND status <> 'declined') ORDER BY p.created_at DESC`, [u.id]);
    const allIds = [...new Set(plans.flatMap((p) => p.event_ids))];
    const events = allIds.length ? await q(`SELECT ${PUBLIC_EVENT_COLS} FROM events e LEFT JOIN organizations o ON o.id = e.org_id WHERE e.id = ANY($1::uuid[])`, [allIds]) : [];
    // Participants control visibility of their profile and attendance (plan_members.show_profile / show_attendance).
    const members = plans.length ? await q(`SELECT m.plan_id, CASE WHEN m.user_id = $2 OR m.show_attendance THEN m.status END AS status,
      CASE WHEN m.user_id = $2 OR m.show_profile THEN u.display_name END AS display_name FROM plan_members m JOIN users u ON u.id = m.user_id
      WHERE m.plan_id = ANY($1::uuid[]) AND m.status <> 'declined'`, [plans.map((p) => p.id), u.id]) : [];
    return { plans: plans.map((p) => ({ ...p, events: events.filter((e) => p.event_ids.includes(e.id)), members: members.filter((m) => m.plan_id === p.id) })) };
  });
  const planSchema = z.object({ title: z.string().trim().min(1).max(120), notes: z.string().max(2000).default(''), startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), eventIds: z.array(z.string().uuid()).max(20).default([]) });
  app.post('/api/v1/me/plans', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = planSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const row = await one('INSERT INTO plans(owner_id, title, notes, starts_on, event_ids) VALUES ($1,$2,$3,$4,$5) RETURNING id', [u.id, p.data.title, p.data.notes, p.data.startsOn ?? null, p.data.eventIds]);
    trackServer('plan_created', u.id, req);
    return { id: row.id };
  });
  app.patch('/api/v1/me/plans/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = planSchema.partial().safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const has = (k: string) => Object.hasOwn((req.body ?? {}) as object, k);
    const r = await pool.query(`UPDATE plans SET title = coalesce($3, title), notes = CASE WHEN $7 THEN $4 ELSE notes END, starts_on = CASE WHEN $8 THEN $5::date ELSE starts_on END, event_ids = coalesce($6, event_ids), revision = revision + 1, updated_at = now() WHERE id = $1 AND owner_id = $2`,
      [(req.params as any).id, u.id, p.data.title ?? null, has('notes') ? (p.data.notes ?? '') : null, p.data.startsOn || null, has('eventIds') ? p.data.eventIds : null, has('notes'), has('startsOn')]);
    if (!r.rowCount) return reply.code(404).send({ error: 'not_found' });
    return { ok: true };
  });
  app.delete('/api/v1/me/plans/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const r = await pool.query('DELETE FROM plans WHERE id = $1 AND owner_id = $2', [id, u.id]);
    if (r.rowCount) await audit(u.id, 'plan.deleted', { kind: 'plan', id });
    return { ok: true };
  });
  /** Invite an existing member to a plan by their exact email. The invitee decides; nothing is shared until accepted. */
  app.post('/api/v1/me/plans/:id/invite', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`invite:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const plan = await one('SELECT id, title FROM plans WHERE id = $1 AND owner_id = $2', [(req.params as any).id, u.id]);
    if (!plan) return reply.code(404).send({ error: 'not_found' });
    const target = await one<{ id: string }>('SELECT id FROM users WHERE email = $1', [p.data.email]);
    // Same response either way to avoid revealing who has an account.
    if (target && target.id !== u.id && !(await one(`SELECT 1 FROM blocks WHERE user_id = $1 AND blocked_id = $2`, [target.id, u.id]))) {
      await pool.query(`INSERT INTO plan_members(plan_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [plan.id, target.id]);
      await notify(target.id, 'plan.invited', { planId: plan.id, title: plan.title, from: u.display_name });
    }
    return { ok: true };
  });
  app.post('/api/v1/me/plans/:id/respond', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ status: z.enum(['accepted', 'declined']) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    await pool.query('UPDATE plan_members SET status = $3 WHERE plan_id = $1 AND user_id = $2', [(req.params as any).id, u.id, p.data.status]);
    return { ok: true };
  });

  /* Notifications */
  /* In-app alert history with filters (OP-EVO-2026-12-06-02 B1): by category and, for plan alerts, by plan. Parameters are bound, never interpolated. */
  const NOTIF_CATEGORIES: Record<string, string[]> = {
    plans: ['plan.%'], events: ['event.%', 'rsvp.%', 'digest.%', 'inbox.changed', 'saved_search.match'], community: ['group.%', 'org.%', 'volunteer.%', 'source.%'], safety: ['report.%', 'moderation.%', 'appeal.%'],
  };
  app.get('/api/v1/me/notifications', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const f = z.object({ category: z.enum(['all', 'plans', 'events', 'community', 'safety']).default('all'), planId: z.string().uuid().optional(), unread: z.enum(['1', 'true']).optional() })
      .safeParse(req.query ?? {});
    if (!f.success) return reply.code(400).send({ error: 'invalid' });
    const { category, planId, unread } = f.data;
    const notifications = await q(`SELECT id, kind,
      CASE WHEN kind = 'saved_search.match' THEN payload - 'eventId' - 'title' ELSE payload END AS payload,
      read_at, created_at FROM notifications
      WHERE user_id = $1 AND ($2::text[] IS NULL OR kind LIKE ANY($2)) AND ($3::text IS NULL OR payload->>'planId' = $3) AND (NOT $4 OR read_at IS NULL)
      ORDER BY created_at DESC LIMIT 100`, [u.id, category === 'all' ? null : NOTIF_CATEGORIES[category], planId ?? null, !!unread]);
    // Plans that appear in this member's alert history, for the plan filter (only plans they can still see).
    const plans = await q(`SELECT DISTINCT p.id, p.title FROM notifications n JOIN plans p ON p.id::text = n.payload->>'planId'
      WHERE n.user_id = $1 AND n.kind LIKE 'plan.%' AND (p.owner_id = $1 OR EXISTS (SELECT 1 FROM plan_members m WHERE m.plan_id = p.id AND m.user_id = $1))
      ORDER BY p.title LIMIT 50`, [u.id]);
    return { notifications, plans };
  });
  app.post('/api/v1/me/notifications/read', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [u.id]);
    return { ok: true };
  });

  /* Safety: block, mute, report, appeal */
  app.get('/api/v1/me/blocks', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return { blocks: await q('SELECT b.blocked_id AS id, b.kind, u.display_name FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = $1', [u.id]) };
  });
  app.put('/api/v1/me/blocks/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; const kind = (req.body as any)?.kind === 'mute' ? 'mute' : 'block';
    if (!isUuid(id) || id === u.id) return reply.code(400).send({ error: 'invalid' });
    await pool.query('INSERT INTO blocks(user_id, blocked_id, kind) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [u.id, id, kind]);
    if (kind === 'block') await pool.query('DELETE FROM plan_members WHERE user_id = $2 AND plan_id IN (SELECT id FROM plans WHERE owner_id = $1)', [u.id, id]);
    return { ok: true };
  });
  app.delete('/api/v1/me/blocks/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    // ?kind=mute|block removes only that relationship; without it both are removed (older clients).
    const kind = (req.query as any)?.kind;
    await pool.query(`DELETE FROM blocks WHERE user_id = $1 AND blocked_id::text = $2 AND ($3::text IS NULL OR kind = $3)`,
      [u.id, (req.params as any).id, kind === 'mute' || kind === 'block' ? kind : null]);
    return { ok: true };
  });

  app.post('/api/v1/reports', async (req, reply) => {
    const p = reportInputSchema.safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`report:${req.user?.id ?? sha256(req.ip)}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    if (!(await targetExists(p.data.targetKind, p.data.targetId))) return reply.code(404).send({ error: 'not_found' });
    if (req.user) {
      // One open report per member and target: repeats would inflate counts without adding evidence.
      const open = await one<{ id: string }>(`SELECT id FROM reports WHERE reporter_id = $1 AND target_kind = $2 AND target_id = $3 AND status = 'open'`, [req.user.id, p.data.targetKind, p.data.targetId]);
      if (open) return { id: open.id, received: true, duplicate: true };
    }
    let targetText = '';
    if (p.data.targetKind === 'post') targetText = (await one<{ body: string }>('SELECT body FROM posts WHERE id::text = $1', [p.data.targetId]))?.body ?? '';
    if (p.data.targetKind === 'comment') targetText = (await one<{ body: string }>('SELECT body FROM comments WHERE id::text = $1', [p.data.targetId]))?.body ?? '';
    const triage = await triageReport(p.data.reason, p.data.details, targetText);
    const r = await one(`INSERT INTO reports(reporter_id, target_kind, target_id, reason, details, priority, triage) VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (reporter_id, target_kind, target_id) WHERE status = 'open' AND reporter_id IS NOT NULL DO UPDATE SET details = reports.details RETURNING id`,
      [req.user?.id ?? null, p.data.targetKind, p.data.targetId, p.data.reason, p.data.details, triage.priority, triage]);
    await audit(req.user?.id ?? null, 'report.filed', { kind: p.data.targetKind, id: p.data.targetId }, { reason: p.data.reason, priority: triage.priority });
    return { id: r.id, received: true };
  });
  app.get('/api/v1/me/moderation', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    // Decisions that affected this member's content, with recourse.
    return { decisions: await q(`SELECT r.id, r.target_kind, r.reason, r.status, r.resolution, r.resolved_at,
        (SELECT status FROM appeals a WHERE a.report_id = r.id AND a.user_id = $1 LIMIT 1) AS appeal
      FROM reports r WHERE r.status = 'actioned' AND ${OWNED_TARGET('$1')}
      ORDER BY r.resolved_at DESC`, [u.id]) };
  });
  app.post('/api/v1/reports/:id/appeal', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ body: z.string().trim().min(10).max(2000) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const id = (req.params as any).id; if (!isUuid(id)) return reply.code(400).send({ error: 'invalid' });
    const r = await one(`SELECT r.id FROM reports r WHERE r.id = $1 AND r.status = 'actioned' AND ${OWNED_TARGET('$2')}`, [id, u.id]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    const ins = await one('INSERT INTO appeals(report_id, user_id, body) VALUES ($1,$2,$3) ON CONFLICT (report_id, user_id) DO NOTHING RETURNING id', [id, u.id, p.data.body]);
    if (!ins) return reply.code(409).send({ error: 'already_appealed' });
    await audit(u.id, 'moderation.appeal_filed', { kind: 'report', id });
    return { ok: true };
  });

  void token;
}
