import { readFileSync } from 'node:fs';
import { demoId, requireDemoDatabase } from './lib/demo.ts';
import { pool, tx, type Q } from './db.ts';
import { migrate } from './migrate.ts';
import { hashPassword, verifyPassword, token } from './lib/security.ts';

/**
 * Seed real reference data in every environment (approved news sources, a verified resource directory).
 * Demo community data (clearly labelled, is_demo = true) is only created outside production.
 * Every source/resource URL below returned HTTP 200 when checked on 2026-12-05.
 */
const VERIFIED_ON = '2026-12-05';

const SOURCES: [name: string, owner: string, homepage: string, feed: string, geo: string, lang: string, topics: string[], kind: string][] = [
  ['PinkNews', 'PinkNews Media Group', 'https://www.thepinknews.com', 'https://www.thepinknews.com/feed/', 'global', 'en', ['culture', 'rights'], 'reporting'],
  ['The Advocate', 'equalpride', 'https://www.advocate.com', 'https://www.advocate.com/rss.xml', 'us', 'en', ['rights', 'politics'], 'reporting'],
  ['them', 'Condé Nast', 'https://www.them.us', 'https://www.them.us/feed/rss', 'us', 'en', ['culture'], 'reporting'],
  ['Erasing 76 Crimes', 'St. Paul’s Foundation for International Reconciliation', 'https://76crimes.com', 'https://76crimes.com/feed/', 'global', 'en', ['rights', 'world'], 'reporting'],
  ['ILGA-Europe', 'ILGA-Europe', 'https://www.ilga-europe.org', 'https://www.ilga-europe.org/feed/', 'europe', 'en', ['rights', 'politics'], 'official'],
  ['Out', 'equalpride', 'https://www.out.com', 'https://www.out.com/rss.xml', 'us', 'en', ['culture'], 'reporting'],
  ['Washington Blade', 'Brown Naff Pitts Omnimedia', 'https://www.washingtonblade.com', 'https://www.washingtonblade.com/feed/', 'us', 'en', ['politics', 'rights'], 'reporting'],
  ['Shangay', 'Shangay Ediciones', 'https://shangay.com', 'https://shangay.com/feed/', 'es', 'es', ['culture'], 'reporting'],
  ['MambaOnline', 'MambaOnline', 'https://www.mambaonline.com', 'https://www.mambaonline.com/feed/', 'africa', 'en', ['rights', 'culture'], 'reporting'],
  ['Star Observer', 'Star Observer', 'https://www.starobserver.com.au', 'https://www.starobserver.com.au/feed', 'oceania', 'en', ['community'], 'reporting'],
  ['Xtra Magazine', 'Pink Triangle Press', 'https://xtramagazine.com', 'https://xtramagazine.com/feed/', 'ca', 'en', ['culture', 'community'], 'reporting'],
  ['Autostraddle', 'Autostraddle', 'https://www.autostraddle.com', 'https://www.autostraddle.com/feed/', 'us', 'en', ['culture'], 'reporting'],
  ['ILGA Portugal', 'ILGA Portugal', 'https://ilga-portugal.pt', 'https://ilga-portugal.pt/feed/', 'pt', 'pt-PT', ['community', 'rights'], 'official'],
  ['FELGTBI+', 'Federación Estatal LGTBI+', 'https://felgtbi.org', 'https://felgtbi.org/feed/', 'es', 'es', ['rights'], 'official'],
  ['Dos Manzanas', 'Dos Manzanas', 'https://www.dosmanzanas.com', 'https://www.dosmanzanas.com/feed', 'es', 'es', ['rights', 'world'], 'reporting'],
  ['Observatório G', 'Observatório G', 'https://observatoriog.com.br', 'https://observatoriog.com.br/feed/', 'br', 'pt-BR', ['culture'], 'reporting'],
];

