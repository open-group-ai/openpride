import { formatMessage, isWebPage, pageMeta, PUBLIC_PAGES, publicPath } from '@openpride/shared/src/i18n/core.ts';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { aasaDocument } from './lib/aasa.ts';
import { assetLinksDocument } from './lib/assetlinks.ts';
import { logUrl } from './lib/logRedact.ts';
import cookie from '@fastify/cookie';
import fstatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config, isProd } from './config.ts';
import { en as enMsgs } from '@openpride/shared/src/i18n/en.ts';
import { es as esMsgs } from '@openpride/shared/src/i18n/es.ts';
import { pt as ptMsgs } from '@openpride/shared/src/i18n/pt-PT.ts';
import { deriveFormat, optionsFor } from './lib/attendance.ts';
import { isTransientConnect, one, pool, q } from './db.ts';
import { registerAuth } from './auth.ts';
import { authRoutes } from './routes/auth.ts';
import { publicRoutes } from './routes/public.ts';
import { memberRoutes } from './routes/member.ts';
import { communityRoutes } from './routes/community.ts';
import { organizeRoutes } from './routes/organize.ts';
import { conciergeRoutes } from './routes/concierge.ts';
import { adminRoutes } from './routes/admin.ts';
import { cityRoutes } from './routes/cities.ts';
import { passportRoutes } from './routes/passport.ts';
import { planRoutes } from './routes/plans.ts';
import { adminGraphRoutes } from './routes/admin-graph.ts';
import { activationRoutes } from './routes/activation.ts';
import { partnerRoutes } from './routes/partner.ts';
import { workflowRoutes } from './routes/workflows.ts';
import { agentRoutes } from './routes/agents.ts';
import { oauthRoutes } from './routes/oauth.ts';
import { connectorRoutes } from './routes/connectors.ts';
import { analyticsRoutes } from './routes/analytics.ts';
import { captureRoutes } from './routes/captures.ts';
import { planDecisionRoutes } from './routes/planDecisions.ts';
import { requestScope } from './lib/security.ts';
import { planRecoveryRoutes } from './routes/planRecovery.ts';
import { practicalRoutes } from './routes/practical.ts';
import { savedSearchRoutes } from './routes/savedSearches.ts';

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "img-src 'self' data: https:", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join('; ');

