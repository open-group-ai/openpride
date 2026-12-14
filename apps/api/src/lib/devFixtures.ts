import { isProd } from '../config.ts';
import { demoId, requireDemoDatabase } from './demo.ts';
import { pool } from '../db.ts';

/**
 * OP-EVO-2026-12-10 §2 / QA-20261210-OP-WEB-005 / QA-20261210-OP-IOS-001: deterministic, idempotent development
 * fixtures with rolling dates. Every row is keyed by a stable slug / email / marker, is_demo = true, and is upserted in
 * place, so repeated or concurrent runs never duplicate anything and never delete anything (member choices, RSVPs and
 * per-run QA records are left alone). Dates are recomputed from "today in Lisbon" on every run, so the fixtures stay
 * in the future. Refused in production: fixtures are never production supply.
 */
type Option = { mode: 'in_person' | 'online'; registration: 'required' | 'optional' | 'walk_in'; price?: number };
type Fixture = {
  slug: string; title: string; category: string; city: 'Lisboa' | 'Porto' | null; day: number; hour: number; hours: number;
  price?: number; status?: 'published' | 'cancelled'; options: Option[]; series?: number; withdrawnOnline?: boolean;
};

export const FIXTURE_SERIES_KEY = 'dev-fixture:hybrid-circle';
export const FIXTURES: Fixture[] = [
  { slug: 'fx-lisboa-social', title: 'Fixture: Lisboa social evening', category: 'community', city: 'Lisboa', day: 2, hour: 19, hours: 3, options: [{ mode: 'in_person', registration: 'walk_in' }] },
  { slug: 'fx-lisboa-workshop', title: 'Fixture: Lisboa zine workshop', category: 'culture', city: 'Lisboa', day: 6, hour: 18, hours: 2, price: 12, options: [{ mode: 'in_person', registration: 'required', price: 12 }] },
  { slug: 'fx-porto-meetup', title: 'Fixture: Porto meetup', category: 'community', city: 'Porto', day: 3, hour: 20, hours: 3, price: 5, options: [{ mode: 'in_person', registration: 'optional', price: 5 }] },
  { slug: 'fx-withdrawn-online', title: 'Fixture: In person after online withdrawal', category: 'community', city: 'Lisboa', day: 8, hour: 19, hours: 2,
    withdrawnOnline: true, options: [{ mode: 'in_person', registration: 'walk_in' }] },
  { slug: 'fx-online-talk', title: 'Fixture: Online talk', category: 'culture', city: null, day: 4, hour: 19, hours: 1, options: [{ mode: 'online', registration: 'optional' }] },
  ...[0, 1, 2].map((i) => ({
    slug: `fx-hybrid-circle-${i + 1}`, title: 'Fixture: Hybrid support circle', category: 'community', city: 'Lisboa' as const, day: 5 + 7 * i, hour: 18, hours: 2, price: 3,
    series: i, options: [{ mode: 'in_person' as const, registration: 'required' as const, price: 3 }, { mode: 'online' as const, registration: 'required' as const }],
  })),
  { slug: 'fx-cancelled-gathering', title: 'Fixture: Cancelled gathering', category: 'social', city: 'Lisboa', day: 7, hour: 17, hours: 2, status: 'cancelled', options: [{ mode: 'in_person', registration: 'walk_in' }] },
];
export const FIXTURE_AUTHORS = [
  ['fixture-author-1@openpride.invalid', 'Fixture Author One'],
  ['fixture-author-2@openpride.invalid', 'Fixture Author Two'],
] as const;
const FIXTURE_GROUP = 'fx-lisboa-community';
const POST_MARKER = (n: number) => `[fixture:post-${n}]`;
const GEO = { Lisboa: [38.7223, -9.1393, 'PT'], Porto: [41.1496, -8.611, 'PT'] } as const;

/** Lisbon wall-clock time `day` days from today, at `hour`:00. */
const lisbonAt = `((date_trunc('day', now() AT TIME ZONE 'Europe/Lisbon') + make_interval(days => $1::int, hours => $2::int)) AT TIME ZONE 'Europe/Lisbon')`;

