import { useState } from 'react';
import { Link } from 'react-router';
import { Plus, Sparkles, Trash2, UserPlus, X } from 'lucide-react';
import { del, patch, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDate, fmtDateTime } from '../../lib/format';
import type { Plan } from '../../lib/types';
import { Async, Dialog, Empty, Field } from '../../components/ui';

type Draft = { title: string; notes: string; startsOn: string };

export function PlansTab() {
  const { t } = useApp();
  const q = useQuery<{ plans: Plan[] }>('/me/plans');
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sub max-w-xl">{t('me.plans.intro')}</p>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}><Plus size={18} aria-hidden />{t('me.plans.new')}</button>
      </div>
      <Async q={q}>
        {(d) => d.plans.length ? (
          <ul className="flex flex-col gap-3">
            {d.plans.map((p) => <PlanCard key={p.id} plan={p} onEdit={() => setEditing(p)} reload={q.reload} />)}
          </ul>
        ) : <Empty title={t('me.overview.noPlans')} body={t('me.overview.noPlansBody')}
            action={<div className="flex gap-2 flex-wrap justify-center"><button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>{t('me.plans.new')}</button>
              <Link to="/concierge" className="btn btn-outline"><Sparkles size={16} aria-hidden />{t('nav.concierge')}</Link></div>} />}
      </Async>
      {editing && <PlanEditor plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); q.reload(); }} />}
    </div>
  );
}

function PlanEditor({ plan, onClose, onSaved }: { plan: Plan | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useApp();
  const { pending, run } = useAction();
  const [d, setD] = useState<Draft>({ title: plan?.title ?? '', notes: plan?.notes ?? '', startsOn: plan?.starts_on?.slice(0, 10) ?? '' });
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!d.title.trim()) { setErr(t('me.plans.titleRequired')); return; }
    const body: Record<string, unknown> = { title: d.title.trim(), notes: d.notes };
    if (d.startsOn) body.startsOn = d.startsOn;
    else if (!plan) body.startsOn = null;
    const r = await run('save', () => (plan ? patch(`/me/plans/${plan.id}`, body) : post('/me/plans', body)), t('me.plans.saved'));
    if (r) onSaved();
  }
  return (
    <Dialog open onClose={onClose} title={plan ? t('me.plans.edit') : t('me.plans.new')}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" form="plan-form" className="btn btn-primary" disabled={pending === 'save'}>{pending === 'save' ? t('common.saving') : t('common.save')}</button>
      </>}>
      <form id="plan-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('me.plans.titleLabel')} required error={err}>
          {(p) => <input {...p} className="input" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />}
        </Field>
        <Field label={t('me.plans.date')} hint={plan?.starts_on ? t('me.plans.dateHint') : undefined}>
          {(p) => <input {...p} type="date" className="input" value={d.startsOn} onChange={(e) => setD({ ...d, startsOn: e.target.value })} />}
        </Field>
        <Field label={t('me.plans.notes')}>
          {(p) => <textarea {...p} className="input" maxLength={2000} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />}
        </Field>
      </form>
    </Dialog>
  );
}

