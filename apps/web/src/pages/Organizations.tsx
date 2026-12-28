import { useState } from 'react';
import { Link } from 'react-router';
import { Building2, ShieldCheck } from 'lucide-react';
import { ORG_KINDS } from '@openpride/shared';
import { qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import type { Org } from '../lib/types';
import { Async, DemoBadge, Empty, PageHeader } from '../components/ui';
import { ExploreNav } from '../components/ExploreNav';
import { SupportNearby } from '../components/SupportNearby';

export function VerificationBadge({ v }: { v: string | null | undefined }) {
  const { t } = useApp();
  if (!v) return null;
  return <span className={`badge ${v === 'verified' ? 'badge-ok' : ''}`}>{v === 'verified' && <ShieldCheck size={12} aria-hidden />}{t(`organize.verification.${v}`)}</span>;
}

export default function Organizations() {
  const { t } = useApp();
  useDocumentTitle(t('orgs.title'));
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [queerOwned, setQueerOwned] = useState(false);
  const dq = useDebounced(q);
  const res = useQuery<{ organizations: Org[] }>(`/organizations${qs({ q: dq, kind, queerOwned })}`);
  const unlisted = !!res.data && !res.data.organizations.length && !q && !kind && !queerOwned;
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('orgs.title')} subtitle={t('orgs.subtitle')} actions={res.data?.organizations.length ? <Link to="/organize/orgs/new" className="btn btn-outline btn-sm">{t('orgs.add')}</Link> : undefined} />
      {!unlisted && <div className="flex flex-col sm:flex-row gap-3 sm:items-center mb-5">
        <label className="sr-only" htmlFor="org-q">{t('common.search')}</label>
        <input id="org-q" type="search" className="input sm:max-w-xs" placeholder={t('orgs.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="sr-only" htmlFor="org-kind">{t('orgs.kind')}</label>
        <select id="org-kind" className="input sm:max-w-[220px]" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{t('orgs.allKinds')}</option>
          {ORG_KINDS.map((k) => <option key={k} value={k}>{t(`organize.kinds.${k}`)}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={queerOwned} onChange={(e) => setQueerOwned(e.target.checked)} />{t('orgs.queerOwned')}</label>
      </div>}
      <Async q={res}>
        {(d) => d.organizations.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.organizations.map((o) => (
              <li key={o.id}>
                <Link to={`/organizations/${o.slug}`} className="card p-5 flex flex-col gap-2 h-full hover:border-sub/40">
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-[14px] bg-bg2 flex items-center justify-center shrink-0" aria-hidden>
                      {o.logo_url ? <img src={o.logo_url} alt="" className="w-full h-full object-cover rounded-[14px]" /> : <Building2 size={20} className="text-sub" />}
                    </span>
                    <div className="min-w-0"><p className="font-bold truncate">{o.name}</p><p className="text-[13px] text-sub">{t(`organize.kinds.${o.kind}`)}{o.city ? ` · ${o.city}` : ''}</p></div>
                  </div>
                  <p className="text-[14px] text-sub line-clamp-3">{o.description}</p>
                  <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
                    <VerificationBadge v={o.verification} />
                    {o.queer_owned && <span className="badge badge-accent">{t('orgs.queerOwned')}</span>}
                    <DemoBadge show={o.is_demo} />
                    {typeof o.followers === 'number' && <span className="badge">{t('orgs.followers', { n: o.followers })}</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : unlisted ? <NothingListed /> : <Empty icon={<Building2 size={28} />} title={t('orgs.empty')} body={t('orgs.emptyBody')} action={<Link to="/organize/orgs/new" className="btn btn-primary">{t('orgs.add')}</Link>} />}
      </Async>
    </div>
  );
}

/** Nobody has registered yet: show real support organisations and invite the first ones in. */
function NothingListed() {
  const { t } = useApp();
  return (
    <div className="flex flex-col gap-8">
      <SupportNearby title={t('orgs.support')} count={6} />
      <section className="card bg-accent-soft border-accent-line p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="w-14 h-14 shrink-0 rounded-[18px] bg-accent text-accent-ink flex items-center justify-center" aria-hidden><Building2 size={26} /></span>
        <div className="min-w-0 flex-1"><h2 className="text-[20px] font-extrabold">{t('orgs.invite')}</h2><p className="text-sub mt-0.5">{t('orgs.inviteBody')}</p></div>
        <Link to="/organize/orgs/new" className="btn btn-primary shrink-0 max-sm:self-start">{t('orgs.add')}</Link>
      </section>
    </div>
  );
}
