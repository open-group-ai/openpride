/**
 * National helplines, in the words of the page language. Kept in the app, so they show without waiting for the API.
 * Read every source again before changing a number or an hour, and set `checked` to that day.
 */
export type Words = { 'pt-PT': string; en: string; es: string };
export type Helpline = {
  id: string; country: 'PT' | 'ES'; categories: string[]; name: string; about: Words; hours: Words;
  phones: { shown: string; tel: string; whatsapp?: boolean }[]; other?: string; free: boolean;
  source: string; checked: string;
  /** A note for holidays. It disappears after this day in Lisbon. */
  note?: { until: string; text: Words };
};

const ALWAYS: Words = { 'pt-PT': '24 horas por dia', en: '24 hours a day', es: '24 horas al día' };

export const HELPLINES: Helpline[] = [
  { id: 'pt-1411', country: 'PT', categories: ['crisis', 'wellbeing'], name: 'Linha Nacional de Prevenção do Suicídio e Apoio Psicológico',
    about: { 'pt-PT': 'Para quem tem pensamentos de suicídio ou está em risco.', en: 'For anyone with suicidal thoughts or at risk.', es: 'Para quien tiene pensamientos de suicidio o está en riesgo.' },
    hours: ALWAYS, phones: [{ shown: '1411', tel: '1411' }], free: true,
    source: 'https://www.sns24.gov.pt/servico/linha-nacional-de-prevencao-do-suicidio/', checked: '2026-12-29' },
  { id: 'pt-ilga', country: 'PT', categories: ['crisis', 'support', 'wellbeing'], name: 'Linha de Apoio LGBTI+ da ILGA Portugal',
    about: { 'pt-PT': 'Para falar com pessoas voluntárias com formação, de forma anónima e confidencial.', en: 'Talk to trained volunteers. Anonymous and confidential.', es: 'Para hablar con personas voluntarias formadas, de forma anónima y confidencial.' },
    hours: { 'pt-PT': 'Quinta e sexta, das 20h às 23h', en: 'Thursday and Friday, 20:00 to 23:00', es: 'Jueves y viernes, de 20:00 a 23:00' },
    phones: [{ shown: '218 873 922', tel: '+351218873922' }, { shown: '969 239 229', tel: '+351969239229', whatsapp: true }], free: false,
    source: 'https://ilga-portugal.pt/ter-apoio/preciso-de-falar/', checked: '2026-12-29',
    note: { until: '2027-01-01', text: { 'pt-PT': 'Também aberta a 31 de dezembro e 1 de janeiro, das 20h às 23h.', en: 'Also open on 31 December and 1 January, 20:00 to 23:00.', es: 'También abierta el 31 de diciembre y el 1 de enero, de 20:00 a 23:00.' } } },
  { id: 'pt-ilga-sav', country: 'PT', categories: ['crisis', 'support'], name: 'Apoio à Vítima LGBTI+ da ILGA Portugal',
    about: { 'pt-PT': 'Para quem sofreu violência ou discriminação.', en: 'For people who faced violence or discrimination.', es: 'Para quien ha sufrido violencia o discriminación.' },
    hours: { 'pt-PT': 'Dias úteis, das 9h30 às 16h30', en: 'Working days, 9:30 to 16:30', es: 'Días laborables, de 9:30 a 16:30' },
    phones: [{ shown: '927 247 468', tel: '+351927247468' }], other: 'sav@ilga-portugal.pt', free: false,
    source: 'https://ilga-portugal.pt/ter-apoio/fui-vitima-de-violencia/', checked: '2026-12-29' },
  { id: 'pt-sns24', country: 'PT', categories: ['crisis', 'wellbeing'], name: 'SNS 24, aconselhamento psicológico',
    about: { 'pt-PT': 'Escolhe a opção 4. Também atende em inglês.', en: 'Choose option 4. Also answers in English.', es: 'Elige la opción 4. También atiende en inglés.' },
    hours: ALWAYS, phones: [{ shown: '808 24 24 24', tel: '808242424' }], free: false,
    source: 'https://www.sns24.gov.pt/servico/aconselhamento-psicologico-no-sns-24/', checked: '2026-12-29' },
  { id: 'pt-domestic', country: 'PT', categories: ['crisis', 'support'], name: 'Informação às Vítimas de Violência Doméstica',
    about: { 'pt-PT': 'Anónima e confidencial. Também por SMS para o 3060.', en: 'Anonymous and confidential. You can also text 3060.', es: 'Anónima y confidencial. También por SMS al 3060.' },
    hours: ALWAYS, phones: [{ shown: '800 202 148', tel: '800202148' }], free: true,
    source: 'https://www.cig.gov.pt/area-portal-da-violencia/portal-violencia-domestica/servico-de-informacao-as-vitimas-de-violencia-domestica/', checked: '2026-12-29' },
  { id: 'pt-144', country: 'PT', categories: ['crisis', 'housing'], name: 'Linha Nacional de Emergência Social',
    about: { 'pt-PT': 'Para quem ficou sem casa ou sem meios.', en: 'For people left without a home or means.', es: 'Para quien se queda sin casa o sin medios.' },
    hours: ALWAYS, phones: [{ shown: '144', tel: '144' }], free: true,
    source: 'https://ilga-portugal.pt/epoca-festiva-horarios-e-contactos/', checked: '2026-12-29' },
  { id: 'es-024', country: 'ES', categories: ['crisis', 'wellbeing'], name: 'Línea 024, atención a la conducta suicida',
    about: { 'pt-PT': 'Para quem tem pensamentos de suicídio, e para a família.', en: 'For anyone with suicidal thoughts, and for their family.', es: 'Para personas con pensamientos de suicidio y sus familiares.' },
    hours: ALWAYS, phones: [{ shown: '024', tel: '024' }], free: true,
    source: 'https://www.sanidad.gob.es/linea024/home.htm', checked: '2026-12-29' },
  { id: 'es-028', country: 'ES', categories: ['crisis', 'support', 'legal'], name: '028 Arcoíris',
    about: { 'pt-PT': 'Informação e apoio contra a LGBTIfobia, do Ministério da Igualdade.', en: 'Information and support against LGBTI-phobia, from the Ministry of Equality.', es: 'Información y atención frente a la LGTBIfobia, del Ministerio de Igualdad.' },
    hours: ALWAYS, phones: [{ shown: '028', tel: '028' }], free: true,
    source: 'https://www.igualdad.gob.es/comunicacion/sala-de-prensa/la-ministra-de-igualdad-destaca-los-servicios-que-ofrece-el-028-coincidiendo-con-el-dia-internacional-contra-la-lgtbifobia/', checked: '2026-12-29' },
];

export const inWords = (w: Words, locale: string): string => (locale.startsWith('pt') ? w['pt-PT'] : locale.startsWith('es') ? w.es : w.en);
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The lines for this category and search, the country of the page language first. */
export function helplinesFor(opts: { locale: string; category?: string; q?: string }): Helpline[] {
  const home = opts.locale.startsWith('es') ? 'ES' : 'PT';
  const words = fold(opts.q ?? '').split(/\s+/).filter(Boolean);
  const found = HELPLINES.filter((h) => {
    if (opts.category ? !h.categories.includes(opts.category) : !words.length && !h.categories.includes('crisis')) return false;
    const text = fold([h.name, h.about['pt-PT'], h.about.en, h.about.es, ...h.phones.flatMap((p) => [p.shown, p.shown.replaceAll(' ', '')])].join(' '));
    return words.every((w) => text.includes(w));
  });
  return found.sort((a, b) => Number(b.country === home) - Number(a.country === home));
}

export function holidayNote(h: Helpline, now: Date, locale: string): string | null {
  const today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' });
  return h.note && today <= h.note.until ? inWords(h.note.text, locale) : null;
}