function PlanCard({ plan, onEdit, reload }: { plan: Plan; onEdit: () => void; reload: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [confirmDel, setConfirmDel] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');

  const removeEvent = async (id: string) => {
    const r = await run(`rm:${id}`, () => patch(`/me/plans/${plan.id}`, { eventIds: plan.event_ids.filter((x) => x !== id) }), t('me.plans.eventRemoved'));
    if (r) reload();
  };
  const remove = async () => {
    const r = await run('del', () => del(`/me/plans/${plan.id}`), t('me.plans.deleted'));
    if (r) { setConfirmDel(false); reload(); }
  };
  const respond = async (status: 'accepted' | 'declined') => {
    const r = await run(status, () => post(`/me/plans/${plan.id}/respond`, { status }), status === 'accepted' ? t('me.plans.acceptedToast') : t('me.plans.declinedToast'));
    if (r) reload();
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run('invite', () => post(`/me/plans/${plan.id}/invite`, { email }), t('me.plans.inviteSent'));
    if (r) { setEmail(''); setInviteOpen(false); reload(); }
  };

  return (
    <li className="card p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5 mb-1">
            {plan.by_assistant && <span className="badge badge-accent"><Sparkles size={12} aria-hidden />{t('me.plans.byAssistant')}</span>}
            {!plan.owner && <span className="badge">{t('me.plans.invitedBadge')}</span>}
          </div>
          <h3 className="text-[18px] font-bold"><Link to={`/me/plans/${plan.id}`} className="hover:underline">{plan.title}</Link></h3>
          <p className="text-sub text-[14px]">{plan.starts_on ? fmtDate(plan.starts_on, locale, 'UTC', { dateStyle: 'full' }) : t('me.plans.noDate')}</p>
        </div>
        {plan.owner ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm btn-outline" onClick={onEdit}>{t('common.edit')}</button>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setInviteOpen(true)}><UserPlus size={16} aria-hidden />{t('common.invite')}</button>
            <button type="button" className="btn btn-sm btn-danger-outline" onClick={() => setConfirmDel(true)}><Trash2 size={16} aria-hidden />{t('common.delete')}</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm btn-primary" disabled={!!pending} onClick={() => respond('accepted')}>{t('common.accept')}</button>
            <button type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={() => respond('declined')}>{t('common.decline')}</button>
          </div>
        )}
      </div>
      {plan.notes && <p className="whitespace-pre-line text-[15px]">{plan.notes}</p>}
      {plan.events.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {plan.events.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 rounded-[14px] bg-bg2 px-4 py-2">
              <div className="min-w-0">
                <Link to={`/events/${e.slug}`} className="font-semibold hover:underline">{e.title}</Link>
                <p className="text-sub text-[13px]">{fmtDateTime(e.starts_at, locale, e.timezone)} · {e.city ?? t('attend.placeOnline')}{e.status === 'cancelled' ? ` · ${t('me.calendar.cancelled')}` : ''}</p>
              </div>
              {plan.owner && (
                <button type="button" className="btn btn-sm btn-ghost btn-icon" aria-label={t('me.plans.removeEvent', { title: e.title })} disabled={pending === `rm:${e.id}`} onClick={() => removeEvent(e.id)}>
                  <X size={16} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="text-sub text-[14px]">{t('me.plans.noEvents')} <Link to="/discover" className="link">{t('me.overview.discover')}</Link></p>}
      {plan.members.length > 0 && (
        <div>
          <p className="label mb-1">{t('me.plans.members')}</p>
          <ul className="flex flex-wrap gap-2">
            {plan.members.map((m, i) => (
              <li key={i} className="badge">{m.display_name} · {t(`me.plans.memberStatus.${m.status}`)}</li>
            ))}
          </ul>
        </div>
      )}
      <Dialog open={confirmDel} onClose={() => setConfirmDel(false)} title={t('me.plans.deleteTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmDel(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-danger" disabled={pending === 'del'} onClick={remove}>{t('common.delete')}</button>
        </>}>
        <p>{t('me.plans.deleteBody', { title: plan.title })}</p>
      </Dialog>
      <Dialog open={inviteOpen} onClose={() => setInviteOpen(false)} title={t('me.plans.inviteTitle')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setInviteOpen(false)}>{t('common.cancel')}</button>
          <button type="submit" form={`invite-${plan.id}`} className="btn btn-primary" disabled={pending === 'invite' || !email}>{t('common.invite')}</button>
        </>}>
        <form id={`invite-${plan.id}`} onSubmit={invite} className="flex flex-col gap-3">
          <p className="text-sub text-[15px]">{t('me.plans.inviteBody')}</p>
          <Field label={t('common.email')} required>
            {(p) => <input {...p} type="email" autoComplete="off" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
        </form>
      </Dialog>
    </li>
  );
}
