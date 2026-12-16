import type { FastifyInstance } from 'fastify';
import { createHmac, randomInt } from 'node:crypto';
import { z } from 'zod';
import { one, pool } from '../db.ts';
import { createSession } from '../auth.ts';
import { rateLimit, sha256, token, verifyPassword } from '../lib/security.ts';
import { reservedDemoEmail } from '../lib/demo.ts';
import { audit } from '../lib/audit.ts';

const number = /^\+[1-9]\d{7,14}$/;
const channel = z.enum(['sms','whatsapp']);
const start = z.object({channel, phone:z.string().regex(number), password:z.string().max(200).optional(), link:z.boolean()}).strict();
const finish = z.object({channel, ticket:z.string().min(24).max(128), code:z.string().regex(/^\d{6}$/)}).strict();

export function phoneEnabled(kind:'sms'|'whatsapp') {
  const e = process.env;
  if ((e.PHONE_HMAC_KEY?.length ?? 0)<32 || !/^\d{1,3}(,\d{1,3})*$/.test(e.PHONE_COUNTRY_CODES ?? '')) return false;
  if (kind==='sms') return e.SMS_VERIFIED==='true' && /^AC[0-9a-f]{32}$/i.test(e.TWILIO_ACCOUNT_SID ?? '') &&
    !!e.TWILIO_AUTH_TOKEN && number.test(e.TWILIO_FROM ?? '');
  return e.WHATSAPP_VERIFIED==='true' && !!e.WHATSAPP_TOKEN && /^\d+$/.test(e.WHATSAPP_PHONE_ID ?? '') &&
    /^v\d+\.\d+$/.test(e.WHATSAPP_GRAPH_VERSION ?? '') && !!e.WHATSAPP_AUTH_TEMPLATE && !!e.WHATSAPP_LANGUAGE;
}

function digest(value:string) {
  return createHmac('sha256',process.env.PHONE_HMAC_KEY!).update(value).digest('hex');
}
async function send(kind:'sms'|'whatsapp', phone:string, code:string) {
  const e = process.env;
  const opts = {method:'POST',redirect:'error',signal:AbortSignal.timeout(7000)} as const;
  if (kind==='sms') {
    const auth = Buffer.from(e.TWILIO_ACCOUNT_SID+':'+e.TWILIO_AUTH_TOKEN).toString('base64');
    return fetch('https://api.twilio.com/2010-04-01/Accounts/'+e.TWILIO_ACCOUNT_SID+'/Messages.json',{
      ...opts,headers:{Authorization:'Basic '+auth},
      body:new URLSearchParams({To:phone,From:e.TWILIO_FROM!,Body:'Verification code '+code+'. Valid for 5 minutes. Never share this code.'})
    });
  }
  const parameters = [{type:'text',text:code}];
  return fetch('https://graph.facebook.com/'+e.WHATSAPP_GRAPH_VERSION+'/'+e.WHATSAPP_PHONE_ID+'/messages',{
    ...opts,headers:{Authorization:'Bearer '+e.WHATSAPP_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to:phone.slice(1),type:'template',
      template:{name:e.WHATSAPP_AUTH_TEMPLATE,language:{code:e.WHATSAPP_LANGUAGE},
        components:[{type:'body',parameters},{type:'button',sub_type:'url',index:'0',parameters}]}})
  });
}

export function phoneRoutes(app:FastifyInstance, meFor:(id:string)=>Promise<unknown>) {
  app.post('/api/v1/auth/phone/start',async (req,reply)=>{
    const data = start.safeParse(req.body);
    if (!data.success || !phoneEnabled(data.data.channel)) return reply.code(400).send({error:'unavailable'});
    const {channel,phone,password,link} = data.data;
    if (!process.env.PHONE_COUNTRY_CODES!.split(',').some(c=>phone.startsWith('+'+c)))
      return reply.code(400).send({error:'unavailable'});
    const limited = ()=>reply.code(429).send({error:'rate_limited'});
    if (!await rateLimit('otp-ip:'+req.ip,8,900)) return limited();
    const u = req.user;
    if (link || u) {
      const row = u && await one("SELECT password_hash FROM users WHERE id=$1 AND account_type='real'",[u.id]);
      if (!u || !link || u.suspended_at || reservedDemoEmail(u.email) || !password || !row?.password_hash ||
          !await verifyPassword(password,row.password_hash)) return reply.code(403).send({error:'invalid_credentials'});
    }
    const subject = digest('phone:'+phone);
    if (!await rateLimit('otp-number:'+subject,3,900) || !await rateLimit('otp-global',100,3600)) return limited();
    const ticket = token(), code = String(randomInt(100000,1000000));
    const res = await send(channel,phone,code).catch(()=>null);
    if (!res?.ok) return reply.code(503).send({error:'unavailable'});
    await pool.query('DELETE FROM identity_requests WHERE expires_at<=now()');
    await pool.query('INSERT INTO identity_requests(digest,provider,session_id,nonce,verifier) VALUES ($1,$2,$3,$4,$5)',
      [sha256(ticket),channel,u?.session_id ?? null,subject,digest(ticket+':'+code)]);
    return {ticket};
  });
  app.post('/api/v1/auth/phone/finish',async (req,reply)=>{
    const data = finish.safeParse(req.body);
    const invalid = ()=>reply.code(401).send({error:'invalid_credentials'});
    if (!data.success || !phoneEnabled(data.data.channel)) return invalid();
    const {ticket,code,channel} = data.data;
    // Consume on the first attempt, including mistakes. Bind linking to the original session.
    const row = await one(`DELETE FROM identity_requests WHERE digest=$1 AND provider=$2 AND expires_at>now()
      AND session_id IS NOT DISTINCT FROM $3 RETURNING nonce, verifier`,[sha256(ticket),channel,req.user?.session_id ?? null]);
    if (!row || row.verifier!==digest(ticket+':'+code)) return invalid();
    const u = req.user;
    if (u) {
      if (u.suspended_at || reservedDemoEmail(u.email)) return invalid();
      const saved = await one(`INSERT INTO linked_identities(user_id,provider,subject_hash)
        SELECT id,'phone',$2 FROM users WHERE id=$1 AND account_type='real' AND suspended_at IS NULL
        ON CONFLICT DO NOTHING RETURNING user_id`,[u.id,row.nonce]);
      if (!saved) return invalid();
      await audit(u.id,'identity.linked',{kind:'user',id:u.id},{provider:'phone'});
      return {ok:true};
    }
    const user = await one(`SELECT u.id,u.email FROM users u JOIN linked_identities l ON u.id=l.user_id
      WHERE l.provider='phone' AND l.subject_hash=$1 AND u.account_type='real' AND u.suspended_at IS NULL`,[row.nonce]);
    if (!user || reservedDemoEmail(user.email)) return invalid();
    const csrf = await createSession(reply,user.id,req.headers['user-agent']);
    return {user:await meFor(user.id),csrf};
  });
}
