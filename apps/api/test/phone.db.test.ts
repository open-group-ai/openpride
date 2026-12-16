import { test } from 'node:test';
import assert from 'node:assert/strict';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const origin = 'https://local.example';
process.env.PUBLIC_URL = origin;
process.env.COOKIE_SECURE = 'true';
process.env.OPENPRIDE_ENV = 'test';

test('one phone across channels, session binding, single use, delivery failure and throttling', {skip:!enabled}, async t=>{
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
  await pool.query("DELETE FROM rate_limits WHERE bucket LIKE 'otp-%'");
  const methods = async ()=>(await app.inject('/api/v1/auth/methods')).json();
  delete process.env.PHONE_HMAC_KEY;
  assert.equal((await methods()).sms,false);
  Object.assign(process.env,{PHONE_HMAC_KEY:token(48),PHONE_COUNTRY_CODES:'1',SMS_VERIFIED:'true',
    TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:token(),TWILIO_FROM:'+12025550199',
    WHATSAPP_VERIFIED:'true',WHATSAPP_TOKEN:token(),WHATSAPP_PHONE_ID:'1234',WHATSAPP_GRAPH_VERSION:'v23.0',
    WHATSAPP_AUTH_TEMPLATE:'signin',WHATSAPP_LANGUAGE:'en'});
  assert.equal((await methods()).whatsapp,true);
  assert.equal((await methods()).sms,true);
  let code='',fail=false;
  t.mock.method(globalThis,'fetch',async (url:string,opts:RequestInit)=>{
    if (fail) return new Response(null,{status:500});
    if (new URL(url).origin==='https://api.twilio.com') code=(opts.body as URLSearchParams).get('Body')!.match(/\d{6}/)![0];
    else {
      assert.equal(new URL(url).origin,'https://graph.facebook.com');
      const parts=JSON.parse(String(opts.body)).template.components;
      code=parts[0].parameters[0].text;
      assert.equal(code,parts[1].parameters[0].text);
    }
    return Response.json({});
  });
  const call=(path:string,payload:Record<string,unknown>,cookie='')=>app.inject({method:'POST',url:'/api/v1/auth/phone/'+path,
    headers:{cookie,origin,'x-csrf-token':csrf},payload});
  const begin=(channel:string,cookie='',phone='+12025550123')=>call('start',{channel,link:!!cookie,phone,...(cookie?{password}:{})},cookie);
  const finish=(channel:string,ticket:string,cookie='',value=code)=>call('finish',{channel,ticket,code:value},cookie);
  const link=(await begin('sms',first)).json().ticket;
  assert.ok(link);
  assert.equal((await finish('sms',link,second)).statusCode,401);
  assert.equal((await finish('sms',link,first)).statusCode,200);
  const duplicate=(await begin('whatsapp',second)).json().ticket;
  assert.equal((await finish('whatsapp',duplicate,second)).statusCode,401);
  const login=(await begin('whatsapp')).json().ticket;
  assert.equal((await finish('whatsapp',login)).json().user.id,users[0]);
  assert.equal((await finish('whatsapp',login)).statusCode,401);
  assert.equal((await begin('sms')).statusCode,429);
  const bad=(await begin('sms',second,'+12025550124')).json().ticket;
  assert.equal((await finish('sms',bad,second,'000000')).statusCode,401);
  assert.equal((await finish('sms',bad,second)).statusCode,401);
  fail=true;
  assert.equal((await begin('sms','','+12025550125')).statusCode,503);
});
