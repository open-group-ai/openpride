import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import { config } from '../config.ts';
import { one, pool, tx } from '../db.ts';
import { createSession, requireUser } from '../auth.ts';
import { rateLimit, sha256, token, verifyPassword } from '../lib/security.ts';
import { reservedDemoEmail } from '../lib/demo.ts';
import { audit } from '../lib/audit.ts';

const { hostname: rpID, origin } = new URL(config.publicUrl);
export const passkeysEnabled = config.cookieSecure && origin.startsWith('https://');
const cookie = '__Host-op_passkey';
const options = { path:'/', httpOnly:true, secure:true, sameSite:'strict' as const };

async function begin(reply:FastifyReply, challenge:string, session:string|null) {
  const raw = token();
  await pool.query('DELETE FROM passkey_challenges WHERE expires_at<=now()');
  await pool.query('INSERT INTO passkey_challenges(digest,challenge,session_id) VALUES ($1,$2,$3)',[sha256(raw),challenge,session]);
  reply.setCookie(cookie,raw,{ ...options, maxAge:300 });
  reply.header('Cache-Control','no-store');
}
async function consume(req:FastifyRequest, reply:FastifyReply, session:string|null) {
  reply.clearCookie(cookie,options);
  return (await one(`DELETE FROM passkey_challenges WHERE digest=$1 AND expires_at>now()
    AND session_id IS NOT DISTINCT FROM $2 RETURNING challenge`,[sha256(req.cookies[cookie] ?? ''),session]))?.challenge;
}

export function passkeyRoutes(app:FastifyInstance, meFor:(id:string)=>Promise<unknown>) {
  if (!passkeysEnabled) return;
  app.get('/api/v1/me/passkey',async (req,reply) => {
    const u = requireUser(req,reply); if (!u) return;
    const row = await one(`SELECT password_hash IS NOT NULL AS eligible, EXISTS(SELECT FROM passkeys WHERE user_id=$1) AS enrolled
      FROM users WHERE id=$1 AND account_type='real'`,[u.id]);
    return row ?? {eligible:false,enrolled:false};
  });
  app.delete('/api/v1/me/passkey',async (req,reply) => {
    const u = requireUser(req,reply); if (!u) return;
    const removed = await one('DELETE FROM passkeys WHERE user_id=$1 RETURNING user_id',[u.id]);
    if (removed) await audit(u.id,'passkey.removed',{kind:'user',id:u.id});
    return {ok:true};
  });
  app.post('/api/v1/me/passkey/options',async (req,reply) => {
    const u = requireUser(req,reply); if (!u) return;
    if (u.account_type !== 'real' || reservedDemoEmail(u.email)) return reply.code(403).send({error:'forbidden'});
    if (!await rateLimit('passkey:'+u.id,10,900)) return reply.code(429).send({error:'rate_limited'});
    const registration = await generateRegistrationOptions({rpID,rpName:'OpenPride',userID:Buffer.from(u.id),userName:u.email,
      authenticatorSelection:{residentKey:'required',userVerification:'required'}});
    await begin(reply,registration.challenge,u.session_id);
    return registration;
  });
  app.post('/api/v1/me/passkey',async (req,reply) => {
    const u = requireUser(req,reply); if (!u) return;
    const expectedChallenge = await consume(req,reply,u.session_id);
    const {password,response} = (req.body ?? {}) as any;
    const invalid = () => reply.code(400).send({error:'invalid_credentials'});
    if (!expectedChallenge || typeof password !== 'string' || password.length>200 || !response) return invalid();
    const user = await one("SELECT password_hash FROM users WHERE id=$1 AND account_type='real'",[u.id]);
    if (!user?.password_hash || !await verifyPassword(password,user.password_hash)) return invalid();
    const result = await verifyRegistrationResponse({response,expectedChallenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true}).catch(()=>null);
    if (!result?.verified || !result.registrationInfo) return invalid();
    const key = result.registrationInfo.credential;
    const saved = await tx(async c => {
      if (!await one('SELECT id FROM users WHERE id=$1 AND password_hash=$2 FOR UPDATE',[u.id,user.password_hash],c)) return false;
      const inserted = await one(`INSERT INTO passkeys(user_id,credential_id,public_key,counter) VALUES ($1,$2,$3,$4)
        ON CONFLICT DO NOTHING RETURNING user_id`,[u.id,key.id,Buffer.from(key.publicKey),key.counter],c);
      if (!inserted) return false;
      await audit(u.id,'passkey.added',{kind:'user',id:u.id},{},'user',c);
      return true;
    });
    if (!saved) return invalid();
    return {ok:true};
  });
  app.post('/api/v1/auth/passkey/options',async (req,reply) => {
    if (!await rateLimit('passkey-login:'+req.ip,30,900)) return reply.code(429).send({error:'rate_limited'});
    const login = await generateAuthenticationOptions({rpID,userVerification:'required'});
    await begin(reply,login.challenge,null);
    return login;
  });
  app.post('/api/v1/auth/passkey',async (req,reply) => {
    const expectedChallenge = await consume(req,reply,null);
    const response = req.body as any;
    const invalid = () => reply.code(401).send({error:'invalid_credentials'});
    if (!expectedChallenge || typeof response?.id !== 'string') return invalid();
    const row = await one(`SELECT k.*,u.email FROM passkeys k JOIN users u ON u.id=k.user_id
      WHERE credential_id=$1 AND u.account_type='real' AND u.suspended_at IS NULL`,[response.id]);
    if (!row || reservedDemoEmail(row.email) || response.response?.userHandle !== Buffer.from(row.user_id).toString('base64url')) return invalid();
    const result = await verifyAuthenticationResponse({response,expectedChallenge,expectedOrigin:origin,expectedRPID:rpID,
      requireUserVerification:true,credential:{id:row.credential_id,publicKey:new Uint8Array(row.public_key),counter:row.counter}}).catch(()=>null);
    if (!result?.verified || !await one(`UPDATE passkeys SET counter=$1 WHERE credential_id=$2 AND counter=$3 AND user_id=$4 RETURNING user_id`,
      [result.authenticationInfo.newCounter,row.credential_id,row.counter,row.user_id])) return invalid();
    const csrf = await createSession(reply,row.user_id,req.headers['user-agent']);
    return {user:await meFor(row.user_id),csrf};
  });
}
