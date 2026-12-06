import type { FastifyInstance } from 'fastify';
import { ANALYTICS_MAX_BATCH, sanitizeAnalyticsBatch } from '@openpride/shared';
import { requireRole } from '../auth.ts';
import { analyticsSummary, excludedFromAnalytics, isSyntheticAccount, optedOut, recordAnalytics } from '../lib/analytics.ts';
import { z } from 'zod';
import { captureBaseline, compareMetrics, latestBaseline, listBaselines, pilotMetrics } from '../lib/pilotMetrics.ts';
import { audit } from '../lib/audit.ts';
import { config } from '../config.ts';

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

  /* OP-EVO-2026-12-06-02 E2: aggregate pilot metrics with a comparison to the latest baseline for the same window. Admin only. */
  const win = (v: unknown) => { const n = Number(v ?? 30); return [7, 30, 90].includes(n) ? n : 30; };
  app.get('/api/v1/admin/pilot-metrics', async (req, reply) => {
    if (!requireRole(req, reply, 'admin')) return;
    const days = win((req.query as any)?.days);
    const current = await pilotMetrics(days);
    const base = await latestBaseline(days);
    return { current, baseline: base ? { id: base.id, capturedAt: base.captured_at, label: base.label, revision: base.revision } : null,
      comparison: compareMetrics(current, base?.metrics ?? null), baselines: await listBaselines() };
  });
  app.post('/api/v1/admin/pilot-metrics/baselines', async (req, reply) => {
    const a = requireRole(req, reply, 'admin'); if (!a) return;
    const p = z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30), label: z.string().trim().min(2).max(120) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const r = await captureBaseline(p.data.days, p.data.label, config.revision);
    await audit(a.id, 'admin.metrics_baseline_captured', { kind: 'metric_baseline', id: String(r!.id) }, { days: p.data.days }, 'admin');
    return reply.code(201).send(r);
  });
}
