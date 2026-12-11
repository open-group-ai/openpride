import type { FastifyInstance, FastifyReply } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db.ts';
import { config } from '../config.ts';
import { rateLimit } from '../lib/security.ts';
import { TOOLS, getTool, type ToolDef } from '../ai/tools.ts';

/*
 * Agent discovery (task 2026-12-10 §4 "Agents – Start here!").
 * Machine endpoints always answer with their own content type — never the SPA shell — and are generated from the
 * same tool registry the Concierge uses, so documentation cannot drift from what actually runs.
 * Anonymous MCP exposes only side-effect-free public:read tools that need no inference and fetch no URLs.
 * Member scopes (plans, drafts, captures) stay behind a signed-in session with explicit confirmation in the app.
 */
const ANON_EXCLUDED = new Set(['events.extract_draft', 'captures.inspect']);
export const publicMcpTools = (): ToolDef<any, any>[] =>
  (TOOLS as readonly ToolDef<any, any>[]).filter((t) => t.scope === 'public:read' && !t.write && !ANON_EXCLUDED.has(t.name));

const MCP_PROTOCOL = '2025-06-18';
const SERVER_INFO = { name: 'openpride', title: 'OpenPride public discovery', version: '1.0.0' };
const inputSchema = (t: ToolDef<any, any>) => z.toJSONSchema(t.input, { unrepresentable: 'any', io: 'input' });
const outputSchema = (t: ToolDef<any, any>) => z.toJSONSchema(t.output, { unrepresentable: 'any' });

const base = () => config.publicUrl.replace(/\/$/, '');

function agentsMarkdown() {
  const tools = publicMcpTools();
  return `# Agents – Start here!

OpenPride is a community-first LGBTQIA+ events, places and resources guide. This page tells AI agents and developers
how to read public OpenPride data safely. Everything listed here is public, read-only and needs no account.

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

## Public MCP tools (scope \`public:read\`)

${tools.map((t) => `- \`${t.name}\` — ${t.description}`).join('\n')}

Call them with \`tools/call\`. Results carry provenance (source, verification date, freshness); quote it rather than
restating facts as certain. Prices are "free", "paid" or "unknown" — never invent a price.

## Rules for agents

- Read only. Anonymous MCP never creates, edits, publishes or sends anything.
- Member actions (private plans, invites, organizer drafts, saved links) are not available here. A person must sign in
  at ${base()} and confirm each action themselves; members can revoke invite links and delete their account at any time.
- Do not scrape pages when an endpoint exists. Respect \`429\` and its \`Retry-After\` header (limit: 60 MCP calls per
  minute per client address).
- Do not infer anyone's identity, health status or location from community data. Do not re-share private group content.
- Link back to the canonical \`url\` of each event, place or resource.

## Errors

MCP uses JSON-RPC errors: \`-32600\` invalid request, \`-32601\` unknown method,
\`-32602\` invalid params or unknown tool, \`-32000\` rate limited (HTTP 429). A body that is not valid JSON gets HTTP 400 \`{ "error": "invalid_json" }\`. Tool failures return \`isError: true\` with a short code.
REST errors are JSON \`{ "error": "<code>" }\` with a matching HTTP status.
`;
}

function llmsTxt(full: boolean) {
  const tools = publicMcpTools();
  const head = `# OpenPride

> Community-first LGBTQIA+ events, places and resources. Public data is read-only and needs no account.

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

${tools.map((t) => `### ${t.name}\n\n${t.description}\n\nInput schema:\n\n\`\`\`json\n${JSON.stringify(inputSchema(t), null, 2)}\n\`\`\`\n`).join('\n')}`;
}

