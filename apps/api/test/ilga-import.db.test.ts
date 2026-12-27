import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

const enabled = /openpride_(local|test)/.test(process.env.DATABASE_URL ?? '');
process.env.OPENPRIDE_ENV ??= 'test';
const { ILGA_PROGRAMME_URL, fetchIlgaProgramme, ilgaDate, ilgaTime, parseIlgaProgramme } = await import('../src/lib/ilgaProgramme.ts');
const { scheduledRefresh } = await import('../src/lib/sourceImport.ts');

// Markup copied from the live posts. The events are synthetic.
const post = (id: number, title: string, lines: string[], date = '2026-12-10T10:00:00') => ({ id, date, title: { rendered: title }, link: `${ILGA_PROGRAMME_URL}post-${id}/`,
  content: { rendered: `<h3>${title}</h3><p>Texto livre sobre a atividade.</p><ul class="wp-block-list">${lines.map((l) => { const [k, ...v] = l.split(': '); return `<li><strong>${k}</strong>: ${v.join(': ')}</li>`; }).join('\n\n')}</ul>` } });
const NOW = new Date('2026-12-27T12:00:00Z');
const parse = (...items: unknown[]) => parseIlgaProgramme(items, 'Europe/Lisbon', 'community', NOW);

test('a date needs one day whose weekday agrees with the calendar', () => {
  assert.equal(ilgaDate('quinta, 7 de janeiro', '2026-12-19T00:00:00'), '2027-01-07');
  assert.equal(ilgaDate('quarta-feira, 25 de novembro', '2026-10-22T00:00:00'), '2026-11-25');
  assert.equal(ilgaDate('sexta, 15 de janeiro (atividade inicialmente prevista para o dia 22)', '2026-10-08T00:00:00'), '2027-01-15');
  assert.equal(ilgaDate('sábado, 13 de março de 2027', '2026-10-08T00:00:00'), '2027-03-13');
  for (const v of ['sábado, 5 de novembro', '24 de dezembro', 'sábado, 5 de junho e domingo, 6 de junho', 'quinta, 31 de fevereiro', 'sexta, 13 de março de 2027', ''])
    assert.equal(ilgaDate(v, '2026-11-26T00:00:00'), null, v);
});

test('times are read only when stated clearly', () => {
  assert.deepEqual(ilgaTime('19h30'), { start: [19, 30], end: null });
  assert.deepEqual(ilgaTime('15h00 às 18h00'), { start: [15, 0], end: [18, 0] });
  assert.deepEqual(ilgaTime('10h00 + tolerância de 15 minutos'), { start: [10, 0], end: null });
  assert.deepEqual(ilgaTime('a partir das 18h'), { start: [18, 0], end: null });
  for (const v of ['1ª convocatória às 10h00', 'todo o dia', '25h00', '']) assert.equal(ilgaTime(v), null, v);
});

test('posts become events with stated facts only', () => {
  const [walk] = parse(post(1, 'Caminhadas com Histórias: Bel&#233;m', ['Quando: domingo, 21 de março', 'Início: 10h00 + tolerância de 15 minutos', 'Fim: 14h00', 'Ponto de encontro: junto à entrada ( porta lateral )', 'Participação: gratuita']));
  assert.equal(walk.title, 'Caminhadas com Histórias: Belém');
  assert.deepEqual([walk.startsAt, walk.endsAt], ['2027-03-21T10:00:00.000Z', '2027-03-21T14:00:00.000Z']);
  assert.equal(walk.venue, 'Junto à entrada (porta lateral)');
  assert.deepEqual([walk.isFree, walk.priceStatus, walk.description], [true, 'free', '']);
  // Summer time and an end after midnight.
  const [party] = parse(post(2, 'Festa', ['Quando: sexta, 16 de julho', 'Hora: 22h00 às 02h00', 'Onde: Centro LGBTI+', 'Participação: livre']));
  assert.deepEqual([party.startsAt, party.endsAt], ['2027-07-16T21:00:00.000Z', '2027-07-17T01:00:00.000Z']);
  assert.match(party.venue!, /Rua dos Fanqueiros 40/);
  assert.equal(party.isFree, null, '"livre" alone does not say free of charge');
  assert.equal(parse(post(3, 'Adiado &#8211; Concerto', ['Quando: quinta, 7 de janeiro', 'Hora: 19h00', 'Onde: Centro LGBTI+']))[0].cancelled, true);
  assert.deepEqual(parse(post(4, 'Encontro', ['Quando: quinta, 7 de janeiro', 'Hora: 19h00', 'Onde: Centro LGBTI+', 'Idade: maiores de 18']))[0].warnings, ['age_review']);
});

test('notices, members-only meetings, other cities and past dates are left out; contradictions are held', () => {
  const at = ['Quando: quinta, 7 de janeiro', 'Hora: 19h00'];
  assert.deepEqual(parse(post(1, 'Reabrimos 6 de janeiro', []), post(2, 'Assembleia', [...at, 'Entrada: reservada a pessoas associadas']),
    post(3, 'Artes', [...at, 'Onde: Werk Room (Rua do Compromisso nº 72, Faro)']), post(4, 'Passado', ['Quando: sábado, 12 de dezembro', 'Hora: 18h00'])), []);
  const [held] = parse(post(5, 'Tarde de decorações', ['Quando: sábado, 5 de novembro', 'Hora: 16h00']));
  assert.deepEqual([held.startsAt, held.issues], ['', ['time_not_stated']]);
});

