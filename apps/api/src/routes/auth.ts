import { phoneEnabled, phoneRoutes } from './phone.ts';
import { identityRoutes, configured, native } from './identities.ts';
import { passkeyRoutes, passkeysEnabled } from './passkeys.ts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { trackServer } from '../lib/analytics.ts';
import { emailSignupSchema, loginSchema, profileSchema, signupSchema } from '@openpride/shared';

/** Map an Accept-Language header to a supported locale (pt-PT default for pt*). */
export function pickLocale(h: unknown): string | null {
  for (const part of String(h ?? '').toLowerCase().split(',')) {
    const tag = part.split(';')[0].trim();
    if (tag.startsWith('pt')) return 'pt-PT';
    if (tag.startsWith('en')) return 'en';
    if (tag.startsWith('es')) return 'es';
  }
  return null;
}
import { allowReservedLogin, demoEnvironment, reservedDemoEmail, publicDemoMember } from '../lib/demo.ts';
import { config } from '../config.ts';
import { one, pool, q, tx } from '../db.ts';
import { createSession, destroySession, requireUser } from '../auth.ts';
import { hashPassword, rateLimit, refundRateLimit, sha256, token, verifyPassword } from '../lib/security.ts';
import { audit } from '../lib/audit.ts';
import { mailEnabled, queueMail, template } from '../lib/mail.ts';

