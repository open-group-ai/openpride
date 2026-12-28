import { Link, useParams } from 'react-router';
import { AlertTriangle, CalendarPlus, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { Async, PageHeader, RequireAuth, Section } from '../../components/ui';
import { StatusBadge } from './shared';
import { WebsiteProof } from './WebsiteProof';

type Overview = {
  org: { id: string; slug: string; name: string; verification: string };
  role: string; canSeeAudit: boolean; staleDays: number;
  totals: { upcoming: number; drafts: number; going: number; saves: number; views30: number; viewsPrev30: number; openCorrections: number; staleListings: number };
  events: { id: string; slug: string; title: string; status: string; starts_at: string; timezone: string; going: number; waitlist: number; saves: number; views30: number; open_corrections: number; stale: boolean }[];
  corrections: { id: string; entity_kind: string; kind: string; body: string; created_at: string; event_title: string | null; event_slug: string | null }[];
  social: { id: string; platform: string; status: string; planned_for: string | null; excerpt: string; event_title: string | null; event_id: string | null }[];
  next: { key: string; n?: number }[];
};
type Audit = { entries: { id: number; action: string; actor: string | null; actor_kind: string; target_kind: string; created_at: string; event_title: string | null }[] };

const canReview = (o: Overview) => ['owner', 'admin', 'editor'].includes(o.role);

const ACTION_LINK: Record<string, (o: Overview) => string> = {
  review_corrections: (o) => canReview(o) ? `/organize/orgs/${o.org.id}/review#corrections` : '#corrections',
  refresh_listings: (o) => canReview(o) ? `/organize/orgs/${o.org.id}/review#confirm` : '#listings', publish_drafts: () => '#listings',
  approve_social: () => '#calendar', add_event: () => '/organize/events/new', request_verification: (o) => `/organizations/${o.org.slug}`, add_volunteer_roles: () => '#listings',
};

/** Partner view (§2.4): what needs attention now, measured outcomes and the team's history. No estimated numbers. */
function Inner() {
  const { id } = useParams();
  const { t, locale } = useApp();
  const q = useQuery<Overview>(`/orgs/${id}/overview`);
  const audit = useQuery<Audit>(q.data?.canSeeAudit ? `/orgs/${id}/audit` : null);
  useDocumentTitle(q.data?.org.name ?? t('partner.title'));
  return (
    <div className="container-op max-w-5xl">
      <Async q={q}>
        {(o) => {
          const tiles: [string, number | string][] = [
            [t('partner.tiles.upcoming'), o.totals.upcoming], [t('partner.tiles.going'), o.totals.going], [t('partner.tiles.saves'), o.totals.saves],
            [t('partner.tiles.views30'), o.totals.views30], [t('partner.tiles.corrections'), o.totals.openCorrections],
          ];
          return (
            <>
              <PageHeader eyebrow={<Link to="/organize" className="hover:underline">← {t('organize.title')}</Link>} title={o.org.name}
                subtitle={<span>{t('partner.title')} · {t(`organize.roles.${o.role}`)} · {t(`organize.verification.${o.org.verification}`)}</span>}
                actions={<>
                  {canReview(o) && <Link to={`/organize/orgs/${o.org.id}/review`} className="btn btn-outline"><ShieldCheck size={18} aria-hidden />{t('partner.review.open')}{o.totals.openCorrections + o.totals.staleListings > 0 ? ` (${o.totals.openCorrections + o.totals.staleListings})` : ''}</Link>}
                  <Link to="/organize/events/new" className="btn btn-primary"><CalendarPlus size={18} aria-hidden />{t('organize.newEvent')}</Link>
                </>} />
              <section aria-labelledby="next-h" className="card p-5 mb-6">
                <h2 id="next-h" className="font-bold text-[18px] mb-3">{t('partner.next')}</h2>
                {o.next.length === 0 ? <p className="flex items-center gap-2"><CheckCircle2 size={18} aria-hidden className="text-ok" />{t('partner.allGood')}</p> : (
                  <ol className="grid gap-2" role="list">
                    {o.next.map((n, i) => {
                      const href = ACTION_LINK[n.key]?.(o) ?? '#';
                      const label = t(`partner.actions.${n.key}`, { n: n.n ?? 0, days: o.staleDays });
                      return (
                        <li key={n.key} className="flex items-start gap-3">
                          <span className="badge shrink-0" aria-hidden>{i + 1}</span>
                          {href.startsWith('#') ? <a href={href} className="link">{label}</a> : <Link to={href} className="link">{label}</Link>}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
              {['owner', 'admin'].includes(o.role) && o.org.verification !== 'verified' && <div className="mb-6"><WebsiteProof orgId={o.org.id} /></div>}
              <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-2">
                {tiles.map(([k, v]) => <div key={k} className="card p-4"><dt className="text-sub text-[13px]">{k}</dt><dd className="text-[24px] font-extrabold">{v}</dd></div>)}
              </dl>
              <p className="hint mb-8">{t('partner.measured', { prev: o.totals.viewsPrev30 })}</p>

              <Section id="corrections" title={t('partner.corrections')}>
                {o.corrections.length === 0 ? <p className="text-sub">{t('partner.noCorrections')}</p> : (
                  <ul className="grid gap-2" role="list">
                    {o.corrections.map((c) => (
                      <li key={c.id} className="card p-4">
                        <p className="text-[13px] text-sub">{t(`partner.correctionKind.${c.kind}`)} · {fmtDateTime(c.created_at, locale)}{c.event_title ? ` · ${c.event_title}` : ''}</p>
                        <p className="mt-1 break-words">{c.body}</p>
                        {c.event_slug && <p className="mt-2 text-[14px]"><Link to={`/events/${c.event_slug}`} className="link">{t('partner.viewListing')}</Link></p>}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="hint mt-2">{t('partner.correctionsHint')}</p>
              </Section>

              <Section id="listings" title={t('partner.listings')}>
                {o.events.length === 0 ? <p className="text-sub">{t('partner.noEvents')}</p> : (
                  <ul className="grid gap-2" role="list">
                    {o.events.map((e) => (
                      <li key={e.id} className="card p-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                        <div className="flex-1 min-w-[200px]">
                          <p className="font-semibold"><Link to={`/organize/events/${e.id}`} className="hover:underline">{e.title}</Link></p>
                          <p className="text-sub text-[13px]">{fmtDateTime(e.starts_at, locale, e.timezone)}</p>
                        </div>
                        <StatusBadge status={e.status} />
                        {e.stale && e.status === 'published' && <span className="badge badge-warn"><AlertTriangle size={14} aria-hidden />{t('partner.stale', { days: o.staleDays })}</span>}
                        {e.open_corrections > 0 && <span className="badge badge-danger">{t('partner.openCorrections', { n: e.open_corrections })}</span>}
                        <span className="text-[13px] text-sub">{t('partner.eventStats', { going: e.going, saves: e.saves, views: e.views30 })}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section id="calendar" title={t('partner.calendar')}>
                {o.social.length === 0 ? <p className="text-sub">{t('partner.noSocial')}</p> : (
                  <ul className="grid gap-2" role="list">
                    {o.social.map((d) => (
                      <li key={d.id} className="card p-4">
                        <p className="text-[13px] text-sub">{d.planned_for ? fmtDateTime(d.planned_for, locale) : t('partner.unscheduled')} · {d.platform} · {t(`organize.social.status.${d.status}`)}{d.event_title ? ` · ${d.event_title}` : ''}</p>
                        <p className="mt-1 break-words">{d.excerpt}</p>
                        {d.event_id && <p className="mt-2 text-[14px]"><Link to={`/organize/events/${d.event_id}`} className="link">{t('organize.manage')}</Link></p>}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="hint mt-2">{t('partner.calendarHint')}</p>
              </Section>

              {o.canSeeAudit && (
                <Section title={t('partner.history')}>
                  <Async q={audit}>
                    {(a) => a.entries.length === 0 ? <p className="text-sub">{t('partner.noHistory')}</p> : (
                      <ul className="grid gap-1 text-[14px]" role="list">
                        {a.entries.map((x) => (
                          <li key={x.id} className="flex flex-wrap gap-x-2 border-b border-line py-2">
                            <span className="text-sub">{fmtDateTime(x.created_at, locale)}</span>
                            <span className="font-semibold">{x.actor ?? t(`partner.actorKind.${x.actor_kind}`)}</span>
                            <span>{(() => { const k = `partner.audit.${x.action.replace(/\./g, '_')}`; const v = t(k); return v === k ? x.action : v; })()}</span>
                            {x.event_title && <span className="text-sub">· {x.event_title}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Async>
                </Section>
              )}
            </>
          );
        }}
      </Async>
    </div>
  );
}

export default function OrgOverview() {
  return <RequireAuth><Inner /></RequireAuth>;
}