const err = { type: 'object', properties: { error: { type: 'string' } }, required: ['error'] };
const listParams = (names: string[]) => names.map((n) => ({ name: n, in: 'query', required: false, schema: { type: 'string' } }));
function openApi() {
  const json = (schema: object) => ({ content: { 'application/json': { schema } } });
  const ok = (description: string) => ({ '200': { description, ...json({ type: 'object' }) }, '429': { description: 'Rate limited (see Retry-After)', ...json(err) } });
  return {
    openapi: '3.1.0',
    info: { title: 'OpenPride public API', version: '1.0.0', description: 'Public, read-only OpenPride data. See /AGENTS.md for agent rules.' },
    servers: [{ url: base() }],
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
          operationId: 'mcp', summary: 'MCP JSON-RPC 2.0 (initialize, tools/list, tools/call) — public:read tools only',
          requestBody: { required: true, ...json({ type: 'object', required: ['jsonrpc', 'method'], properties: { jsonrpc: { const: '2.0' }, id: {}, method: { type: 'string' }, params: { type: 'object' } } }) },
          responses: { '200': { description: 'JSON-RPC response', ...json({ type: 'object' }) }, '202': { description: 'Notification accepted' }, '429': { description: 'Rate limited', ...json({ type: 'object' }) } },
        },
      },
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
function docsHtml() {
  const tools = publicMcpTools();
  const rows = Object.entries(openApi().paths).flatMap(([p, ops]) => Object.entries(ops).map(([m, o]: [string, any]) => `<tr><td><code>${m.toUpperCase()}</code></td><td><code>${esc(p)}</code></td><td>${esc(o.summary)}</td></tr>`));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>OpenPride API docs</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:0 auto;padding:24px 16px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #8884;padding:6px;text-align:left;vertical-align:top}code{word-break:break-word}</style></head>
<body><h1>OpenPride API docs</h1><p>Public, read-only data. Agents: read <a href="/AGENTS.md">Agents – Start here!</a> first. Machine-readable: <a href="/openapi.json">openapi.json</a>, <a href="/llms.txt">llms.txt</a>, <a href="/llms-full.txt">llms-full.txt</a>, <a href="/.well-known/agent-card.json">agent card</a>.</p>
<h2>REST endpoints</h2><table><thead><tr><th>Method</th><th>Path</th><th>What</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<h2>MCP tools (POST /mcp)</h2><ul>${tools.map((t) => `<li><code>${esc(t.name)}</code> — ${esc(t.description)}</li>`).join('')}</ul>
<p>Errors are JSON. Respect <code>429</code> and <code>Retry-After</code>.</p></body></html>`;
}

function agentCard() {
  return {
    name: 'OpenPride', description: 'Public LGBTQIA+ events, places and resources discovery (read-only).',
    url: `${base()}/mcp`, version: '1.0.0', protocolVersion: MCP_PROTOCOL, documentationUrl: `${base()}/AGENTS.md`,
    provider: { organization: 'OpenPride', url: base() },
    capabilities: { streaming: false, pushNotifications: false },
    authentication: { schemes: ['none'] },
    defaultInputModes: ['application/json'], defaultOutputModes: ['application/json'],
    skills: publicMcpTools().map((t) => ({ id: t.name, name: t.name, description: t.description, tags: ['public:read'] })),
  };
}

type RpcId = string | number | null;
const rpcError = (id: RpcId, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
const rpcResult = (id: RpcId, result: unknown) => ({ jsonrpc: '2.0', id, result });

async function runTool(t: ToolDef<any, any>, args: unknown) {
  const parsed = t.input.safeParse(args ?? {});
  if (!parsed.success) return { content: [{ type: 'text', text: 'invalid_arguments' }], isError: true, structuredContent: { error: 'invalid_arguments', issues: parsed.error.issues.map((i: z.core.$ZodIssue) => ({ path: i.path.join('.'), message: i.message })) } };
  let timer: NodeJS.Timeout | undefined;
  try {
    const out = await Promise.race([
      t.run({ userId: '', locale: 'en', runId: randomUUID(), client: pool }, parsed.data),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), t.timeoutMs); }),
    ]);
    return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out as object, isError: false };
  } catch (e: any) {
    const code = e?.message === 'timeout' ? 'timeout' : 'tool_failed';
    return { content: [{ type: 'text', text: code }], structuredContent: { error: code }, isError: true };
  } finally { if (timer) clearTimeout(timer); }
}

async function handleRpc(msg: any): Promise<object | null> {
  const id: RpcId = msg && (typeof msg.id === 'string' || typeof msg.id === 'number') ? msg.id : null;
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(id, -32600, 'invalid_request');
  const isNotification = !('id' in msg);
  switch (msg.method) {
    case 'initialize':
      return rpcResult(id, { protocolVersion: MCP_PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: `Read-only public OpenPride data. Rules: ${base()}/AGENTS.md` });
    case 'notifications/initialized': case 'notifications/cancelled':
      return null;
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: publicMcpTools().map((t) => ({ name: t.name, description: t.description, inputSchema: inputSchema(t), outputSchema: outputSchema(t), annotations: { readOnlyHint: true, openWorldHint: false } })) });
    case 'tools/call': {
      const name = msg.params?.name;
      const t = typeof name === 'string' ? getTool(name) : null;
      if (!t || !publicMcpTools().includes(t)) return rpcError(id, -32602, 'unknown_tool');
      return rpcResult(id, await runTool(t, msg.params?.arguments));
    }
    default:
      return isNotification ? null : rpcError(id, -32601, 'method_not_found');
  }
}

export function agentRoutes(app: FastifyInstance) {
  const cache = (reply: FastifyReply) => reply.header('Cache-Control', 'public, max-age=300').header('Access-Control-Allow-Origin', '*');
  for (const p of ['/AGENTS.md', '/agents.md', '/agents']) {
    app.get(p, async (_req, reply) => { cache(reply).type('text/markdown; charset=utf-8'); return agentsMarkdown(); });
  }
  app.get('/llms.txt', async (_req, reply) => { cache(reply).type('text/plain; charset=utf-8'); return llmsTxt(false); });
  app.get('/llms-full.txt', async (_req, reply) => { cache(reply).type('text/plain; charset=utf-8'); return llmsTxt(true); });
  app.get('/openapi.json', async (_req, reply) => { cache(reply).type('application/json; charset=utf-8'); return openApi(); });
  app.get('/api/docs', async (_req, reply) => { reply.header('Cache-Control', 'public, max-age=300').type('text/html; charset=utf-8'); return docsHtml(); });
  app.get('/.well-known/agent-card.json', async (_req, reply) => { cache(reply).type('application/json; charset=utf-8'); return agentCard(); });

  app.get('/mcp', async (_req, reply) => reply.code(405).header('Allow', 'POST').send({ error: 'method_not_allowed', hint: 'POST JSON-RPC 2.0 to /mcp; streaming is not offered' }));
  app.options('/mcp', async (_req, reply) => reply.code(204).header('Access-Control-Allow-Origin', '*').header('Access-Control-Allow-Methods', 'POST').header('Access-Control-Allow-Headers', 'content-type, mcp-protocol-version').send());
  app.post('/mcp', async (req, reply) => {
    reply.header('Cache-Control', 'no-store').header('Access-Control-Allow-Origin', '*');
    if (!String(req.headers['content-type'] ?? '').includes('application/json')) return reply.code(415).send(rpcError(null, -32600, 'content_type_must_be_application_json'));
    if (!(await rateLimit(`mcp:${req.ip}`, 60, 60))) return reply.code(429).send(rpcError(null, -32000, 'rate_limited'));
    const body = req.body as any;
    if (Array.isArray(body)) {
      if (!body.length || body.length > 10) return reply.code(400).send(rpcError(null, -32600, 'invalid_request'));
      const out = (await Promise.all(body.map(handleRpc))).filter(Boolean);
      return out.length ? reply.send(out) : reply.code(202).send();
    }
    const out = await handleRpc(body);
    return out ? reply.send(out) : reply.code(202).send();
  });
}
