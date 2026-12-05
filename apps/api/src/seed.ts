import { isProd } from './config.ts';
import { pool } from './db.ts';
import { migrate } from './migrate.ts';
import { hashPassword, token } from './lib/security.ts';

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
  for (const [key, enabled, note] of [['concierge', true, 'Pride Concierge'], ['payments', false, 'No payment provider configured; paid plans not on sale'], ['openparty_sync', true, 'Import LGBTQ+ events from OpenParty public API']] as const) {
    await pool.query('INSERT INTO feature_flags(key, enabled, note) VALUES ($1,$2,$3) ON CONFLICT (key) DO NOTHING', [key, enabled, note]);
  }
}

/** Demo data: every row is is_demo = true / account_type = 'demo' and labelled in the UI. Never in production. */
export async function seedDemo() {
  if (isProd) throw new Error('refusing_demo_seed_in_production');
  const pw = await hashPassword(token(18));
  const u = (await pool.query(`INSERT INTO users(email, password_hash, display_name, account_type, email_verified_at, city)
    VALUES ('demo-organizer@openpride.invalid', $1, 'Demo Organizer', 'demo', now(), 'Lisboa') ON CONFLICT (email) DO UPDATE SET display_name = EXCLUDED.display_name RETURNING id`, [pw])).rows[0].id;
  const org = (await pool.query(`INSERT INTO organizations(slug, name, kind, description, city, country, verification, created_by, is_demo)
    VALUES ('demo-collective', 'Demo Collective', 'community', 'Demonstration organisation for testing. Not a real group.', 'Lisboa', 'PT', 'unverified', $1, true)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [u])).rows[0].id;
  await pool.query(`INSERT INTO org_members(org_id, user_id, role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING`, [org, u]);
  const days = (n: number, h: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
  const events: [string, string, string, number, number, boolean, number | null, boolean, boolean, number | null][] = [
    ['Demo: Community picnic', 'Demo event for testing discovery.', 'community', 3, 12, true, null, true, true, 40],
    ['Demo: Queer book club', 'Demo event for testing RSVPs and waitlists.', 'culture', 5, 18, true, null, true, false, 2],
    ['Demo: Pride run training', 'Demo event for testing filters.', 'sports', 8, 9, false, 5, true, true, null],
  ];
  for (const [title, summary, category, d, h, free, cost, alcoholFree, family, cap] of events) {
    await pool.query(`INSERT INTO events(slug, org_id, created_by, title, summary, description, category, starts_at, ends_at, timezone, venue_name, city, country, lat, lng,
        status, is_free, cost_min, alcohol_free, family_friendly, capacity, is_demo, last_verified_at)
      VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8,'Europe/Lisbon','Demo venue','Lisboa','PT',38.72,-9.14,'published',$9,$10,$11,$12,$13,true,now())
      ON CONFLICT (slug) DO UPDATE SET starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at`,
      [slug(title), org, u, title, summary, category, days(d, h), days(d, h + 3), free, cost, alcoholFree, family, cap]);
  }
  const g = (await pool.query(`INSERT INTO groups(slug, name, description, visibility, city, created_by, is_demo)
    VALUES ('demo-lisboa-newcomers', 'Demo: Lisboa newcomers', 'Demo group for testing community features.', 'public', 'Lisboa', $1, true)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [u])).rows[0].id;
  await pool.query(`INSERT INTO group_members(group_id, user_id, role, status) VALUES ($1,$2,'owner','active') ON CONFLICT DO NOTHING`, [g, u]);
}

if (process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1])) {
  (async () => {
    await migrate();
    await seedReference();
    if (process.argv.includes('--demo')) await seedDemo();
    console.log(JSON.stringify({ seeded: true, demo: process.argv.includes('--demo') }));
    await pool.end();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
