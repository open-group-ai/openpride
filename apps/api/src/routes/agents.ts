import { calendarClient, inboxCalendarRoutes } from './inboxCalendar.ts';
import { validTimeZone } from '../lib/sourceImport.ts';
import { CaptureError } from '../lib/capture.ts';
import { IntakeError } from "../lib/intake.ts";
import { actOnPrivate, addPrivate, inboxInput, listPrivate } from '../lib/privateInbox.ts';
import { planReceiver } from '../lib/planHooks.ts';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { one, pool, q, tx } from '../db.ts';
import { config } from '../config.ts';
import { rateLimit, sha256, token, isUuid } from '../lib/security.ts';
import { allowReservedLogin } from '../lib/demo.ts';
import { requireUser } from '../auth.ts';
import { audit } from '../lib/audit.ts';
import { TOOLS, type ToolDef } from '../ai/tools.ts';

/*
 * Agent discovery (task 2026-12-10 §4 "Agents – Start here!").
 * Machine endpoints always answer with their own content type — never the SPA shell — and are generated from the
 * same tool registry the Concierge uses, so documentation cannot drift from what actually runs.
 * Anonymous MCP exposes only side-effect-free public:read tools that need no inference and fetch no URLs.
 * A member can additionally issue an agent token (explicit consent, scoped, expiring, revocable, audited) that unlocks
 * read-only member:read tools for their own account. Write scopes (plans, invites, drafts) are never offered over
 * MCP: they stay behind a signed-in session with explicit confirmation in the app.
 */
const ANON_EXCLUDED = new Set(['events.extract_draft', 'captures.inspect']);
export const publicMcpTools = (): ToolDef<any, any>[] =>
  (TOOLS as readonly ToolDef<any, any>[]).filter((t) => t.scope === 'public:read' && !t.write && !ANON_EXCLUDED.has(t.name));

const MEMBER_EXCLUDED = new Set(['captures.inspect']);
export const memberMcpTools = (): ToolDef<any, any>[] => [
  ...publicMcpTools(),
  { name: 'inbox.add', description: 'Save one private event from an HTTPS link, invite, poster OCR text or ICS. Reuse the same UUID for retries.',
    scope: 'inbox:write', write: true, provider: 'openpride', capability: null, requiresConfirmation: true,
    timeoutMs: 12000, maxAttempts: 1, input: inboxInput, output: z.object({ id: z.uuid() }),
    run: (ctx, input) => addPrivate(ctx.userId, input) },
  { name: 'inbox.list', description: 'Read the latest 50 private event cards for this member.',
    scope: 'inbox:read', write: false, provider: 'openpride', capability: null, requiresConfirmation: false,
    timeoutMs: 5000, maxAttempts: 1, input: z.object({}).strict(), output: z.object({items:z.array(z.record(z.string(),z.unknown()))}),
    run: ctx => listPrivate(ctx.userId) },
  ...(TOOLS as readonly ToolDef<any, any>[]).filter((t) => t.scope === 'member:read' && !t.write && !t.requiresConfirmation && !MEMBER_EXCLUDED.has(t.name)),
];
export const AGENT_TOKEN_PREFIX = 'opat_';
const MAX_ACTIVE_TOKENS = 5;
type McpAuth = { scopes: string[]; userId: string; tokenId: string; locale: string } | null;

const MCP_PROTOCOL = '2025-06-18';
const SERVER_INFO = { name: 'openpride', title: 'OpenPride public discovery', version: '1.0.0' };
const inputSchema = (t: ToolDef<any, any>) => z.toJSONSchema(t.input, { unrepresentable: 'any', io: 'input' });
const outputSchema = (t: ToolDef<any, any>) => z.toJSONSchema(t.output, { unrepresentable: 'any' });

const base = () => config.publicUrl.replace(/\/$/, '');

function agentsMarkdown() {
  const tools = publicMcpTools();
  return `# Agents – Start here!

OpenPride is a community-first LGBTQIA+ events, places and resources guide. This page tells AI agents and developers
how to read public OpenPride data safely. Public tools need no account. Member tools require a revocable scoped token.

## Endpoints

| What | Where | Type |
| --- | --- | --- |
| This guide | ${base()}/AGENTS.md | text/markdown |
| Short index | ${base()}/llms.txt | text/plain |
| Full index with tool schemas | ${base()}/llms-full.txt | text/plain |
| OpenAPI 3.1 description | ${base()}/openapi.json | application/json |
| Human API docs | ${base()}/api/docs | text/html |
| MCP (JSON-RPC 2.0, Streamable HTTP, POST only) | ${base()}/mcp | application/json |
| Agent card | ${base()}/.well-known/agent-card.json | application/json |
| Agent card alias | ${base()}/.well-known/agents.json | application/json |

## Public MCP tools (scope \`public:read\`)

${tools.map((t) => `- \`${t.name}\` — ${t.description}`).join('\n')}

