import { queueInboxHooks } from './planHooks.ts';
import { isSeasonSource } from './season.ts';
import { findPrivateAccess, nightOf } from '@openpride/shared';
import { addPlanItem } from '../routes/plans.ts';
import { placeZone, toInstant } from '../routes/captures.ts';
import { posterFacts } from './poster.ts';
import { z } from 'zod';
import { config } from '../config.ts';
import { one, q, tx } from '../db.ts';
import { captureFetcher } from '../routes/captures.ts';
import { CaptureError, emptyDraft, normalizeCaptureUrl, readSource, type Draft } from './capture.ts';
import { parseIcs } from './sourceImport.ts';
import { rateLimit, sha256 } from './security.ts';

export const inboxInput = z.object({
  idempotencyKey: z.uuid(),
  kind: z.enum(['link','invite','ics','poster']),
  value: z.string().trim().min(1).max(64000),
}).strict();

export function extractPrivate(kind: 'invite'|'poster'|'ics', value: string): Draft {
  const facts = emptyDraft();
  if (kind === 'ics') {
    const [event] = parseIcs(value, 'UTC', 'community');
    if (!event || event.issues?.length) throw new CaptureError('invalid_calendar');
    // An all-day event has dates, not times: keep them as dates (last day included) so no time zone can shift them.
    const day = (iso: string, back = 0) => new Date(Date.parse(iso) - back).toISOString().slice(0,10);
    const last = event.allDay && event.endsAt ? day(event.endsAt,86400000) : null;
    return { ...facts, title: event.title, starts_at: event.allDay ? day(event.startsAt) : event.startsAt,
      ends_at: event.allDay ? (last && last > day(event.startsAt) ? last : null) : event.endsAt,
      timezone: event.allDay ? null : event.timezone, venue: event.venue, cancelled: event.cancelled };
  }
  const lines = value.split(/[\r\n]+/).map(line => line.trim()).filter(Boolean);
  facts.title = lines[0].slice(0,200);
  const field = (pattern: RegExp) => lines.map(line => line.match(pattern)?.[1]?.trim().slice(0,200)).find(Boolean) ?? null;
  facts.venue = field(/^(?:venue|location|local|lugar|onde|dónde):\s*(.+)/i);
  facts.price = field(/^(?:price|preço|precio):\s*(.+)/i);
  facts.accessibility = field(/^(?:accessibility|acessibilidade|accesibilidad):\s*(.+)/i);
  const at = field(/\b(\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d))\b/);
  if (at && Number.isFinite(Date.parse(at))) {
    facts.starts_at = new Date(at).toISOString();
    facts.timezone = at.endsWith('Z') ? 'UTC' : at.slice(-6);
  }
  return facts;
}

const columns = 'id,kind,source_url,facts,revision,created_at,check_after,plan_id';
export async function listPrivate(user: string, focus: string | null = null) {
  return { items: await q(`SELECT ${columns} FROM private_inbox WHERE user_id=$1 ORDER BY (id=$2::uuid) DESC, created_at DESC LIMIT 50`, [user, focus]) };
}

export async function addPrivate(user: string, input: z.infer<typeof inboxInput>, mime?: string) {
  const {kind,value,idempotencyKey} = input;
  const digest = sha256((mime ?? '') + kind + ':' + value);
  const lookup = () => one<{id:string;digest:string}>('SELECT id,digest FROM private_inbox WHERE user_id=$1 AND request_id=$2',[user,idempotencyKey]);
  let row = await lookup();
  if (!row) {
    if (!await rateLimit('private-add:'+user, 40, 3600)) throw new CaptureError('rate_limited');
    const url = kind === 'link' ? normalizeCaptureUrl(value).url : null;
    const watch = !!url && config.features.captureFetch;
    const facts = kind === 'link' ? (watch ? (await readSource(url!, captureFetcher()))?.draft : null) ?? emptyDraft()
      : mime ? await posterFacts(user,mime,value) : extractPrivate(kind, value);
    row = await tx(async c => {
      if (isSeasonSource(url)) {
        // Serialize follows per member without holding locks during a network request.
        await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['follow:'+user+url]);
        const prior = await one<{id:string;digest:string}>(`SELECT id,digest FROM private_inbox
          WHERE user_id=$1 AND (request_id=$2 OR source_url=$3)
          ORDER BY (request_id=$2) DESC LIMIT 1`,[user,idempotencyKey,url],c);
        if (prior) return prior;
      }
      return one<{id:string;digest:string}>(`INSERT INTO private_inbox(user_id,request_id,digest,kind,source_url,facts,check_after)
        VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN now()+interval '1 hour' END)
        ON CONFLICT (user_id,request_id) DO NOTHING RETURNING id,digest`, [user,idempotencyKey,digest,kind,url,facts,watch],c);
    });
    if (!row) row = await lookup();
  }
  if (!row || row.digest !== digest) throw new CaptureError('key_conflict');
  return { id: row.id };
}