const RESOURCES: [name: string, provider: string, category: string, url: string, geo: string, langs: string[], desc: string][] = [
  ['ILGA Portugal', 'ILGA Portugal', 'support', 'https://ilga-portugal.pt/', 'pt', ['pt-PT'], 'Associação LGBTI+ portuguesa com serviços de apoio, atendimento e informação sobre direitos.'],
  ['Opus Diversidades', 'Opus Diversidades', 'support', 'https://www.opusdiversidades.org/', 'pt', ['pt-PT'], 'Associação portuguesa que promove a diversidade sexual e de género, com apoio e iniciativas comunitárias.'],
  ['Casa Qui', 'Casa Qui', 'housing', 'https://casa-qui.pt/', 'pt', ['pt-PT'], 'Apoio a pessoas LGBTI+ jovens e adultas em situação de vulnerabilidade, incluindo acolhimento.'],
  ['FELGTBI+', 'Federación Estatal LGTBI+', 'rights', 'https://felgtbi.org/', 'es', ['es'], 'Federación estatal española de entidades LGTBI+, con servicios de información y apoyo.'],
  ['Fundación Triángulo', 'Fundación Triángulo', 'support', 'https://fundaciontriangulo.org/', 'es', ['es'], 'Fundación española por la igualdad social de las personas LGTBI, con servicios de atención.'],
  ['ILGA-Europe', 'ILGA-Europe', 'rights', 'https://www.ilga-europe.org/', 'europe', ['en'], 'European umbrella organisation advocating for LGBTI rights; publishes the annual Rainbow Map.'],
  ['ILGA World', 'ILGA World', 'rights', 'https://ilga.org/', 'global', ['en', 'es'], 'Worldwide federation of LGBTI organisations; publishes legal and policy research by country.'],
  ['TGEU', 'Transgender Europe', 'rights', 'https://tgeu.org/', 'europe', ['en'], 'European network for trans rights, with research and resources for trans people and allies.'],
  ['IGLYO', 'IGLYO', 'youth', 'https://www.iglyo.org/', 'europe', ['en'], 'Network for LGBTQI young people and students in Europe.'],
  ['Rainbow Railroad', 'Rainbow Railroad', 'crisis', 'https://www.rainbowrailroad.org/', 'global', ['en'], 'Helps LGBTQI+ people facing state-sponsored violence find safe routes to safety.'],
  ['The Trevor Project', 'The Trevor Project', 'crisis', 'https://www.thetrevorproject.org/', 'us', ['en', 'es'], 'Crisis support and suicide prevention for LGBTQ+ young people in the United States.'],
  ['Trans Lifeline', 'Trans Lifeline', 'crisis', 'https://translifeline.org/', 'us', ['en', 'es'], 'Peer support run by and for trans people in the United States and Canada.'],
  ['Switchboard LGBT+', 'Switchboard', 'wellbeing', 'https://switchboard.lgbt/', 'uk', ['en'], 'UK listening service for LGBTQIA+ people by phone, email and chat.'],
  ['LGBT Foundation', 'LGBT Foundation', 'wellbeing', 'https://lgbt.foundation/', 'uk', ['en'], 'UK charity offering health, wellbeing and support services.'],
  ['Stonewall', 'Stonewall', 'rights', 'https://www.stonewall.org.uk/', 'uk', ['en'], 'UK charity campaigning for LGBTQ+ equality, with information on rights.'],
  ['Lambda Legal', 'Lambda Legal', 'legal', 'https://lambdalegal.org/', 'us', ['en', 'es'], 'US legal organisation; offers a help desk and know-your-rights information.'],
  ['Human Rights Campaign', 'Human Rights Campaign', 'rights', 'https://www.hrc.org/', 'us', ['en'], 'US advocacy organisation with resources on rights, workplaces and coming out.'],
];

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function seedReference() {
  for (const [name, owner, homepage, feed, geo, lang, topics, kind] of SOURCES) {
    await pool.query(`INSERT INTO news_sources(name, owner, homepage, feed_url, type, geography, language, topics, default_kind, reliability_notes, review_status)
      VALUES ($1,$2,$3,$4,'rss',$5,$6,$7,$8,$9,'approved') ON CONFLICT (feed_url) DO NOTHING`,
      [name, owner, homepage, feed, geo, lang, topics, kind, `Public RSS feed verified ${VERIFIED_ON}. Headlines and short excerpts only; full articles link to the publisher.`]);
  }
  for (const [name, provider, category, url, geo, langs, desc] of RESOURCES) {
    await pool.query(`INSERT INTO resources(slug, name, provider, category, description, url, geography, languages, source_url, last_verified_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$6,$9) ON CONFLICT (slug) DO UPDATE SET description = EXCLUDED.description, url = EXCLUDED.url, last_verified_at = EXCLUDED.last_verified_at`,
      [slug(name), name, provider, category, desc, url, geo, langs, VERIFIED_ON]);
  }
  // City Graph hubs exist in every environment but stay in 'development' (hidden from public lists in production)
  // until a human admin records launch evidence. No places are seeded in production.
  for (const [slugv, name, aliases, lat, lng] of [['lisboa', 'Lisboa', ['Lisbon', 'Lisboa'], 38.7223, -9.1393], ['porto', 'Porto', ['Oporto'], 41.1579, -8.6291]] as const) {
    await pool.query(`INSERT INTO cities(slug, name, aliases, country, timezone, locale, currency, lat, lng, launch_status)
      VALUES ($1,$2,$3,'PT','Europe/Lisbon','pt-PT','EUR',$4,$5,'development') ON CONFLICT (slug) DO NOTHING`, [slugv, name, aliases, lat, lng]);
  }
  for (const [key, enabled, note] of [['concierge', true, 'Pride Concierge'], ['payments', false, 'No payment provider configured; paid plans not on sale'], ['openparty_sync', true, 'Import LGBTQ+ events from OpenParty public API']] as const) {
    await pool.query('INSERT INTO feature_flags(key, enabled, note) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING', [key, enabled, note]);
  }
}

