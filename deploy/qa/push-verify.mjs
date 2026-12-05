// End-to-end Web Push delivery check without a browser: subscribe to Mozilla autopush over WebSocket,
// register the subscription with OpenPride, trigger a test push, receive and decrypt it.
import crypto from 'node:crypto'; import { createRequire } from 'node:module';
// Run from the repo root: node deploy/qa/push-verify.mjs <base>. http_ece is resolved through apps/api's web-push dependency.
const req = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const ece = req(req.resolve('http_ece', { paths: [req.resolve('web-push')] }));
const B = process.argv[2];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
let cookie = '', csrf = '';
const call = async (method, path, body) => {
  const h = { origin: B, cookie, dnt: '1' }; if (body !== undefined) h['content-type'] = 'application/json'; if (method !== 'GET') h['x-csrf-token'] = csrf;
  const r = await fetch(B + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie?.() ?? []) { const kv = c.split(';')[0]; if (/op_session/.test(kv)) cookie = kv; }
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } if (j?.csrf) csrf = j.csrf; return { s: r.status, j };
};
const vapid = (await call('GET', '/api/v1/push/public-key')).j.publicKey; ok(!!vapid, 'vapid public key');
const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const auth = crypto.randomBytes(16);
const ws = new WebSocket('wss://push.services.mozilla.com/');
const inbox = []; let waiter = null;
ws.onmessage = (e) => { const m = JSON.parse(e.data); inbox.push(m); if (waiter) waiter(); };
const next = (type, ms = 20000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + type)), ms);
  const check = () => { const i = inbox.findIndex((m) => m.messageType === type); if (i >= 0) { clearTimeout(t); waiter = null; res(inbox.splice(i, 1)[0]); } }; waiter = check; check(); });
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ messageType: 'hello', use_webpush: true, uaid: '', broadcasts: {} })); const hello = await next('hello'); ok(hello.status === 200, 'autopush hello');
const channelID = crypto.randomUUID();
ws.send(JSON.stringify({ messageType: 'register', channelID, key: vapid })); const reg = await next('register'); ok(reg.status === 200 && reg.pushEndpoint, 'autopush register ' + new URL(reg.pushEndpoint).host);
let r = await call('POST', '/api/v1/auth/signup', { email: `qa-push-${Date.now()}@example.org`, password: 'Qa-push-pass-123', displayName: 'QA Push', acceptTerms: true }); ok(r.s < 300, 'signup ' + r.s); await call('GET', '/api/v1/me');
r = await call('POST', '/api/v1/me/push-subscriptions', { endpoint: reg.pushEndpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } }); ok(r.s < 300, 'subscription saved ' + r.s);
r = await call('POST', '/api/v1/me/push-subscriptions/test', {}); ok(r.s < 300, 'test send ' + r.s + ' ' + JSON.stringify(r.j).slice(0, 200));
try {
  const n = await next('notification', 30000);
  ws.send(JSON.stringify({ messageType: 'ack', updates: [{ channelID: n.channelID, version: n.version, code: 100 }] }));
  const plain = ece.decrypt(Buffer.from(n.data, 'base64url'), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth.toString('base64url') }).toString('utf8');
  ok(true, 'push delivered via Mozilla autopush and decrypted: ' + plain.slice(0, 200));
} catch (e) { ok(false, 'push delivery: ' + e.message); }
r = await call('DELETE', '/api/v1/me/push-subscriptions', { endpoint: reg.pushEndpoint }); ok(r.s < 300, 'unsubscribe ' + r.s);
r = await call('POST', '/api/v1/me/delete', { confirm: 'DELETE' }); ok(r.s < 300, 'cleanup account ' + r.s);
ws.close();
