import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { EVENT_CATEGORIES, FOLLOW_TOPIC_KINDS, onboardingInputSchema } from '@openpride/shared';
import { config } from '../config.ts';
import { one, pool, q, tx } from '../db.ts';
import { requireUser } from '../auth.ts';
import { trackServer } from '../lib/analytics.ts';
import { forYou, prefsOf } from '../lib/activation.ts';
import { meFor } from './auth.ts';

/** Member activation (OP-EVO-2026-12-06-01 §2.2): optional onboarding, topic follows, digest preview, unsubscribe. */
export function activationRoutes(app: FastifyInstance) {
  // Skippable onboarding. Only asks for what improves the next result; never sensitive identity data.
  app.put('/api/v1/me/onboarding', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = onboardingInputSchema.safeParse(req.body ?? {});
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const d = p.data;
    if (d.skipped) {
      await pool.query(`UPDATE users SET onboarding = onboarding || jsonb_build_object('done', true, 'skipped', true, 'at', now()), updated_at = now() WHERE id = $1`, [u.id]);
      trackServer('onboarding_skipped', u.id, req);
      return { user: await meFor(u.id) };
    }
    const city = d.citySlug ? await one<{ slug: string; name: string }>('SELECT slug, name FROM cities WHERE slug = $1', [d.citySlug]) : null;
    if (d.citySlug && !city) return reply.code(422).send({ error: 'unknown_city' });
    await tx(async (cx) => {
      const sets = [`interests = $2`, `onboarding = onboarding || jsonb_build_object('done', true, 'skipped', false, 'role', $3::text, 'accessibility', $4::jsonb, 'at', now())`];
      const vals: unknown[] = [u.id, d.categories, d.role ?? null, JSON.stringify(d.accessibility)];
      if (city) { vals.push(city.name); sets.push(`city = $${vals.length}`); }
      if (d.locale) { vals.push(d.locale); sets.push(`locale = $${vals.length}`); }
      await cx.query(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals);
      // Chosen topics become explicit category follows (replacing the previous set); the chosen city is followed too.
      await cx.query(`DELETE FROM topic_follows WHERE user_id = $1 AND kind = 'category' AND NOT (key = ANY($2))`, [u.id, d.categories]);
      for (const c of d.categories) await cx.query(`INSERT INTO topic_follows(user_id, kind, key) VALUES ($1,'category',$2) ON CONFLICT DO NOTHING`, [u.id, c]);
      if (city) await cx.query(`INSERT INTO topic_follows(user_id, kind, key) VALUES ($1,'city',$2) ON CONFLICT DO NOTHING`, [u.id, city.slug]);
    });
    trackServer('onboarding_completed', u.id, req);
    return { user: await meFor(u.id) };
  });

  app.get('/api/v1/me/follows', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const [cities, categories, organizations] = await Promise.all([
      q(`SELECT c.slug, c.name FROM topic_follows f JOIN cities c ON c.slug = f.key WHERE f.user_id = $1 AND f.kind = 'city' ORDER BY c.name`, [u.id]),
      q<{ key: string }>(`SELECT key FROM topic_follows WHERE user_id = $1 AND kind = 'category' ORDER BY key`, [u.id]),
      q(`SELECT o.id, o.slug, o.name FROM follows f JOIN organizations o ON o.id = f.target_id WHERE f.user_id = $1 AND f.target_kind = 'organization' ORDER BY o.name`, [u.id]),
    ]);
    return { cities, categories: categories.map((c) => c.key), organizations };
  });

  const topic = (kind: string, key: string) => kind === 'city' ? one('SELECT 1 FROM cities WHERE slug = $1', [key]) : Promise.resolve((EVENT_CATEGORIES as readonly string[]).includes(key) ? {} : null);
  app.put('/api/v1/me/follows/:kind/:key', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { kind, key } = req.params as { kind: string; key: string };
    if (!(FOLLOW_TOPIC_KINDS as readonly string[]).includes(kind) || !(await topic(kind, key))) return reply.code(404).send({ error: 'not_found' });
    await pool.query(`INSERT INTO topic_follows(user_id, kind, key) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [u.id, kind, key]);
    trackServer('topic_followed', u.id, req);
    return { following: true };
  });
  app.delete('/api/v1/me/follows/:kind/:key', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { kind, key } = req.params as { kind: string; key: string };
    if (!(FOLLOW_TOPIC_KINDS as readonly string[]).includes(kind)) return reply.code(404).send({ error: 'not_found' });
    await pool.query(`DELETE FROM topic_follows WHERE user_id = $1 AND kind = $2 AND key = $3`, [u.id, kind, key]);
    return { following: false };
  });

  // What the next digest would contain right now — lets members judge the setting before turning it on.
  app.get('/api/v1/me/digest-preview', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const me = await one<{ notification_prefs: unknown }>('SELECT notification_prefs FROM users WHERE id = $1', [u.id]);
    const prefs = prefsOf(me?.notification_prefs);
    const days = prefs.digest === 'daily' ? 1 : 7;
    const events = await forYou(u.id, days, 8);
    const last = await one(`SELECT ref, items, channels, created_at FROM alert_deliveries WHERE user_id = $1 AND kind = 'digest' ORDER BY created_at DESC LIMIT 1`, [u.id]);
    return { prefs, days, events, last };
  });

  /** Turns the alerts off for the member with this mail token. */
  const stop = (token: string, prefs: string) => one(`UPDATE users SET notification_prefs = notification_prefs || $2::jsonb, updated_at = now() WHERE unsubscribe_token = $1 RETURNING id`, [token, prefs]);
  const mailToken = z.string().min(16).max(80);

  // From the link inside an email. A POST (from a confirmation page) so link scanners cannot unsubscribe people.
  app.post('/api/v1/unsubscribe', async (req, reply) => {
    const p = z.object({ token: mailToken, scope: z.enum(['digest', 'all']).default('digest') }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await stop(p.data.token, p.data.scope === 'all' ? `{"digest":"off","reminders":false,"eventChanges":false}` : `{"digest":"off"}`))) return reply.code(404).send({ error: 'invalid_token' });
    trackServer('alerts_unsubscribed', null, req);
    return { ok: true, scope: p.data.scope };
  });

  // From the unsubscribe button of the mail app itself (RFC 8058): it posts a form. A plain visit goes to the confirmation page.
  app.register(async (sub) => {
    sub.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_r, body, done) => done(null, Object.fromEntries(new URLSearchParams(String(body)))));
    sub.addContentTypeParser('multipart/form-data', { parseAs: 'string' }, (_r, _body, done) => done(null, {}));
    sub.post('/api/v1/unsubscribe/mail', async (req, reply) => {
      const token = mailToken.safeParse((req.query as { token?: string }).token);
      if (!token.success) return reply.code(400).send({ error: 'invalid' });
      if (!(await stop(token.data, `{"digest":"off"}`))) return reply.code(404).send({ error: 'invalid_token' });
      trackServer('alerts_unsubscribed', null, req);
      return { ok: true };
    });
    sub.get('/api/v1/unsubscribe/mail', async (req, reply) => reply.redirect(`${config.publicUrl}/unsubscribe?token=${encodeURIComponent((req.query as { token?: string }).token ?? '')}`, 302));
  });
}
