import type { FastifyInstance } from 'fastify';
import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose';
import { config } from '../config.ts';
import { one, pool, tx } from '../db.ts';
import { createSession, requireUser } from '../auth.ts';
import { rateLimit, sha256, token, verifyPassword } from '../lib/security.ts';
import { reservedDemoEmail } from '../lib/demo.ts';
import { audit } from '../lib/audit.ts';

// Only the development back channel uses the TLS-verifying loopback relay.
const identityServer = config.env === 'development' && process.env.OPENIDENTITY_DEV_RELAY === '1'
  ? 'http://127.0.0.1:944' : 'https://openidentity.run';

const providers = {
  instagram: {
    authorize: 'https://www.instagram.com/oauth/authorize',
    exchange: 'https://api.instagram.com/oauth/access_token',
    scope: 'instagram_business_basic',
  },
  meta: {
    authorize: 'https://www.facebook.com/v27.0/dialog/oauth',
    exchange: 'https://graph.facebook.com/v27.0/oauth/access_token',
    scope: 'public_profile',
  },
  openidentity: {
    issuer: ['https://openidentity.run'],
    authorize: 'https://openidentity.run/oauth/consent',
    exchange: identityServer + '/oauth/token',
    algorithms: ['EdDSA','ES256'],
    keys: createRemoteJWKSet(new URL(identityServer + '/jwks.json')),
  },
  google: {
    algorithms: ['RS256'],
    issuer: ['https://accounts.google.com','accounts.google.com'],
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    exchange: 'https://oauth2.googleapis.com/token',
    keys: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  },
  apple: {
    algorithms: ['RS256'],
    issuer: ['https://appleid.apple.com'],
    authorize: 'https://appleid.apple.com/auth/authorize',
    exchange: 'https://appleid.apple.com/auth/token',
    keys: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
  },
};
const origin = new URL(config.publicUrl).origin;
const path = '/api/v1/auth/identity/:provider';
const cookie = '__Host-op_identity';
const options = {path:'/', secure:true, httpOnly:true, sameSite:'lax' as const};

export function configured(name:string) {
  if (!config.cookieSecure || !origin.startsWith('https://') || (name !== 'openidentity' && name !== 'google' && name !== 'apple' && name !== 'meta' && name !== 'instagram')) return;
  const prefix = (name === 'instagram' || name === 'meta' ? 'OAUTH_' : 'OIDC_')+name.toUpperCase();
  const id = process.env[prefix+'_CLIENT_ID']?.trim();
  const secret = process.env[prefix+'_CLIENT_SECRET']?.trim();
  if (!id || !secret || process.env[prefix+'_VERIFIED'] !== 'true') return;
  if (name === 'apple') {
    try {
      const claims = decodeJwt(secret);
      if (claims.sub !== id || claims.aud !== 'https://appleid.apple.com' ||
          typeof claims.exp !== 'number' || claims.exp <= Date.now()/1000 + 300) return;
    } catch { return; }
  }
  return {...providers[name],id,secret,redirect:origin+path.replace(':provider',name)+'/callback'};
}

async function exchange(p:NonNullable<ReturnType<typeof configured>>, code:string, nonce:string, verifier:string) {
  const body = new URLSearchParams({client_id:p.id,client_secret:p.secret,code,
    redirect_uri:p.redirect,grant_type:'authorization_code'});
  if (verifier) body.set('code_verifier',verifier);
  if ('scope' in p) {
    const instagram = p.scope === 'instagram_business_basic';
    const form = new FormData();
    body.forEach((value,key)=>form.set(key,value));
    const options = {redirect:'error' as const,signal:AbortSignal.timeout(8000)};
    const result = await fetch(p.exchange,{...options,method:'POST',body:instagram ? form : body});
    if (!result.ok) return;
    const response = await result.json() as {access_token?:string,data?:{access_token:string}[]};
    const access = instagram ? response.data?.[0]?.access_token ?? response.access_token : response.access_token;
    if (typeof access !== 'string' || !access) return;
    // Fetch the provider's canonical string ID to avoid rounding large numeric IDs.
    const endpoint = instagram ? 'https://graph.instagram.com/v27.0/me?fields=user_id'
      : 'https://graph.facebook.com/v27.0/me?fields=id';
    const me = await fetch(endpoint,{...options,headers:{Authorization:'Bearer '+access}});
    if (!me.ok) return;
    const profile = await me.json() as Record<string,unknown>;
    const subject = profile[instagram ? 'user_id' : 'id'];
    if (typeof subject !== 'string' || !/^[1-9][0-9]{0,31}$/.test(subject)) return;
    return sha256(p.id+':'+subject);
  }
  const r = await fetch(p.exchange,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(6000)});
  if (!r.ok) return;
  const {id_token} = await r.json() as {id_token:string};
  return verifyIdentity(p,id_token,nonce);
}