export async function refreshDevFixtures() {
  if (isProd) throw new Error('refusing_dev_fixtures_in_production');
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await requireDemoDatabase(c);
    // One writer at a time: a deploy-time run and the worker never interleave.
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('openpride:dev_fixtures'))`);
    const authors: string[] = [];
    for (const [email, name] of FIXTURE_AUTHORS) {
      authors.push(demoId((await c.query(`INSERT INTO users(email, display_name, account_type, email_verified_at, city, roles)
        VALUES ($1,$2,'demo',now(),'Lisboa','{member}') ON CONFLICT (email) DO UPDATE SET display_name = EXCLUDED.display_name
        WHERE users.account_type = 'demo' AND users.roles = ARRAY['member']::text[] AND users.suspended_at IS NULL RETURNING id`, [email, name])).rows[0]));
    }
    const org = demoId((await c.query(`INSERT INTO organizations(slug, name, kind, description, city, country, verification, created_by, is_demo)
      VALUES ('fx-collective','Fixture Collective','community','Development fixture organisation. Not a real group.','Lisboa','PT','unverified',$1,true)
      ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name WHERE organizations.is_demo AND organizations.created_by = EXCLUDED.created_by RETURNING id`, [authors[0]])).rows[0]);
    for (const a of authors) await c.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING`, [org, a]);
    const cities = Object.fromEntries((await c.query(`SELECT slug, id FROM cities WHERE slug IN ('lisboa','porto')`)).rows.map((r) => [r.slug, r.id]));
    let series = (await c.query(`SELECT id FROM event_series WHERE provider_key = $1 AND graph_source_id IS NULL`, [FIXTURE_SERIES_KEY])).rows[0]?.id;
    if (series && !(await c.query('SELECT 1 FROM event_series WHERE id = $1 AND org_id = $2', [series, org])).rowCount) {
      throw new Error('fixture_series_conflict');
    }
    series ??= (await c.query(`INSERT INTO event_series(provider_key, org_id, title, timezone) VALUES ($1,$2,'Fixture: Hybrid support circle','Europe/Lisbon') RETURNING id`, [FIXTURE_SERIES_KEY, org])).rows[0].id;

    for (const f of FIXTURES) {
      const geo = f.city ? GEO[f.city] : null;
      const priceStatus = f.price ? 'paid' : 'free';
      const ev = demoId((await c.query(`INSERT INTO events(slug, org_id, created_by, title, summary, description, category, starts_at, ends_at, timezone,
          venue_name, city, country, lat, lng, city_id, status, is_free, cost_min, price_status, series_id, original_start, is_demo, last_verified_at)
        VALUES ($3,$4,$5,$6,'Development fixture.','Development fixture with rolling dates. Not a real event.',$7, ${lisbonAt}, ${lisbonAt} + make_interval(hours => $8::int),
          'Europe/Lisbon', $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::uuid, CASE WHEN $19::uuid IS NULL THEN NULL ELSE ${lisbonAt} END, true, now())
        ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at, status = EXCLUDED.status,
          is_free = EXCLUDED.is_free, cost_min = EXCLUDED.cost_min, price_status = EXCLUDED.price_status, series_id = EXCLUDED.series_id,
          original_start = EXCLUDED.original_start, last_verified_at = now(), updated_at = now()
        WHERE events.is_demo AND events.org_id = EXCLUDED.org_id RETURNING id`,
        [f.day, f.hour, f.slug, org, authors[0], f.title, f.category, f.hours, f.city ? 'Fixture venue' : null, f.city, geo?.[2] ?? null, geo?.[0] ?? null, geo?.[1] ?? null,
          f.city ? cities[f.city === 'Lisboa' ? 'lisboa' : 'porto'] ?? null : null, f.status ?? 'published', !f.price, f.price ?? null, priceStatus, f.series === undefined ? null : series])).rows[0]);
      if (f.withdrawnOnline) {
        // Seed the historical notice once, without changing a current option or a member choice.
        await c.query(`INSERT INTO event_option_withdrawals(event_id, mode, prior_revision, source)
          SELECT $1, 'online', 1, 'staff' WHERE NOT EXISTS
            (SELECT 1 FROM event_option_withdrawals WHERE event_id = $1 AND mode = 'online')`, [ev]);
      }
      for (const o of f.options) {
        await c.query(`INSERT INTO event_attendance_options(event_id, mode, registration, status, price_status, cost_min, currency, action_url, source, checked_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'staff',now())
          ON CONFLICT (event_id, mode) DO UPDATE SET registration = EXCLUDED.registration, status = EXCLUDED.status, price_status = EXCLUDED.price_status,
            cost_min = EXCLUDED.cost_min, currency = EXCLUDED.currency, action_url = EXCLUDED.action_url, checked_at = now()`,
          [ev, o.mode, o.registration, f.status === 'cancelled' ? 'cancelled' : 'scheduled', o.price ? 'paid' : 'free', o.price ?? null, o.price ? 'EUR' : null,
            f.series !== undefined && o.mode === 'online' ? 'https://example.org/hybrid-circle' : null]);
      }
    }
    // Public group with one visible (approved) post per author.
    const g = demoId((await c.query(`INSERT INTO groups(slug, name, description, visibility, city, created_by, is_demo)
      VALUES ($1,'Fixture: Lisboa community','Development fixture group.','public','Lisboa',$2,true) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name WHERE groups.is_demo AND groups.created_by = EXCLUDED.created_by RETURNING id`, [FIXTURE_GROUP, authors[0]])).rows[0]);
    for (const [i, a] of authors.entries()) {
      await c.query(`INSERT INTO group_members(group_id, user_id, role, status) VALUES ($1,$2,$3,'active') ON CONFLICT DO NOTHING`, [g, a, i === 0 ? 'owner' : 'member']);
      await c.query(`INSERT INTO posts(author_id, group_id, body, is_demo) SELECT $1,$2,$3,true
        WHERE NOT EXISTS (SELECT 1 FROM posts WHERE group_id = $2 AND author_id = $1 AND body LIKE $4)`,
        [a, g, `${POST_MARKER(i + 1)} Welcome post from ${FIXTURE_AUTHORS[i][1]}.`, `${POST_MARKER(i + 1)}%`]);
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { c.release(); }
  return checkDevFixtures();
}

