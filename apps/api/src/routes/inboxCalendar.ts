import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireUser } from '../auth.ts';
import { config } from '../config.ts';
import { one, pool } from '../db.ts';
import type { Draft } from '../lib/capture.ts';
import { isSeasonSource } from '../lib/season.ts';
import { rateLimit, sha256, token } from '../lib/security.ts';

const callback = '/api/v1/me/inbox/google/callback';
const scope = 'https://www.googleapis.com/auth/calendar.events.owned';
const cookie = '__Host-op_calendar';
const options = { secure:true, httpOnly:true, sameSite:'lax' as const, path:'/' };

// Separate from organizer imports. Never persist member access or refresh tokens.
export function calendarClient() {
  const client_id = process.env.GOOGLE_INBOX_CLIENT_ID?.trim();
  const client_secret = process.env.GOOGLE_INBOX_CLIENT_SECRET?.trim();
  const origin = new URL(config.publicUrl).origin;
  if (config.cookieSecure && origin.startsWith('https://') && client_id && client_secret &&
      process.env.GOOGLE_INBOX_VERIFIED === 'true') return {client_id,client_secret,redirect_uri:origin+callback};
}

async function event(user:string, id:string, revision:number) {
  const row = await one<{facts:Draft;source_url:string|null}>(
    'SELECT facts,source_url FROM private_inbox WHERE user_id=$1 AND id=$2 AND revision=$3',[user,id,revision]);
  if (!row || row.facts.cancelled || !row.facts.title) return;
  const {title,venue,starts_at:start,ends_at:end} = row.facts;
  if (!start) return;
  const common = {id:sha256('calendar:'+user+':'+id),summary:title,location:venue || undefined,visibility:'private'};
  const last = end || start;
  if (isSeasonSource(row.source_url) && /^2027-\d\d-\d\d$/.test(start) && /^2027-\d\d-\d\d$/.test(last) && last>=start && Number.isFinite(Date.parse(last)))
    return {...common,start:{date:start},end:{date:new Date(Date.parse(last)+86400000).toISOString().slice(0,10)}};
  const timed = (s:string) => /(Z|[+-]\d\d:?\d\d)$/.test(s) && Number.isFinite(Date.parse(s));
  if (!timed(start) || (end && (!timed(end) || Date.parse(end)<=Date.parse(start)))) return;
  return {...common,start:{dateTime:new Date(start).toISOString()},
    end:{dateTime:new Date(end ? Date.parse(end) : Date.parse(start)+7200000).toISOString()}};
}

export function inboxCalendarRoutes(app:FastifyInstance) {
  app.post('/api/v1/me/inbox/:id/google',async (req,reply)=>{
    const user = requireUser(req,reply);
    if (!user) return;
    const client = calendarClient();
    if (!client) return reply.code(404).send({error:'unavailable'});
    const params = z.object({id:z.uuid()}).safeParse(req.params);
    const body = z.object({revision:z.int().positive().max(2147483647)}).strict().safeParse(req.body);
    if (!params.success || !body.success) return reply.code(400).send({error:'invalid'});
    if (!await rateLimit('calendar:'+user.id,20,900)) return reply.code(429).send({error:'rate_limited'});
    const {id} = params.data, {revision} = body.data;
    if (!await event(user.id,id,revision)) return reply.code(409).send({error:'changed'});
    const state = token(), binding = token(), verifier = token(48);
    await pool.query('DELETE FROM identity_requests WHERE expires_at<=now()');
    await pool.query(`INSERT INTO identity_requests(digest,provider,session_id,nonce,verifier)
      VALUES ($1,'calendar',$2,$3,$4)`,[sha256(binding+':'+state),user.session_id,id+':'+revision,verifier]);
    reply.setCookie(cookie,binding,{...options,maxAge:300});
    return {url:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
      client_id:client.client_id,redirect_uri:client.redirect_uri,response_type:'code',scope,state,
      access_type:'online',prompt:'select_account consent',code_challenge_method:'S256',
      code_challenge:createHash('sha256').update(verifier).digest('base64url')
    })};
  });

  app.get(callback,async (req,reply)=>{
    reply.header('Referrer-Policy','no-referrer');
    const finish = (result='failed') => reply.redirect('/me/inbox?calendar='+result);
    const user = req.user, client = calendarClient(), binding = req.cookies[cookie];
    const query = z.object({state:z.string().length(43),code:z.string().optional()}).safeParse(req.query);
    if (!user || user.suspended_at || !client || !binding || !query.success) return finish();
    const attempt = await one<{nonce:string;verifier:string}>(`DELETE FROM identity_requests
      WHERE digest=$1 AND session_id=$2 AND provider='calendar' AND expires_at>now() RETURNING nonce,verifier`,
      [sha256(binding+':'+query.data.state),user.session_id]);
    if (!attempt) return finish();
    reply.clearCookie(cookie,options);
    if (!query.data.code) return finish();
    const [id,revision] = attempt.nonce.split(':');
    try {
      const response = await fetch('https://oauth2.googleapis.com/token',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        body:new URLSearchParams({...client,grant_type:'authorization_code',code:query.data.code,code_verifier:attempt.verifier})
      });
      if (!response.ok) return finish();
      const grant = z.object({access_token:z.string().min(1),scope:z.string()}).parse(await response.json());
      if (!grant.scope.split(' ').includes(scope)) return finish();
      const item = await event(user.id,id,Number(revision));
      if (!item) return finish();
      const result = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),body:JSON.stringify(item),
        headers:{Authorization:'Bearer '+grant.access_token,'Content-Type':'application/json'}
      });
      return finish(result.ok?'saved':result.status===409?'duplicate':'failed');
    } catch { return finish(); }
  });
}
