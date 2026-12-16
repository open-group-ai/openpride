import { test } from 'node:test';
import assert from 'node:assert/strict';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
const origin = 'https://local.example';
process.env.PUBLIC_URL = origin;
process.env.COOKIE_SECURE = 'true';
process.env.OPENPRIDE_ENV = 'test';

test('one Google export requires a fresh browser, member and card binding', {skip:!enabled}, async t=>{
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
  const first = await account(), second = await account();
  const id = (await pool.query(`INSERT INTO private_inbox(user_id,request_id,digest,kind,facts)
    VALUES ($1,gen_random_uuid(),'test','invite',$2) RETURNING id`,[users[0],{
      title:'Private test',starts_at:'2027-03-19T18:00:00+01:00',price:'secret',venue:'Test venue'
    }])).rows[0].id;
  const start = (cookie=first)=>app.inject({method:'POST',url:'/api/v1/me/inbox/'+id+'/google',
    headers:{origin,cookie,'x-csrf-token':csrf},payload:{revision:1}});
  assert.equal((await start()).statusCode,404);
  Object.assign(process.env,{GOOGLE_INBOX_CLIENT_ID:'test',GOOGLE_INBOX_CLIENT_SECRET:'secret',GOOGLE_INBOX_VERIFIED:'true'});
  assert.equal((await start(second)).statusCode,409);
  let writes = 0, exchanges = 0;
  t.mock.method(globalThis,'fetch',async (url:string,options:RequestInit)=>{
    if (url==='https://oauth2.googleapis.com/token') {
      exchanges++;
      return Response.json({access_token:'only-once',scope:'https://www.googleapis.com/auth/calendar.events.owned'});
    }
    assert.equal(url,'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none');
    const body = JSON.parse(String(options.body));
    if (writes) {
      assert.deepEqual(body.start,{date:'2027-01-31'});
      assert.deepEqual(body.end,{date:'2027-02-01'});
    } else assert.equal(body.start.dateTime,'2027-03-19T17:00:00.000Z');
    assert.equal(body.visibility,'private');
    assert.match(body.id,/^[a-f0-9]{64}$/);
    assert.ok(!String(options.body).includes('secret'));
    writes++;
    return Response.json({});
  });
  async function consent() {
    const res = await start();
    assert.equal(res.statusCode,200,res.body);
    const params = new URL(res.json().url).searchParams;
    assert.equal(params.get('code_challenge_method'),'S256');
    const binding = '; __Host-op_calendar='+res.cookies.find(c=>c.name==='__Host-op_calendar')!.value;
    return (cookie=first,extra=binding)=>app.inject({url:'/api/v1/me/inbox/google/callback?code=test&state='+params.get('state'),
      headers:{cookie:cookie+extra}});
  }
  const cb = await consent();
  const failed = '/me/inbox?calendar=failed';
  assert.equal((await cb(second)).headers.location,failed);
  assert.equal((await cb(first,'')).headers.location,failed);
  assert.equal(exchanges,0);
  assert.equal((await cb()).headers.location,'/me/inbox?calendar=saved');
  assert.equal((await cb()).headers.location,failed);
  assert.equal(exchanges,1);
  const {seasonDrafts} = await import('../src/lib/season.ts');
  const march = seasonDrafts.find(row=>row.zone==='Australia/Melbourne')!;
  await pool.query("UPDATE private_inbox SET kind='link',source_url=$2,facts=$3 WHERE id=$1",
    [id,march.source,{title:march.title,starts_at:march.first}]);
  assert.equal((await (await consent())()).headers.location,'/me/inbox?calendar=saved');
  const stale = await consent();
  await pool.query('UPDATE private_inbox SET revision=2 WHERE id=$1',[id]);
  assert.equal((await stale()).headers.location,failed);
  assert.equal(writes,2);
});
