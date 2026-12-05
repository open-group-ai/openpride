import { useState } from 'react';
import { Link } from 'react-router';
import { Building2, CalendarPlus, Plus } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { Async, Empty, PageHeader, RequireAuth, Tabs } from '../../components/ui';
import { StatusBadge } from './shared';

type OrgEvent = { id: string; slug: string; title: string; status: string; visibility: string; starts_at: string; city: string; capacity: number | null; org_id: string | null; org_name: string | null; going: number; waitlist: number; saves: number };
type MyOrg = { id: string; slug: string; name: string; kind: string; verification: string; role: string };

function OrganizeHome() {
  const { t, locale } = useApp();
  useDocumentTitle(t('organize.title'));
  const [tab, setTab] = useState<'events' | 'orgs'>('events');
  const events = useQuery<{ events: OrgEvent[] }>(tab === 'events' ? '/organize/events' : null);
  const orgs = useQuery<{ orgs: MyOrg[] }>(tab === 'orgs' ? '/me/orgs' : null);

  return (
    <div className="container-op">
      <PageHeader title={t('organize.title')} subtitle={t('organize.subtitle')}
        actions={<>
          <Link to="/organize/events/new" className="btn btn-primary"><CalendarPlus size={18} aria-hidden />{t('organize.newEvent')}</Link>
          <Link to="/organize/orgs/new" className="btn btn-outline"><Plus size={18} aria-hidden />{t('organize.newOrg')}</Link>
        </>} />
      <Tabs label={t('organize.title')} value={tab} onChange={setTab} items={[{ id: 'events', label: t('organize.myEvents') }, { id: 'orgs', label: t('organize.myOrgs') }]} />
      <div className="mt-5">
        {tab === 'events' && (
          <Async q={events}>
            {(d) => d.events.length === 0 ? (
              <Empty icon={<CalendarPlus size={32} />} title={t('organize.noEvents')} body={t('organize.noEventsBody')}
                action={<Link to="/organize/events/new" className="btn btn-primary">{t('organize.newEvent')}</Link>} />
            ) : (
              <ul className="grid gap-3" role="list">
                {d.events.map((e) => (
                  <li key={e.id} className="card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap gap-1.5 mb-1"><StatusBadge status={e.status} />{e.visibility !== 'public' && <span className="badge">{t(`visibility.${e.visibility}`)}</span>}</div>
                      <h2 className="font-bold text-[17px]"><Link to={`/organize/events/${e.id}`} className="hover:underline">{e.title}</Link></h2>
                      <p className="text-sub text-[14px]">{fmtDateTime(e.starts_at, locale)} · {e.city}{e.org_name ? ` · ${e.org_name}` : ''}</p>
                    </div>
                    <dl className="flex gap-5 text-center text-[13px]">
                      <div><dt className="text-sub">{t('organize.stats.going')}</dt><dd className="font-bold text-[18px]">{e.going}{e.capacity ? <span className="text-sub text-[13px] font-medium">/{e.capacity}</span> : null}</dd></div>
                      <div><dt className="text-sub">{t('organize.stats.waitlist')}</dt><dd className="font-bold text-[18px]">{e.waitlist}</dd></div>
                      <div><dt className="text-sub">{t('organize.stats.saves')}</dt><dd className="font-bold text-[18px]">{e.saves}</dd></div>
                    </dl>
                    <Link to={`/organize/events/${e.id}`} className="btn btn-sm btn-outline">{t('organize.manage')}</Link>
                  </li>
                ))}
              </ul>
            )}
          </Async>
        )}
        {tab === 'orgs' && (
          <Async q={orgs}>
            {(d) => d.orgs.length === 0 ? (
              <Empty icon={<Building2 size={32} />} title={t('organize.noOrgs')} body={t('organize.noOrgsBody')}
                action={<Link to="/organize/orgs/new" className="btn btn-primary">{t('organize.newOrg')}</Link>} />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2" role="list">
                {d.orgs.map((o) => (
                  <li key={o.id} className="card p-4 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <h2 className="font-bold text-[17px] truncate">{o.name}</h2>
                      <p className="text-sub text-[14px]">{t(`organize.kinds.${o.kind}`)} · {t(`organize.roles.${o.role}`)} · {t(`organize.verification.${o.verification}`)}</p>
                    </div>
                    <Link to={`/organize/orgs/${o.id}/overview`} className="btn btn-sm btn-primary">{t('partner.open')}</Link>
                    <Link to={`/organizations/${o.slug}`} className="btn btn-sm btn-ghost">{t('organize.publicPage')}</Link>
                    {['owner', 'admin'].includes(o.role) && <Link to={`/organize/orgs/${o.id}`} className="btn btn-sm btn-outline">{t('common.edit')}</Link>}
                  </li>
                ))}
              </ul>
            )}
          </Async>
        )}
      </div>
    </div>
  );
}

export default function Organize() {
  return <RequireAuth><OrganizeHome /></RequireAuth>;
}
