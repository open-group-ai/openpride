import { liveRights, publicFeedUrl } from '../lib/publicCalendar.ts';
import { previewCalendar } from '../lib/calendarPreview.ts';
import { staleSweep } from '../lib/sourceImport.ts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eventInputSchema, orgInputSchema, publicUrl, type EventInput } from '@openpride/shared';
import { config, isProd } from '../config.ts';
import { one, pool, q, tx, type Q } from '../db.ts';
import { requireUser, type SessionUser } from '../auth.ts';
import { audit, notify } from '../lib/audit.ts';
import { isBlockedBy } from '../lib/moderation.ts';
import { isUuid, rateLimit, sha256, token, uniqueSlug } from '../lib/security.ts';
import { AiUnavailable, type GatewayImage } from '../ai/gateway.ts';
import { IntakeError, prepareFile, type PreparedFile } from '../lib/intake.ts';
import { draftSocial, extractEventDraft } from '../ai/agents.ts';
import { NEXT_REVISION_SQL, OPTION_COLS, ensureOnlineOption, optionInputSchema, withdrawOptions } from '../lib/attendance.ts';

export const ORG_EDIT = ['owner', 'admin', 'editor'];

export async function orgRole(orgId: string, userId: string): Promise<string | null> {
  const r = await one<{ role: string }>('SELECT role FROM org_members WHERE org_id = $1 AND user_id = $2', [orgId, userId]);
  return r?.role ?? null;
}

/** Can this user edit this event? Personal events: creator. Org events: org owner/admin/editor. Admins always. */
export async function canEditEvent(eventId: string, u: SessionUser) {
  const e = await one<{ id: string; org_id: string | null; created_by: string | null; source_kind: string }>('SELECT id, org_id, created_by, source_kind FROM events WHERE id = $1', [eventId]);
  if (!e) return null;
  if (e.source_kind !== 'organizer') return { e, ok: u.roles.includes('admin') };
  if (u.roles.includes('admin')) return { e, ok: true };
  if (e.org_id) return { e, ok: ORG_EDIT.includes((await orgRole(e.org_id, u.id)) ?? '') };
  return { e, ok: e.created_by === u.id };
}

function eventValues(d: EventInput) {
  return [d.title, d.summary, d.description, d.category, d.startsAt, d.endsAt ?? null, d.timezone, d.venueName ?? null, d.city ?? null, d.country?.toUpperCase() ?? null,
    d.lat ?? null, d.lng ?? null, d.addressPrivate ?? null, d.visibility, d.accessibility, d.ageSuitability, d.isFree, d.costMin ?? null, d.costMax ?? null,
    d.currency.toUpperCase(), d.alcoholFree, d.familyFriendly, d.languages, d.capacity ?? null, d.ticketUrl ?? null, d.sourceUrl ?? null, d.imageUrl ?? null, d.imageAlt ?? null, d.outdoor];
}
const EVENT_COLS = ['title', 'summary', 'description', 'category', 'starts_at', 'ends_at', 'timezone', 'venue_name', 'city', 'country', 'lat', 'lng', 'address_private',
  'visibility', 'accessibility', 'age_suitability', 'is_free', 'cost_min', 'cost_max', 'currency', 'alcohol_free', 'family_friendly', 'languages', 'capacity',
  'ticket_url', 'source_url', 'image_url', 'image_alt', 'outdoor'];

const ATTENDEES = `SELECT user_id FROM rsvps WHERE event_id = $1 AND status IN ('going','waitlist')
    UNION SELECT s.user_id FROM volunteer_signups s JOIN volunteer_roles r ON r.id = s.role_id WHERE r.event_id = $1`;
/** Notify everyone with an active RSVP (going/waitlist) and every signed-up volunteer, once each. Used for cancellations, reschedules and announcements. */
export async function notifyAttendees(eventId: string, kind: string, payload: Record<string, unknown>) {
  const rows = await q<{ user_id: string }>(ATTENDEES, [eventId]);
  for (const r of rows) await notify(r.user_id, kind, { eventId, ...payload });
  return rows.length;
}

export type EventDetailField = 'venue' | 'accessibility' | 'alcohol_free';
/**
 * Tell attendees what changed about where the event is, how accessible it is or its alcohol policy. Edits made before
 * someone has read the last notice are merged into it, so a series of small edits stays one notification.
 */
export async function notifyDetailsChanged(eventId: string, title: string, fields: EventDetailField[]) {
  if (!fields.length) return [];
  const rows = await q<{ user_id: string }>(ATTENDEES, [eventId]);
  for (const r of rows) {
    const merged = await one(`UPDATE notifications SET created_at = now(), payload = jsonb_set(jsonb_set(payload, '{title}', to_jsonb($3::text)), '{fields}',
        (SELECT jsonb_agg(DISTINCT f) FROM jsonb_array_elements(coalesce(payload->'fields', '[]') || to_jsonb($4::text[])) f))
      WHERE user_id = $1 AND kind = 'event.details_changed' AND read_at IS NULL AND payload->>'eventId' = $2 RETURNING 1`, [r.user_id, eventId, title, fields]);
    if (!merged) await notify(r.user_id, 'event.details_changed', { eventId, title, fields });
  }
  return rows.map((r) => r.user_id);
}

/** Link-policy refusals get their own explained error (with the field) instead of a generic 400. */
function invalidReply(reply: any, issues: readonly { message: string; path: readonly PropertyKey[] }[]) {
  const link = issues.find((i) => i.message === 'meeting_link' || i.message === 'url_not_public');
  if (link) return reply.code(422).send({ error: link.message, field: link.path.map(String).join('.'), hint: 'Use the public event page' });
  return reply.code(400).send({ error: 'invalid', issues: issues.map((i) => i.path.map(String).join('.')) });
}

