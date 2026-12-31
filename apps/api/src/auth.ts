import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { allowReservedLogin } from './lib/demo.ts';
import { config } from './config.ts';
import { one, pool } from './db.ts';
import { sha256, token } from './lib/security.ts';

export const SESSION_COOKIE = config.cookieSecure ? '__Host-op_session' : 'op_session';
const SESSION_DAYS = 30;

export type SessionUser = {
  id: string; email: string; display_name: string; roles: string[]; account_type: string;
  locale: string | null; plan: string; csrf: string; session_id: string; suspended_at: string | null;
};

declare module 'fastify' {
  interface FastifyRequest { user: SessionUser | null }
}

export async function createSession(reply: FastifyReply, userId: string, userAgent?: string) {
  const raw = token(32);
  const csrf = token(18);
  await pool.query(
    `INSERT INTO sessions(id, user_id, csrf, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + interval '${SESSION_DAYS} days')`,
    [sha256(raw), userId, csrf, (userAgent ?? '').slice(0, 200)],
  );
  await pool.query('INSERT INTO access_history(user_id, action) VALUES ($1, $2)', [userId, 'sign_in']);
  reply.setCookie(SESSION_COOKIE, raw, {
    path: '/', httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', maxAge: SESSION_DAYS * 86400,
  });
  return csrf;
}

export async function destroySession(req: FastifyRequest, reply: FastifyReply) {
  if (req.user) await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [req.user.session_id]);
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT = '/api/v1/analytics/events';

export function registerAuth(app: FastifyInstance) {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req, reply) => {
    const raw = req.cookies?.[SESSION_COOKIE];
    if (raw) {
      const row = await one<SessionUser>(
        `SELECT u.id, u.email, u.display_name, u.roles, u.account_type, u.locale, u.plan, u.suspended_at, s.csrf, s.id AS session_id
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`, [sha256(raw)]);
      if (row && await allowReservedLogin(row.email, row.id)) {
        req.user = row;
        // Touch at most every 10 minutes to avoid write amplification.
        pool.query(`UPDATE sessions SET last_seen_at = now() WHERE id = $1 AND last_seen_at < now() - interval '10 minutes'`, [row.session_id]).catch(() => {});
      }
    }
    // CSRF: cookie-authenticated unsafe requests must carry the per-session token and a same-site origin.
    // The matched route decides, not the address as it was sent: the router decodes %61 and similar before it matches.
    const path = req.routeOptions.url ?? req.url.split('?')[0];
    if (!SAFE_METHODS.has(req.method) && path.startsWith('/api/') && req.user) {
      const origin = req.headers.origin;
      if (origin && !isAllowedOrigin(origin)) return reply.code(403).send({ error: 'bad_origin' });
      // Aggregate analytics beacons (navigator.sendBeacon cannot set headers) only increment anonymous counters,
      // so they are exempt from the CSRF token; the same-origin check above still applies.
      if (path === CSRF_EXEMPT) return;
      if (req.headers['x-csrf-token'] !== req.user.csrf) return reply.code(403).send({ error: 'csrf' });
    }
  });
}

function isAllowedOrigin(origin: string) {
  try {
    const o = new URL(origin);
    const p = new URL(config.publicUrl);
    return o.host === p.host || (!config.cookieSecure && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(o.host));
  } catch { return false; }
}

export function requireUser(req: FastifyRequest, reply: FastifyReply): SessionUser | null {
  if (!req.user) { reply.code(401).send({ error: 'auth_required' }); return null; }
  if (req.user.suspended_at) { reply.code(403).send({ error: 'suspended' }); return null; }
  return req.user;
}
export function requireRole(req: FastifyRequest, reply: FastifyReply, role: 'admin' | 'moderator' | 'editor'): SessionUser | null {
  const u = requireUser(req, reply);
  if (!u) return null;
  if (!u.roles.includes('admin') && !u.roles.includes(role)) { reply.code(403).send({ error: 'forbidden' }); return null; }
  return u;
}
