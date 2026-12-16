import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { one, pool, tx } from '../db.ts';
import { config } from '../config.ts';
import { rateLimit, sha256, token } from '../lib/security.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { activeAgentTokenCount, issueAgentToken, MAX_AGENT_TOKENS, memberMcpTools } from './agents.ts';

/*
 * OAuth 2.1 for MCP clients (task 2026-12-10 §4, member-scope MCP with consent and revocation).
 * Public clients only: dynamic registration (RFC 7591), authorization code + PKCE S256, no client secrets, no refresh
 * tokens. Consent happens on an OpenPride page while signed in; the issued access token is an ordinary agent token
 * (member:read, 30 days) that the member sees and revokes under Privacy → Agent access. Private inbox access is separately scoped.
 */
const SCOPE = 'member:read';
const supported = ['public:read', SCOPE, 'inbox:read', 'inbox:write'];
const TOKEN_DAYS = 30;
const CODE_TTL_S = 300;
const base = () => config.publicUrl.replace(/\/$/, '');

/** https anywhere, or http only on loopback (native/CLI clients). No fragments, no credentials. */
export function validRedirectUri(u: string) {
  try {
    const x = new URL(u);
    if (x.hash || x.username || x.password || u.length > 500) return false;
    if (x.protocol === 'https:') return true;
    return x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
  } catch { return false; }
}
const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');
const oauthError = (reply: FastifyReply, code: number, error: string, description?: string) =>
  reply.code(code).header('Cache-Control', 'no-store').send({ error, ...(description ? { error_description: description } : {}) });

const authorizeQuery = z.object({
  response_type: z.literal('code'),
  client_id: z.string().min(1).max(64),
  redirect_uri: z.string().min(1).max(500),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/),
  code_challenge_method: z.literal('S256'),
  state: z.string().max(500).optional(),
  scope: z.string().max(200).optional(),
  resource: z.string().max(500).optional(),
});
type AuthorizeReq = z.infer<typeof authorizeQuery>;

async function loadClient(id: string) {
  return one<{ id: string; name: string; redirect_uris: string[] }>(`SELECT id, name, redirect_uris FROM oauth_clients WHERE id = $1`, [id]);
}
/** Validates an authorization request. Errors before the redirect URI is trusted are never redirected. */
async function checkAuthorize(input: unknown) {
  const p = authorizeQuery.safeParse(input);
  if (!p.success) return { error: 'invalid_request' as const };
  const client = await loadClient(p.data.client_id);
  if (!client) return { error: 'invalid_client' as const };
  if (!client.redirect_uris.includes(p.data.redirect_uri)) return { error: 'invalid_redirect_uri' as const };
  const scopes = (p.data.scope ?? SCOPE).split(/\s+/).filter(Boolean);
  if (scopes.some((sc) => !supported.includes(sc))) return { error: 'invalid_scope' as const, req: p.data, client };
  if (p.data.resource && p.data.resource.replace(/\/$/, '') !== `${base()}/mcp`) return { error: 'invalid_target' as const, req: p.data, client };
  return { req: p.data, client, scopes: supported.filter(sc => sc === 'public:read' || scopes.includes(sc)) };
}
function redirectWith(req: AuthorizeReq, params: Record<string, string>) {
  const u = new URL(req.redirect_uri);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (req.state !== undefined) u.searchParams.set('state', req.state);
  u.searchParams.set('iss', base());
  return u.toString();
}