Call them with \`tools/call\`. Results carry provenance (source, verification date, freshness); quote it rather than
restating facts as certain. Prices are "free", "paid" or "unknown" — never invent a price.

## Rules for agents

- Read only. Anonymous MCP never creates, edits, publishes or sends anything.
- Member actions (private plans, invites, organizer drafts, saved links) are not available here. A person must sign in
  at ${base()} and confirm each action themselves; members can revoke invite links and delete their account at any time.

## Member access (scope \`member:read\`)

MCP clients that support OAuth 2.1 discover everything from ${base()}/.well-known/oauth-protected-resource
(dynamic client registration, authorization code with PKCE S256, public clients, no refresh tokens). The member signs in
and approves on an OpenPride consent page. Alternatively, a signed-in member can create an agent token at
${base()}/me/privacy after explicit consent. Send either as
\`Authorization: Bearer opat_…\` to ${base()}/mcp. The token is shown once, expires within 90 days, can be revoked
at any time from the same page, and every member-scope tool call is recorded in the member's audit log. It adds
these read-only tools for that member's own account: ${memberMcpTools().filter((t) => t.scope === 'member:read').map((t) => `\`${t.name}\``).join(', ')}.
member:read never grants write, invite, draft, payment or moderation access. OAuth clients must separately request inbox:write for inbox.add and inbox:read for inbox.list.

${seriesHelp}

Under /api/v1/concierge, POST /series-dates with the search tool arguments (60/hour).
POST /workflows/series_date with input equal to the returned selection and a fresh UUID idempotencyKey
(30 starts/hour, 409 key_conflict on different input). For plan:write require explicit human approval.
POST /runs/:id/confirm with digest equal to confirm_digest (30 confirmations/hour) or POST /runs/:id/cancel.
On timeout or 409, GET /runs/:id before any retry. For an expired or stale proposal search again.
Only report saved for a completed receipt with successful verification and link to the returned plan item.

- Do not scrape pages when an endpoint exists. Respect \`429\` and its \`Retry-After\` header (limit: 60 MCP calls per
  minute per client address and 120 per hour per member token).
- Do not infer anyone's identity, health status or location from community data. Do not re-share private group content.
- Link back to the canonical \`url\` of each event, place or resource.

## Errors

MCP uses JSON-RPC errors: \`-32600\` invalid request, \`-32601\` unknown method,
\`-32602\` invalid params or unknown tool, -32001 invalid_token (HTTP 401), \`-32000\` rate limited (HTTP 429). A body that is not valid JSON gets HTTP 400 \`{ "error": "invalid_json" }\`. Tool failures return \`isError: true\` with a short code.
REST errors are JSON \`{ "error": "<code>" }\` with a matching HTTP status.
`;
}

const seriesHelp = 'Use plans.series_search and plans.series_check with member:read only. Never put needs, private plans or calendar text into prompts. Ask the member to review the exact date, time zone and plan in the app. Saving adds one plan item without booking or sending an RSVP. The following endpoints require the signed-in app session and CSRF protection for writes. MCP tokens cannot modify plans.';
const memberHelp = 'Anonymous public:read needs no account. For member:read, create a token in Privacy and send Authorization: Bearer opat_… to /mcp only. Invalid, expired or revoked tokens return HTTP 401 (-32001 invalid_token). OAuth with PKCE also supports member:read, including plan_outing. Separate OAuth grants allow inbox.add (inbox:write) and inbox.list (inbox:read).';

function llmsTxt(full: boolean) {
  const tools = memberMcpTools();
  const head = `# OpenPride

> Community-first LGBTQIA+ events, places and resources. Public data is read-only and needs no account.

${memberHelp}

## Docs

- [Agents – Start here!](${base()}/AGENTS.md): rules, endpoints and tool list for AI agents
- [OpenAPI](${base()}/openapi.json): public REST endpoints
- [API docs](${base()}/api/docs): human-readable reference
- [MCP endpoint](${base()}/mcp): JSON-RPC 2.0 (initialize, tools/list, tools/call)

## Public pages

- [Discover events](${base()}/discover)
- [Cities](${base()}/cities)
- [Resources](${base()}/resources)
- [Safety](${base()}/safety)
- [Privacy](${base()}/privacy)
`;
  if (!full) return head;
  return `${head}
## MCP tools

${tools.map((t) => `### ${t.name} (${t.scope})\n\n${t.description}\n\nInput schema:\n\n\`\`\`json\n${JSON.stringify(inputSchema(t), null, 2)}\n\`\`\`\n`).join('\n')}`;
}