async function duplicateCandidates(userId: string, input: {
  title: string; startsAt: string; sourceUrl?: string | null; ticketUrl?: string | null; excludeId?: string | null;
}, c: Q) {
  const stripSlashes = (x: string) => { let n = x.length; while (n > 0 && x.charCodeAt(n - 1) === 47) n--; return x.slice(0, n).toLowerCase(); };
  const links = [input.sourceUrl, input.ticketUrl].filter((x): x is string => !!x).map(stripSlashes);
  const rows = await q<{ id: string; slug: string; title: string; starts_at: string; city: string | null; status: string; mine: boolean; same_link: boolean }>(`
    SELECT e.id, e.slug, e.title, e.starts_at, e.city, e.status,
           ((e.org_id IS NULL AND e.created_by = $1) OR EXISTS (SELECT 1 FROM org_members m WHERE m.org_id = e.org_id AND m.user_id = $1 AND m.role = ANY($6::text[]))) AS mine,
           (lower(rtrim(coalesce(e.source_url, ''), '/')) = ANY($5::text[]) OR lower(rtrim(coalesce(e.ticket_url, ''), '/')) = ANY($5::text[])) AS same_link
    FROM events e
    WHERE e.starts_at BETWEEN $3::timestamptz - interval '36 hours' AND $3::timestamptz + interval '36 hours'
      AND ($4::uuid IS NULL OR e.id <> $4::uuid)
      AND (
        (e.status IN ('published', 'cancelled') AND e.visibility = 'public')
        OR (e.status = 'draft' AND ((e.org_id IS NULL AND e.created_by = $1) OR EXISTS (SELECT 1 FROM org_members m WHERE m.org_id = e.org_id AND m.user_id = $1 AND m.role = ANY($6::text[]))))
      )
      AND (
        lower(rtrim(coalesce(e.source_url, ''), '/')) = ANY($5::text[]) OR lower(rtrim(coalesce(e.ticket_url, ''), '/')) = ANY($5::text[])
        OR op_fold(e.title) = op_fold($2) OR strpos(op_fold(e.title), op_fold($2)) > 0 OR strpos(op_fold($2), op_fold(e.title)) > 0
      )
    ORDER BY same_link DESC, abs(extract(epoch FROM e.starts_at - $3::timestamptz)), e.id LIMIT 5`,
    [userId, input.title, input.startsAt, input.excludeId ?? null, links, ORG_EDIT], c);
  return { candidates: rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title, startsAt: r.starts_at, city: r.city, status: r.status, mine: r.mine, sameLink: r.same_link })) };
}

// Keep the review local to the editor. No source fetch, inferred rights, private addresses in the response or draft copies in the receipt cache.
async function publicationSnapshot(id: string, u: SessionUser, c: Q) {
  const event = await one(`SELECT id, slug, org_id, created_by, status, revision, updated_at, price_status, ${EVENT_COLS.join(',')}
    FROM events WHERE id = $1 AND source_kind = 'organizer' FOR UPDATE`, [id], c);
  if (!event) return null;
  const account = await one('SELECT email_verified_at, roles FROM users WHERE id = $1 AND suspended_at IS NULL FOR SHARE', [u.id], c);
  if (!account) return null;
  if (!account.roles.includes('admin')) {
    if (event.org_id) {
      const member = await one('SELECT role FROM org_members WHERE org_id = $1 AND user_id = $2 FOR SHARE', [event.org_id, u.id], c);
      if (!member || !ORG_EDIT.includes(member.role)) return null;
    } else if (event.created_by !== u.id) return null;
    if (!account.email_verified_at) return { error: 'email_unverified' } as const;
  }
  const options = await q(`SELECT ${OPTION_COLS} FROM event_attendance_options WHERE event_id = $1 ORDER BY mode FOR SHARE`, [id], c);
  const facts = await q(`SELECT field, value, note, revision, source_label, source_url, expires_at FROM event_practical_facts
    WHERE event_id = $1 AND review_state = 'approved' AND (expires_at IS NULL OR expires_at > now()) ORDER BY field, id FOR SHARE`, [id], c);
  const links = [event.source_url, event.ticket_url, event.image_url, ...options.map(o => o.action_url), ...facts.map(f => f.source_url)];
  if (links.some(link => link && !publicUrl(2000).safeParse(link).success)) return { error: 'url_not_public' } as const;
  const { candidates } = await duplicateCandidates(u.id, {
    title: event.title, startsAt: event.starts_at, sourceUrl: event.source_url, ticketUrl: event.ticket_url, excludeId: id,
  }, c);
  const org = event.org_id ? await one('SELECT name FROM organizations WHERE id = $1 FOR SHARE', [event.org_id], c) : null;
  const digest = sha256(JSON.stringify({ actor: u.id, event, org, options, facts, candidates }));
  const { address_private, created_by, lat, lng, ...preview } = event;
  return { event: { ...preview, org_name: org?.name ?? null }, options, facts, candidates, digest };
}