export async function meFor(userId: string) {
  const u = await one(`SELECT id, email, display_name, chosen_name, pronouns, bio, interests, languages, city, avatar_url, locale, visibility,
      onboarding, notification_prefs, roles, account_type, plan, email_verified_at, created_at FROM users WHERE id = $1`, [userId]);
  if (!u) return null;
  const orgs = await q(`SELECT o.id, o.slug, o.name, o.kind, o.verification, m.role FROM org_members m JOIN organizations o ON o.id = m.org_id WHERE m.user_id = $1 ORDER BY o.name`, [userId]);
  const unread = await one<{ n: number }>('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId]);
  return { ...u, organizations: orgs, unreadNotifications: unread?.n ?? 0 };
}

export function authRoutes(app: FastifyInstance) {
  passkeyRoutes(app,meFor);
  phoneRoutes(app,meFor);
  identityRoutes(app,meFor);
  app.get('/api/v1/auth/methods', async () => ({
    password: true,
    magicLink: mailEnabled(), emailSignup: mailEnabled(),
    // QA-20261209-OP-WEB-008: outside production testers can enter as the labelled demo member (no admin or moderator roles).
    demo: !!(await publicDemoMember()),
    googleAndroid: !!native("google"), appleIOS: !!native("apple"),
    openidentity: !!configured('openidentity'), google: !!configured('google'), apple: !!configured('apple'), passkeys: passkeysEnabled, sms: phoneEnabled('sms'), instagram: !!configured('instagram'), meta: !!configured('meta'), whatsapp: phoneEnabled('whatsapp'),
    note: 'Google, Apple and WhatsApp sign-in are enabled only after their official provider configuration is verified.',
  }));

  app.post('/api/v1/auth/signup', async (req, reply) => {
    if (!(await rateLimit(`signup:${req.ip}`, 8, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    const p = (req.body && typeof req.body === "object" && "token" in req.body ? emailSignupSchema.strict() : signupSchema).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    if (reservedDemoEmail(p.data.email)) return reply.code(400).send({ error: 'invalid', issues: ['email'] });
    const data = p.data;
    const passwordHash = 'password' in data ? await hashPassword(data.password) : null;
    const roles = ['member']; // Privileged roles require a separate operator grant.
    const accountType = /@(example\.(com|org)|test\.openpride\.run)$/.test(p.data.email) ? 'test' : 'real';
    const user = await tx(async (c) => {
      if ('token' in data) {
        const verified = await c.query(`UPDATE login_tokens SET used_at = now()
          WHERE token_hash = $1 AND email = $2 AND purpose = 'verify' AND used_at IS NULL AND expires_at > now() RETURNING email`,
          [sha256(data.token), data.email]);
        if (!verified.rowCount) return null;
      }
      const u = (await c.query(`INSERT INTO users(email, password_hash, display_name, roles, account_type, locale, email_verified_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (email) DO NOTHING RETURNING id`,
        [p.data.email, passwordHash, p.data.displayName, roles, accountType, pickLocale(req.headers['accept-language']), passwordHash ? null : new Date()])).rows[0];
      if (!u) return null;
      await c.query(`INSERT INTO consents(user_id, kind, granted) VALUES ($1,'terms_and_privacy',true)`, [u.id]);
      await audit(u.id, 'account.created', { kind: 'user', id: u.id }, {}, 'user', c);
      return u;
    });
    if (!user) return 'token' in data ? reply.code(400).send({ error: 'expired' }) : reply.code(409).send({ error: 'email_in_use' });
    const csrf = await createSession(reply, user.id, req.headers['user-agent']);
    trackServer('signup_completed', user.id, req);
    return { user: await meFor(user.id), csrf };
  });

  app.post('/api/v1/auth/login', async (req, reply) => {
    const p = loginSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    // Only failed attempts count. The tightest limit is per account and address; the account limit stops guessing spread
    // over many addresses, and the address limit stops one address trying many accounts without blocking a shared network.
    const attempts: [string, number][] = [[`login:${req.ip}:${p.data.email}`, 10], [`login-account:${p.data.email}`, 30], [`login-ip:${req.ip}`, 60]];
    for (const [bucket, max] of attempts) if (!(await rateLimit(bucket, max, 900))) return reply.code(429).send({ error: 'rate_limited' });
    const u = await one<{ id: string; password_hash: string | null; suspended_at: string | null }>('SELECT id, password_hash, suspended_at FROM users WHERE email = $1', [p.data.email]);
    const ok = await verifyPassword(p.data.password, u?.password_hash ?? null);
    if (!u || !ok || !(await allowReservedLogin(p.data.email, u.id))) return reply.code(401).send({ error: 'invalid_credentials' }); // same response: no enumeration
    await refundRateLimit(attempts.map(([bucket]) => bucket));
    if (u.suspended_at) return reply.code(403).send({ error: 'suspended' });
    const csrf = await createSession(reply, u.id, req.headers['user-agent']);
    return { user: await meFor(u.id), csrf };
  });

  if (demoEnvironment) {
    app.post('/api/v1/auth/demo', async (req, reply) => {
      if (!(await rateLimit(`demo-login:${req.ip}`, 20, 900))) return reply.code(429).send({ error: 'rate_limited' });
      const u = await publicDemoMember();
      if (!u) return reply.code(404).send({ error: 'demo_unavailable' });
      const csrf = await createSession(reply, u.id, req.headers['user-agent']);
      return { user: await meFor(u.id), csrf };
    });
  }

  app.post('/api/v1/auth/logout', async (req, reply) => { await destroySession(req, reply); return { ok: true }; });

  app.post('/api/v1/auth/email-signup', async (req, reply) => {
    if (!mailEnabled()) return reply.code(503).send({ error: 'unavailable' });
    const parsed = signupSchema.pick({ email: true }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid' });
    const { email } = parsed.data;
    if (!(await rateLimit(`magic:${req.ip}`, 6, 3600)) || !(await rateLimit(`magic:${email}`, 3, 900))) return reply.code(429).send({ error: 'rate_limited' });
    if (reservedDemoEmail(email) || await one('SELECT 1 FROM users WHERE email = $1', [email])) return { ok: true };
    const raw = token(24);
    await pool.query(`INSERT INTO login_tokens(token_hash, email, purpose, expires_at)
      VALUES ($1,$2,'verify', now() + interval '20 minutes')`, [sha256(raw), email]);
    const m = template('join', pickLocale(req.headers['accept-language']) ?? 'pt-PT', `${config.publicUrl}/signup#join=${raw}`);
    await queueMail(email, m.subject, m.text);
    return { ok: true };
  });

  app.post('/api/v1/auth/magic-link', async (req, reply) => {
    if (!mailEnabled()) return reply.code(503).send({ error: 'unavailable' });
    const p = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`magic-ip:${req.ip}`, 30, 3600)) || !(await rateLimit(`magic:${p.data.email}`, 3, 900))) return reply.code(429).send({ error: 'rate_limited' });
    if (reservedDemoEmail(p.data.email)) return { ok: true };
    const u = await one<{ locale: string }>('SELECT locale FROM users WHERE email = $1 AND suspended_at IS NULL', [p.data.email]);
    if (u) { // Respond identically whether or not the account exists.
      const raw = token(24);
      await pool.query(`INSERT INTO login_tokens(token_hash, email, purpose, expires_at) VALUES ($1,$2,'magic', now() + interval '20 minutes')`, [sha256(raw), p.data.email]);
      const m = template('magic', u.locale ?? 'pt-PT', `${config.publicUrl}/auth/magic#token=${raw}`);
      await queueMail(p.data.email, m.subject, m.text);
    }
    return { ok: true };
  });

  app.post('/api/v1/auth/magic-link/verify', async (req, reply) => {
    const p = z.object({ token: z.string().min(10).max(100) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const row = await one<{ email: string }>(`UPDATE login_tokens SET used_at = now() WHERE token_hash = $1 AND purpose = 'magic' AND used_at IS NULL AND expires_at > now() RETURNING email`, [sha256(p.data.token)]);
    if (!row || reservedDemoEmail(row.email)) return reply.code(400).send({ error: 'expired' });
    const u = await one<{ id: string }>(`UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE email = $1 AND suspended_at IS NULL RETURNING id`, [row.email]);
    if (!u) return reply.code(400).send({ error: 'expired' });
    const csrf = await createSession(reply, u.id, req.headers['user-agent']);
    return { user: await meFor(u.id), csrf };
  });

  app.post('/api/v1/auth/password-reset', async (req, reply) => {
    if (!mailEnabled()) return reply.code(503).send({ error: 'unavailable' });
    const p = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    if (!(await rateLimit(`reset:${p.data.email}`, 3, 3600))) return reply.code(429).send({ error: 'rate_limited' });
    if (reservedDemoEmail(p.data.email)) return { ok: true };
    const u = await one<{ locale: string }>('SELECT locale FROM users WHERE email = $1', [p.data.email]);
    if (u) {
      const raw = token(24);
      await pool.query(`INSERT INTO login_tokens(token_hash, email, purpose, expires_at) VALUES ($1,$2,'reset', now() + interval '30 minutes')`, [sha256(raw), p.data.email]);
      const m = template('reset', u.locale ?? 'pt-PT', `${config.publicUrl}/auth/reset#token=${raw}`);
      await queueMail(p.data.email, m.subject, m.text);
    }
    return { ok: true };
  });

  app.post('/api/v1/auth/password-reset/confirm', async (req, reply) => {
    const p = z.object({ token: z.string().min(10).max(100), password: z.string().min(10).max(200) }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    const row = await one<{ email: string }>(`UPDATE login_tokens SET used_at = now() WHERE token_hash = $1 AND purpose = 'reset' AND used_at IS NULL AND expires_at > now() RETURNING email`, [sha256(p.data.token)]);
    if (!row || reservedDemoEmail(row.email)) return reply.code(400).send({ error: 'expired' });
    const hash = await hashPassword(p.data.password);
    await tx(async c => {
      const u = await one('UPDATE users SET password_hash = $2, updated_at = now() WHERE email = $1 RETURNING id', [row.email,hash],c);
      if (!u) return;
      await c.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [u.id]);
      await c.query('DELETE FROM passkeys WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM linked_identities WHERE user_id = $1', [u.id]);
      await audit(u.id, 'account.password_reset', { kind: 'user', id: u.id }, {}, 'user', c);
    });
    return { ok: true };
  });

  app.get('/api/v1/me', async (req) => (req.user ? { user: await meFor(req.user.id), csrf: req.user.csrf } : { user: null, csrf: null }));

  app.patch('/api/v1/me', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = profileSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid', issues: p.error.issues.map((i) => i.path.join('.')) });
    const d = p.data; const sets: string[] = []; const vals: unknown[] = [u.id];
    const map: Record<string, string> = { displayName: 'display_name', chosenName: 'chosen_name', pronouns: 'pronouns', bio: 'bio', interests: 'interests', languages: 'languages', city: 'city', locale: 'locale', onboarding: 'onboarding', notificationPrefs: 'notification_prefs' };
    for (const [k, col] of Object.entries(map)) if ((d as any)[k] !== undefined) { vals.push((d as any)[k]); sets.push(`${col} = $${vals.length}`); }
    if (d.visibility) { vals.push(d.visibility); sets.push(`visibility = visibility || $${vals.length}::jsonb`); }
    if (sets.length) await pool.query(`UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals);
    if (d.visibility) await audit(u.id, 'privacy.visibility_changed', { kind: 'user', id: u.id }, { fields: Object.keys(d.visibility) });
    return { user: await meFor(u.id) };
  });

  app.get('/api/v1/me/sessions', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const rows = await q(`SELECT id, user_agent, created_at, last_seen_at, (id = $2) AS current FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC`, [u.id, u.session_id]);
    return { sessions: rows.map((r) => ({ ...r, id: r.id.slice(0, 12) })) };
  });
  app.delete('/api/v1/me/sessions/:id', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    await pool.query(`UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND left(id, 12) = $2`, [u.id, id.slice(0, 12)]);
    return { ok: true };
  });

  app.get('/api/v1/me/access-history', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    return {
      history: await q('SELECT action, created_at FROM access_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [u.id]),
      consents: await q('SELECT kind, granted, created_at FROM consents WHERE user_id = $1 ORDER BY created_at DESC', [u.id]),
    };
  });

  /** Full personal-data export (GDPR Art. 15/20). */
  app.get('/api/v1/me/export', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const id = u.id;
    const data = {
      exported_at: new Date().toISOString(),
      profile: await one('SELECT id, email, display_name, chosen_name, pronouns, bio, interests, languages, city, locale, visibility, onboarding, notification_prefs, plan, created_at FROM users WHERE id = $1', [id]),
      consents: await q('SELECT kind, granted, created_at FROM consents WHERE user_id = $1', [id]),
      sessions: await q('SELECT user_agent, created_at, last_seen_at, revoked_at FROM sessions WHERE user_id = $1', [id]),
      agent_tokens: await q('SELECT label, prefix, scopes, created_at, expires_at, last_used_at, use_count, revoked_at FROM agent_tokens WHERE user_id = $1', [id]),
      access_history: await q('SELECT action, created_at FROM access_history WHERE user_id = $1', [id]),
      saved: await q('SELECT kind, ref_id, created_at FROM saved_items WHERE user_id = $1', [id]),
      follows: await q('SELECT target_kind, target_id, created_at FROM follows WHERE user_id = $1', [id]),
      saved_searches: await q('SELECT city, window_days, category, attend, free, max_cost, real_only, alerts, paused_at, expires_at, revision, created_at FROM saved_searches WHERE user_id = $1', [id]),
      series_follows: await q('SELECT s.public_id AS series, s.title, f.alerts, f.muted_at, f.created_at FROM series_follows f JOIN event_series s ON s.id = f.series_id WHERE f.user_id = $1', [id]),
      event_option_choices: await q('SELECT e.slug AS event, c.mode, c.created_at, c.updated_at FROM event_option_choices c JOIN events e ON e.id = c.event_id WHERE c.user_id = $1', [id]),
      access_questions: await q('SELECT e.slug AS event, a.field, a.asked_on FROM event_access_questions a JOIN events e ON e.id = a.event_id WHERE a.user_id = $1', [id]),
      rsvps: await q('SELECT event_id, status, created_at FROM rsvps WHERE user_id = $1', [id]),
      groups: await q('SELECT group_id, role, status, created_at FROM group_members WHERE user_id = $1', [id]),
      posts: await q('SELECT id, group_id, event_id, kind, body, created_at FROM posts WHERE author_id = $1 AND deleted_at IS NULL', [id]),
      comments: await q('SELECT id, post_id, body, created_at FROM comments WHERE author_id = $1 AND deleted_at IS NULL', [id]),
      plans: await q('SELECT id, title, notes, starts_on, event_ids, created_at FROM plans WHERE owner_id = $1', [id]),
      reports_filed: await q('SELECT target_kind, reason, status, created_at FROM reports WHERE reporter_id = $1', [id]),
      blocks: await q('SELECT blocked_id, kind, created_at FROM blocks WHERE user_id = $1', [id]),
      notifications: await q('SELECT kind, payload, read_at, created_at FROM notifications WHERE user_id = $1', [id]),
      assistant_runs: await q('SELECT agent, workflow, status, state, steps, receipt, created_at FROM agent_runs WHERE user_id = $1', [id]),
      passport_settings: await q('SELECT enabled, paused, retention_days, updated_at FROM passport_settings WHERE user_id = $1', [id]),
      passport_entries: await q('SELECT id, kind, ref_kind, ref_id, title, body, occurred_on, attestation, shared_at, share_revoked_at, created_at FROM passport_entries WHERE user_id = $1', [id]),
      plan_memberships: await q('SELECT plan_id, status, show_profile, show_attendance, joined_via, created_at FROM plan_members WHERE user_id = $1', [id]),
      plan_votes: await q('SELECT plan_item_id, value, created_at FROM plan_votes WHERE user_id = $1', [id]),
      corrections_filed: await q('SELECT entity_kind, entity_id, kind, status, created_at FROM corrections WHERE reporter_id = $1', [id]),
      // The feed token itself is never stored (only its hash), so only the feed's status is exportable.
      calendar_feed: await one('SELECT created_at, rotated_at FROM calendar_feeds WHERE user_id = $1', [id]),
      passkeys: await q('SELECT credential_id, created_at FROM passkeys WHERE user_id = $1', [id]),
      linked_identities: await q('SELECT provider, created_at FROM linked_identities WHERE user_id = $1', [id]),
      private_inbox: await q('SELECT id, kind, source_url, facts, plan_id, created_at FROM private_inbox WHERE user_id = $1 ORDER BY created_at', [id]),
      captures: await q('SELECT id, url, state, event_id, draft, source_surface, created_at, updated_at FROM captures WHERE owner_id = $1 ORDER BY created_at', [id]),
      topic_follows: await q('SELECT kind, key, created_at FROM topic_follows WHERE user_id = $1', [id]),
      volunteer_signups: await q('SELECT r.event_id, r.title AS role, s.created_at FROM volunteer_signups s JOIN volunteer_roles r ON r.id = s.role_id WHERE s.user_id = $1', [id]),
      reactions: await q('SELECT post_id, kind FROM reactions WHERE user_id = $1', [id]),
      poll_votes: await q('SELECT post_id, option_index FROM poll_votes WHERE user_id = $1', [id]),
      plan_items_added: await q('SELECT plan_id, kind, ref_id, note, starts_at, ends_at, created_at FROM plan_items WHERE added_by = $1', [id]),
      plan_decision_answers: await q('SELECT round_id, option_id, choice FROM plan_decision_answers WHERE user_id = $1', [id]),
      plan_decision_requirements: await q('SELECT round_id, earliest_start, latest_end, max_budget, needs_step_free FROM plan_decision_constraints WHERE user_id = $1', [id]),
      organizations: await q('SELECT org_id, role, created_at FROM org_members WHERE user_id = $1', [id]),
      organization_claims: await q('SELECT org_id, evidence, status, created_at FROM org_claims WHERE user_id = $1', [id]),
      events_created: await q('SELECT id, slug, title, status, starts_at, created_at FROM events WHERE created_by = $1', [id]),
      appeals: await q('SELECT report_id, body, status, created_at FROM appeals WHERE user_id = $1', [id]),
      push_subscriptions: await q('SELECT endpoint, created_at, last_success_at, failures FROM push_subscriptions WHERE user_id = $1', [id]),
    };
    await pool.query('INSERT INTO access_history(user_id, action) VALUES ($1, $2)', [id, 'data_export']);
    reply.header('content-disposition', 'attachment; filename="openpride-export.json"');
    return data;
  });

  /** Account deletion: removes the account and personal data; audit keeps only the pseudonymous id. */
  app.post('/api/v1/me/delete', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ confirm: z.literal('DELETE') }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'confirmation_required' });
    await tx(async (c) => {
      await audit(u.id, 'account.deleted', { kind: 'user', id: u.id }, {}, 'user', c);
      await c.query('UPDATE organizations SET created_by = NULL WHERE created_by = $1', [u.id]);
      // Explicit for clarity (the FKs also cascade): revoke the calendar feed and drop push subscriptions.
      await c.query('DELETE FROM calendar_feeds WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM push_subscriptions WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM series_follows WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM saved_searches WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM event_option_choices WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM event_access_questions WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM idempotency_keys WHERE user_id = $1', [u.id]);
      await c.query('DELETE FROM users WHERE id = $1', [u.id]);
    });
    reply.clearCookie('__Host-op_session', { path: '/' }); reply.clearCookie('op_session', { path: '/' });
    return { ok: true, deleted: true };
  });

  app.post('/api/v1/me/consents', async (req, reply) => {
    const u = requireUser(req, reply); if (!u) return;
    const p = z.object({ kind: z.enum(['product_emails', 'ai_personalisation', 'analytics']), granted: z.boolean() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid' });
    await pool.query('INSERT INTO consents(user_id, kind, granted) VALUES ($1,$2,$3)', [u.id, p.data.kind, p.data.granted]);
    return { ok: true };
  });
}
