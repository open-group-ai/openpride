import type { FastifyInstance } from 'fastify';
import { ANALYTICS_MAX_BATCH, sanitizeAnalyticsBatch } from '@openpride/shared';
import { requireRole } from '../auth.ts';
import { analyticsSummary, excludedFromAnalytics, isSyntheticAccount, optedOut, recordAnalytics } from '../lib/analytics.ts';

/** OP-EVO-017: privacy-safe aggregate analytics. */
export function analyticsRoutes(app: FastifyInstance) {
  /**
   * Ingest a small batch of allowlisted `{event, surface}` items. Answers 204 (400 only for a malformed or oversized batch);
   * records nothing for DNT/GPC, synthetic accounts, or signed-in members without analytics consent. Unknown items are dropped. Nothing about the caller is stored.
   */
  app.post('/api/v1/analytics/events', async (req, reply) => {
    if (optedOut(req.headers)) return reply.code(204).send();
    if (req.user && (isSyntheticAccount(req.user) || (await excludedFromAnalytics(req.user.id)))) return reply.code(204).send();
    let body = req.body as any;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } } // sendBeacon text/plain fallback
    const raw = Array.isArray(body) ? body : body?.events;
    if (!Array.isArray(raw) || raw.length > ANALYTICS_MAX_BATCH) return reply.code(400).send({ error: 'invalid' });
    await recordAnalytics(sanitizeAnalyticsBatch(raw));
    return reply.code(204).send();
  });

  app.get('/api/v1/admin/analytics', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const days = Number((req.query as any)?.days ?? 30);
    return analyticsSummary(Number.isFinite(days) ? days : 30);
  });
}
