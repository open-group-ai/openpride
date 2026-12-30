import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowUpRight, Languages, LifeBuoy, Phone } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '@openpride/shared';
import { del, put, qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDate, fmtLanguages } from '../lib/format';
import { helplinesFor, holidayNote, inWords, type Helpline } from '../lib/helplines';
import { resourceText } from '../lib/resourceText';
import { ContactText } from '../components/ContactText';
import type { Resource } from '../lib/types';
import { Async, DemoBadge, Empty, PageHeader } from '../components/ui';
import { ExploreNav } from '../components/ExploreNav';
import { regionLabel, sortNearest } from '../components/ResourceTile';
import { SuggestCorrection } from '../components/Provenance';
import { OrgLogo } from '../components/OrgLogo';

export function CrisisBanner() {
  const { t } = useApp();
  const message = t('resources.crisisBody');
  const emergency = /\b112\b/.exec(message);
  return (
    <div className="notice notice-danger flex gap-3 items-start" role="note">
      <Phone size={20} className="text-danger shrink-0 mt-0.5" aria-hidden />
      <div>
        <p className="font-bold">{t('resources.crisisTitle')}</p>
        <p className="mt-1">
          {emergency ? <>
            {message.slice(0, emergency.index)}
            <a href="tel:112" className="link underline" aria-label={t('common.callNumber', { n: '112' })}>112</a>
            {message.slice(emergency.index + emergency[0].length)}
          </> : message}
        </p>
      </div>
    </div>
  );
}

function HelplineCard({ h }: { h: Helpline }) {
  const { t, locale } = useApp();
  // Not in the first drawing: that one is made when the app is built (home/build.mjs), and the note depends on the day.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const note = now && holidayNote(h, now, locale);
  return (
    <li className="card p-5 flex flex-col gap-2">
      <div>
        <h2 className="text-[17px] font-bold leading-snug break-words" lang={h.country === 'ES' ? 'es' : 'pt-PT'}>{h.name}</h2>
        <p className="text-[13px] text-sub">{regionLabel(h.country, locale, t)}</p>
      </div>
      <p className="text-[15px]"><strong>{inWords(h.hours, locale)}</strong>{h.free && <> · {t('resources.freeCall')}</>}</p>
      <div className="flex flex-wrap gap-2">
        {h.phones.map((p) => (
          <span key={p.tel} className="contents">
            <a href={`tel:${p.tel}`} className="btn btn-primary min-h-[44px]" aria-label={t('common.callNumber', { n: p.shown })}><Phone size={16} aria-hidden /> {p.shown}</a>
            {p.whatsapp && <a href={`https://wa.me/${p.tel.replace('+', '')}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-h-[44px]">WhatsApp</a>}
          </span>
        ))}
      </div>
      <p className="text-[15px] leading-snug">{inWords(h.about, locale)}</p>
      {note && <p className="text-[15px] font-semibold">{note}</p>}
      {h.other && <p className="text-[14px]"><ContactText text={h.other} /></p>}
      <p className="mt-auto text-[13px] text-sub">
        <a href={h.source} target="_blank" rel="noopener noreferrer" className="link">{t('practical.byOn', { source: new URL(h.source).hostname.replace(/^www\./, ''), date: fmtDate(h.checked, locale, 'UTC') })}</a>
      </p>
    </li>
  );
}

function SaveResource({ id }: { id: string }) {
  const { t, user } = useApp();
  const { run, pending } = useAction();
  const [saved, setSaved] = useState(false);
  if (!user) return null;
  return (
    <button type="button" className="btn btn-sm btn-ghost" aria-pressed={saved} disabled={!!pending}
      onClick={async () => { const r = await run('s', () => (saved ? del(`/me/saved/resource/${id}`) : put(`/me/saved/resource/${id}`))); if (r) setSaved(!saved); }}>
      {saved ? t('event.saved') : t('event.save')}
    </button>
  );
}

export default function Resources() {
  const { t, locale } = useApp();
  useDocumentTitle(t('resources.title'));
  const [sp, setSp] = useSearchParams();
  const category = sp.get('category') ?? '';
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const lines = helplinesFor({ locale, category, q: dq });
  const res = useQuery<{ resources: Resource[] }>(`/resources${qs({ category, q: dq })}`);
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('resources.title')} subtitle={t('resources.subtitle')} />
      <CrisisBanner />
      <div className="flex flex-col gap-3 mt-6">
        <label className="sr-only" htmlFor="res-q">{t('common.search')}</label>
        <input id="res-q" type="search" className="input sm:max-w-md" placeholder={t('resources.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tabbar" role="group" aria-label={t('resources.category')}>
          <button type="button" className="chip" aria-pressed={!category} onClick={() => setSp({}, { replace: true })}>{t('common.all')}</button>
          {RESOURCE_CATEGORIES.map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setSp({ category: c }, { replace: true })}>{t(`resources.cat.${c}`)}</button>
          ))}
        </div>
      </div>
      {lines.length > 0 && (
        <section className="mt-5" aria-label={t('resources.helplines')}>
          <ul className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3">{lines.map((h) => <HelplineCard key={h.id} h={h} />)}</ul>
        </section>
      )}
      <div className="mt-5">
        <Async q={res}>
          {(d) => d.resources.length ? (
            <ul className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3">
              {sortNearest(d.resources, locale).map((r) => (
                <li key={r.id} className="card group relative p-5 flex flex-col gap-3 transition-[border-color,box-shadow] hover:border-accent-line hover:shadow-card">
                  <div className="flex items-center gap-3">
                    <OrgLogo url={r.url} name={r.name} size={56} />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[17px] font-bold leading-snug break-words">
                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="after:absolute after:inset-0 group-hover:text-accent transition-colors">{r.name}</a>
                      </h2>
                      <p className="text-[13px] text-sub">{t(`resources.cat.${r.category}`)} · {regionLabel(r.geography, locale, t)}</p>
                    </div>
                    <DemoBadge show={r.is_demo} />
                    <ArrowUpRight size={18} aria-hidden className="shrink-0 self-start mt-1 text-sub transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                  <p className="text-[15px] leading-snug">{resourceText(r, locale)}</p>
                  {r.eligibility && <p className="text-[14px] text-sub">{t('resources.eligibility', { text: r.eligibility })}</p>}
                  {r.contact && <p className="relative z-10 text-[14px]">{t('resources.contact', { text: '' }).trim()} <ContactText text={r.contact} /></p>}
                  <div className="flex items-center gap-1 mt-auto text-[13px] text-sub">
                    {r.languages?.length > 0 && <span className="inline-flex min-w-0 items-center gap-1.5"><Languages size={15} aria-hidden className="shrink-0" /><span className="sr-only">{t('event.languages')}: </span><span className="truncate">{fmtLanguages(r.languages, locale)}</span></span>}
                    <span className="relative z-10 ml-auto flex items-center -mr-2 -mb-2">
                      <SaveResource id={r.id} />
                      <SuggestCorrection kind="resource" entityId={r.id} title={r.name} iconOnly className="btn btn-sm btn-ghost btn-icon shrink-0" />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : lines.length ? null : <Empty icon={<LifeBuoy size={28} />} title={t('resources.empty')} body={category && !dq ? t('resources.emptyCategory', { cat: t(`resources.cat.${category}`).toLowerCase() }) : t('resources.emptyBody')}
            action={category ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setSp({}, { replace: true })}>{t('common.all')}</button> : undefined} />}
        </Async>
      </div>
      <p className="hint mt-6">{t('resources.disclaimer')}</p>
    </div>
  );
}