export async function refreshPrivate() {
  if (!config.features.captureFetch) return;
  const due = await q<{id:string;user_id:string;source_url:string;facts:Draft;revision:number}>(`
    UPDATE private_inbox SET check_after=now()+interval '1 hour' WHERE id IN
      (SELECT id FROM private_inbox WHERE check_after<=now() ORDER BY check_after LIMIT 20 FOR UPDATE SKIP LOCKED)
    RETURNING id,user_id,source_url,facts,revision`);
  for (const item of due) {
    const source = await readSource(item.source_url,captureFetcher()).catch(() => null);
    if (!source || (!source.draft.starts_at && !source.draft.cancelled)) continue;
    const fields = (['starts_at','ends_at','timezone','venue','price','currency','is_free','cancelled'] as const)
      .filter(key => item.facts[key] !== source.draft[key]);
    if (!fields.length) continue;
    await tx(async c => {
      const changed = await one<{revision:number}>(`UPDATE private_inbox SET facts=$1, revision=revision+1
        WHERE id=$2 AND user_id=$3 AND revision=$4 RETURNING revision`, [source.draft,item.id,item.user_id,item.revision],c);
      if (changed) await queueInboxHooks(c,item.user_id,item.id);
      if (changed) await c.query(`INSERT INTO notifications(user_id,kind,payload) VALUES($1,'inbox.changed',$2)`,
        [item.user_id,{ itemId:item.id, revision:changed.revision, fields }]);
    });
  }
}

const isDay = (v: string|null) => !!v && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v));
/** The plan's dates, on the event's own calendar. A night that ends before 05:00 belongs to the evening it began. */
export function planDates(d: Pick<Draft,'starts_at'|'ends_at'>, startsAt: string|null, endsAt: string|null, timezone: string) {
  if (isDay(d.starts_at)) return { from:d.starts_at, to:isDay(d.ends_at) && d.ends_at! > d.starts_at! ? d.ends_at : d.starts_at };
  if (!startsAt) return { from:null, to:null };
  const from = new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(startsAt));
  const end = endsAt ? nightOf(Date.parse(endsAt),timezone) : from;
  return { from, to:end > from ? end : from };
}

export async function actOnPrivate(user: string,id: string,action: 'plan'|'suggest', viewerZone?: string) {
  return tx(async c => {
    const item = await one<{facts:Draft;source_url:string|null;plan_id:string|null}>(
      'SELECT facts,source_url,plan_id FROM private_inbox WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,user],c);
    if (!item) return null;
    if (action === 'suggest') {
      const url = normalizeCaptureUrl(item.source_url).url;
      if (new URL(url).search) throw new CaptureError('private_url');
      await c.query('INSERT INTO source_suggestions(public_url) VALUES($1) ON CONFLICT DO NOTHING',[url]);
      return { suggested:true };
    }
    if (item.plan_id) return { planId:item.plan_id };
    const d = item.facts;
    const title = (d.title || item.source_url && new URL(item.source_url).hostname || '').slice(0,120);
    const range = isSeasonSource(item.source_url) ? [d.starts_at,d.ends_at,d.timezone].filter(Boolean).join(' · ') : null;
    const note = [title,d.venue,d.city,range,item.source_url].filter(Boolean).join('\n').slice(0,1000);
    if (!title || d.cancelled || findPrivateAccess(note)) throw new CaptureError('invalid');
    const startsAt = toInstant(d.starts_at,d.timezone);
    const end = toInstant(d.ends_at,d.timezone);
    const endsAt = startsAt && end && end>startsAt ? end : null;
    // Without a named zone, use the member's own for the calendar date.
    const timezone = placeZone(d.timezone) ?? viewerZone ?? null;
    const {from,to} = planDates(d,startsAt,endsAt,timezone ?? 'Europe/Lisbon');
    const plan = await one<{id:string}>('INSERT INTO plans(owner_id,title,notes,starts_on,ends_on) VALUES($1,$2,$3,$4,$5) RETURNING id',[user,title,'',from,to],c);
    await addPlanItem(plan!.id,user,{kind:'note',note,startsAt,endsAt,venue:[d.venue,d.city].filter(Boolean).join(', '),timezone},c);
    await c.query('UPDATE private_inbox SET plan_id=$1 WHERE id=$2',[plan!.id,id]);
    return { planId:plan!.id };
  });
}
