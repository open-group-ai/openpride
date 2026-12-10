import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.AI_GATEWAY_URL = '';
const { screenNews, canonicalUrl, isSyndicatedCopy, findLead } = await import('../src/lib/newsPolicy.ts');
const { summarySchema } = await import('../src/ai/agents.ts');

// OP-EVO-2026-12-10-01 §2 — headlines observed on production /api/v1/news on 10 Dec 2026 that QA flagged.
const HOLD = [
  'Most popular gay porn stars of 2026, according to Pornhub',
  'I subscribed to his OnlyFans, should I care if he supports us?',
  "19 sexy photos of 'La Bola Negra' star Guitarricadelafuente, ranked",
  'Service topping 101: How to worship your bottom and focus on their pleasure',
  'Boxers NYC\'s 2027 calendar features bulging bartenders baring all for charity',
  'David Corenswet rocks tiny shorts in sexy new shirtless video',
  "13 of Connor Storrie's hottest moments in 2026, ranked",
  'How Transitioning Changed My Sex Life for the Better',
  'Ranking 17 sexy pics of Jordan Firstman',
  'The horniest stories of 2026',
  '17 steamy pics of an actor',
  'Walcyr Carrasco diz aceitar decisões da Globo após corte de cena de sexo',
];
// Clean controls: identity, rights, culture and health reporting in EN, PT-PT and ES must publish.
const PASS = [
  'Japan recognises same-sex couple’s marriage certificate in landmark ruling',
  'A Louisiana nonprofit is making hormones free for uninsured trans adults',
  'Federal judge rules TSA discriminated against transgender officer',
  'Her parents kept her intersex diagnosis a secret',
  'New sexual health clinic offers free PrEP and HIV testing in Lisbon',
  'Gay, lesbian and bisexual teachers call for sex education reform',
  'Attendees say the Dolly Parton musical includes a drag show and an “entire gay bar”',
  'Tribunal reconhece casamento entre pessoas do mesmo sexo em Portugal',
  'Marcha do Orgulho LGBTI+ de Lisboa reúne milhares; saúde sexual em destaque',
  'Parada LGBT+ de São Paulo denuncia boicote de empresas',
  'El futbolista Sergio Camello denuncia la homofobia en los vestuarios',
  'España amplía la educación sexual y la orientación sexual en las aulas',
  'Queer bisexual trans nonbinary lesbian gay pride march draws record crowd',
  'Judge says TSA discriminated against trans officer on the basis of sex',
  'Court weighs whether sex discrimination law covers gender identity',
  'What is polyamory? How four gay men navigate their relationship',
  'Tribunal: discriminação com base no sexo é ilegal',
];

test('editorial screen holds explicit and sexualised framing', () => {
  for (const t of HOLD) assert.equal(screenNews({ title: t }).decision, 'hold', t);
  assert.match(screenNews({ title: HOLD[0] }).reason!, /^explicit:/);
  assert.match(screenNews({ title: HOLD[2] }).reason!, /^ambiguous:/);
});

test('editorial screen never suppresses identity, rights, culture or health reporting (EN/PT/ES)', () => {
  for (const t of PASS) assert.deepEqual(screenNews({ title: t }), { decision: 'pass', reason: null }, t);
});

test('screen also checks URL slug, excerpt and generated text', () => {
  assert.equal(screenNews({ title: 'Ranked: 19 photos', url: 'https://www.out.com/celebs/guitarricadelafuente-sexy-photos' }).decision, 'hold');
  assert.equal(screenNews({ title: 'Weekend roundup', excerpt: 'Includes a link to his OnlyFans' }).decision, 'hold');
  assert.equal(screenNews({ title: 'Weekend roundup', summary: 'Nude photos of the actor circulated.' }).decision, 'hold');
});

test('canonical URL strips tracking, www, fragment and trailing slash', () => {
  assert.equal(canonicalUrl('http://www.Them.us/a/b/?utm_source=rss&x=1#top'), 'https://them.us/a/b?x=1');
  assert.equal(canonicalUrl('javascript:alert(1)'), null);
});

const at = (iso: string) => new Date(iso);
test('syndicated copies across network domains collapse; unrelated stories with similar keys do not', () => {
  const a = { id: 'a', url: 'https://www.advocate.com/politics/states/trans-louisiana-nonprofit', title: 'A Louisiana nonprofit is making hormones free for uninsured trans adults', published_at: at('2026-12-09T21:48:36Z') };
  const b = { id: 'b', url: 'https://www.them.us/community/trans-louisiana-nonprofit', title: 'A Louisiana Nonprofit Is Making Hormones Free for Uninsured Trans Adults', published_at: at('2026-12-09T21:48:36Z') };
  assert.ok(isSyndicatedCopy(a, b));
  // Same slug but outside the 72h window → separate stories.
  assert.ok(!isSyndicatedCopy(a, { ...b, published_at: at('2026-12-20T00:00:00Z') }));
  // Two genuinely different reports on the same topic (shared words, different slugs, hours apart) are kept separate.
  const c = { id: 'c', url: 'https://www.washingtonblade.com/2026/12/09/aoc-senate', title: 'Alexandria Ocasio-Cortez announces 2028 Senate bid', published_at: at('2026-12-09T15:00:00Z') };
  const d = { id: 'd', url: 'https://www.thepinknews.com/2026/12/09/aoc-run-senate-2028', title: 'Alexandria Ocasio-Cortez announces intention to run for US Senate in 2028', published_at: at('2026-12-09T18:00:00Z') };
  assert.ok(!isSyndicatedCopy(c, d));
  // Same headline, different excerpt and hours apart (weak evidence) → not merged.
  const e = { id: 'e', url: 'https://x.test/one', title: 'Pride march draws record crowd in the capital today', excerpt: 'Lisbon organisers counted', published_at: at('2026-06-20T10:00:00Z') };
  const f = { id: 'f', url: 'https://y.test/two', title: 'Pride march draws record crowd in the capital today', excerpt: 'Madrid police estimated', published_at: at('2026-06-20T18:00:00Z') };
  assert.ok(!isSyndicatedCopy(e, f));
  assert.ok(isSyndicatedCopy(e, { ...f, published_at: at('2026-06-20T10:01:00Z') }));
});

test('findLead picks the earliest lead deterministically', () => {
  const cand = { id: 'z', url: 'https://them.us/x/dolly-parton-musical-gay', title: 't', published_at: at('2026-12-09T17:57:31Z') };
  const leads = [
    { id: 'b', url: 'https://advocate.com/news/dolly-parton-musical-gay', title: 't', published_at: at('2026-12-09T17:57:31Z') },
    { id: 'a', url: 'https://out.com/dolly-parton-musical-gay', title: 't', published_at: at('2026-12-09T17:57:31Z') },
  ];
  assert.equal(findLead(cand, leads)?.id, 'a');
  assert.equal(findLead(cand, []), null);
});

test('classifier flags explicit/ambiguous parse and default to undefined', () => {
  assert.equal(summarySchema.parse({ summary: 'x', explicit: true }).explicit, true);
  assert.equal(summarySchema.parse({ summary: 'x', ambiguous: null }).ambiguous, undefined);
});