const err = { type: 'object', properties: { error: { type: 'string' } }, required: ['error'] };
const listParams = (names: string[]) => names.map((n) => ({ name: n, in: 'query', required: false, schema: { type: 'string' } }));
function openApi() {
  const json = (schema: object) => ({ content: { 'application/json': { schema } } });
  const ok = (description: string) => ({ '200': { description, ...json({ type: 'object' }) }, '429': { description: 'Rate limited (see Retry-After)', ...json(err) } });
  return {
    openapi: '3.1.0',
    info: { title: 'OpenPride public API', version: '1.0.0', description: 'Public, read-only OpenPride data. See /AGENTS.md for agent rules.' },
    components: { securitySchemes: { oauth: oauthScheme(), memberToken: { type: 'http', scheme: 'bearer', bearerFormat: 'opat_', description: memberHelp } } },
    servers: [{ url: base() }],
    webhooks: {
      inboxChanged: { post: {
        description: 'Opt in with a member session and CSRF via PUT /api/v1/me/agent-tokens/{id}/inbox-hook with consent:true and endpoint matching the operator receiver. Send consent:false to disable. Requires inbox:read and INBOX_HOOK_URL plus INBOX_HOOK_SECRET. Verify hex HMAC-SHA256 over raw bytes, check timestamp (Unix ms) and deduplicate by delivery.',
        parameters: [{ in:'header', name:'X-OpenPride-Signature', required:true, schema:{ type:'string' } }],
        requestBody: { required:true, ...json({ type:'object', required:['type','subscription','delivery','timestamp'],
          properties:{ type:{const:'inbox.changed'}, subscription:{type:'string',format:'uuid'}, delivery:{type:'string',format:'uuid'}, timestamp:{type:'integer'} } }) },
        responses: { '204':{description:'Accepted'} }
      } },
      planChanged: { post: {
        description: 'Opt in with a member session and CSRF via PUT /api/v1/me/agent-tokens/{id}/plan-hook with consent:true and endpoint matching the operator receiver. Send consent:false to disable. Requires plan alerts. Verify hex HMAC-SHA256 over raw bytes, check timestamp (Unix ms) and deduplicate by delivery.',
        parameters: [{ in:'header', name:'X-OpenPride-Signature', required:true, schema:{ type:'string' } }],
        requestBody: { required:true, ...json({ type:'object', required:['type','subscription','delivery','timestamp'],
          properties:{ type:{const:'plan.changed'}, subscription:{type:'string',format:'uuid'}, delivery:{type:'string',format:'uuid'}, timestamp:{type:'integer'} } }) },
        responses: { '204':{description:'Accepted'} }
      } }
    },
    paths: {
      '/api/v1/events': { get: { operationId: 'listEvents', summary: 'Published public events', parameters: listParams(['q', 'city', 'from', 'to', 'category', 'cursor']), responses: ok('Event page') } },
      '/api/v1/events/{ref}': { get: { operationId: 'getEvent', summary: 'One published event by slug or id', parameters: [{ name: 'ref', in: 'path', required: true, schema: { type: 'string' } }], responses: { ...ok('Event'), '404': { description: 'Not found', ...json(err) } } } },
      '/api/v1/cities': { get: { operationId: 'listCities', summary: 'City hubs', responses: ok('Cities') } },
      '/api/v1/cities/{slug}': { get: { operationId: 'getCity', summary: 'One city hub', parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { ...ok('City'), '404': { description: 'Not found', ...json(err) } } } },
      '/api/v1/organizations': { get: { operationId: 'listOrganizations', summary: 'Public organizations', parameters: listParams(['q']), responses: ok('Organizations') } },
      '/api/v1/resources': { get: { operationId: 'listResources', summary: 'Source-backed community resources', parameters: listParams(['category', 'q']), responses: ok('Resources') } },
      '/api/v1/concierge/tools': { get: { operationId: 'toolRegistry', summary: 'Full tool registry with scopes and live capability status', responses: ok('Tools') } },
      '/mcp': {
        post: {
          operationId: 'mcp', summary: 'MCP JSON-RPC 2.0 (initialize, tools/list, tools/call) — public:read, optional member:read',
          security: [{}, { memberToken: [] }, { oauth: ['member:read'] }, { oauth:['inbox:read'] }, { oauth:['inbox:write'] }], description: memberHelp,
          requestBody: { required: true, ...json({ type: 'object', required: ['jsonrpc', 'method'], properties: { jsonrpc: { const: '2.0' }, id: {}, method: { type: 'string' }, params: { type: 'object' } } }) },
          responses: { '200': { description: 'JSON-RPC response', ...json({ type: 'object' }) }, '202': { description: 'Notification accepted' }, '401': { description: 'Invalid token (-32001)', ...json({ type: 'object' }) }, '429': { description: 'Rate limited', ...json({ type: 'object' }) } },
        },
      },
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
function docsHtml(start = false) {
  const tools = memberMcpTools();
  const rows = Object.entries(openApi().paths).flatMap(([p, ops]) => Object.entries(ops).map(([m, o]: [string, any]) => `<tr><td><code>${m.toUpperCase()}</code></td><td><code>${esc(p)}</code></td><td>${esc(o.summary)}</td></tr>`));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>${start ? 'Agents – Start here!' : 'API docs'} · OpenPride</title><style>body{overflow-wrap:anywhere;font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:0 auto;padding:24px 16px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #8884;padding:6px;text-align:left;vertical-align:top}code{word-break:break-word}</style></head>
<body><main><a href="/">OpenPride</a><h1>${start ? 'Agents – Start here!' : 'OpenPride API docs'}</h1>
<nav aria-label="Documentation"><a href="${start ? '/api/docs' : '/agents'}">${start ? 'API documentation' : 'Agents – Start here!'}</a> · <a href="#mcp">MCP tools</a></nav>
<p>Discover public events, cities and resources. To start, send a JSON POST to <code>${esc(base())}/mcp</code> with <code>Content-Type: application/json</code>.</p>
<code>{"jsonrpc":"2.0","id":1,"method":"tools/list"}</code>
<p>${esc(memberHelp)}</p><p><a href="/me/privacy">Create or revoke a member token</a>. Never share a token in a URL or a prompt. Revoke individual tokens or all access from Privacy.</p><p>Read <a href="/AGENTS.md">Agents – Start here!</a> first. Machine-readable: <a href="/openapi.json">openapi.json</a>, <a href="/llms.txt">llms.txt</a>, <a href="/llms-full.txt">llms-full.txt</a>, <a href="/.well-known/agent-card.json">agent card</a>.</p>
<h2>Choosing a series date</h2><p>${esc(seriesHelp)}</p>
<h2>REST endpoints</h2><table><thead><tr><th>Method</th><th>Path</th><th>What</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<h2 id="mcp">MCP tools (POST /mcp)</h2><ul>${tools.map((t) => `<li><code>${esc(t.name)}</code> (${esc(t.scope)}) — ${esc(t.description)}</li>`).join('')}</ul>
<p>Errors are JSON. Respect <code>429</code> and <code>Retry-After</code>.</p></main></body></html>`;
}

function oauthScheme() {
  return { type: 'oauth2', flows: { authorizationCode: {
    authorizationUrl: base() + '/oauth/authorize', tokenUrl: base() + '/oauth/token',
    scopes: { 'inbox:write': 'Save private event cards', 'inbox:read': 'Read private event cards', 'member:read': 'Read your private planning data' },
  } } };
}

function agentCard() {
  return {
    name: 'OpenPride', description: 'Public LGBTQIA+ events, places and resources discovery (read-only), plus member-scoped private inbox and outing-planning tools via OAuth.',
    url: `${base()}/mcp`, version: '1.0.0', protocolVersion: MCP_PROTOCOL, documentationUrl: `${base()}/AGENTS.md`,
    provider: { organization: 'OpenPride', url: base() },
    capabilities: { streaming: false, pushNotifications: false },
    securitySchemes: { oauth: oauthScheme(), memberToken: { type: 'http', scheme: 'bearer' } },
    security: [{}, { memberToken: [] }, { oauth: ['member:read'] }, { oauth:['inbox:read'] }, { oauth:['inbox:write'] }],
    authentication: { schemes: ['none', 'Bearer'], description: memberHelp },
    defaultInputModes: ['application/json'], defaultOutputModes: ['application/json'],
    skills: memberMcpTools().map((t) => ({ id: t.name, name: t.name, description: t.description, tags: [t.scope] })),
  };
}

type RpcId = string | number | null;
const rpcError = (id: RpcId, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
const rpcResult = (id: RpcId, result: unknown) => ({ jsonrpc: '2.0', id, result });

async function runTool(t: ToolDef<any, any>, args: unknown, auth: McpAuth = null) {
  const parsed = t.input.safeParse(args ?? {});
  if (!parsed.success) return { content: [{ type: 'text', text: 'invalid_arguments' }], isError: true, structuredContent: { error: 'invalid_arguments', issues: parsed.error.issues.map((i: z.core.$ZodIssue) => ({ path: i.path.join('.'), message: i.message })) } };
  let timer: NodeJS.Timeout | undefined;
  try {
    const out = await Promise.race([
      t.run({ userId: auth?.userId ?? '', locale: auth?.locale ?? 'en', runId: randomUUID(), client: pool }, parsed.data),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), t.timeoutMs); }),
    ]);
    return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out as object, isError: false };
  } catch (e: any) {
    const code = e?.message === 'timeout' ? 'timeout' : 'tool_failed';
    return { content: [{ type: 'text', text: code }], structuredContent: { error: code }, isError: true };
  } finally { if (timer) clearTimeout(timer); }
}

async function handleRpc(msg: any, auth: McpAuth = null): Promise<object | null> {
  const tools = auth ? memberMcpTools().filter(t => auth.scopes.includes(t.scope)) : publicMcpTools();
  const id: RpcId = msg && (typeof msg.id === 'string' || typeof msg.id === 'number') ? msg.id : null;
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(id, -32600, 'invalid_request');
  const isNotification = !('id' in msg);
  switch (msg.method) {
    case 'initialize':
      return rpcResult(id, { protocolVersion: MCP_PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: auth
        ? `Approved scopes: ${auth.scopes.join(" ")}. Never publish private information. Rules: ${base()}/AGENTS.md`
        : `Read-only public OpenPride data. Rules: ${base()}/AGENTS.md` });
    case 'notifications/initialized': case 'notifications/cancelled':
      return null;
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: inputSchema(t), outputSchema: outputSchema(t), annotations: { readOnlyHint: !t.write, openWorldHint: t.write } })) });
    case 'tools/call': {
      const name = msg.params?.name;
      const t = typeof name === 'string' ? tools.find(tool => tool.name === name) : null;
      if (!t || !tools.includes(t)) return rpcError(id, -32602, 'unknown_tool');
      const res = await runTool(t, msg.params?.arguments, auth);
      if (auth && t.scope !== 'public:read') {
        await audit(auth.userId, 'agent_token.tool_called', { kind: 'agent_token', id: auth.tokenId }, { tool: t.name, ok: !res.isError }, 'agent').catch(() => {});
      }
      return rpcResult(id, res);
    }
    default:
      return isNotification ? null : rpcError(id, -32601, 'method_not_found');
  }
}

export function agentRoutes(app: FastifyInstance) {
  inboxCalendarRoutes(app);
  const cache = (reply: FastifyReply) => reply.header('Cache-Control', 'public, max-age=300').header('Access-Control-Allow-Origin', '*');
  app.get('/agents', async (_req, reply) => cache(reply).type('text/html; charset=utf-8').send(docsHtml(true)));
  for (const p of ['/AGENTS.md', '/agents.md']) {
    app.get(p, async (_req, reply) => { cache(reply).type('text/markdown; charset=utf-8'); return agentsMarkdown(); });
  }
  app.get('/llms.txt', async (_req, reply) => { cache(reply).type('text/plain; charset=utf-8'); return llmsTxt(false); });
  app.get('/llms-full.txt', async (_req, reply) => { cache(reply).type('text/plain; charset=utf-8'); return llmsTxt(true); });
  app.get('/openapi.json', async (_req, reply) => { cache(reply).type('application/json; charset=utf-8'); return openApi(); });
  app.get('/api/docs', async (_req, reply) => { reply.header('Cache-Control', 'public, max-age=300').type('text/html; charset=utf-8'); return docsHtml(); });
  for (const path of ['/.well-known/agent-card.json', '/.well-known/agents.json', '/.well-known/agent.json']) {
    app.get(path, async (_req, reply) => { cache(reply).type('application/json; charset=utf-8'); return agentCard(); });
  }

  app.get('/mcp', async (_req, reply) => reply.code(405).header('Allow', 'POST').send({ error: 'method_not_allowed', hint: 'POST JSON-RPC 2.0 to /mcp; streaming is not offered' }));
  app.options('/mcp', async (_req, reply) => reply.code(204).header('Access-Control-Allow-Origin', '*').header('Access-Control-Allow-Methods', 'POST').header('Access-Control-Allow-Headers', 'authorization, content-type, mcp-protocol-version').send());
  app.post('/mcp', async (req, reply) => {
    reply.header('Cache-Control', 'no-store').header('Access-Control-Allow-Origin', '*');
    if (!String(req.headers['content-type'] ?? '').includes('application/json')) return reply.code(415).send(rpcError(null, -32600, 'content_type_must_be_application_json'));
    if (!(await rateLimit(`mcp:${req.ip}`, 60, 60))) return reply.code(429).send(rpcError(null, -32000, 'rate_limited'));
    let auth: McpAuth = null;
    const authz = String(req.headers.authorization ?? '');
    if (authz) {
      const m = /^Bearer\s+(\S+)$/i.exec(authz);
      auth = m ? await authenticateAgentToken(m[1]) : null;
      if (!auth) {
        return reply.code(401).header('WWW-Authenticate', `Bearer realm="openpride", error="invalid_token", resource_metadata="${base()}/.well-known/oauth-protected-resource"`)
          .send(rpcError(null, -32001, 'invalid_token'));
      }
      if (!(await rateLimit(`mcp:t:${auth.tokenId}`, 120, 3600))) return reply.code(429).send(rpcError(null, -32000, 'rate_limited'));
    }
    const body = req.body as any;
    if (Array.isArray(body)) {
      if (!body.length || body.length > 10) return reply.code(400).send(rpcError(null, -32600, 'invalid_request'));
      const out = (await Promise.all(body.map((m) => handleRpc(m, auth)))).filter(Boolean);
      return out.length ? reply.send(out) : reply.code(202).send();
    }
    const out = await handleRpc(body, auth);
    return out ? reply.send(out) : reply.code(202).send();
  });

  app.get('/api/v1/me/inbox', async (req, reply) => {
    const u = requireUser(req,reply); if (!u) return;
    reply.header('Cache-Control','no-store');
    const parsed = z.object({focus:z.string().uuid().optional()}).safeParse(req.query ?? {});
    if (!parsed.success) return reply.code(400).send({error:'invalid'});
    return {...await listPrivate(u.id,parsed.data.focus), google:!!calendarClient()};
  });
  app.post('/api/v1/me/inbox', async (req, reply) => {
    const u = requireUser(req,reply); if (!u) return;
    const input = inboxInput.safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error:'invalid' });
    try { return await addPrivate(u.id,input.data); }
    catch (err) {
      if (!(err instanceof CaptureError)) throw err;
      return reply.code(err.message === 'rate_limited' ? 429 : err.message === 'key_conflict' ? 409 : 400).send({ error:err.message });
    }
  });
  app.post('/api/v1/me/inbox/poster',{bodyLimit:2000000},async (req,reply) => {
    const u = requireUser(req,reply); if (!u) return;
    const input = z.object({mime:z.enum(['image/jpeg','image/png','image/webp']),
      value:z.base64().min(4).max(1960000), idempotencyKey:z.uuid()}).strict().safeParse(req.body);
    if (!input.success) return reply.code(400).send({error:'invalid'});
    if (!await rateLimit('poster:'+u.id,10,3600)) return reply.code(429).send({error:'rate_limited'});
    const {mime,value,idempotencyKey} = input.data;
    try { return await addPrivate(u.id,{kind:'poster',value,idempotencyKey},mime); }
    catch (err) {
      if (!(err instanceof CaptureError || err instanceof IntakeError)) throw err;
      return reply.code(err.message==='rate_limited'?429:err.message==='key_conflict'?409:400).send({error:err.message});
    }
  });
  for (const action of ['plan','suggest'] as const) {
    app.post('/api/v1/me/inbox/:id/'+action,async (req,reply) => {
      const u = requireUser(req,reply); if (!u) return;
      const {id} = req.params as {id:string};
      if (action === 'suggest' && !z.object({consent:z.literal(true)}).strict().safeParse(req.body).success)
        return reply.code(400).send({error:'consent_required'});
      const zone = z.object({timezone:z.string().max(64).refine(validTimeZone)}).safeParse(req.body);
      try {
        const result = isUuid(id) && await actOnPrivate(u.id,id,action,zone.data?.timezone);
        return result || reply.code(404).send({error:'not_found'});
      } catch (err) {
        if (!(err instanceof CaptureError)) throw err;
        return reply.code(422).send({error:err.message});
      }
    });
  }
  app.delete('/api/v1/me/inbox/:id', async (req,reply) => {
    const u = requireUser(req,reply); if (!u) return;
    const {id} = req.params as {id:string};
    if (isUuid(id)) await tx(async c => {
      const removed = await c.query('DELETE FROM private_inbox WHERE id=$1 AND user_id=$2',[id,u.id]);
      if (removed.rowCount) await c.query("DELETE FROM notifications WHERE user_id=$1 AND kind='inbox.changed' AND payload->>'itemId'=$2",[u.id,id.toLowerCase()]);
    });
    return reply.code(204).send();
  });

  /* Member-issued agent tokens. Cookie session + CSRF (enforced globally for /api/ unsafe methods). */
  const tokenView = (r: any) => ({ id: r.id, label: r.label, prefix: r.prefix, scopes: r.scopes, created_at: r.created_at, expires_at: r.expires_at, last_used_at: r.last_used_at, use_count: r.use_count, inboxHook: r.inbox_target === planReceiver('INBOX')?.target ? r.inbox_hook : null, planHook: r.hook_target === planReceiver()?.target ? r.plan_hook : null });
  app.get('/api/v1/me/agent-tokens', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const rows = await q(`SELECT * FROM agent_tokens WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`, [u.id]);
    return { tokens: rows.map(tokenView), tools: memberMcpTools().filter((t) => t.scope === 'member:read').map((t) => t.name), endpoint: `${base()}/mcp` };
  });
  app.put('/api/v1/me/agent-tokens/:id/inbox-hook', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    const input = z.object({ consent:z.boolean(), endpoint:z.string().optional() }).strict().safeParse(req.body);
    if (!isUuid(id) || !input.success) return reply.code(400).send({ error:'invalid' });
    const receiver = planReceiver('INBOX');
    if (input.data.consent && (!receiver || input.data.endpoint !== receiver.url.href))
      return reply.code(400).send({ error:'invalid_receiver' });
    if (!(await rateLimit(`agent-hook:${u.id}`, 60, 3600))) return reply.code(429).send({ error:'rate_limited' });
    const target = input.data.consent ? receiver!.target : null;
    const row = await tx(async c => {
      const updated = await one(`UPDATE agent_tokens SET inbox_target=$3,
        inbox_hook=CASE WHEN $3::text IS NULL THEN NULL WHEN inbox_target=$3 THEN inbox_hook ELSE gen_random_uuid() END
        WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now() AND 'inbox:read'=ANY(scopes)
        RETURNING inbox_hook`, [id,u.id,target], c);
      if (updated) await audit(u.id, 'agent_token.inbox_hook', {kind:'agent_token',id}, {enabled:!!target}, 'user', c);
      return updated;
    });
    if (!row) return reply.code(404).send({ error:'not_found' });
    return { subscription:row.inbox_hook };
  });
  app.put('/api/v1/me/agent-tokens/:id/plan-hook', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    const input = z.object({ consent:z.boolean(), endpoint:z.string().optional() }).strict().safeParse(req.body);
    if (!isUuid(id) || !input.success) return reply.code(400).send({ error:'invalid' });
    const receiver = planReceiver();
    if (input.data.consent && (!receiver || input.data.endpoint !== receiver.url.href))
      return reply.code(400).send({ error:'invalid_receiver' });
    if (!(await rateLimit(`agent-hook:${u.id}`, 60, 3600))) return reply.code(429).send({ error:'rate_limited' });
    const target = input.data.consent ? receiver!.target : null;
    const row = await tx(async c => {
      const updated = await one(`UPDATE agent_tokens SET hook_target=$3,
        plan_hook=CASE WHEN $3::text IS NULL THEN NULL WHEN hook_target=$3 THEN plan_hook ELSE gen_random_uuid() END
        WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now() AND 'member:read'=ANY(scopes)
        RETURNING plan_hook`, [id,u.id,target], c);
      if (updated) await audit(u.id, 'agent_token.plan_hook', {kind:'agent_token',id}, {enabled:!!target}, 'user', c);
      return updated;
    });
    if (!row) return reply.code(404).send({ error:'not_found' });
    return { subscription:row.plan_hook };
  });
  const createBody = z.object({ label: z.string().trim().min(1).max(60), days: z.number().int().min(1).max(90).default(30), consent: z.literal(true) });
  app.post('/api/v1/me/agent-tokens', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = createBody.safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: p.error.issues.some((i) => i.path[0] === 'consent') ? 'consent_required' : 'invalid' });
    if (!(await rateLimit(`agent-token:${u.id}`, 10, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const issued = await issueAgentToken(u.id, p.data.label, p.data.days, null);
    if (!issued) return reply.code(409).send({ error: 'too_many_tokens', max: MAX_ACTIVE_TOKENS });
    const { raw, row } = issued;
    reply.header('Cache-Control', 'no-store');
    return reply.code(201).send({ token: raw, agentToken: tokenView(row), endpoint: `${base()}/mcp` });
  });
  for (const path of ['/api/v1/me/agent-tokens', '/api/v1/me/agent-tokens/:id']) {
    app.delete(path, async (req, reply) => {
      const u = requireUser(req, reply); if (!u) return;
      const { id } = req.params as { id?: string };
      if (id !== undefined && !isUuid(id)) return reply.code(404).send({ error: 'not_found' });
      const revoked = await tx(async c => {
        await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [u.id]);
        const r = await c.query(`UPDATE agent_tokens SET revoked_at = now()
          WHERE user_id = $1 AND ($2::uuid IS NULL OR id = $2) AND revoked_at IS NULL RETURNING id`, [u.id, id ?? null]);
        if (!r.rowCount) return 0;
        await c.query(`INSERT INTO consents(user_id, kind, granted)
          SELECT $1, 'agent_access', false WHERE NOT EXISTS (
            SELECT 1 FROM agent_tokens WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
          )`, [u.id]);
        for (const row of r.rows) await audit(u.id, 'agent_token.revoked', { kind: 'agent_token', id: row.id }, {}, 'user', c);
        return r.rowCount;
      });
      if (id && !revoked) return reply.code(404).send({ error: 'not_found' });
      return { ok: true, revoked };
    });
  }
}

export async function activeAgentTokenCount(userId: string) {
  return (await one<{ n: number }>(`SELECT count(*)::int AS n FROM agent_tokens WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()`, [userId]))?.n ?? 0;
}
export const MAX_AGENT_TOKENS = MAX_ACTIVE_TOKENS;
/** Issues a scoped agent token; records consent and audit. Returns the raw token exactly once. */
export async function issueAgentToken(userId: string, label: string, days: number, clientId: string | null, scopes = ['public:read','member:read']) {
  const raw = AGENT_TOKEN_PREFIX + token(32);
    const row = await tx(async c => {
      // Serialize the active-token limit and consent transitions for this member.
      await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
      const active = await one<{ n: number }>(`SELECT count(*)::int AS n FROM agent_tokens WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()`, [userId], c);
      if ((active?.n ?? 0) >= MAX_ACTIVE_TOKENS) return null;
      const result = await c.query(`INSERT INTO agent_tokens(user_id, label, token_hash, prefix, scopes, expires_at, client_id)
        VALUES ($1,$2,$3,$4,$7, now() + make_interval(days => $5), $6) RETURNING *`, [userId, label, sha256(raw), raw.slice(0, 10), days, clientId, scopes]);
      await c.query(`INSERT INTO consents(user_id, kind, granted) VALUES ($1, 'agent_access', true)`, [userId]);
      await audit(userId, 'agent_token.created', { kind: 'agent_token', id: result.rows[0].id }, { scopes, days }, 'user', c);
      return result.rows[0];
    });
    return row ? { raw, row } : null;
}
async function authenticateAgentToken(raw: string): Promise<McpAuth> {
  if (!raw.startsWith(AGENT_TOKEN_PREFIX) || raw.length > 80) return null;
  const row = await one<{ id: string; user_id: string; scopes: string[]; email: string; locale: string | null }>(
    `UPDATE agent_tokens t SET last_used_at = now(), use_count = use_count + 1
       FROM users u
      WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND t.expires_at > now() AND u.id = t.user_id AND u.suspended_at IS NULL
    RETURNING t.id, t.user_id, t.scopes, u.email, u.locale`, [sha256(raw)]);
  return row && await allowReservedLogin(row.email, row.user_id) ? { scopes: row.scopes, userId: row.user_id, tokenId: row.id, locale: row.locale ?? 'en' } : null;
}
