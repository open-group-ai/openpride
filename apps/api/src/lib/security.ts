import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { AsyncLocalStorage } from 'node:async_hooks';
import { one, pool } from '../db.ts';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const dk = await scrypt(pw, salt, 32, PARAMS);
  return `scrypt$${salt.toString('base64')}$${dk.toString('base64')}`;
}
export async function verifyPassword(pw: string, stored: string | null): Promise<boolean> {
  // Always do the work to resist user enumeration through timing.
  const [, s, h] = (stored ?? 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=').split('$');
  const dk = await scrypt(pw, Buffer.from(s, 'base64'), 32, PARAMS);
  const expected = Buffer.from(h, 'base64');
  return !!stored && expected.length === dk.length && timingSafeEqual(expected, dk);
}
export const token = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Per-request scratch space so a refused rateLimit() can tell the 429 response its exact Retry-After (server.ts runs each request in it). */
export const requestScope = new AsyncLocalStorage<{ retryAfter?: number }>();

/** Fixed-window rate limit stored in Postgres (no extra infrastructure at this scale). */
export async function rateLimit(bucket: string, limit: number, windowSec: number): Promise<boolean> {
  const row = await one<{ count: number; wait: number }>(
    `INSERT INTO rate_limits(bucket, count, reset_at) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (bucket) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at < now() THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at < now() THEN now() + make_interval(secs => $2) ELSE rate_limits.reset_at END
     RETURNING count, greatest(1, ceil(extract(epoch FROM reset_at - now())))::int AS wait`, [bucket, windowSec]);
  const ok = (row?.count ?? 0) <= limit;
  if (!ok) { const scope = requestScope.getStore(); if (scope) scope.retryAfter = Math.max(scope.retryAfter ?? 0, row?.wait ?? windowSec); }
  return ok;
}
/** Give back one attempt, for limits that should only count failures. Call after rateLimit() counted it. */
export async function refundRateLimit(buckets: string[]) {
  await pool.query('UPDATE rate_limits SET count = greatest(0, count - 1) WHERE bucket = ANY($1) AND reset_at >= now()', [buckets]);
}
export async function cleanupRateLimits() {
  await pool.query(`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 hour'`);
}

export function slugify(s: string): string {
  let out = s.slice(0, 500).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  let a = 0, b = out.length;
  while (a < b && out[a] === '-') a++;
  while (b > a && out[b - 1] === '-') b--;
  out = out.slice(a, b).slice(0, 60);
  return out || 'item';
}
export const uniqueSlug = (s: string) => `${slugify(s)}-${randomBytes(3).toString('hex')}`;
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