test('the programme is read to the end or not at all', async () => {
  const full = JSON.stringify(Array.from({ length: 100 }, (_, i) => post(i + 1, 'Encontro', [])));
  const urls: URL[] = [];
  const ok = await fetchIlgaProgramme(async (u) => { urls.push(new URL(u)); return { status: 200, body: urls.length === 1 ? full : '[]' }; }, { now: NOW, delayMs: 0 });
  assert.deepEqual([ok.ok, ok.items.length, ok.pages], [true, 100, 2]);
  assert.ok(urls.every((u) => u.host === 'ilga-portugal.pt' && u.searchParams.get('after') === '2025-12-27T00:00:00'));
  for (const next of [null, { status: 429, body: '' }, { status: 200, body: '{}' }, { status: 200, body: full }]) {
    let n = 0;
    const r = await fetchIlgaProgramme(async () => ++n === 1 ? { status: 200, body: full } : next, { maxPages: 2, delayMs: 0 });
    assert.deepEqual([r.ok, r.items], [false, []]);
  }
});

let app: any; let pool: any; let cityId = ''; let userId = '';
const slug = `ilgatest-${Date.now()}-${randomBytes(3).toString('hex')}`;
before(async () => {
  if (!enabled) return;
  ({ pool } = await import('../src/db.ts'));
  await (await import('../src/migrate.ts')).migrate();
  app = await (await import('../src/server.ts')).buildServer();
  cityId = (await pool.query(`INSERT INTO cities(slug, name, country, timezone, locale, currency) VALUES ($1,$1,'PT','Europe/Lisbon','pt-PT','EUR') RETURNING id`, [slug])).rows[0].id;
});
after(async () => {
  if (!enabled) return;
  await pool.query('DELETE FROM events WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM graph_sources WHERE city_id = $1', [cityId]);
  await pool.query('DELETE FROM cities WHERE id = $1', [cityId]);
  await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  await app.close();
});

test('a reviewed programme refreshes daily without publishing new dates by itself', { skip: !enabled && 'no local test database' }, async () => {
  userId = (await pool.query(`INSERT INTO users(email, display_name, account_type, roles) VALUES ($1,'ILGA test','real','{member,admin}') RETURNING id`, [`ilga-${randomBytes(4).toString('hex')}@mail.pt`])).rows[0].id;
  const raw = randomBytes(24).toString('base64url'); const csrf = randomBytes(12).toString('base64url');
  await pool.query(`INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES ($1,$2,$3, now() + interval '1 day')`, [createHash('sha256').update(raw).digest('hex'), userId, csrf]);
  const call = (url: string, payload: unknown) => app.inject({ method: 'POST', url: `/api/v1/admin/${url}`, headers: { cookie: `__Host-op_session=${raw}`, 'x-csrf-token': csrf }, payload });
  const source = { citySlug: slug, name: 'ILGA Portugal', kind: 'official_api', owner: 'ILGA Portugal', canonicalUrl: ILGA_PROGRAMME_URL, license: 'facts-with-attribution', attribution: 'ILGA Portugal', refreshPolicy: 'daily' };
  const id = (await call('sources', source)).json().id;
  // Pasted text is refused: the reviewer must see what the site publishes.
  assert.equal((await call(`sources/${id}/imports`, { inputKind: 'ilga', text: '[]' })).statusCode, 422);

  // A post dated two weeks from now, in the wording the site uses.
  const soon = new Date(Date.now() + 14 * 86400_000);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', ...o }).format(soon);
  const quando = `Quando: ${part({ weekday: 'long' })}, ${part({ day: 'numeric' })} de ${part({ month: 'long' })}`;
  const items = [post(501, 'Encontro (QA synthetic)', [quando, 'Hora: 19h30', 'Onde: Centro LGBTI+'], new Date().toISOString())];
  const rows = parseIlgaProgramme(items, 'Europe/Lisbon', 'community');
  assert.equal(rows.length, 1); assert.ok(rows[0].startsAt);
  const { planRows, summarize } = await import('../src/lib/sourceImport.ts');
  const planned = await planRows(rows, id, cityId);
  const batch = (await pool.query(`INSERT INTO import_batches(source_id, city_id, input_kind, rows, summary, created_by) VALUES ($1,$2,'ilga',$3,$4,$5) RETURNING id`,
    [id, cityId, JSON.stringify(planned), JSON.stringify(summarize(planned)), userId])).rows[0].id;
  assert.equal((await call(`imports/${batch}/commit`, { reason: 'Reviewed dates and place' })).json().error, 'terms_not_reviewed');
  await call(`sources/${id}/terms-review`, { evidence: 'Synthetic review for this test' });
  assert.equal((await call(`imports/${batch}/commit`, { reason: 'Reviewed dates and place' })).statusCode, 200);

  const refresh = async (body: unknown) => {
    await pool.query("UPDATE graph_sources SET last_refresh_at = NULL, last_refresh = last_refresh - 'retryAt' WHERE id = $1", [id]);
    return (await scheduledRefresh(async () => ({ status: 200, body: JSON.stringify(body) }), 100)).sources.find((s: any) => s.sourceId === id) as any;
  };
  assert.deepEqual((({ ok, confirmed, inputKind }) => ({ ok, confirmed, inputKind }))(await refresh(items)), { ok: true, confirmed: 1, inputKind: 'ilga' });
  const more = await refresh([...items, post(502, 'Outro encontro (QA synthetic)', [quando, 'Hora: 21h30', 'Onde: Espaço Sáficas'], new Date().toISOString())]);
  assert.equal(more.pending.create, 1);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM events WHERE graph_source_id = $1', [id])).rows[0].n, 1, 'new dates wait for a person');
});