/* ------------------------------------------------------------------ */
/* City Graph demo population (development only, every row is_demo)    */
/* ------------------------------------------------------------------ */
const HOODS: [city: string, slug: string, name: string, lat: number, lng: number][] = [
  ['lisboa', 'principe-real', 'Príncipe Real', 38.7166, -9.1489], ['lisboa', 'bairro-alto', 'Bairro Alto', 38.7128, -9.1452],
  ['lisboa', 'cais-do-sodre', 'Cais do Sodré', 38.7064, -9.1440], ['lisboa', 'arroios', 'Arroios', 38.7300, -9.1340],
  ['porto', 'baixa', 'Baixa', 41.1466, -8.6110], ['porto', 'bonfim', 'Bonfim', 41.1480, -8.5960], ['porto', 'cedofeita', 'Cedofeita', 41.1530, -8.6200],
];
// Synthetic places: invented names, approximate coordinates, labelled "Demo". Not real venues.
const PLACES: [city: string, hood: string, name: string, kind: string, dlat: number, dlng: number, access: Record<string, unknown>, queerOwned: boolean, trust: string][] = [
  ['lisboa', 'principe-real', 'Demo: Rainbow Garden Café', 'cafe', 0.0006, 0.0004, { step_free: { value: true, evidence: 'Demo data: organizer-provided photo of entrance', checkedAt: '2026-12-01' } }, true, 'org_claimed'],
  ['lisboa', 'principe-real', 'Demo: Arco Books', 'bookshop', -0.0004, 0.0009, {}, true, 'source_verified'],
  ['lisboa', 'bairro-alto', 'Demo: Night Owl Bar', 'bar', 0.0003, -0.0006, {}, false, 'community_reported'],
  ['lisboa', 'cais-do-sodre', 'Demo: Riverside Hall', 'venue', -0.0005, 0.0012, { step_free: { value: true, evidence: 'Demo data: venue accessibility statement', checkedAt: '2026-11-20' }, accessible_toilet: { value: true, evidence: 'Demo data: venue accessibility statement', checkedAt: '2026-11-20' } }, false, 'source_verified'],
  ['lisboa', 'arroios', 'Demo: Community Centre Arroios', 'community_center', 0.0008, 0.0002, { step_free: { value: true, evidence: 'Demo data: site visit by demo moderator', checkedAt: '2026-10-02' } }, false, 'source_verified'],
  ['lisboa', 'arroios', 'Demo: Spectrum Gallery', 'cultural', -0.0009, -0.0003, {}, true, 'unverified'],
  ['lisboa', 'principe-real', 'Demo: Garden Park', 'park', 0.0012, -0.0011, {}, false, 'source_verified'],
  ['porto', 'baixa', 'Demo: Ribeira Stage', 'venue', 0.0005, 0.0005, { step_free: { value: false, evidence: 'Demo data: stairs at entrance per venue website', checkedAt: '2026-11-10' } }, false, 'source_verified'],
  ['porto', 'bonfim', 'Demo: Bonfim Collective Space', 'community_center', -0.0003, 0.0007, {}, true, 'org_claimed'],
  ['porto', 'cedofeita', 'Demo: Cedofeita Coffee', 'cafe', 0.0004, -0.0004, {}, true, 'community_reported'],
  ['porto', 'cedofeita', 'Demo: Lantern Club', 'club', -0.0006, 0.0002, {}, false, 'unverified'],
  ['porto', 'baixa', 'Demo: Harbour Health Clinic', 'health', 0.0009, -0.0008, {}, false, 'source_verified'],
];

