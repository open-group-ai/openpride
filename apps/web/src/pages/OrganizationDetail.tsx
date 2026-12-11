import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Building2, ExternalLink, Globe, Mail } from 'lucide-react';
import { del, post, put } from '../lib/api';
import { ContactText } from '../components/ContactText';
import { useApp } from '../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../lib/hooks';
import type { EventItem, Group, Org } from '../lib/types';
import { EventGrid } from '../components/EventCard';
import { ReportButton } from '../components/ReportDialog';
import { ProvenancePanel, orgProvenance } from '../components/Provenance';
import { Async, DemoBadge, Dialog, Empty, Field, Section } from '../components/ui';
import { VerificationBadge } from './Organizations';

type Detail = { organization: Org; events: EventItem[]; groups: Group[]; viewer: { role: string | null; following: boolean } };

function ClaimButton({ orgId }: { orgId: string }) {
  const { t, user, errorText, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [evidence, setEvidence] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return <Link to="/signin" className="btn btn-sm btn-ghost">{t('orgs.claim')}</Link>;
  return (
    <>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(true)}>{t('orgs.claim')}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('orgs.claimTitle')}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          <button type="submit" form="claim-form" className="btn btn-primary" disabled={busy}>{busy ? t('common.sending') : t('orgs.claimSubmit')}</button></>}>
        <form id="claim-form" className="flex flex-col gap-3" onSubmit={async (e) => {
          e.preventDefault();
          if (evidence.trim().length < 20) { setErr(t('orgs.claimTooShort')); return; }
          setBusy(true); setErr(null);
          try { await post(`/orgs/${orgId}/claim`, { evidence: evidence.trim() }); setOpen(false); toast(t('orgs.claimSent')); }
          catch (ex) { setErr(errorText(ex)); } finally { setBusy(false); }
        }}>
          <p className="text-[15px] text-sub">{t('orgs.claimIntro')}</p>
          <Field label={t('orgs.claimEvidence')} hint={t('orgs.claimHint')} error={err}>
            {(p) => <textarea {...p} className="input" minLength={20} maxLength={2000} value={evidence} onChange={(e) => setEvidence(e.target.value)} />}
          </Field>
        </form>
      </Dialog>
    </>
  );
}

export default function OrganizationDetail() {
  const { slug } = useParams();
  const { t, user } = useApp();
  const q = useQuery<Detail>(`/organizations/${encodeURIComponent(slug ?? '')}`);
  const { run, pending } = useAction();
  useDocumentTitle(q.data?.organization.name);
  return (
    <div className="container-op">
      <Link to="/organizations" className="inline-flex items-center gap-1 text-sub hover:text-ink mt-5 min-h-[44px] text-[15px]"><ArrowLeft size={16} aria-hidden />{t('orgs.title')}</Link>
      <Async q={q}>
        {(d) => {
          const o = d.organization;
          const following = d.viewer.following;
          return (
            <>
              <header className="card p-6 sm:p-8 mt-2 flex flex-col sm:flex-row gap-5">
                <span className="w-20 h-20 rounded-[18px] bg-bg2 flex items-center justify-center shrink-0" aria-hidden>
                  {o.logo_url ? <img src={o.logo_url} alt="" className="w-full h-full rounded-[18px] object-cover" /> : <Building2 size={32} className="text-sub" />}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap gap-1.5 mb-2"><VerificationBadge v={o.verification} />{o.queer_owned && <span className="badge badge-accent">{t('orgs.queerOwned')}</span>}<DemoBadge show={o.is_demo} /></div>
                  <h1 className="text-[28px] sm:text-[34px] font-extrabold">{o.name}</h1>
                  <p className="text-sub">{t(`organize.kinds.${o.kind}`)}{o.city ? ` · ${o.city}` : ''}{o.country ? `, ${o.country}` : ''}</p>
                  {o.description && <p className="mt-3 whitespace-pre-line">{o.description}</p>}
                  <div className="flex flex-wrap gap-3 mt-3 text-[15px]">
                    {o.website && <a href={o.website} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1"><Globe size={16} aria-hidden />{t('orgs.website')}<ExternalLink size={14} aria-hidden /></a>}
                    {o.contact_public && <span className="inline-flex items-center gap-1 text-sub"><Mail size={16} aria-hidden /><ContactText text={o.contact_public} /></span>}
                  </div>
                </div>
                <div className="flex sm:flex-col gap-2 flex-wrap sm:items-end">
                  {user ? (
                    <button type="button" className={`btn ${following ? 'btn-outline' : 'btn-primary'}`} aria-pressed={following} disabled={!!pending}
                      onClick={async () => {
                        q.setData((x) => x && { ...x, viewer: { ...x.viewer, following: !following } });
                        const r = await run('f', () => (following ? del(`/me/follows/organization/${o.id}`) : put(`/me/follows/organization/${o.id}`)));
                        if (!r) q.setData((x) => x && { ...x, viewer: { ...x.viewer, following } });
                      }}>{following ? t('orgs.following') : t('orgs.follow')}</button>
                  ) : <Link to={`/signin?next=/organizations/${o.slug}`} className="btn btn-primary">{t('orgs.follow')}</Link>}
                  {d.viewer.role ? <Link to={`/organize/orgs/${o.id}`} className="btn btn-sm btn-outline">{t('orgs.manage')}</Link> : <ClaimButton orgId={o.id} />}
                  <ReportButton kind="organization" id={o.id} />
                </div>
              </header>
              <ProvenancePanel p={orgProvenance(o)} kind="organization" entityId={o.id} title={o.name} className="mt-4" />
              <Section title={t('orgs.events')}>
                {d.events.length ? <EventGrid events={d.events} /> : <Empty title={t('orgs.noEvents')} />}
              </Section>
              {d.groups.length > 0 && (
                <Section title={t('orgs.groups')}>
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {d.groups.map((g) => <li key={g.id}><Link to={`/groups/${g.slug}`} className="card p-4 block hover:border-sub/40"><p className="font-bold">{g.name}</p><p className="text-sub text-[14px] line-clamp-2">{g.description}</p></Link></li>)}
                  </ul>
                </Section>
              )}
            </>
          );
        }}
      </Async>
    </div>
  );
}