export function oauthRoutes(app: FastifyInstance) {
  const json = (reply: FastifyReply) => reply.header('Cache-Control', 'public, max-age=300').header('Access-Control-Allow-Origin', '*');
  const resourceMeta = () => ({
    resource: `${base()}/mcp`, authorization_servers: [base()], scopes_supported: supported,
    bearer_methods_supported: ['header'], resource_documentation: `${base()}/AGENTS.md`,
  });
  app.get('/.well-known/oauth-protected-resource', async (_r, reply) => { json(reply); return resourceMeta(); });
  app.get('/.well-known/oauth-protected-resource/mcp', async (_r, reply) => { json(reply); return resourceMeta(); });
  app.get('/.well-known/oauth-authorization-server', async (_r, reply) => {
    json(reply);
    return {
      issuer: base(), authorization_endpoint: `${base()}/oauth/authorize`, token_endpoint: `${base()}/oauth/token`,
      registration_endpoint: `${base()}/oauth/register`, revocation_endpoint: `${base()}/oauth/revoke`,
      scopes_supported: supported, response_types_supported: ['code'], grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
      authorization_response_iss_parameter_supported: true, service_documentation: `${base()}/AGENTS.md`,
    };
  });

  const registerBody = z.object({
    client_name: z.string().trim().min(1).max(60),
    redirect_uris: z.array(z.string()).min(1).max(5),
    token_endpoint_auth_method: z.enum(['none']).optional(),
    grant_types: z.array(z.string()).optional(),
    response_types: z.array(z.string()).optional(),
  });
  app.options('/oauth/register', async (_r, reply) => reply.code(204).header('Access-Control-Allow-Origin', '*').header('Access-Control-Allow-Methods', 'POST').header('Access-Control-Allow-Headers', 'content-type').send());
  app.post('/oauth/register', async (req, reply) => {
    reply.header('Access-Control-Allow-Origin', '*');
    if (!(await rateLimit(`oauth-register:${req.ip}`, 10, 3600))) return oauthError(reply, 429, 'rate_limited');
    const p = registerBody.safeParse(req.body ?? {});
    if (!p.success) return oauthError(reply, 400, 'invalid_client_metadata');
    if (!p.data.redirect_uris.every(validRedirectUri)) return oauthError(reply, 400, 'invalid_redirect_uri', 'https, or http on loopback only');
    if (p.data.grant_types && p.data.grant_types.some((g) => g !== 'authorization_code')) return oauthError(reply, 400, 'invalid_client_metadata', 'only authorization_code');
    const id = 'opc_' + token(16);
    await pool.query(`INSERT INTO oauth_clients(id, name, redirect_uris) VALUES ($1,$2,$3)`, [id, p.data.client_name, p.data.redirect_uris]);
    return reply.code(201).header('Cache-Control', 'no-store').send({
      client_id: id, client_name: p.data.client_name, redirect_uris: p.data.redirect_uris,
      token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'],
      client_id_issued_at: Math.floor(Date.now() / 1000),
    });
  });

  // Browser entry point: validate, then hand over to the consent page (which requires sign-in).
  app.get('/oauth/authorize', async (req, reply) => {
    const c = await checkAuthorize(req.query);
    if (!c.req || !c.client) return reply.code(400).type('text/plain; charset=utf-8').send(`OAuth error: ${c.error}`);
    if (c.error) return reply.redirect(redirectWith(c.req, { error: c.error }));
    const qs = new URLSearchParams(req.query as Record<string, string>).toString();
    return reply.redirect(`/oauth/consent?${qs}`);
  });

  // Consent page data and decision (session + CSRF, enforced globally for /api/).
  app.get('/api/v1/oauth/consent', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const c = await checkAuthorize(req.query);
    if (!c.req || !c.client || c.error) return reply.code(400).send({ error: c.error ?? 'invalid_request' });
    return {
      client: { id: c.client.id, name: c.client.name, redirectHost: new URL(c.req.redirect_uri).host },
      tools: memberMcpTools().filter((t) => t.scope !== 'public:read' && c.scopes!.includes(t.scope)).map((t) => t.name),
      days: TOKEN_DAYS, activeTokens: await activeAgentTokenCount(u.id), maxTokens: MAX_AGENT_TOKENS,
    };
  });
  app.post('/api/v1/oauth/consent', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const c = await checkAuthorize(body.request);
    if (!c.req || !c.client || c.error) return reply.code(400).send({ error: c.error ?? 'invalid_request' });
    if (body.approve !== true) {
      await audit(u.id, 'oauth.denied', { kind: 'oauth_client', id: c.client.id });
      return { redirect: redirectWith(c.req, { error: 'access_denied' }) };
    }
    if ((await activeAgentTokenCount(u.id)) >= MAX_AGENT_TOKENS) return reply.code(409).send({ error: 'too_many_tokens', max: MAX_AGENT_TOKENS });
    const code = token(32);
    await pool.query(`INSERT INTO oauth_codes(code_hash, client_id, user_id, redirect_uri, code_challenge, scope, expires_at)
      VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(secs => $7))`, [sha256(code), c.client.id, u.id, c.req.redirect_uri, c.req.code_challenge, c.scopes!.join(" "), CODE_TTL_S]);
    await audit(u.id, 'oauth.approved', { kind: 'oauth_client', id: c.client.id }, { scope: c.scopes });
    return { redirect: redirectWith(c.req, { code }) };
  });

  // Token and revocation endpoints accept application/x-www-form-urlencoded (RFC 6749) and JSON.
  app.register(async (sub) => {
    sub.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_r, body, done) => {
      try { done(null, Object.fromEntries(new URLSearchParams(String(body)))); } catch (e) { done(e as Error, undefined); }
    });
    const cors = (reply: FastifyReply) => reply.header('Access-Control-Allow-Origin', '*').header('Cache-Control', 'no-store').header('Pragma', 'no-cache');
    for (const p of ['/oauth/token', '/oauth/revoke']) {
      sub.options(p, async (_r, reply) => reply.code(204).header('Access-Control-Allow-Origin', '*').header('Access-Control-Allow-Methods', 'POST').header('Access-Control-Allow-Headers', 'content-type').send());
    }
    sub.post('/oauth/token', async (req: FastifyRequest, reply) => {
      cors(reply);
      if (!(await rateLimit(`oauth-token:${req.ip}`, 30, 600))) return oauthError(reply, 429, 'rate_limited');
      const b = (req.body ?? {}) as Record<string, string>;
      if (b.grant_type !== 'authorization_code') return oauthError(reply, 400, 'unsupported_grant_type');
      if (!b.code || !b.client_id || !b.redirect_uri || !b.code_verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(b.code_verifier)) return oauthError(reply, 400, 'invalid_request');
      // Single use: the code is consumed atomically before any check, so a replay can never mint a second token.
      const row = await one<{ scope:string; client_id: string; user_id: string; redirect_uri: string; code_challenge: string; expires_at: string; name: string; suspended_at: string | null }>(
        `UPDATE oauth_codes oc SET used_at = now() FROM oauth_clients c, users u
          WHERE oc.code_hash = $1 AND oc.used_at IS NULL AND c.id = oc.client_id AND u.id = oc.user_id
        RETURNING oc.scope, oc.client_id, oc.user_id, oc.redirect_uri, oc.code_challenge, oc.expires_at, c.name, u.suspended_at`, [sha256(b.code)]);
      if (!row || row.client_id !== b.client_id || row.redirect_uri !== b.redirect_uri || new Date(row.expires_at) < new Date()
        || row.suspended_at || s256(b.code_verifier) !== row.code_challenge) return oauthError(reply, 400, 'invalid_grant');
      const issued = await issueAgentToken(row.user_id, row.name, TOKEN_DAYS, row.client_id, [...new Set(["public:read", ...row.scope.split(" ")])]);
      if (!issued) return oauthError(reply, 400, 'invalid_grant');
      return { access_token: issued.raw, token_type: 'Bearer', expires_in: TOKEN_DAYS * 86400, scope: issued.row.scopes.join(' ') };
    });
    // RFC 7009: always 200, whether or not the token existed.
    sub.post('/oauth/revoke', async (req: FastifyRequest, reply) => {
      cors(reply);
      const b = (req.body ?? {}) as Record<string, string>;
      if (typeof b.token === 'string' && b.token.length <= 80) {
        await tx(async c => {
          const owner = await one<{id: string}>(`SELECT u.id FROM users u JOIN agent_tokens t ON t.user_id=u.id
            WHERE t.token_hash=$1 AND t.client_id IS NOT NULL FOR UPDATE OF u`, [sha256(b.token)], c);
          if (!owner) return;
          const r = await one<{id: string}>(`UPDATE agent_tokens SET revoked_at=now()
            WHERE token_hash=$1 AND revoked_at IS NULL RETURNING id`, [sha256(b.token)], c);
          if (!r) return;
          await c.query(`INSERT INTO consents(user_id, kind, granted)
            SELECT $1, 'agent_access', false WHERE NOT EXISTS (
              SELECT 1 FROM agent_tokens WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now()
            )`, [owner.id]);
          await audit(owner.id, 'agent_token.revoked', { kind: 'agent_token', id: r.id }, { via: 'oauth_revoke' }, 'agent', c);
        });
      }
      return reply.code(200).send({});
    });
  });
}
