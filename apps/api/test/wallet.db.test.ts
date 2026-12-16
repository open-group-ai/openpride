import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { walletIssuers, applePass } from '../src/lib/wallet.ts';

test('missing and malformed issuers remain off', () => {
  assert.deepEqual(walletIssuers({ WALLET_APPLE_JSON: '{', WALLET_GOOGLE_JSON: '{}' }), { apple: undefined, google: undefined });
});

test('Apple reminder archives include signed manifest and public details only', () => {
  const cwd = mkdtempSync(tmpdir() + '/wallet-');
  try {
    const run = (args: string[]) => execFileSync('openssl', args, { cwd, stdio: 'ignore' });
    run(['req','-x509','-newkey','rsa:2048','-nodes','-keyout','key','-out','cert','-subj','/UID=pass.test.example/OU=TESTTEAM01/CN=Test']);
    const cert = readFileSync(cwd + '/cert', 'utf8');
    const icon = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const raw = { signerCert: cert, signerKey: readFileSync(cwd + '/key', 'utf8'), wwdr: cert,
      passType: 'pass.test.example', team: 'TESTTEAM01', icon, icon2x: icon };
    const issuer = walletIssuers({ WALLET_APPLE_JSON: JSON.stringify(raw) }).apple;
    assert.ok(issuer);
    const data = applePass(issuer, { title:'Test', slug:'walk', starts_at:new Date(), ends_at:null, timezone:'UTC' }, 'https://example.org');
    writeFileSync(cwd + '/test.pkpass', data);
    execFileSync('unzip', ['-q','test.pkpass'], { cwd });
    run(['smime','-verify','-inform','DER','-in','signature','-content','manifest.json','-noverify']);
    const pass = JSON.parse(readFileSync(cwd + '/pass.json', 'utf8'));
    assert.equal(pass.generic.backFields[0].value, 'https://example.org/events/walk');
    assert.equal(pass.barcodes, undefined);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
test('Google reminder rechecks saved ownership, publication and demo flags', { skip: !enabled }, async () => {
  process.env.OPENPRIDE_ENV = 'test';
  process.env.INFERENCE_TOKEN_FILE = '';
  const { pool, one, q } = await import('../src/db.ts');
  const app = await (await import('../src/server.ts')).buildServer();
  const tag = randomBytes(8).toString('hex');
  const city = 'Receipt' + tag.replace(/[0-9]/g, 'z');
  const raw = randomBytes(24).toString('base64url');
  const headers = { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': tag };
  const user = await one(`INSERT INTO users(email,display_name,account_type,roles,email_verified_at)
    VALUES ($1,'Receipt','real','{member}',now()) RETURNING id`, [`receipt-${tag}@test.invalid`]);
  try {
    await pool.query("INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES ($1,$2,$3,now()+interval '1 hour')",
      [createHash('sha256').update(raw).digest('hex'), user.id, tag]);
    const event = await one(`INSERT INTO events(slug,title,category,starts_at,timezone,city,country,status,visibility,last_verified_at)
      VALUES ($1,'Walk','community',date_trunc('day',now())+interval '2 days 12 hours','UTC',$2,'PT','published','public',now()) RETURNING id,starts_at`, [tag, city]);
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    process.env.WALLET_GOOGLE_JSON = JSON.stringify({
      email: 'wallet@test.iam.gserviceaccount.com', classId: '123.test',
      key: privateKey.export({ type:'pkcs8', format:'pem' }),
    });
    const url = '/api/v1/me/saved/event/' + event.id + '/wallet/google';
    const issue = () => app.inject({ method:'POST', url, headers });
    assert.equal((await issue()).statusCode, 404);
    await pool.query("INSERT INTO saved_items(user_id,kind,ref_id) VALUES ($1,'event',$2)", [user.id,event.id]);
    const saved = await app.inject({ url:'/api/v1/me/saved', headers });
    assert.equal(saved.json().events[0].wallet_eligible, true);
    const response = await issue();
    assert.equal(response.statusCode, 200);
    const [header, body, signature] = response.json().url.split('/').pop().split('.');
    assert.ok(verify('RSA-SHA256', Buffer.from(header + '.' + body), publicKey, Buffer.from(signature, 'base64url')));
    const payload = Buffer.from(body, 'base64url').toString();
    assert.ok(!payload.includes(user.id));
    assert.equal(JSON.parse(payload).payload.genericObjects[0].header.defaultValue.value, 'Walk');
    await pool.query('UPDATE events SET is_demo=true WHERE id=$1', [event.id]);
    assert.equal((await issue()).statusCode, 404);
    await pool.query("UPDATE events SET is_demo=false,status='cancelled' WHERE id=$1", [event.id]);
    assert.equal((await issue()).statusCode, 404);
  } finally {
    delete process.env.WALLET_GOOGLE_JSON;
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
    await pool.query('DELETE FROM events WHERE slug = $1', [tag]);
    await app.close();
  }
});