export function organizeRoutes(app: FastifyInstance) {
  /* Organizations */
  app.post('/api/v1/orgs', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = orgInputSchema.safeParse(req.body); if (!p.success) return invalidReply(reply, p.error.issues);
    if (!(await rateLimit(`org:${u.id}`, 3, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const d = p.data;
    const o = await tx(async (c) => {
      const o = (await c.query(`INSERT INTO organizations(slug, name, kind, description, website, city, country, contact_public, queer_owned, verification, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'owner_claimed',$10) RETURNING id, slug`,
        [uniqueSlug(d.name), d.name, d.kind, d.description, d.website ?? null, d.city ?? null, d.country?.toUpperCase() ?? null, d.contactPublic ?? null, d.queerOwned, u.id])).rows[0];
      await c.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner')`, [o.id, u.id]);
      return o;
    });
    await audit(u.id, 'org.created', { kind: 'organization', id: o.id });
    return o;
  });
  app.patch('/api/v1/orgs/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    if (!['owner', 'admin'].includes((await orgRole(id, u.id)) ?? '')) return reply.code(403).send({ error: 'forbidden' });
    const p = orgInputSchema.partial().safeParse(req.body); if (!p.success) return invalidReply(reply, p.error.issues);
    // Only fields actually sent are updated (partial() would otherwise re-apply defaults); empty strings clear optional text.
    const body = (req.body ?? {}) as Record<string, unknown>;
    const d = p.data as Record<string, any>;
    const cols: Record<string, string> = { name: 'name', kind: 'kind', description: 'description', website: 'website', city: 'city', country: 'country', contactPublic: 'contact_public', queerOwned: 'queer_owned' };
    const sets: string[] = []; const vals: unknown[] = [id];
    for (const [k, col] of Object.entries(cols)) {
      if (!Object.hasOwn(body, k)) continue;
      let v = d[k]; if (k === 'country' && typeof v === 'string') v = v.toUpperCase();
      if (v === '' && ['website', 'city', 'contactPublic'].includes(k)) v = null;
      vals.push(v ?? null); sets.push(`${col} = $${vals.length}`);
    }
    if (sets.length) await pool.query(`UPDATE organizations SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals);
    await audit(u.id, 'org.updated', { kind: 'organization', id });
    return { ok: true };
  });
  // Organizer calendar proposals
  const calendarPath = '/api/v1/orgs/:id/calendars';
  const proposal = z.object({
    format: z.enum(['ics', 'jsonld']).default('ics'),
    citySlug: z.string().min(1).max(100), name: z.string().trim().min(2).max(120),
    feed: publicUrl().refine(publicFeedUrl), license: z.string().trim().min(3).max(500),
    evidence: publicUrl().refine(publicFeedUrl), withdrawal: publicUrl().refine(publicFeedUrl),
    attribution: z.string().trim().min(2).max(240), until: z.string().datetime(), publicSchedule: z.literal(true),
  }).strict();
  app.get(calendarPath, async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    if (!isUuid(id) || !['owner','admin'].includes(await orgRole(id, u.id) ?? '')) return reply.code(403).send({ error: 'forbidden' });
    return { calendars: await q(`SELECT id, name, rights_until, withdrawn_at, enabled, terms_reviewed_at,
        CASE WHEN kind='partner_feed' THEN 'jsonld' ELSE 'ics' END AS format,
        CASE WHEN enabled AND ${liveRights} THEN last_refresh->'pending' END AS pending,
        CASE WHEN enabled AND ${liveRights} AND last_refresh->>'ok'='true' AND last_refresh ? 'drafts'
          THEN jsonb_build_object('drafts',last_refresh->'drafts','fingerprint',last_refresh->'fingerprint',
            'decision',last_refresh->'decision') END AS inbox
      FROM graph_sources s WHERE owner_org_id=$1 AND rights_until IS NOT NULL ORDER BY created_at DESC`, [id]) };
  });
  app.post(calendarPath, async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const p = proposal.safeParse(req.body);
    if (!isUuid(id) || !p.success || Date.parse(p.data.until) <= Date.now()) return reply.code(400).send({ error: 'invalid' });
    if (!await rateLimit(`calendar:${u.id}`, 10, 86400)) return reply.code(429).send({ error: 'rate_limited' });
    const d = p.data;
    const r = await one<{ id: string }>(`INSERT INTO graph_sources(owner_org_id, owner, city_id, geography, name, kind,
        canonical_url, license, license_url, withdrawal_url, rights_until, attribution, created_by, allowed_fields,
        refresh_policy, enabled, disabled_reason)
      SELECT o.id, o.name, c.id, c.name || ', ' || c.country, $4, $12, $5, $6, $7, $8, $9, $10, m.user_id,
        '{title,start,end,venue,url}', 'daily', false, 'Pending calendar review'
      FROM organizations o JOIN org_members m ON m.org_id=o.id JOIN cities c ON c.slug=$3 AND NOT c.is_demo AND ($11 OR c.launch_status IN ('pilot','live'))
      WHERE o.id=$1 AND m.user_id=$2 AND m.role IN ('owner','admin') AND o.verification='verified'
        AND NOT o.is_demo AND o.hidden_at IS NULL
      ON CONFLICT DO NOTHING RETURNING id`, [id, u.id, d.citySlug, d.name, new URL(d.feed).href,
        d.license, d.evidence, d.withdrawal, d.until, d.attribution, !isProd, d.format === 'jsonld' ? 'partner_feed' : 'ics']);
    if (!r) return reply.code(409).send({ error: 'proposal_unavailable' });
    await audit(u.id, 'calendar.proposed', { kind: 'graph_source', id: r.id });
    return reply.code(201).send({ id: r.id });
  });
  app.post(calendarPath + '/preview', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any;
    const p = proposal.pick({ format: true, citySlug: true, feed: true }).strict().safeParse(req.body);
    if (!isUuid(id) || !p.success) return reply.code(400).send({ error: 'invalid' });
    if (!['owner','admin'].includes(await orgRole(id, u.id) ?? '')) return reply.code(403).send({ error: 'forbidden' });
    const city = await one<{ name: string; timezone: string }>('SELECT name, timezone FROM cities WHERE slug=$1 AND NOT is_demo', [p.data.citySlug]);
    if (!city) return reply.code(400).send({ error: 'invalid' });
    if (!await rateLimit(`calendar-preview:${u.id}`, 20, 3600)) return reply.code(429).send({ error: 'rate_limited' });
    const read = await previewCalendar(new URL(p.data.feed).href, p.data.format, city);
    return read ?? reply.code(422).send({ error: 'calendar_unreadable' });
  });
  app.post(calendarPath + '/:source/review', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, source } = req.params as any;
    const body = z.object({ fingerprint: z.string().regex(/^[a-f0-9]{64}$/), decision: z.enum(['approved','held']) }).strict().safeParse(req.body);
    if (!body.success || !isUuid(id) || !isUuid(source)) return reply.code(400).send({ error: 'invalid' });
    const { fingerprint, decision } = body.data;
    const r = await one(`UPDATE graph_sources s SET updated_at=clock_timestamp(),
        last_refresh=last_refresh || jsonb_build_object('decision',$5::text)
      WHERE id=$1 AND owner_org_id=$2 AND enabled AND rights_until IS NOT NULL AND ${liveRights}
        AND terms_reviewed_at IS NOT NULL AND last_refresh->>'ok'='true' AND last_refresh ? 'drafts'
        AND last_refresh->>'fingerprint'=$4 AND NOT (last_refresh ? 'leaseUntil')
        AND EXISTS (SELECT 1 FROM org_members WHERE org_id=$2 AND user_id=$3 AND role IN ('owner','admin'))
      RETURNING id`, [source,id,u.id,fingerprint,decision]);
    if (!r) return reply.code(409).send({ error: 'proposal_changed' });
    await audit(u.id, 'calendar.reviewed', { kind: 'graph_source', id: source }, { fingerprint, decision });
    return { decision };
  });
  app.post(calendarPath + '/:source/withdraw', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, source } = req.params as any;
    if (!isUuid(id) || !isUuid(source)) return reply.code(404).send({ error: 'not_found' });
    const r = await one(`UPDATE graph_sources SET enabled=false, withdrawn_at=coalesce(withdrawn_at,now()),
        updated_at=now(), calendar_etag=NULL, disabled_reason='Organizer withdrawal'
      WHERE id=$1 AND owner_org_id=$2 AND rights_until IS NOT NULL
        AND EXISTS (SELECT 1 FROM org_members WHERE org_id=$2 AND user_id=$3 AND role IN ('owner','admin'))
      RETURNING id`, [source, id, u.id]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    await staleSweep();
    await audit(u.id, 'calendar.withdrawn', { kind: 'graph_source', id: source });
    return { withdrawn: true };
  });
  app.get('/api/v1/me/orgs', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return { orgs: await q(`SELECT o.id, o.slug, o.name, o.kind, o.verification, m.role FROM org_members m JOIN organizations o ON o.id = m.org_id WHERE m.user_id = $1 ORDER BY o.name`, [u.id]) };
  });
  app.get('/api/v1/orgs/:id/members', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    if (!(await orgRole(id, u.id))) return reply.code(403).send({ error: 'forbidden' });
    return { members: await q(`SELECT u.id, u.display_name, m.role FROM org_members m JOIN users u ON u.id = m.user_id WHERE m.org_id = $1 ORDER BY m.role`, [id]) };
  });
  /*
   * Team invitations (§2.1/§2.4). Owners and admins invite by email; nobody joins without accepting, and the
   * response is the same whether or not the email has an account. Least privilege: only the owner grants,
   * changes or removes the admin role. Members already on the team can have their role changed directly.
   */
  const OPEN_INVITE = 'accepted_at IS NULL AND declined_at IS NULL AND revoked_at IS NULL AND expires_at > now()';
  app.post('/api/v1/orgs/:id/members', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ email: z.string().trim().toLowerCase().email().max(254), role: z.enum(['admin', 'editor', 'volunteer_lead']) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const mine = await orgRole(id, u.id);
    if (!['owner', 'admin'].includes(mine ?? '')) return reply.code(403).send({ error: 'forbidden' });
    if (p.data.role === 'admin' && mine !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    if (!(await rateLimit(`orginvite:${u.id}`, 30, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const t = await one<{ id: string }>('SELECT id FROM users WHERE lower(email) = $1', [p.data.email]);
    const theirs = t ? await orgRole(id, t.id) : null;
    if (t && theirs) {
      if (theirs === 'owner') return reply.code(409).send({ error: 'cannot_change_owner' });
      if (theirs === 'admin' && mine !== 'owner') return reply.code(403).send({ error: 'owner_only' });
      await pool.query('UPDATE org_members SET role = $3 WHERE org_id = $1 AND user_id = $2', [id, t.id, p.data.role]);
      await notify(t.id, 'org.added', { orgId: id, role: p.data.role });
      await audit(u.id, 'org.member_role_changed', { kind: 'organization', id }, { member: t.id, from: theirs, role: p.data.role });
      return { ok: true, updated: true };
    }
    const inv = await one<{ id: string }>(`INSERT INTO org_invites(org_id, email, role, invited_by) VALUES ($1,$2,$3,$4)
      ON CONFLICT (org_id, email) WHERE accepted_at IS NULL AND declined_at IS NULL AND revoked_at IS NULL
      DO UPDATE SET role = EXCLUDED.role, invited_by = EXCLUDED.invited_by, expires_at = now() + interval '14 days' RETURNING id`, [id, p.data.email, p.data.role, u.id]);
    // Someone who blocked the inviter is never notified (same response either way).
    if (t && !(await isBlockedBy(t.id, u.id))) {
      const org = await one<{ name: string }>('SELECT name FROM organizations WHERE id = $1', [id]);
      await notify(t.id, 'org.invited', { orgId: id, title: org?.name ?? '', role: p.data.role });
    }
    await audit(u.id, 'org.member_invited', { kind: 'organization', id }, { inviteId: inv!.id, role: p.data.role });
    return { ok: true, invited: true };
  });
  app.get('/api/v1/orgs/:id/invites', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    if (!['owner', 'admin'].includes((await orgRole(id, u.id)) ?? '')) return reply.code(403).send({ error: 'forbidden' });
    return { invites: await q(`SELECT id, email, role, created_at, expires_at FROM org_invites WHERE org_id = $1 AND ${OPEN_INVITE} ORDER BY created_at DESC`, [id]) };
  });
  app.delete('/api/v1/orgs/:id/invites/:inviteId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, inviteId } = req.params as any; if (!isUuid(id) || !isUuid(inviteId)) return reply.code(404).send({ error: 'not_found' });
    const mine = await orgRole(id, u.id);
    if (!['owner', 'admin'].includes(mine ?? '')) return reply.code(403).send({ error: 'forbidden' });
    const inv = await one<{ role: string }>(`SELECT role FROM org_invites WHERE id = $1 AND org_id = $2 AND ${OPEN_INVITE}`, [inviteId, id]);
    if (!inv) return reply.code(404).send({ error: 'not_found' });
    if (inv.role === 'admin' && mine !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    await pool.query('UPDATE org_invites SET revoked_at = now() WHERE id = $1', [inviteId]);
    await audit(u.id, 'org.invite_revoked', { kind: 'organization', id }, { inviteId });
    return { ok: true };
  });
  /** Invitations for the signed-in member: matched on their verified email only. */
  app.get('/api/v1/me/org-invites', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return { invites: await q(`SELECT i.id, i.role, i.created_at, i.expires_at, o.id AS org_id, o.name AS org_name, o.slug AS org_slug, inv.display_name AS invited_by
      FROM org_invites i JOIN organizations o ON o.id = i.org_id JOIN users me ON me.id = $1 LEFT JOIN users inv ON inv.id = i.invited_by
      WHERE i.email = lower(me.email) AND me.email_verified_at IS NOT NULL AND ${OPEN_INVITE.replace(/(accepted_at|declined_at|revoked_at|expires_at)/g, 'i.$1')}
        AND o.hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM org_members m WHERE m.org_id = i.org_id AND m.user_id = $1)
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = $1 AND b.blocked_id = i.invited_by AND b.kind = 'block')
      ORDER BY i.created_at DESC`, [u.id]) };
  });
  app.post('/api/v1/me/org-invites/:inviteId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { inviteId } = req.params as any; if (!isUuid(inviteId)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ action: z.enum(['accept', 'decline']) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const out = await tx(async (c) => {
      const inv = (await c.query(`SELECT i.* FROM org_invites i JOIN users me ON me.id = $2 WHERE i.id = $1 AND i.email = lower(me.email) AND me.email_verified_at IS NOT NULL
        AND i.accepted_at IS NULL AND i.declined_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now() FOR UPDATE OF i`, [inviteId, u.id])).rows[0];
      if (!inv) return null;
      if (p.data.action === 'decline') { await c.query('UPDATE org_invites SET declined_at = now() WHERE id = $1', [inviteId]); return inv; }
      await c.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,$3) ON CONFLICT (org_id, user_id) DO NOTHING`, [inv.org_id, u.id, inv.role]);
      await c.query('UPDATE org_invites SET accepted_at = now() WHERE id = $1', [inviteId]);
      return inv;
    });
    if (!out) return reply.code(404).send({ error: 'not_found' });
    await audit(u.id, p.data.action === 'accept' ? 'org.invite_accepted' : 'org.invite_declined', { kind: 'organization', id: out.org_id }, { inviteId, role: out.role });
    if (p.data.action === 'accept' && out.invited_by) await notify(out.invited_by, 'org.invite_accepted', { orgId: out.org_id, from: u.display_name ?? '', role: out.role });
    return { ok: true, orgId: out.org_id };
  });
  app.delete('/api/v1/orgs/:id/members/:userId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id, userId } = req.params as any; if (!isUuid(id) || !isUuid(userId)) return reply.code(404).send({ error: 'not_found' });
    const mine = await orgRole(id, u.id); const theirs = await orgRole(id, userId);
    if (!theirs) return reply.code(404).send({ error: 'not_found' });
    if (theirs === 'owner') return reply.code(409).send({ error: 'cannot_remove_owner' });
    if (userId !== u.id) {
      if (!['owner', 'admin'].includes(mine ?? '')) return reply.code(403).send({ error: 'forbidden' });
      if (theirs === 'admin' && mine !== 'owner') return reply.code(403).send({ error: 'owner_only' });
    }
    await pool.query('DELETE FROM org_members WHERE org_id = $1 AND user_id = $2', [id, userId]);
    await audit(u.id, 'org.member_removed', { kind: 'organization', id }, { member: userId, role: theirs });
    return { ok: true };
  });
  app.post('/api/v1/orgs/:id/claim', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ evidence: z.string().trim().min(20).max(2000) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`claim:${u.id}`, 5, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    if (!(await one('SELECT 1 FROM organizations WHERE id = $1', [id]))) return reply.code(404).send({ error: 'not_found' });
    if (await one(`SELECT 1 FROM org_claims WHERE org_id = $1 AND user_id = $2 AND status = 'open'`, [id, u.id])) return reply.code(409).send({ error: 'claim_open' });
    const c = await one('INSERT INTO org_claims(org_id, user_id, evidence) VALUES ($1,$2,$3) RETURNING id, status', [id, u.id, p.data.evidence]);
    await audit(u.id, 'org.claim_submitted', { kind: 'organization', id });
    return c;
  });

  /* Events */
  app.get('/api/v1/organize/events', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const events = await q(`SELECT e.id, e.slug, e.title, e.status, e.visibility, e.starts_at, e.timezone, e.city, e.country, e.capacity, e.org_id, o.name AS org_name,
        (SELECT count(*)::int FROM rsvps r WHERE r.event_id = e.id AND r.status = 'going') AS going,
        (SELECT count(*)::int FROM rsvps r WHERE r.event_id = e.id AND r.status = 'waitlist') AS waitlist,
        (SELECT count(*)::int FROM saved_items s WHERE s.kind = 'event' AND s.ref_id = e.id::text) AS saves
      FROM events e LEFT JOIN organizations o ON o.id = e.org_id
      WHERE e.source_kind = 'organizer' AND (e.created_by = $1 OR e.org_id IN (SELECT org_id FROM org_members WHERE user_id = $1 AND role IN ('owner','admin','editor')))
      ORDER BY e.starts_at DESC LIMIT 200`, [u.id]);
    return { events };
  });
  app.get('/api/v1/organize/events/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const event = await one('SELECT * FROM events WHERE id = $1', [id]);
    const roles = await q(`SELECT r.*, (SELECT count(*)::int FROM volunteer_signups s WHERE s.role_id = r.id) AS filled FROM volunteer_roles r WHERE r.event_id = $1 ORDER BY r.shift_start NULLS LAST`, [id]);
    const attendees = await q(`SELECT u.id, u.display_name, r.status, r.created_at FROM rsvps r JOIN users u ON u.id = r.user_id WHERE r.event_id = $1 AND r.status <> 'cancelled' ORDER BY r.status, r.created_at`, [id]);
    const drafts = await q('SELECT id, platform, body, hashtags, alt_text, status, planned_for, created_at FROM social_drafts WHERE event_id = $1 ORDER BY created_at DESC', [id]);
    // Volunteer roster for the team only: display names, never emails.
    const volunteers = await q(`SELECT s.role_id, u.display_name, s.created_at FROM volunteer_signups s JOIN volunteer_roles r ON r.id = s.role_id JOIN users u ON u.id = s.user_id
      WHERE r.event_id = $1 ORDER BY s.created_at`, [id]);
    const series = event.series_id ? await q(`SELECT id, slug, starts_at, status FROM events WHERE series_id = $1 AND id <> $2 ORDER BY starts_at LIMIT 24`, [event.series_id, id]) : [];
    const analytics = {
      going: attendees.filter((a) => a.status === 'going').length,
      waitlist: attendees.filter((a) => a.status === 'waitlist').length,
      saves: (await one<{ n: number }>(`SELECT count(*)::int n FROM saved_items WHERE kind = 'event' AND ref_id = $1`, [id]))!.n,
      volunteerSlots: roles.reduce((s, r) => s + r.slots, 0),
      volunteerFilled: roles.reduce((s, r) => s + r.filled, 0),
      views30: (await one<{ n: number }>(`SELECT coalesce(sum(views), 0)::int n FROM event_views_daily WHERE event_id = $1 AND day > current_date - 30`, [id]))!.n,
    };
    return { event, roles, attendees, drafts, analytics, volunteers, series };
  });
  app.post('/api/v1/organize/events', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = eventInputSchema.safeParse(req.body); if (!p.success) return invalidReply(reply, p.error.issues);
    if (!(await rateLimit(`event:${u.id}`, 20, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const d = p.data;
    if (d.orgId && !ORG_EDIT.includes((await orgRole(d.orgId, u.id)) ?? '')) return reply.code(403).send({ error: 'not_org_editor' });
    if (d.endsAt && new Date(d.endsAt) <= new Date(d.startsAt)) return reply.code(400).send({ error: 'ends_before_start' });
    const vals = eventValues(d);
    const ph = vals.map((_, i) => `$${i + 4}`).join(',');
    const e = await one(`INSERT INTO events(slug, org_id, created_by, ${EVENT_COLS.join(',')}) VALUES ($1,$2,$3,${ph}) RETURNING id, slug, status`, [uniqueSlug(d.title), d.orgId ?? null, u.id, ...vals]);
    if (!d.city) await ensureOnlineOption(e.id);
    await audit(u.id, 'event.created', { kind: 'event', id: e.id });
    return e;
  });
  /**
   * §3.4 Duplicate review before an organizer creates a draft from a suggested source or poster. Candidates are public
   * published events, plus drafts the caller can already edit, starting within 36 hours of the proposed start and either
   * sharing the same source or ticket link or having the same accent- and case-folded title (or one containing the other).
   * Other people's drafts are never revealed. Read-only; the organizer decides.
   */
  app.post('/api/v1/organize/duplicates', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    reply.header('cache-control', 'private, no-store');
    const p = z.object({
      title: z.string().trim().min(3).max(200), startsAt: z.string().datetime({ offset: true }),
      sourceUrl: z.string().url().max(500).nullish(), ticketUrl: z.string().url().max(500).nullish(), excludeId: z.string().uuid().nullish(),
    }).strict().safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`dupes:${u.id}`, 120, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    return duplicateCandidates(u.id, p.data, pool);
  });

  app.put('/api/v1/organize/events/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = eventInputSchema.safeParse(req.body); if (!p.success) return invalidReply(reply, p.error.issues);
    const d = p.data;
    if (d.endsAt && new Date(d.endsAt) <= new Date(d.startsAt)) return reply.code(400).send({ error: 'ends_before_start' });
    const before = await one<{ starts_at: Date; status: string; venue_name: string | null; city: string | null; address_private: string | null; accessibility: string[]; alcohol_free: boolean }>(
      'SELECT starts_at, status, venue_name, city, address_private, accessibility, alcohol_free FROM events WHERE id = $1', [id]);
    const vals = eventValues(d);
    const sets = EVENT_COLS.map((c, i) => `${c} = $${i + 2}`).join(', ');
    // Becoming online-only drops the physical links in the same statement (events_online_no_place).
    await pool.query(`UPDATE events SET ${sets}${d.city ? '' : ', city_id = NULL, place_id = NULL'}, updated_at = now(), last_verified_at = now() WHERE id = $1`, [id, ...vals]);
    if (!d.city) await ensureOnlineOption(id);
    const moved = before && before.status === 'published' && new Date(before.starts_at).getTime() !== new Date(d.startsAt).getTime();
    if (moved) {
      await pool.query('UPDATE events SET rescheduled_from = $2 WHERE id = $1', [id, before!.starts_at]);
      await notifyAttendees(id, 'event.rescheduled', { title: d.title, startsAt: d.startsAt });
    }
    if (before?.status === 'published' && new Date(d.startsAt) > new Date()) {
      const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? '').trim() === (b ?? '').trim();
      const tags = (a: string[]) => [...new Set(a)].sort().join();
      const fields: EventDetailField[] = [];
      if (!same(before.venue_name, d.venueName) || !same(before.city, d.city) || !same(before.address_private, d.addressPrivate)) fields.push('venue');
      if (tags(before.accessibility) !== tags(d.accessibility)) fields.push('accessibility');
      if (before.alcohol_free !== d.alcoholFree) fields.push('alcohol_free');
      await notifyDetailsChanged(id, d.title, fields);
    }
    await audit(u.id, moved ? 'event.rescheduled' : 'event.updated', { kind: 'event', id });
    return { ok: true, rescheduled: !!moved };
  });
  /**
   * Ways to attend (section 3): replace the event's options. Unchanged options keep their revision; a changed option
   * bumps it so members who chose it see exactly what changed. Removing every option returns to the legacy default.
   */
  app.put('/api/v1/organize/events/:id/attendance-options', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const id = (req.params as any).id; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const chk = await canEditEvent(id, u); if (!chk) return reply.code(404).send({ error: 'not_found' }); if (!chk.ok) return reply.code(403).send({ error: 'forbidden' });
    const p = z.object({ options: z.array(optionInputSchema).max(2), scope: z.enum(['this', 'future']).optional() }).strict().safeParse(req.body);
    if (!p.success) {
      const meeting = p.error.issues.some((i) => i.message === 'meeting_link');
      return reply.code(meeting ? 422 : 400).send(meeting ? { error: 'meeting_link', hint: 'Use the public event page' } : { error: 'invalid', issues: p.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    if (new Set(p.data.options.map((o) => o.mode)).size !== p.data.options.length) return reply.code(400).send({ error: 'duplicate_mode' });
    // An online-only occurrence has no place: it cannot offer an in-person option and must keep its online one.
    const fits = (city: string | null) => !(!city && p.data.options.some((o) => o.mode === 'in_person')) && !(!city && !p.data.options.some((o) => o.mode === 'online'));
    const geo = await one<{ city: string | null; series_id: string | null; starts_at: string }>('SELECT city, series_id, starts_at FROM events WHERE id = $1', [id]);
    if (!geo?.city && p.data.options.some((o) => o.mode === 'in_person')) return reply.code(400).send({ error: 'needs_place' });
    if (!geo?.city && !p.data.options.some((o) => o.mode === 'online')) return reply.code(400).send({ error: 'online_only_needs_option' });
    // Options live on each occurrence, so a single date can always differ (a per-date override). `scope: 'future'`
    // applies the same options to this and every later, not-cancelled date of the series the editor may change;
    // dates whose place does not fit (online-only vs in person) are skipped and reported, never forced.
    const targets: string[] = [id]; const skipped: string[] = [];
    if (p.data.scope === 'future' && geo?.series_id) {
      for (const s of await q<{ id: string; city: string | null }>(`SELECT id, city FROM events WHERE series_id = $1 AND id <> $2 AND starts_at > $3 AND status <> 'cancelled' ORDER BY starts_at LIMIT 200`, [geo.series_id, id, geo.starts_at])) {
        const ok = (await canEditEvent(s.id, u))?.ok;
        if (ok && fits(s.city)) targets.push(s.id); else skipped.push(s.id);
      }
    }
    const rows = await tx(async (c) => {
      const withdrawnBy: Record<string, string[]> = {};
      for (const evId of targets) {
        const keep = p.data.options.map((o) => o.mode);
        const withdrawn = await withdrawOptions(evId, keep, c as any);
        for (const o of p.data.options) {
          await c.query(`INSERT INTO event_attendance_options(event_id, mode, registration, action_url, cutoff_at, cutoff_tz, status, price_status, cost_min, currency, language, accessibility, access_note, source, checked_at, revision)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'organizer', now(), ${NEXT_REVISION_SQL('$1::uuid', '$2::text')})
            ON CONFLICT (event_id, mode) DO UPDATE SET registration = EXCLUDED.registration, action_url = EXCLUDED.action_url, cutoff_at = EXCLUDED.cutoff_at,
              cutoff_tz = EXCLUDED.cutoff_tz, status = EXCLUDED.status, price_status = EXCLUDED.price_status, cost_min = EXCLUDED.cost_min, currency = EXCLUDED.currency,
              language = EXCLUDED.language, accessibility = EXCLUDED.accessibility, access_note = EXCLUDED.access_note, source = 'organizer', checked_at = now(),
              revision = event_attendance_options.revision + CASE WHEN (event_attendance_options.registration, event_attendance_options.action_url, event_attendance_options.cutoff_at,
                event_attendance_options.status, event_attendance_options.price_status, event_attendance_options.cost_min, event_attendance_options.currency, event_attendance_options.language,
                event_attendance_options.accessibility, event_attendance_options.access_note) IS DISTINCT FROM (EXCLUDED.registration, EXCLUDED.action_url, EXCLUDED.cutoff_at, EXCLUDED.status,
                EXCLUDED.price_status, EXCLUDED.cost_min, EXCLUDED.currency, EXCLUDED.language, EXCLUDED.accessibility, EXCLUDED.access_note) THEN 1 ELSE 0 END,
              updated_at = now()`,
            [evId, o.mode, o.registration, o.actionUrl ?? null, o.cutoffAt ?? null, o.cutoffTz ?? null, o.status, o.priceStatus, o.costMin ?? null, o.currency?.toUpperCase() ?? null,
              o.language ?? null, o.accessibility, o.accessNote ?? null]);
        }
        withdrawnBy[evId] = withdrawn;
      }
      await audit(u.id, 'event.attendance_options', { kind: 'event', id }, { modes: p.data.options.map((o) => o.mode), withdrawn: withdrawnBy[id], applied: targets.length, skipped: skipped.length }, 'user', c as any);
      return (await c.query(`SELECT ${OPTION_COLS} FROM event_attendance_options WHERE event_id = $1 ORDER BY mode`, [id])).rows;
    });
    return { options: rows, applied: targets.length, skipped };
  });

  app.post('/api/v1/organize/events/:id/publication-review', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    if (!(await rateLimit(`publication-review:${u.id}`, 120, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const result = await tx(async c => {
      const snapshot = await publicationSnapshot(id, u, c);
      if (!snapshot || 'error' in snapshot) return snapshot;
      const { event, digest, ...rest } = snapshot;
      if (event.status !== 'draft' || new Date(event.starts_at) <= new Date()) return { error: 'not_publishable' };
      const review = token();
      const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
      await c.query('INSERT INTO idempotency_keys(user_id, key, response) VALUES ($1,$2,$3)',
        [u.id, `publish:${sha256(review)}`, { id, digest, expiresAt }]);
      return { review, expiresAt, event, ...rest };
    });
    if (!result) return reply.code(404).send({ error: 'not_found' });
    if ('error' in result) return reply.code(result.error === 'email_unverified' ? 403 : result.error === 'url_not_public' ? 422 : 409).send(result);
    return result;
  });

  app.post('/api/v1/organize/events/:id/publish', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const body = z.object({ review: z.string().length(43), rightsConfirmed: z.literal(true) }).strict().safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'review_required' });
    const key = `publish:${sha256(body.data.review)}`;
    const result = await tx(async c => {
      const stored = await one('SELECT response FROM idempotency_keys WHERE user_id = $1 AND key = $2 FOR UPDATE', [u.id, key], c);
      if (!stored || stored.response.id !== id) return { error: 'not_found' };
      const snapshot = await publicationSnapshot(id, u, c);
      if (!snapshot) return { error: 'not_found' };
      if ('error' in snapshot) return snapshot;
      const { event, digest, candidates } = snapshot;
      // An interrupted response may be retried, but a later withdrawal must never be reversed.
      if (stored.response.published) return event.status === 'published'
        ? { id, status: event.status, slug: event.slug, replayed: true } : { error: 'not_publishable' };
      if (digest !== stored.response.digest || new Date(stored.response.expiresAt) <= new Date()) return { error: 'draft_changed' };
      const published = await one(`UPDATE events SET status = 'published', last_verified_at = now(), updated_at = now()
        WHERE id = $1 AND status = 'draft' AND starts_at > clock_timestamp() RETURNING id, slug, status`, [id], c);
      if (!published) return { error: 'not_publishable' };
      await c.query(`UPDATE idempotency_keys SET response = response || '{"published":true}'::jsonb WHERE user_id = $1 AND key = $2`, [u.id, key]);
      await audit(u.id, 'event.published', { kind: 'event', id }, {
        rightsConfirmed: true, reviewedRevision: event.revision, digest, duplicateCandidates: candidates.length,
      }, 'user', c);
      return published;
    });
    if ('error' in result) return reply.code(result.error === 'not_found' ? 404 : result.error === 'email_unverified' ? 403 :
      result.error === 'url_not_public' ? 422 : 409).send(result);
    return result;
  });
  app.post('/api/v1/organize/events/:id/cancel', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await one(`UPDATE events SET status = 'cancelled', cancel_reason = $2, updated_at = now() WHERE id = $1 AND status = 'published' RETURNING title`, [id, p.data.reason]);
    if (!r) return reply.code(409).send({ error: 'not_cancellable' });
    const n = await notifyAttendees(id, 'event.cancelled', { title: r.title, reason: p.data.reason });
    await audit(u.id, 'event.cancelled', { kind: 'event', id }, { notified: n });
    return { ok: true, notified: n };
  });
  app.delete('/api/v1/organize/events/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const r = await one(`DELETE FROM events WHERE id = $1 AND status = 'draft' RETURNING id`, [id]);
    if (!r) return reply.code(409).send({ error: 'only_drafts_deletable' });
    await audit(u.id, 'event.draft_deleted', { kind: 'event', id });
    return { ok: true };
  });
  app.post('/api/v1/organize/events/:id/announce', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ body: z.string().trim().min(3).max(1000) }).safeParse(req.body); if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`announce:${id}`, 5, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const e = await one<{ title: string }>('SELECT title FROM events WHERE id = $1', [id]);
    await pool.query(`INSERT INTO posts(author_id, event_id, kind, body) VALUES ($1,$2,'announcement',$3)`, [u.id, id, p.data.body]);
    const n = await notifyAttendees(id, 'event.announcement', { title: e?.title, body: p.data.body.slice(0, 280) });
    await audit(u.id, 'event.announced', { kind: 'event', id }, { notified: n });
    return { ok: true, notified: n };
  });

  /* Volunteer roles */
  app.post('/api/v1/organize/events/:id/roles', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ title: z.string().trim().min(2).max(100), description: z.string().max(1000).default(''), shiftStart: z.string().datetime({ offset: true }).nullable().optional(),
      shiftEnd: z.string().datetime({ offset: true }).nullable().optional(), slots: z.number().int().min(1).max(500) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (p.data.shiftStart && p.data.shiftEnd && new Date(p.data.shiftEnd) <= new Date(p.data.shiftStart)) return reply.code(400).send({ error: 'shift_end_before_start' });
    return one('INSERT INTO volunteer_roles(event_id, title, description, shift_start, shift_end, slots) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [id, p.data.title, p.data.description, p.data.shiftStart ?? null, p.data.shiftEnd ?? null, p.data.slots]);
  });
  app.delete('/api/v1/organize/roles/:roleId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const r = await one<{ event_id: string }>('SELECT event_id FROM volunteer_roles WHERE id = $1', [(req.params as any).roleId]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(r.event_id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    await pool.query('DELETE FROM volunteer_roles WHERE id = $1', [(req.params as any).roleId]);
    return { ok: true };
  });

  app.patch('/api/v1/organize/roles/:roleId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { roleId } = req.params as any; if (!isUuid(roleId)) return reply.code(404).send({ error: 'not_found' });
    const r = await one<{ event_id: string; shift_start: string | null; shift_end: string | null }>('SELECT event_id, shift_start, shift_end FROM volunteer_roles WHERE id = $1', [roleId]);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(r.event_id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ title: z.string().trim().min(2).max(100).optional(), description: z.string().max(1000).optional(), slots: z.number().int().min(1).max(500).optional(),
      shiftStart: z.string().datetime({ offset: true }).nullable().optional(), shiftEnd: z.string().datetime({ offset: true }).nullable().optional() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const start = p.data.shiftStart !== undefined ? p.data.shiftStart : r.shift_start;
    const end = p.data.shiftEnd !== undefined ? p.data.shiftEnd : r.shift_end;
    if (start && end && new Date(end) <= new Date(start)) return reply.code(400).send({ error: 'shift_end_before_start' });
    const filled = (await one<{ n: number }>('SELECT count(*)::int n FROM volunteer_signups WHERE role_id = $1', [roleId]))!.n;
    // Never drop people who already signed up: slots cannot go below the current roster.
    if (p.data.slots != null && p.data.slots < filled) return reply.code(409).send({ error: 'slots_below_filled', filled });
    await pool.query(`UPDATE volunteer_roles SET title = coalesce($2, title), description = coalesce($3, description), slots = coalesce($4, slots), shift_start = $5, shift_end = $6 WHERE id = $1`,
      [roleId, p.data.title ?? null, p.data.description ?? null, p.data.slots ?? null, start, end]);
    if (filled && (p.data.shiftStart !== undefined || p.data.shiftEnd !== undefined)) {
      const ids = (await q<{ user_id: string }>('SELECT user_id FROM volunteer_signups WHERE role_id = $1', [roleId])).map((x) => x.user_id);
      const title = (await one<{ title: string }>('SELECT title FROM events WHERE id = $1', [r.event_id]))?.title ?? '';
      for (const uid of ids) await notify(uid, 'volunteer.shift_changed', { eventId: r.event_id, roleId, title });
    }
    return { ok: true };
  });
  app.put('/api/v1/organize/events/:id/volunteer-settings', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ shiftCap: z.number().int().min(1).max(20).nullable() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    await pool.query('UPDATE events SET volunteer_shift_cap = $2, updated_at = now() WHERE id = $1', [id, p.data.shiftCap]);
    return { ok: true, shiftCap: p.data.shiftCap };
  });
  /** Message only the event's volunteers (optionally one shift). In-app notice; contact details stay private. */
  app.post('/api/v1/organize/events/:id/volunteers/message', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ body: z.string().trim().min(3).max(1000), roleId: z.string().uuid().nullable().optional() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`vol-msg:${id}`, 10, 86400))) return reply.code(429).send({ error: 'rate_limited' });
    const ids = (await q<{ user_id: string }>(`SELECT DISTINCT s.user_id FROM volunteer_signups s JOIN volunteer_roles r ON r.id = s.role_id
      WHERE r.event_id = $1 AND ($2::uuid IS NULL OR r.id = $2)`, [id, p.data.roleId ?? null])).map((x) => x.user_id);
    const title = (await one<{ title: string }>('SELECT title FROM events WHERE id = $1', [id]))?.title ?? '';
    for (const uid of ids) await notify(uid, 'volunteer.message', { eventId: id, roleId: p.data.roleId ?? null, body: p.data.body, title });
    await audit(u.id, 'volunteer.message_sent', { kind: 'event', id }, { recipients: ids.length });
    return { ok: true, recipients: ids.length };
  });

  /* AI: event extraction (draft only — never publishes) */
  // Files (poster image or PDF) are processed in memory and never stored; image metadata is stripped first.
  app.post('/api/v1/organize/extract', { bodyLimit: 2 * 1024 * 1024 }, async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({
      text: z.string().max(12000).optional(), url: z.string().url().max(500).optional(),
      file: z.object({ name: z.string().max(200).optional(), mime: z.string().max(60), data_base64: z.string().max(1_960_000) }).optional(),
    }).refine((v) => v.text || v.url || v.file).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`extract:${u.id}`, 20, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    try {
      let prepared: PreparedFile | null = null;
      if (p.data.file) prepared = await prepareFile(p.data.file.mime, p.data.file.data_base64);
      const text = [p.data.text, prepared?.kind === 'pdf' ? prepared.text : ''].filter(Boolean).join('\n\n') || undefined;
      const r = await extractEventDraft({ text, url: p.data.url, images: prepared?.kind === 'image' ? [prepared.image as GatewayImage] : undefined }, u.id);
      const source = prepared ? (prepared.kind === 'pdf' ? 'pdf' : 'image') : p.data.url ? 'url' : 'text';
      await audit(u.id, 'agent.event_extracted', null, { uncertain: r.uncertain.length, source, metadataRemoved: prepared?.kind === 'image' ? prepared.metadataRemoved : undefined }, 'agent');
      return { ...r, source, file: prepared ? (prepared.kind === 'pdf' ? { kind: 'pdf', pages: prepared.pages } : { kind: 'image', metadataRemoved: prepared.metadataRemoved }) : null };
    } catch (e) {
      if (e instanceof IntakeError) return reply.code(400).send({ error: e.message });
      if (e instanceof AiUnavailable) return reply.code(503).send({ error: 'ai_unavailable' });
      if ((e as Error).message?.startsWith('fetch_')) return reply.code(400).send({ error: (e as Error).message });
      throw e;
    }
  });

  /* Social drafts (copy/export only — no auto-posting) */
  app.post('/api/v1/organize/events/:id/social', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as any; if (!isUuid(id)) return reply.code(404).send({ error: 'not_found' });
    const acc = await canEditEvent(id, u); if (!acc?.ok) return reply.code(404).send({ error: 'not_found' });
    const p = z.object({ platform: z.enum(['instagram', 'bluesky', 'linkedin', 'facebook', 'threads', 'tiktok']), locale: z.enum(['pt-PT', 'en', 'es']).default('pt-PT') }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const e = await one('SELECT id, slug, title, summary, starts_at, city, venue_name, org_id, status FROM events WHERE id = $1', [id]);
    if (!e.org_id) return reply.code(400).send({ error: 'org_required' });
    if (e.status !== 'published') return reply.code(409).send({ error: 'publish_first' });
    if (!(await rateLimit(`social:${u.id}`, 30, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    try {
      const d = await draftSocial(p.data.platform, { ...e, starts_at: new Date(e.starts_at).toISOString(), url: `${config.publicUrl}/events/${e.slug}` }, p.data.locale, u.id);
      const r = await one(`INSERT INTO social_drafts(org_id, author_id, event_id, platform, body, hashtags, alt_text) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, platform, body, hashtags, alt_text, status`,
        [e.org_id, u.id, id, p.data.platform, d.body, d.hashtags, d.alt_text ?? null]);
      await audit(u.id, 'agent.social_drafted', { kind: 'event', id }, { platform: p.data.platform }, 'agent');
      return r;
    } catch (err) {
      if (err instanceof AiUnavailable) return reply.code(503).send({ error: 'ai_unavailable' });
      throw err;
    }
  });
  app.patch('/api/v1/organize/social/:draftId', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ body: z.string().max(3000).optional(), status: z.enum(['draft', 'pending_approval', 'approved', 'exported']).optional(), plannedFor: z.string().datetime({ offset: true }).nullable().optional() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const d = await one<{ org_id: string | null }>('SELECT org_id FROM social_drafts WHERE id = $1', [(req.params as any).draftId]);
    if (!d || !d.org_id) return reply.code(404).send({ error: 'not_found' });
    const role = await orgRole(d.org_id, u.id);
    if (!ORG_EDIT.includes(role ?? '')) return reply.code(404).send({ error: 'not_found' });
    if (p.data.status === 'approved' && !['owner', 'admin'].includes(role!)) return reply.code(403).send({ error: 'approver_required' });
    await pool.query(`UPDATE social_drafts SET body = COALESCE($2, body), status = COALESCE($3, status), planned_for = CASE WHEN $4::boolean THEN $5 ELSE planned_for END,
      approved_by = CASE WHEN $3 = 'approved' THEN $6 ELSE approved_by END, updated_at = now() WHERE id = $1`,
      [(req.params as any).draftId, p.data.body ?? null, p.data.status ?? null, p.data.plannedFor !== undefined, p.data.plannedFor ?? null, u.id]);
    return { ok: true };
  });
}
