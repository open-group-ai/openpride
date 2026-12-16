import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { SignJWT } from 'jose';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const origin = 'https://local.example';
process.env.PUBLIC_URL = origin;
process.env.COOKIE_SECURE = 'true';
process.env.OPENPRIDE_ENV = 'test';

test('explicit provider links require session, password, browser binding and a fresh signed identity', {skip:!enabled}, async t=>{
  const {pool} = await import('../src/db.ts');
  const {token,sha256,hashPassword} = await import('../src/lib/security.ts');
  await (await import('../src/migrate.ts')).migrate();
  const app = await (await import('../src/server.ts')).buildServer();
  const password = token(), csrf = token(), hash = await hashPassword(password);
  const users:string[] = [];
  t.after(async ()=>{
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[users]);
    await app.close();
  });
  async function account() {
    const session = token();
    const {id} = (await pool.query(`INSERT INTO users(email,password_hash,display_name,account_type)
      VALUES ($1,$2,'Test','real') RETURNING id`,[token()+'@example.invalid',hash])).rows[0];
    users.push(id);
    await pool.query("INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES ($1,$2,$3,now()+interval '1 hour')",[sha256(session),id,csrf]);
    return '__Host-op_session='+session;
  }
  await pool.query("DELETE FROM rate_limits WHERE bucket IN ('identity:127.0.0.1','native:127.0.0.1')");
  const first = await account(), second = await account();
  const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048});
  const ec = generateKeyPairSync('ec',{namedCurve:'P-256'});
  const methods = async ()=>(await app.inject('/api/v1/auth/methods')).json();
  let socialId:unknown;
  let jwt = '', challenge = '';
  t.mock.method(globalThis,'fetch',async (url:URL|string, opts:RequestInit)=>{
    if (String(url)==='https://openidentity.run/jwks.json') return Response.json({keys:[{...ec.publicKey.export({format:'jwk'}),kid:'one'}]});
    if (String(url).endsWith('/certs') || String(url).endsWith('/keys'))
      return Response.json({keys:[{...publicKey.export({format:'jwk'}),kid:'one'}]});
    if (/instagram|facebook/.test(String(url))) {
      if (String(url).includes('/me?')) {
        assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer temporary');
        return Response.json({[String(url).includes('instagram')?'user_id':'id']:socialId});
      }
      assert.equal(opts.body instanceof FormData,String(url).includes('instagram'));
      const data = {access_token:'temporary'};
      return Response.json(opts.body instanceof FormData ? {data:[data]} : data);
    }
    const body = opts.body as URLSearchParams;
    if (challenge) assert.equal(Buffer.from(sha256(body.get('code_verifier')!),'hex').toString('base64url'),challenge);
    return Response.json({id_token:jwt});
  });
  for (const provider of ['openidentity','google','apple','meta','instagram']) {
    await pool.query("DELETE FROM rate_limits WHERE bucket='identity:127.0.0.1'");
    const social = provider==='meta' || provider==='instagram';
    const prefix = (social?'OAUTH_':'OIDC_')+provider.toUpperCase();
    const id = token(), subject = token();
    const shared = provider==='openidentity';
    const issuer = shared ? 'https://openidentity.run' : provider==='google' ? 'https://accounts.google.com' : 'https://appleid.apple.com';
    process.env[prefix+'_CLIENT_ID'] = id;
    process.env[prefix+'_VERIFIED'] = 'false';
    process.env[prefix+'_CLIENT_SECRET'] = shared || social || provider==='google' ? token() : await new SignJWT({})
      .setProtectedHeader({alg:'RS256'}).setAudience(issuer).setSubject(id).setExpirationTime('1h').sign(privateKey);
    assert.equal((await methods())[provider],false);
    process.env[prefix+'_VERIFIED'] = 'true';
    assert.equal((await methods())[provider],true);
    const url = '/api/v1/auth/identity/'+provider;
    const start = (cookie:string,pw=password)=>app.inject({url,method:'POST',headers:{origin,cookie,'x-csrf-token':csrf},
      payload:cookie ? {link:true,password:pw} : {}});
    assert.equal((await start(first,'bad')).statusCode,403);
    async function begin(cookie='',bad='') {
      const r = await start(cookie);
      assert.equal(r.statusCode,200);
      const params = new URL(r.json().url).searchParams;
      if (shared) {
        assert.equal(new URL(r.json().url).pathname,'/oauth/consent');
        assert.equal(params.get('app_name'),'OpenPride');
      }
      challenge = params.get('code_challenge') ?? '';
      assert.equal(!!challenge,shared || provider==='google');
      if (social) {
        assert.equal(params.get('scope'),provider==='meta'?'public_profile':'instagram_business_basic');
        socialId = bad==='nonce' ? 123 : bad==='aud' ? 'other' : '99999999999999999';
      }
      jwt = await new SignJWT({nonce:bad==='nonce' ? token() : params.get('nonce')})
        .setProtectedHeader({alg:shared ? 'ES256' : 'RS256',kid:'one'}).setIssuedAt().setExpirationTime('5m').setSubject(subject)
        .setIssuer(issuer).setAudience(bad==='aud' ? token() : id).sign(shared ? ec.privateKey : privateKey);
      const binding = r.cookies[0].name+'='+r.cookies[0].value;
      return (session=cookie)=>app.inject({url:url+'/callback?code=test&state='+params.get('state'),
        headers:{cookie:[session,binding].filter(Boolean).join('; ')}});
    }
    const loginFailed = '/signin?identity=failed';
    assert.equal((await (await begin())()).headers.location,loginFailed);
    const link = await begin(first);
    assert.match((await link(second)).headers.location!,/failed/);
    assert.equal((await link()).headers.location,'/me/privacy');
    assert.match((await (await begin(second))()).headers.location!,/failed/);
    for (const bad of ['nonce','aud']) assert.equal((await (await begin('',bad))()).headers.location,loginFailed);
    const login = await begin();
    const ok = await login();
    assert.equal(ok.headers.location,'/me');
    assert.ok(ok.cookies.some(c=>c.name==='__Host-op_session' && c.value));
    assert.equal((await login()).headers.location,loginFailed);
    const options = ()=>app.inject({method:'POST',url:url+'/native/options',payload:{}});
    assert.equal((await options()).statusCode,404);
    if (!social && !shared) {
      const nativeId = token();
      process.env[provider==='apple' ? 'OIDC_APPLE_BUNDLE_ID' : 'OIDC_GOOGLE_ANDROID_CLIENT_ID'] = nativeId;
      process.env[prefix+'_NATIVE_VERIFIED'] = 'true';
      const native = (await options()).json();
      assert.equal(native.clientId,provider==='apple' ? nativeId : id);
      const idToken = await new SignJWT({nonce:native.nonce,azp:nativeId})
        .setProtectedHeader({alg:'RS256',kid:'one'}).setIssuedAt().setExpirationTime('5m').setSubject(subject)
        .setIssuer(issuer).setAudience(native.clientId).sign(privateKey);
      const finish = ()=>app.inject({method:'POST',url:url+'/native',payload:{ticket:native.ticket,idToken}});
      assert.equal((await finish()).json().user.id,users[0]);
      assert.equal((await finish()).statusCode,401);
    }
    const removed = await app.inject({method:'DELETE',url:'/api/v1/me/identities/'+provider,
      headers:{cookie:first,'x-csrf-token':csrf,origin}});
    assert.equal(removed.statusCode,200);
    assert.equal((await (await begin())()).headers.location,loginFailed);
  }
});