async function seedCityGraphDemo(db: Q, ids: { member: string; organizer: string; aiMember: string; org: string }) {
  const city = async (s: string) => (await db.query('SELECT id FROM cities WHERE slug = $1', [s])).rows[0].id as string;
  const cities = { lisboa: await city('lisboa'), porto: await city('porto') } as Record<string, string>;
  const hoods: Record<string, string> = {};
  for (const [c, hs, name, lat, lng] of HOODS) {
    hoods[hs] = demoId((await db.query(`INSERT INTO neighborhoods(city_id, slug, name, lat, lng, is_demo) VALUES ($1,$2,$3,$4,$5,true)
      ON CONFLICT (city_id, slug) DO UPDATE SET name = EXCLUDED.name WHERE neighborhoods.is_demo RETURNING id`, [cities[c], hs, name, lat, lng])).rows[0]);
  }
  const hoodPos = Object.fromEntries(HOODS.map(([, hs, , lat, lng]) => [hs, [lat, lng]]));
  const places: Record<string, string> = {};
  for (const [c, hs, name, kind, dlat, dlng, access, queer, trust] of PLACES) {
    const [lat, lng] = hoodPos[hs];
    places[name] = demoId((await db.query(`INSERT INTO places(slug, name, kind, description, city_id, neighborhood_id, address, lat, lng, website, languages, accessibility,
        queer_owned, owner_consent_at, consent_status, status, source_provider, source_attribution, data_license, trust_status, verified_at, last_checked_at, next_review_at, is_demo)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,'{pt-PT,en}',$10,$11,CASE WHEN $11 THEN now() END,CASE WHEN $11 THEN 'granted' ELSE 'not_required' END,'active','openpride','Demo data — synthetic','CC0 (synthetic)',$12,
        CASE WHEN $12 = 'source_verified' THEN now() - interval '20 days' END, now() - ($13 || ' days')::interval, now() + interval '160 days', true)
      ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, accessibility = EXCLUDED.accessibility, trust_status = EXCLUDED.trust_status WHERE places.is_demo RETURNING id`,
      [slug(name), name, kind, 'Demonstration place for testing the City Graph. Not a real venue.', cities[c], hoods[hs], `Demo address, ${hs}`, lat + dlat, lng + dlng,
       JSON.stringify(access), queer, trust, trust === 'unverified' ? '400' : '20'])).rows[0]);
  }
  const edge = (fk: string, fid: string, rel: string, tk: string, tid: string) => db.query(`INSERT INTO graph_edges(from_kind, from_id, rel, to_kind, to_id, source, is_demo)
    VALUES ($1,$2,$3,$4,$5,'seed',true) ON CONFLICT DO NOTHING`, [fk, fid, rel, tk, tid]);
  for (const [c, hs, name] of PLACES) { await edge('place', places[name], 'located_in', 'neighborhood', hoods[hs]); await edge('neighborhood', hoods[hs], 'part_of', 'city', cities[c]); }
  await edge('place', places['Demo: Community Centre Arroios'], 'partner_of', 'organization', ids.org);
  await edge('place', places['Demo: Rainbow Garden Café'], 'public_nearby', 'place', places['Demo: Arco Books']);
  await db.query(`UPDATE organizations SET city_id = $1 WHERE is_demo AND slug LIKE 'demo-%' AND city = 'Lisboa'`, [cities.lisboa]);
  // Link demo events to the city and to demo venues.
  await db.query(`UPDATE events SET city_id = $1, place_id = $2 WHERE is_demo AND org_id = $3 AND city = 'Lisboa' AND place_id IS NULL`, [cities.lisboa, places['Demo: Riverside Hall'], ids.org]);
  for (const e of (await db.query(`SELECT id, place_id FROM events WHERE is_demo AND org_id = $1 AND place_id IS NOT NULL`, [ids.org])).rows) await edge('event', e.id, 'hosted_by', 'place', e.place_id);
  demoId((await db.query(`INSERT INTO events(slug, org_id, created_by, title, summary, description, category, starts_at, ends_at, timezone, venue_name, city, country, lat, lng, city_id, place_id,
      status, is_free, accessibility, is_demo, last_verified_at, trust_status)
    VALUES ('demo-porto-open-mic', $1, $2, 'Demo: Porto open mic', 'Demo event in Porto.', 'Demo event in Porto.', 'culture', now() + interval '4 days', now() + interval '4 days 3 hours',
      'Europe/Lisbon', 'Demo: Ribeira Stage', 'Porto', 'PT', 41.147, -8.6105, $3, $4, 'published', true, '{step_free_unconfirmed}', true, now(), 'org_claimed')
    ON CONFLICT (slug) DO UPDATE SET starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at WHERE events.is_demo AND events.org_id = EXCLUDED.org_id RETURNING id`, [ids.org, ids.organizer, cities.porto, places['Demo: Ribeira Stage']])).rows[0]);

  // Shared plan owned by the demo member, with the AI-operated demo member as a participant.
  const existing = (await db.query(`SELECT id FROM plans WHERE owner_id = $1 AND title = 'Demo: Pride weekend with friends'`, [ids.member])).rows[0];
  const plan = existing?.id ?? (await db.query(`INSERT INTO plans(owner_id, title, notes, starts_on, city_id) VALUES ($1,'Demo: Pride weekend with friends','Demo shared plan.', current_date + 3, $2) RETURNING id`, [ids.member, cities.lisboa])).rows[0].id;
  if (!existing) {
    const evs = (await db.query(`SELECT id, starts_at, ends_at FROM events WHERE is_demo AND org_id = $1 AND city = 'Lisboa' AND status = 'published' ORDER BY starts_at LIMIT 2`, [ids.org])).rows;
    const items: string[] = [];
    for (const [i, e] of evs.entries()) items.push((await db.query(`INSERT INTO plan_items(plan_id, kind, ref_id, starts_at, ends_at, position, added_by) VALUES ($1,'event',$2,$3,$4,$5,$6) RETURNING id`, [plan, e.id, e.starts_at, e.ends_at, i, ids.member])).rows[0].id);
    items.push((await db.query(`INSERT INTO plan_items(plan_id, kind, ref_id, position, added_by) VALUES ($1,'place',$2,5,$3) RETURNING id`, [plan, places['Demo: Rainbow Garden Café'], ids.aiMember])).rows[0].id);
    await db.query(`INSERT INTO plan_items(plan_id, kind, note, position, added_by) VALUES ($1,'note','Demo: meet at the café first?',6,$2)`, [plan, ids.member]);
    await db.query(`INSERT INTO plan_members(plan_id, user_id, status, show_profile, show_attendance, joined_via) VALUES ($1,$2,'accepted',true,true,'link') ON CONFLICT DO NOTHING`, [plan, ids.aiMember]);
    for (const it of items) {
      await db.query(`INSERT INTO plan_votes(plan_item_id, user_id, value) VALUES ($1,$2,1) ON CONFLICT DO NOTHING`, [it, ids.member]);
      await db.query(`INSERT INTO plan_votes(plan_item_id, user_id, value) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [it, ids.aiMember, it === items[0] ? -1 : 1]);
    }
    await db.query(`UPDATE plans SET event_ids = $2 WHERE id = $1`, [plan, evs.map((e) => e.id)]);
  }
  // Private Passport entries for the demo member.
  if (!(await db.query('SELECT 1 FROM passport_entries WHERE user_id = $1', [ids.member])).rowCount) {
    await db.query(`INSERT INTO passport_settings(user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [ids.member]);
    await db.query(`INSERT INTO passport_entries(user_id, kind, ref_kind, ref_id, title, body, occurred_on) VALUES
      ($1,'saved','place',$2,'Demo: Rainbow Garden Café','Want to try their brunch.',NULL),
      ($1,'experience',NULL,NULL,'Demo: First Pride march','A memory recorded by the demo member.', current_date - 180),
      ($1,'checkin_self','place',$3,'Demo: Visited Arco Books','Self-reported check-in (not verified by any provider).', current_date - 10),
      ($1,'note',NULL,NULL,'Demo: Ideas for next weekend','Private note.',NULL),
      ($1,'milestone',NULL,NULL,'Demo: Joined a community group','Optional milestone chosen by the member.', current_date - 30)`,
      [ids.member, places['Demo: Rainbow Garden Café'], places['Demo: Arco Books']]);
  }
  await db.query(`INSERT INTO corrections(entity_kind, entity_id, kind, body, reporter_id) SELECT 'place', $1, 'stale', 'Demo: this place may have changed its hours.', $2
    WHERE NOT EXISTS (SELECT 1 FROM corrections WHERE entity_id = $1)`, [places['Demo: Night Owl Bar'], ids.member]);
}

/** Role-based synthetic accounts. Only the shared member can be entered without credentials. */
const DEMO_ACCOUNTS: [key: string, email: string, name: string, type: 'demo' | 'ai', roles: string[]][] = [
  ['member', 'demo-member@openpride.invalid', 'Demo Member', 'demo', ['member']],
  ['organizer', 'demo-organizer@openpride.invalid', 'Demo Organizer', 'demo', ['member']],
  ['nonprofit', 'demo-nonprofit@openpride.invalid', 'Demo Nonprofit Manager', 'demo', ['member']],
  ['creator', 'demo-creator@openpride.invalid', 'Demo Creator Partner', 'demo', ['member']],
  ['moderator', 'demo-moderator@openpride.invalid', 'Demo Moderator', 'demo', ['member', 'moderator']],
  ['admin', 'demo-admin@openpride.invalid', 'Demo Admin', 'demo', ['member', 'admin']],
  ['aiMember', 'demo-ai-member@openpride.invalid', 'Demo AI-operated Member', 'ai', ['member']],
  ['aiOrganizer', 'demo-ai-organizer@openpride.invalid', 'Demo AI-operated Organizer', 'ai', ['member']],
];
function managedAccounts(data?: Record<string, string> | null): typeof DEMO_ACCOUNTS {
  return data && Object.hasOwn(data, 'reviewer')
    ? [...DEMO_ACCOUNTS, ['reviewer', 'appreview@openpride.run', 'Demo Reviewer', 'demo', ['member']]]
    : DEMO_ACCOUNTS;
}
/** Demo data: every row is is_demo = true / account_type = 'demo' and labelled in the UI. Never in production. */
// Feed the complete role map over stdin from a secret manager. Never put credentials in argv or logs.
export function parseDemoPasswords(raw: string): Record<string, string> {
  const invalid = new Error('invalid_demo_credentials');
  let data;
  try { data = JSON.parse(raw); } catch { throw invalid; }
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== managedAccounts(data).length) throw invalid;
  const values = managedAccounts(data).map(([key]) => data[key]);
  if (values.some(v => typeof v !== 'string' || !/^[!-~]{24,128}$/.test(v)) || new Set(values).size !== values.length) throw invalid;
  return data;
}

export async function seedDemo(credentials?: string) {
  const passwords = credentials === undefined ? null : parseDemoPasswords(credentials);
  return tx(async db => {
    await requireDemoDatabase(db);
    await db.query(`SELECT pg_advisory_xact_lock(hashtext('openpride:demo_roles'))`);
    const acct: Record<string, string> = {};
    for (const [key, email, name, type, roles] of managedAccounts(passwords)) {
      const password = passwords?.[key] ?? token();
      const prior = (await db.query('SELECT id, password_hash FROM users WHERE email = $1 FOR UPDATE', [email])).rows[0];
      const rotate = !!prior && !!passwords && !(await verifyPassword(password, prior.password_hash));
      const hash = prior && !rotate ? prior.password_hash : await hashPassword(password);
      const user = (await db.query(`INSERT INTO users(email, password_hash, display_name, account_type, email_verified_at, city, roles)
        VALUES ($1,$2,$3,$4,now(),'Lisboa',$5) ON CONFLICT (email) DO UPDATE
        SET display_name = EXCLUDED.display_name, password_hash = EXCLUDED.password_hash
        WHERE users.id = $6 AND users.account_type = EXCLUDED.account_type AND users.roles = EXCLUDED.roles
          AND users.suspended_at IS NULL RETURNING id`, [email, hash, name, type, roles, prior?.id ?? null])).rows[0];
      if (!user) throw new Error('demo_identity_conflict');
      acct[key] = user.id;
      if (rotate) {
        await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
        await db.query('DELETE FROM login_tokens WHERE email = $1', [email]);
        const grants = await db.query('UPDATE agent_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
        if (grants.rowCount) await db.query("INSERT INTO consents(user_id, kind, granted) VALUES ($1,'agent_access',false)", [user.id]);
      }
    }
    await seedCommunity(db, acct);
  });
}

async function seedCommunity(db: Q, acct: Record<string, string>) {
  const u = acct.organizer;
  const org = demoId((await db.query(`INSERT INTO organizations(slug, name, kind, description, city, country, verification, created_by, is_demo)
    VALUES ('demo-collective', 'Demo Collective', 'community', 'Demonstration organisation for testing. Not a real group.', 'Lisboa', 'PT', 'unverified', $1, true)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name WHERE organizations.is_demo AND organizations.created_by = EXCLUDED.created_by RETURNING id`, [u])).rows[0]);
  await db.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING`, [org, u]);
  const days = (n: number, h: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
  const events: [string, string, string, number, number, boolean, number | null, boolean, boolean, number | null][] = [
    ['Demo: Community picnic', 'Demo event for testing discovery.', 'community', 3, 12, true, null, true, true, 40],
    ['Demo: Queer book club', 'Demo event for testing RSVPs and waitlists.', 'culture', 5, 18, true, null, true, false, 2],
    ['Demo: Pride run training', 'Demo event for testing filters.', 'sports', 8, 9, false, 5, true, true, null],
  ];
  for (const [title, summary, category, d, h, free, cost, alcoholFree, family, cap] of events) {
    demoId((await db.query(`INSERT INTO events(slug, org_id, created_by, title, summary, description, category, starts_at, ends_at, timezone, venue_name, city, country, lat, lng,
        status, is_free, cost_min, alcohol_free, family_friendly, capacity, is_demo, last_verified_at)
      VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8,'Europe/Lisbon','Demo venue','Lisboa','PT',38.72,-9.14,'published',$9,$10,$11,$12,$13,true,now())
      ON CONFLICT (slug) DO UPDATE SET starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at WHERE events.is_demo AND events.org_id = EXCLUDED.org_id RETURNING id`,
      [slug(title), org, u, title, summary, category, days(d, h), days(d, h + 3), free, cost, alcoholFree, family, cap])).rows[0]);
  }
  const g = demoId((await db.query(`INSERT INTO groups(slug, name, description, visibility, city, created_by, is_demo)
    VALUES ('demo-lisboa-newcomers', 'Demo: Lisboa newcomers', 'Demo group for testing community features.', 'public', 'Lisboa', $1, true)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name WHERE groups.is_demo AND groups.created_by = EXCLUDED.created_by RETURNING id`, [u])).rows[0]);
  await db.query(`INSERT INTO group_members(group_id, user_id, role, status) VALUES ($1,$2,'owner','active') ON CONFLICT DO NOTHING`, [g, u]);
  // Nonprofit and creator demo organisations managed by their role accounts.
  for (const [slugv, name, kind, owner] of [['demo-nonprofit', 'Demo Nonprofit', 'nonprofit', acct.nonprofit], ['demo-creator-studio', 'Demo Creator Studio', 'creator', acct.creator]] as const) {
    const o = demoId((await db.query(`INSERT INTO organizations(slug, name, kind, description, city, country, verification, created_by, is_demo)
      VALUES ($1,$2,$3,'Demonstration organisation for testing. Not a real group.','Lisboa','PT','unverified',$4,true) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name WHERE organizations.is_demo AND organizations.created_by = EXCLUDED.created_by RETURNING id`, [slugv, name, kind, owner])).rows[0]);
    await db.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING`, [o, owner]);
  }
  await db.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'editor') ON CONFLICT DO NOTHING`, [org, acct.aiOrganizer]);
  await seedCityGraphDemo(db, { member: acct.member, organizer: acct.organizer, aiMember: acct.aiMember, org });
}

if (process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1])) {
  (async () => {
    const demo = process.argv.includes('--demo');
    const managed = process.argv.includes('--role-passwords-stdin');
    if (managed && !demo) throw new Error('demo_required');
    if (demo) await requireDemoDatabase(pool);
    const credentials = managed ? readFileSync(0, 'utf8') : undefined;
    if (credentials !== undefined) parseDemoPasswords(credentials);
    await migrate();
    await seedReference();
    if (demo) await seedDemo(credentials);
    console.log(JSON.stringify({ seeded: true, demo: process.argv.includes('--demo') }));
    await pool.end();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
