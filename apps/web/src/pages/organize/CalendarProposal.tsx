import { useState } from 'react';
import { Link } from 'react-router';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { post } from '../../lib/api';
import { rangeWord } from '../../lib/format';
import { Async, PageHeader } from '../../components/ui';
import { CalendarPreview } from './CalendarPreview';
import { WebsiteProof } from './WebsiteProof';

type Team = { id: string; name: string; role: string; verification: string };
type Calendar = {
  format: 'ics' | 'jsonld';
  inbox: null | { fingerprint: string; decision?: 'approved' | 'held'; drafts: {
    title: string; startsAt: string; endsAt?: string; venue?: string; cancelled: boolean;
    timezone: string; url?: string; action: string; allDay?: boolean; warnings?: string[];
  }[] };
  pending: { create: number; update: number; duplicate: number } | null;
  id: string; name: string; rights_until: string; enabled: boolean; withdrawn_at: string | null };

export function CalendarProposal() {
  const { user, ready, t } = useApp();
  useDocumentTitle(t('proposal.title'));
  const orgs = useQuery<{ orgs: Team[] }>(user ? '/me/orgs' : null);
  const [team, select] = useState('');
  return <div className="container-op max-w-2xl">
    <PageHeader title={t('proposal.title')} />
    <p className="mb-5">{t('proposal.intro')}</p>
    {ready && !user && <Link className="btn btn-primary" to="/signin?next=%2Forganize%3Fcalendar%3D1">{t('proposal.login')}</Link>}
    {user && <Async q={orgs}>{({ orgs }) => {
      const teams = orgs.filter(o => ['admin','owner'].includes(o.role));
      const active = teams.find(o => o.id === team) ?? teams[0];
      if (!active) return <Link className="link" to="/organize">{t('organize.myOrgs')}</Link>;
      return <>
        <label>{t('proposal.team')}<select className="input" value={active.id} onChange={e => select(e.target.value)}>
          {teams.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>
        <Schedule key={active.id} team={active} />
      </>;
    }}</Async>}
  </div>;
}

function Schedule({ team }: { team: Team }) {
  const { t, locale } = useApp();
  const root = '/orgs/' + team.id + '/calendars';
  const list = useQuery<{ calendars: Calendar[] }>(root);
  const cities = useQuery<{ hubs: Hub[] }>('/cities');
  const { run, pending } = useAction();
  const [receipt, setReceipt] = useState('');
  return <>
    <Async q={list}>{({ calendars }) => <ul>{calendars.map(c => {
      const status = c.withdrawn_at ? 'withdrawn' : Date.parse(c.rights_until) <= Date.now() ? 'expired' : c.enabled ? 'enabled' : 'inactive';
      return <li key={c.id} className="card p-3 my-3 flex flex-wrap items-center justify-between gap-2">
        <span className="break-words">{c.name} · {c.format === 'jsonld' ? t('proposal.website') : 'iCalendar'} · {t('proposal.' + status)} · {new Date(c.rights_until).toLocaleDateString(locale)}
          {status === 'enabled' && c.pending && <span className="block text-sm">{t('proposal.waiting', { n: c.pending.create + c.pending.update + c.pending.duplicate })}</span>}
        </span>
        {status === 'enabled' && c.inbox && <details className="w-full min-w-0 break-words" key={c.inbox.fingerprint}>
          <summary className="cursor-pointer">{t('proposal.' + (c.inbox.decision || 'review'))}</summary>
          <ol>{c.inbox.drafts.map((d, index) => {
            const format = (value: string) => new Date(value).toLocaleString(locale,
              { timeZone: d.timezone, dateStyle: 'medium', timeStyle: d.allDay ? undefined : 'short' });
            return <li key={index} className="my-3">
              <strong>{t('proposal.' + d.action)} · {d.title}</strong>
              {['safety', 'age', 'price', 'time'].map(key => d.warnings?.includes('ai_' + key) &&
                <p key={key} className="font-bold">{t('admin.launch.imp.aiReview.' + key)}</p>)}
              {d.warnings?.includes('age_review') && <p>{t('admin.launch.imp.ageReview')}</p>}
              {d.cancelled && <span className="badge badge-danger">{t('proposal.cancelled')}</span>}
              <p>{format(d.startsAt)}{d.endsAt && ' ' + rangeWord(locale) + ' ' + format(d.endsAt)} · {d.timezone}</p>
              {d.venue && <p>{d.venue}</p>}{d.url && <p>{d.url}</p>}
            </li>;
          })}</ol>
          {(['approved','held'] as const).map(decision => <button key={decision} className="btn btn-outline"
            disabled={!!pending || c.inbox?.decision === decision} onClick={async () => {
              setReceipt('');
              if (await run(c.id, () => post(root + '/' + c.id + '/review', { fingerprint: c.inbox?.fingerprint, decision })))
                setReceipt(t('proposal.' + decision));
              list.reload();
            }}>{t(decision === 'approved' ? 'proposal.approve' : 'proposal.hold')}</button>)}
        </details>}
        {!c.withdrawn_at && <button className="btn btn-outline" disabled={!!pending} onClick={async () => {
          if (window.confirm(t('proposal.confirm')) && await run(c.id, () => post(root + '/' + c.id + '/withdraw', {}))) {
            setReceipt(t('proposal.withdrawn')); list.reload();
          }
        }}>{t('proposal.withdraw')}</button>}
      </li>;
    })}</ul>}</Async>
    <p role="status" className="my-3 font-semibold">{receipt}</p>
    {team.verification !== 'verified' ? <div className="grid gap-4"><div className="notice flex flex-col gap-2 items-start"><p>{t('proposal.unverified')}</p><p>{t('proposal.verifyHow')}</p><Link className="btn btn-outline btn-sm" to="/support">{t('proposal.verifyCta')}</Link></div><WebsiteProof orgId={team.id} />
      <Async q={cities}>{({ hubs }) => <form className="card p-5 grid gap-4" onSubmit={e => e.preventDefault()}>
        <h2 className="font-bold text-[18px]">{t('proposal.preview.title')}</h2>
        <CityAndFormat hubs={hubs} />
        <label>{t('proposal.feed')}<input className="input" name="feed" required maxLength={500} type="url" /></label>
        <CalendarPreview root={root} />
      </form>}</Async></div> :
      <Async q={cities}>{({ hubs }) => <form className="card p-5 grid gap-4" onSubmit={async e => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        setReceipt('');
        const result = await run('send', () => post<{ id: string }>(root, {
          ...data, until: data.until + 'T23:59:59Z', publicSchedule: true,
        }));
        if (result) { setReceipt(t('proposal.sent') + ' ' + result.id); form.reset(); list.reload(); }
      }}>
        <CityAndFormat hubs={hubs} />
        {['name','feed','license','evidence','attribution','until','withdrawal'].map(key =>
          <label key={key}>{t('proposal.' + key)}<input className="input" name={key} required
            maxLength={key === 'name' ? 120 : key === 'attribution' ? 240 : 500}
            type={key === 'until' ? 'date' : ['feed','evidence','withdrawal'].includes(key) ? 'url' : 'text'} /></label>)}
        <CalendarPreview root={root} />
        <label className="check"><input type="checkbox" required />{t('proposal.permission')}</label>
        <button type="submit" className="btn btn-primary" disabled={!!pending}>{t('proposal.title')}</button>
      </form>}</Async>}
  </>;
}

type Hub = { slug: string; name: string; country: string; is_demo: boolean };
function CityAndFormat({ hubs }: { hubs: Hub[] }) {
  const { t } = useApp();
  return <>
    <label>{t('proposal.city')}<select className="input" required name="citySlug" defaultValue="">
      <option value="" disabled>…</option>
      {hubs.filter(c => !c.is_demo).map(c => <option key={c.slug} value={c.slug}>{c.name}, {c.country}</option>)}
    </select></label>
    <label>{t('proposal.format')}<select className="input" name="format">
      <option value="ics">iCalendar (.ics)</option>
      <option value="jsonld">{t('proposal.website')}</option>
    </select></label>
  </>;
}