/** Server-side meta for shareable pages so links unfurl correctly without JS. */
async function metaFor(path: string): Promise<{ title: string; description: string; image?: string | null; jsonLd?: unknown } | null> {
  const m = path.match(/^\/(events|news|organizations|groups)\/([^/?#]+)/);
  if (!m) return null;
  const [, kind, ref] = m;
  const demo = isProd ? 'AND is_demo = false' : '';
  if (kind === 'events') {
    const e = await one(`SELECT id, title, summary, image_url, starts_at, ends_at, venue_name, city, country, status FROM events WHERE slug = $1 AND status <> 'draft' AND visibility = 'public' ${demo}`, [ref]);
    if (!e) return null;
    const url = `${config.publicUrl}/events/${ref}`;
    const format = deriveFormat((await optionsFor([e.id])).get(e.id) ?? [], e.venue_name);
    // The virtual location is always OpenPride's public page, never a join link (§2 meeting-link policy).
    const place = e.city ? { '@type': 'Place', name: e.venue_name ?? e.city, address: { '@type': 'PostalAddress', addressLocality: e.city, addressCountry: e.country } } : null;
    const virtual = { '@type': 'VirtualLocation', url };
    const location = format === 'hybrid' && place ? [place, virtual] : format === 'online' || !place ? virtual : place;
    const mode = format === 'hybrid' ? 'Mixed' : format === 'online' || !place ? 'Online' : 'Offline';
    return { title: `${e.title} · OpenPride`, description: e.summary || (e.city ?? 'Online'), image: e.image_url, jsonLd: {
      '@context': 'https://schema.org', '@type': 'Event', name: e.title, startDate: e.starts_at, endDate: e.ends_at ?? undefined,
      eventStatus: e.status === 'cancelled' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
      eventAttendanceMode: `https://schema.org/${mode}EventAttendanceMode`, location, url } };
  }
  if (kind === 'news' && /^[0-9a-f-]{36}$/i.test(ref)) {
    const n = await one(`SELECT i.title, coalesce(i.summary, i.excerpt) AS d, s.name FROM news_items i JOIN news_sources s ON s.id = i.source_id WHERE i.id = $1 AND i.status = 'published'`, [ref]);
    return n ? { title: `${n.title} · ${n.name} · OpenPride`, description: n.d } : null;
  }
  if (kind === 'organizations') {
    const o = await one(`SELECT name, description FROM organizations WHERE slug = $1 AND hidden_at IS NULL ${demo}`, [ref]);
    return o ? { title: `${o.name} · OpenPride`, description: o.description.slice(0, 200) } : null;
  }
  if (kind === 'groups') {
    const g = await one(`SELECT name, description FROM groups WHERE slug = $1 AND visibility = 'public' AND hidden_at IS NULL ${demo}`, [ref]);
    return g ? { title: `${g.name} · OpenPride`, description: g.description.slice(0, 200) } : null;
  }
  return null;
}

export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.env === 'test' ? false : { level: 'info', redact: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-csrf-token"]'],
      // Capability tokens and shared links live in URL paths and query strings: never write them to logs.
      serializers: { req: (r: any) => ({ method: r.method, url: logUrl(r.url), hostname: r.hostname, remoteAddress: r.ip }) } },
    trustProxy: '127.0.0.1', bodyLimit: 1_000_000,
  });
  await app.register(cookie);
  // Global rate limit (in addition to the per-action Postgres buckets); writes are stricter than reads. Reads, writes and
  // analytics beacons count separately, and signed-in requests count per account, so people sharing one network do not
  // use up each other's allowance. Guests count per IP. registerAuth's hook runs first, so req.user is set here.
  const isRead = (req: FastifyRequest) => req.method === 'GET' || req.method === 'HEAD';
  // One page needs many built files. If they counted, a few visits from a shared address would leave the page white.
  const isBuiltFile = (route = '') => /\.\w+$/.test(route) && existsSync(join(config.webDist, route));
  await app.register(rateLimit, {
    global: true, timeWindow: '1 minute',
    max: (req) => (isRead(req) ? 600 : 120),
    keyGenerator: (req) => `${isRead(req) ? 'read' : req.url.split('?')[0] === '/api/v1/analytics/events' ? 'beacon' : 'write'}:${req.user ? `u:${req.user.id}` : `ip:${req.ip}`}`,
    allowList: (req) => req.url === '/healthz' || req.url === '/readyz' || isBuiltFile(req.routeOptions.url),
    errorResponseBuilder: () => ({ statusCode: 429, error: 'rate_limited' }),
  });
  // Accept an empty JSON body as {} (native clients POST without a body for action endpoints).
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body.trim() : '';
    if (!text) return done(null, {});
    try { done(null, JSON.parse(text)); } catch { const e: any = new Error('invalid_json'); e.statusCode = 400; e.code = 'invalid_json'; done(e, undefined); }
  });
  registerAuth(app);
  // Many accounts behind one address still share a ceiling, so rotating accounts cannot lift the per-IP limit.
  const ipCeiling = app.createRateLimit({ max: (req) => (isRead(req) ? 6000 : 1200), keyGenerator: (req) => `ceiling:${isRead(req) ? 'read' : 'write'}:${req.ip}` });
  app.addHook('onRequest', async (req, reply) => {
    if (!req.user) return;
    const l = await ipCeiling(req);
    if (!l.isAllowed && l.isExceeded) return reply.code(429).header('Retry-After', String(l.ttlInSeconds)).send({ error: 'rate_limited' });
  });

  app.addHook('onRequest', (req, reply, done) => { requestScope.run({}, done); });
  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    // Every 429 tells clients when to come back (fixed-window limits; routes with a precise value set their own).
    if (reply.statusCode === 429 && !reply.hasHeader('retry-after')) reply.header('Retry-After', String(requestScope.getStore()?.retryAfter ?? 60));
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    reply.header('X-Frame-Options', 'DENY');
    if (config.cookieSecure) reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    // API default is no-store; a route that set its own policy (e.g. `private, no-store`) keeps it.
    if (req.url.startsWith('/api/') && !reply.hasHeader('cache-control')) reply.header('Cache-Control', 'no-store');
    else reply.header('Content-Security-Policy', CSP);
    return payload;
  });

  app.setErrorHandler((err: any, req, reply) => {
    // Database refused new connections even after retries: a temporary capacity problem, not a bug in this request.
    if (isTransientConnect(err)) {
      req.log.error({ err: { message: err.message, code: err.code } }, 'db_unavailable');
      return reply.code(503).header('Retry-After', '5').send({ error: 'service_busy' });
    }
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err: { message: err.message, code: err.code } }, 'request_failed');
    reply.code(status).send({ error: status >= 500 ? 'server_error' : status === 429 ? 'rate_limited' : (err.code ?? 'bad_request') });
  });

  /* Health */
  app.get('/healthz', async () => ({ ok: true, revision: config.revision }));
  app.get('/readyz', async (_req, reply) => {
    try {
      await one('SELECT 1');
      const m = await q<{ name: string }>('SELECT name FROM schema_migrations ORDER BY name');
      return { ok: true, revision: config.revision, builtAt: config.builtAt, env: config.env, db: 'ok', migrations: m.map((r) => r.name) };
    } catch {
      return reply.code(503).send({ ok: false, revision: config.revision, db: 'error' });
    }
  });
  app.get('/api/v1/revision', async () => ({ revision: config.revision, builtAt: config.builtAt, env: config.env }));

  authRoutes(app); publicRoutes(app); memberRoutes(app); communityRoutes(app); organizeRoutes(app); conciergeRoutes(app); adminRoutes(app);
  cityRoutes(app); passportRoutes(app); planRoutes(app); adminGraphRoutes(app); workflowRoutes(app); connectorRoutes(app); analyticsRoutes(app); activationRoutes(app); partnerRoutes(app); captureRoutes(app); planDecisionRoutes(app); planRecoveryRoutes(app); practicalRoutes(app); savedSearchRoutes(app); agentRoutes(app); oauthRoutes(app);
  // Development only: UI tests assert fixture prerequisites before launching (read-only, no personal data).
  if (!isProd) app.get('/api/v1/dev/fixtures', async () => (await import('./lib/devFixtures.ts')).checkDevFixtures());

  const assetLinks = assetLinksDocument(process.env.MOBILE_ASSETLINKS_JSON, isProd);
  app.get('/.well-known/assetlinks.json', async (_req, reply) => {
    if (!assetLinks) return reply.header('Cache-Control', 'no-store').code(404).send({ error: 'not_found' });
    return reply.type('application/json').header('Cache-Control', 'public, max-age=3600').send(assetLinks);
  });

  /* Universal links (iOS) */
  app.get('/.well-known/apple-app-site-association', async (_req, reply) => {
    reply.type('application/json').header('Cache-Control', 'public, max-age=3600');
    return aasaDocument({ capture: config.features.aasaCapture });
  });

  /* SEO */
  app.get('/robots.txt', async (_req, reply) => {
    reply.type('text/plain');
    if (config.env !== 'production') return 'User-agent: *\nDisallow: /\n';
    return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /me\nDisallow: /organize\nSitemap: ${config.publicUrl}/sitemap.xml\n`;
  });
  app.get('/sitemap.xml', async (_req, reply) => {
    const events = await q(`SELECT slug, updated_at FROM events WHERE status = 'published' AND visibility = 'public' AND is_demo = false AND starts_at > now() - interval '30 days' ORDER BY starts_at LIMIT 5000`);
    const orgs = await q(`SELECT slug, updated_at FROM organizations WHERE is_demo = false AND hidden_at IS NULL LIMIT 5000`);
    const urls = PUBLIC_PAGES
      .map((p) => `<url><loc>${config.publicUrl}${p}</loc></url>`)
      .concat(events.map((e) => `<url><loc>${config.publicUrl}/events/${escHtml(e.slug)}</loc><lastmod>${new Date(e.updated_at).toISOString()}</lastmod></url>`))
      .concat(orgs.map((o) => `<url><loc>${config.publicUrl}/organizations/${escHtml(o.slug)}</loc><lastmod>${new Date(o.updated_at).toISOString()}</lastmod></url>`));
    reply.type('application/xml');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
  });

  /* Web app */
  // QA-20261209-OP-LP-005: the first HTML byte already carries the reader's language (saved choice, else Accept-Language) and a matching home title.
  const SHELL_LOCALES = { 'pt-PT': ptMsgs, en: enMsgs, es: esMsgs } as const;
  type ShellLocale = keyof typeof SHELL_LOCALES;
  const shellLocale = (cookieVal: string | undefined, accept: string | undefined): ShellLocale => {
    const norm = (v: string): ShellLocale | null => { const l = v.trim().toLowerCase(); return l.startsWith('pt') ? 'pt-PT' : l.startsWith('es') ? 'es' : l.startsWith('en') ? 'en' : null; };
    if (cookieVal) { const c = norm(cookieVal); if (c) return c; }
    const prefs = (accept ?? '').split(',').map((p) => { const [tag, ...ps] = p.split(';'); const qv = ps.find((x) => x.trim().startsWith('q=')); return { tag, qv: qv ? Number(qv.trim().slice(2)) || 0 : 1 }; })
      .filter((x) => x.tag && x.qv > 0).sort((a, b) => b.qv - a.qv);
    for (const x of prefs) { const n = norm(x.tag); if (n) return n; }
    return 'pt-PT';
  };
  const indexPath = join(config.webDist, 'index.html');
  if (existsSync(indexPath)) {
    await app.register(fstatic, { root: config.webDist, wildcard: false, index: false, maxAge: '1y', immutable: true,
      // Hashed bundles are immutable; photos under /img/ change rarely (a day, then revalidate); everything else 5 minutes.
      setHeaders: (res, p) => { if (!p.includes('/assets/')) res.header('Cache-Control', p.includes('/img/') ? 'public, max-age=86400, stale-while-revalidate=604800' : 'public, max-age=300'); } });
    const shell = readFileSync(indexPath, 'utf8');
    // The public pages already show their text (apps/web/home/build.mjs).
    const ready = new Map(PUBLIC_PAGES.map((path) => [path, join(config.webDist, path === '/' ? 'home.html' : `pages${path}.html`)] as const)
      .filter(([, file]) => existsSync(file)).map(([path, file]) => [path, readFileSync(file, 'utf8')]));
    app.setNotFoundHandler(async (req, reply) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.url.startsWith('/api/') || /^\/assets\/|\.(js|css|map|png|jpe?g|svg|webp|ico|woff2?|txt|json)(\?|$)/.test(req.url)) return reply.code(404).send({ error: 'not_found' });
      const loc = shellLocale((req.cookies as Record<string, string | undefined> | undefined)?.op_locale, req.headers['accept-language']);
      const path = req.url.split('?')[0];
      let html = (ready.get(path) ?? shell).replace(/<html(?: lang="[^"]*")?>/, `<html lang="${loc}">`);
      const translate = (key: string) => formatMessage(SHELL_LOCALES[loc], ptMsgs, loc, key);
      const page = pageMeta(path, translate);
      const description = page?.description ?? translate('home.heroBody');
      const descriptionTag = /<meta name="description"[^>]*>/gi;
      html = html.replace(descriptionTag, '').replace('</head>', () => `<meta name="description" content="${escHtml(description)}"></head>`);
      const title = page?.title ?? translate('home.landingTitle') + ' · OpenPride';
      html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escHtml(title)}</title>`);
      reply.header('Vary', 'Accept-Language, Cookie');
      const canonical = (at: string) => `<link rel="canonical" href="${config.publicUrl}${escHtml(at)}">`;
      const own = publicPath(path);
      if (own) html = html.replace('</head>', () => `${canonical(own)}</head>`);
      try {
        const meta = await metaFor(path);
        if (meta) {
          const tags = [`<title>${escHtml(meta.title)}</title>`, `<meta name="description" content="${escHtml(meta.description)}">`,
            `<meta property="og:title" content="${escHtml(meta.title)}">`, `<meta property="og:description" content="${escHtml(meta.description)}">`,
            `<meta property="og:url" content="${config.publicUrl}${escHtml(path)}">`, canonical(path),
            meta.image ? `<meta property="og:image" content="${escHtml(meta.image)}">` : '',
            meta.jsonLd ? `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>` : ''].join('');
          html = html.replace(descriptionTag, '').replace(/<title>[^<]*<\/title>/, '').replace('</head>', () => `${tags}</head>`);
        }
      } catch { /* fall back to the plain shell */ }
      // The app still shows its own "page not found"; the status tells search engines and link checkers.
      reply.code(isWebPage(path) ? 200 : 404).header('Cache-Control', 'no-cache').type('text/html').send(html);
    });
  } else {
    app.setNotFoundHandler(async (_req, reply) => reply.code(404).send({ error: 'not_found' }));
  }

  app.addHook('onClose', async () => { await pool.end().catch(() => {}); });
  return app;
}