/** Prerequisite check for UI tests: every fixture present, in the future, with the expected options and posts. */
export async function checkDevFixtures() {
  const rows = (await pool.query(`SELECT e.slug, e.id, e.status, e.city, e.starts_at, e.series_id,
      EXISTS (SELECT 1 FROM event_option_withdrawals w WHERE w.event_id = e.id AND w.mode = 'online') AS withdrawn_online,
      coalesce(array_agg(o.mode ORDER BY o.mode) FILTER (WHERE o.mode IS NOT NULL), '{}') AS modes
    FROM events e LEFT JOIN event_attendance_options o ON o.event_id = e.id
    WHERE e.slug = ANY($1) AND e.is_demo GROUP BY e.id`, [FIXTURES.map((f) => f.slug)])).rows;
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const missing: string[] = [];
  for (const f of FIXTURES) {
    const r = bySlug.get(f.slug);
    if (!r) { missing.push(`${f.slug}:absent`); continue; }
    if (new Date(r.starts_at).getTime() <= Date.now()) missing.push(`${f.slug}:past`);
    if (r.status !== (f.status ?? 'published')) missing.push(`${f.slug}:status`);
    if ((r.city ?? null) !== f.city) missing.push(`${f.slug}:city`);
    if (f.withdrawnOnline && !r.withdrawn_online) missing.push(`${f.slug}:withdrawal`);
    if (r.modes.join(',') !== f.options.map((o) => o.mode).sort().join(',')) missing.push(`${f.slug}:options`);
    if ((f.series !== undefined) !== Boolean(r.series_id)) missing.push(`${f.slug}:series`);
  }
  const posts = (await pool.query(`SELECT count(DISTINCT p.author_id)::int AS n FROM posts p JOIN groups g ON g.id = p.group_id
    WHERE g.slug = $1 AND p.hidden_at IS NULL AND p.deleted_at IS NULL AND p.body LIKE '[fixture:post-%'`, [FIXTURE_GROUP])).rows[0].n;
  if (posts < 2) missing.push('posts:two_authors');
  return {
    ready: missing.length === 0, missing,
    events: FIXTURES.map((f) => ({ slug: f.slug, id: bySlug.get(f.slug)?.id ?? null, startsAt: bySlug.get(f.slug)?.starts_at ?? null })),
    group: FIXTURE_GROUP,
  };
}
