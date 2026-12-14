import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ExternalLink, LifeBuoy, Phone } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '@openpride/shared';
import { del, put, qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDate, fmtLanguages } from '../lib/format';
import { ContactText } from '../components/ContactText';
import type { Resource } from '../lib/types';
import { Async, DemoBadge, Empty, PageHeader } from '../components/ui';
import { ExploreNav } from '../components/ExploreNav';
import { SuggestCorrection, TrustBadge, resourceProvenance } from '../components/Provenance';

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
      <div className="mt-5">
        <Async q={res}>
          {(d) => d.resources.length ? (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {d.resources.map((r) => (
                <li key={r.id} className="card p-5 flex flex-col gap-2">
                  <div className="flex flex-wrap gap-1.5"><span className={`badge ${r.category === 'crisis' ? 'badge-danger' : 'badge-accent'}`}>{t(`resources.cat.${r.category}`)}</span>
                    <span className="badge">{r.geography === 'global' ? t('resources.global') : r.geography.toUpperCase()}</span><DemoBadge show={r.is_demo} /></div>
                  <h2 className="text-[17px] font-bold">{r.name}</h2>
                  {r.provider && r.provider !== r.name && <p className="text-[14px] text-sub">{r.provider}</p>}
                  <p className="text-[15px]">{r.description}</p>
                  {r.eligibility && <p className="text-[14px] text-sub">{t('resources.eligibility', { text: r.eligibility })}</p>}
                  {r.contact && <p className="text-[14px]">{t('resources.contact', { text: '' }).trim()} <ContactText text={r.contact} /></p>}
                  {r.languages?.length > 0 && <p className="text-[13px] text-sub">{t('event.languages')}: {fmtLanguages(r.languages, locale)}</p>}
                  <span className="flex flex-wrap items-center gap-2"><TrustBadge p={resourceProvenance(r)} /><SuggestCorrection kind="resource" entityId={r.id} title={r.name} className="link text-[13px] min-h-[32px]" /></span>
                  <div className="flex flex-wrap items-center gap-2 mt-auto pt-2">
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">{t('resources.visit')}<ExternalLink size={14} aria-hidden /></a>
                    <SaveResource id={r.id} />
                    <span className="text-[12px] text-sub ml-auto">{r.last_verified_at ? t('common.lastVerified', { date: fmtDate(r.last_verified_at, locale) }) : t('resources.notVerified')}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : <Empty icon={<LifeBuoy size={28} />} title={t('resources.empty')} body={category && !dq ? t('resources.emptyCategory', { cat: t(`resources.cat.${category}`).toLowerCase() }) : t('resources.emptyBody')}
            action={category ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setSp({}, { replace: true })}>{t('common.all')}</button> : undefined} />}
        </Async>
      </div>
      <p className="hint mt-6">{t('resources.disclaimer')}</p>
    </div>
  );
}
