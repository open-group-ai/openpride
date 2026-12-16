import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const origin = 'https://local.example';
process.env.PUBLIC_URL = origin;
process.env.COOKIE_SECURE = 'true';
process.env.OPENPRIDE_ENV = 'test';

test('passkey enrollment, signed assertion, one-time challenge and removal', { skip:!enabled }, async t => {
  const { pool } = await import('../src/db.ts');
  const { hashPassword, sha256, token } = await import('../src/lib/security.ts');
  await (await import('../src/migrate.ts')).migrate();
  const app = await (await import('../src/server.ts')).buildServer();
  const password = token(), session = token(), csrf = token();
  const user = (await pool.query(`INSERT INTO users(email,password_hash,account_type,display_name)
    VALUES ($1,$2,'real','Local test') RETURNING id`,[token()+'@example.invalid',await hashPassword(password)])).rows[0];
  t.after(async () => {
    await pool.query('DELETE FROM users WHERE id=$1',[user.id]);
    await app.close();
  });
  await pool.query("INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES ($1,$2,$3,now()+interval '1 hour')",[sha256(session),user.id,csrf]);
  const cookie = '__Host-op_session='+session;
  const call = (url:string, cookies:string, payload:object={}) => app.inject({method:'POST',url:'/api/v1/'+url,headers:{cookie:cookies,'x-csrf-token':csrf,origin},payload});
  const options = await call('me/passkey/options',cookie);
  assert.equal(options.statusCode,200);
  const { privateKey, publicKey } = generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const {x,y} = publicKey.export({format:'jwk'});
  const key = isoCBOR.encode(new Map<any,any>([[1,2],[3,-7],[-1,1],[-2,Buffer.from(x!,'base64url')],[-3,Buffer.from(y!,'base64url')]]));
  const raw = randomBytes(32), id = raw.toString('base64url');
  const common = {id,rawId:id,type:'public-key',clientExtensionResults:{}};
  const rp = createHash('sha256').update('local.example').digest();
  const authData = Buffer.concat([rp,Buffer.from([69,0,0,0,0]),Buffer.alloc(16),Buffer.from([0,32]),raw,key]);
  const attestationObject = Buffer.from(isoCBOR.encode(new Map<any,any>([['fmt','none'],['attStmt',new Map()],['authData',authData]]))).toString('base64url');
  const client = (type:string,challenge:string) => Buffer.from(JSON.stringify({type,challenge,origin}));
  const response = {...common,response:{attestationObject,clientDataJSON:client('webauthn.create',options.json().challenge).toString('base64url')}};
  const challengeCookie = (r:any) => '__Host-op_passkey='+r.cookies[0].value;
  const added = await call('me/passkey',cookie+'; '+challengeCookie(options),{response,password});
  assert.equal(added.statusCode,200,added.body);
  async function login() {
    const challenge = await call('auth/passkey/options','');
    const data = client('webauthn.get',challenge.json().challenge);
    const auth = Buffer.concat([rp,Buffer.from([5,0,0,0,1])]);
    const signature = sign('sha256',Buffer.concat([auth,createHash('sha256').update(data).digest()]),privateKey);
    return () => call('auth/passkey',challengeCookie(challenge),{...common,response:{
      signature:signature.toString('base64url'),authenticatorData:auth.toString('base64url'),
      userHandle:options.json().user.id,clientDataJSON:data.toString('base64url')}});
  }
  const authenticate = await login();
  const ok = await authenticate();
  assert.equal(ok.statusCode,200,ok.body);
  assert.equal(ok.json().user.id,user.id);
  assert.equal((await authenticate()).statusCode,401);
  assert.equal((await app.inject({method:'DELETE',url:'/api/v1/me/passkey',headers:{cookie,'x-csrf-token':csrf,origin}})).statusCode,200);
  assert.equal((await (await login())()).statusCode,401);
});
