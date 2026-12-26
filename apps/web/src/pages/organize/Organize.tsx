import { useState } from 'react';
import { CalendarProposal } from './CalendarProposal';
import { Link, useSearchParams } from 'react-router';
import { Building2, CalendarPlus, MailOpen, Plus } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { post } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';
import { Async, Empty, PageHeader, RequireAuth, Tabs } from '../../components/ui';
import { StatusBadge } from './shared';

type OrgEvent = { id: string; slug: string; title: string; status: string; visibility: string; starts_at: string; timezone: string; city: string | null; country: string | null; capacity: number | null; org_id: string | null; org_name: string | null; going: number; waitlist: number; saves: number };
type MyOrg = { id: string; slug: string; name: string; kind: string; verification: string; role: string };

type OrgInvite = { id: string; role: string; org_name: string; org_slug: string; invited_by: string | null; expires_at: string };
/** Team invitations waiting for this member (§2.4): nobody joins a team without accepting. */
function TeamInvites({ onJoined }: { onJoined: () => void }) {
  const { t } = useApp();
  const q = useQuery<{ invites: OrgInvite[] }>('/me/org-invites');
  const { pending, run } = useAction();
  if (!q.data?.invites.length) return null;
  const act = async (i: OrgInvite, action: 'accept' | 'decline') => {
    if (await run(i.id + action, () => post(`/me/org-invites/${i.id}`, { action }), t(action === 'accept' ? 'organize.invites.joined' : 'organize.invites.declined'))) { q.reload(); if (action === 'accept') onJoined(); }
  };
  return (
    <section aria-labelledby="inv-h" className="card p-4 mb-5 border-accent-line bg-accent-soft">
      <h2 id="inv-h" className="font-bold text-[17px] flex items-center gap-2"><MailOpen size={18} className="text-accent" aria-hidden />{t('organize.invites.title')}</h2>
      <ul className="mt-2 grid gap-2" role="list">
        {q.data.invites.map((i) => (
          <li key={i.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
            <p className="flex-1 min-w-0 break-words">{t('organize.invites.line', { org: i.org_name, role: t(`organize.roles.${i.role}`), from: i.invited_by ?? '…' })}</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-sm btn-primary" disabled={!!pending} onClick={() => act(i, 'accept')}>{t('organize.invites.accept')}</button>
              <button type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={() => act(i, 'decline')}>{t('organize.invites.decline')}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
      <Link to="/organize?calendar=1" className="link inline-block mb-4">{t('proposal.title')}</Link>
      <TeamInvites onJoined={() => { setTab('orgs'); orgs.reload(); }} />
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
                      <p className="text-sub text-[14px]">{fmtDateTime(e.starts_at, locale, e.timezone)} · {e.city ? [e.city, e.country].filter(Boolean).join(', ') : t('attend.placeOnline')}{e.org_name ? ` · ${e.org_name}` : ''}</p>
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
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" role="list">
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
  const [params] = useSearchParams();
  if (params.get('calendar') === '1') return <CalendarProposal />;
  return <RequireAuth><OrganizeHome /></RequireAuth>;
}