async function verifyIdentity(p:NonNullable<ReturnType<typeof configured>>, id_token:string, nonce:string, presenter=p.id) {
  if (!('keys' in p)) return;
  const {payload} = await jwtVerify(id_token,p.keys,{algorithms:p.algorithms,issuer:p.issuer,audience:p.id,
    requiredClaims:['exp','iat','sub','nonce'],maxTokenAge:300});
  if (payload.nonce !== nonce || !payload.sub || payload.sub.length > 255 || payload.aud !== p.id ||
      (payload.azp !== undefined && payload.azp !== presenter && payload.azp !== p.id)) return;
  // Never link by email, create a user or persist the provider token.
  return sha256(payload.sub);
}

function linkedUser(provider:string, subject:string) {
  return one(`SELECT u.id,u.email FROM users u JOIN linked_identities l ON u.id=l.user_id
      WHERE l.provider=$1 AND l.subject_hash=$2 AND u.account_type='real' AND u.suspended_at IS NULL`,[provider,subject]);
}

export function native(provider:string) {
  if (provider !== 'google' && provider !== 'apple') return;
  const p = configured(provider);
  if (!p) return;
  const client = process.env[provider === 'apple' ? 'OIDC_APPLE_BUNDLE_ID' : 'OIDC_GOOGLE_ANDROID_CLIENT_ID']?.trim();
  if (!client || process.env['OIDC_'+provider.toUpperCase()+'_NATIVE_VERIFIED'] !== 'true') return;
  return {...p,id:provider==='apple' ? client : p.id,presenter:client};
}

type Params = {provider:string};
export function identityRoutes(app:FastifyInstance, meFor:(id:string)=>Promise<unknown>) {
  // Native tokens are accepted only for an already linked subject in the same provider project.
  app.post<{Params:Params}>(path+'/native/options',async (req,reply)=>{
    const provider = req.params.provider;
    const p = native(provider);
    if (!p || req.user) return reply.code(404).send({error:'unavailable'});
    if (!await rateLimit('native:'+req.ip,30,900)) return reply.code(429).send({error:'rate_limited'});
    const ticket = token(), nonce = token();
    await pool.query('DELETE FROM identity_requests WHERE expires_at<=now()');
    await pool.query("INSERT INTO identity_requests(digest,provider,nonce,verifier) VALUES ($1,$2,$3,'')",
      [sha256(ticket),'native:'+provider,nonce]);
    return {ticket,nonce,clientId:p.id};
  });
  app.post<{Params:Params,Body:{ticket?:string,idToken?:string}}>(path+'/native',async (req,reply)=>{
    const provider = req.params.provider;
    const p = native(provider);
    const invalid = () => reply.code(401).send({error:'invalid_credentials'});
    const {ticket,idToken} = req.body ?? {};
    if (!p || req.user || typeof ticket !== 'string' || typeof idToken !== 'string' || idToken.length>16384) return invalid();
    const attempt = await one(`DELETE FROM identity_requests WHERE digest=$1 AND provider=$2
      AND expires_at>now() RETURNING nonce`,[sha256(ticket),'native:'+provider]);
    if (!attempt) return invalid();
    const subject = await verifyIdentity(p,idToken,attempt.nonce,p.presenter).catch(()=>null);
    const user = subject && await linkedUser(provider,subject);
    if (!user || reservedDemoEmail(user.email)) return invalid();
    const csrf = await createSession(reply,user.id,req.headers['user-agent']);
    return {user:await meFor(user.id),csrf};
  });
  app.get('/api/v1/me/identities',async (req,reply)=>{
    const u = requireUser(req,reply); if (!u) return;
    const row = await one(`SELECT ARRAY(SELECT provider FROM linked_identities WHERE user_id=$1) AS linked
      FROM users WHERE id=$1 AND account_type='real' AND password_hash IS NOT NULL`,[u.id]);
    return row ?? {linked:null};
  });
  app.delete<{Params:Params}>('/api/v1/me/identities/:provider',async (req,reply)=>{
    const u = requireUser(req,reply); if (!u) return;
    const provider = req.params.provider;
    const row = await one('DELETE FROM linked_identities WHERE user_id=$1 AND provider=$2 RETURNING user_id',[u.id,provider]);
    if (row) await audit(u.id,'identity.removed',{kind:'user',id:u.id},{provider});
    return {ok:true};
  });
  app.post<{Params:Params,Body:{link?:boolean,password?:string}}>(path,async (req,reply)=>{
    const provider = req.params.provider;
    const p = configured(provider);
    if (!p) return reply.code(404).send({error:'unavailable'});
    if (!await rateLimit('identity:'+req.ip,20,900)) return reply.code(429).send({error:'rate_limited'});
    const u = req.user;
    if (req.body?.link === true || u) {
      const password = req.body?.password;
      const row = u && await one("SELECT password_hash FROM users WHERE id=$1 AND account_type='real'",[u.id]);
      if (!u || u.suspended_at || req.body?.link !== true || !row?.password_hash || reservedDemoEmail(u.email) ||
          typeof password !== 'string' || password.length > 200 || !await verifyPassword(password,row.password_hash))
        return reply.code(403).send({error:'invalid_credentials'});
    }
    const binding = token(), state = token(), nonce = token(), verifier = provider === 'openidentity' || provider === 'google' ? token() : '';
    await pool.query('DELETE FROM identity_requests WHERE expires_at<=now()');
    await pool.query('INSERT INTO identity_requests(digest,provider,session_id,nonce,verifier) VALUES ($1,$2,$3,$4,$5)',
      [sha256(binding+':'+state),provider,u?.session_id ?? null,nonce,verifier]);
    reply.setCookie(cookie,binding,{...options,maxAge:300});
    const params = new URLSearchParams({client_id:p.id,redirect_uri:p.redirect,response_type:'code',state,nonce});
    if ('scope' in p) {
      params.delete('nonce');
      params.set('scope',p.scope);
    }
    if (verifier) {
      params.set('scope','openid');
      if (provider === 'openidentity') params.set('app_name','OpenPride');
      if (provider === 'google') params.set('prompt','select_account');
      params.set('code_challenge_method','S256');
      params.set('code_challenge',Buffer.from(sha256(verifier),'hex').toString('base64url'));
    }
    return {url:p.authorize+'?'+params};
  });
  app.get<{Params:Params,Querystring:{state?:string,code?:string}}>(path+'/callback',async (req,reply)=>{
    reply.header('Referrer-Policy','no-referrer');
    const provider = req.params.provider;
    const p = configured(provider);
    const u = req.user;
    const failure = () => reply.redirect((u ? '/me/privacy' : '/signin')+'?identity=failed');
    const {state,code} = req.query;
    const binding = req.cookies[cookie];
    if (!binding || !p || typeof state !== 'string' || typeof code !== 'string') return failure();
    const attempt = await one(`DELETE FROM identity_requests WHERE digest=$1 AND provider=$2
      AND session_id IS NOT DISTINCT FROM $3 AND expires_at>now() RETURNING nonce,verifier`,
      [sha256(binding+':'+state),provider,u?.session_id ?? null]);
    if (!attempt) return failure();
    reply.clearCookie(cookie,options);
    const subject = await exchange(p,code,attempt.nonce,attempt.verifier).catch(()=>null);
    if (!subject) return failure();
    if (u) {
      const linked = await tx(async c=>{
        if (!await one(`SELECT u.id FROM users u JOIN sessions s ON u.id=s.user_id
          WHERE u.id=$1 AND s.id=$2 AND s.revoked_at IS NULL AND s.expires_at>now()
          AND u.account_type='real' AND u.suspended_at IS NULL FOR UPDATE`,[u.id,u.session_id],c)) return false;
        const saved = await one(`INSERT INTO linked_identities(user_id,provider,subject_hash)
          VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING user_id`,[u.id,provider,subject],c);
        if (!saved) return false;
        await audit(u.id,'identity.added',{kind:'user',id:u.id},{provider},'user',c);
        return true;
      });
      return linked ? reply.redirect('/me/privacy') : failure();
    }
    const user = await linkedUser(provider,subject);
    if (!user || reservedDemoEmail(user.email)) return failure();
    await createSession(reply,user.id,req.headers['user-agent']);
    return reply.redirect('/me');
  });
}
