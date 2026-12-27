import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { CalendarPlus, Check } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { fmtDate } from '../lib/format';
import { useAction, useQuery } from '../lib/hooks';
import { authHref } from '../lib/navigation';
import type { Plan } from '../lib/types';
import { Async, Dialog, Field } from './ui';

const NEW = 'new';

/** Adds a place to one of the visitor's own plans, or starts a private plan with it. */
export function AddPlaceToPlan({ placeId, name }: { placeId: string; name: string }) {
  const { t, user, ready } = useApp();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const label = <><CalendarPlus size={16} aria-hidden />{t('places.addToPlan')}</>;
  if (!ready) return null;
  if (!user) return <Link to={authHref('/signin', loc)} className="btn btn-sm btn-primary">{label}</Link>;
  return (
    <>
      <button type="button" className="btn btn-sm btn-primary" onClick={() => setOpen(true)}>{label}</button>
      {open && <PlanPicker placeId={placeId} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function PlanPicker({ placeId, name, onClose }: { placeId: string; name: string; onClose: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const q = useQuery<{ plans: Plan[] }>('/me/plans');
  const own = (q.data?.plans ?? []).filter((p) => p.owner);
  const [picked, setPicked] = useState<string>();
  const [title, setTitle] = useState(name.slice(0, 120));
  const [err, setErr] = useState<string | null>(null);
  // A plan made here is kept, so trying again after a failed add does not create a second one.
  const [created, setCreated] = useState<string>();
  const [added, setAdded] = useState<{ planId: string; itemId: string }>();
  const choice = picked ?? own[0]?.id ?? NEW;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (choice === NEW && !created && !title.trim()) { setErr(t('me.plans.titleRequired')); return; }
    const done = await run('add', async () => {
      let planId = choice === NEW ? created : choice;
      if (!planId) { planId = (await post<{ id: string }>('/me/plans', { title: title.trim() })).id; setCreated(planId); }
      const item = await post<{ id: string }>(`/plans/${planId}/items`, { kind: 'place', refId: placeId });
      return { planId, itemId: item.id };
    });
    if (done) setAdded(done);
  }

  return (
    <Dialog open onClose={onClose} title={t('places.addToPlan')}
      footer={added
        ? <><button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.close')}</button>
          <Link to={`/me/plans/${added.planId}#item-${added.itemId}`} className="btn btn-primary">{t('places.openPlan')}</Link></>
        : <><button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="place-plan" className="btn btn-primary" disabled={!q.data || pending === 'add'}>{pending === 'add' ? t('common.saving') : t('common.save')}</button></>}>
      {added ? <p role="status" className="flex items-center gap-2"><Check size={18} className="text-accent shrink-0" aria-hidden />{t('places.addedToPlan', { name })}</p> : (
        <Async q={q} rows={1}>
          {() => (
            <form id="place-plan" onSubmit={submit} className="flex flex-col gap-4">
              {own.length > 0 && (
                <Field label={t('event.destination')}>
                  {(p) => <select {...p} className="input" value={choice} disabled={!!pending} onChange={(e) => setPicked(e.target.value)}>
                    {own.map((x) => <option key={x.id} value={x.id}>{x.title}{x.starts_on ? ` · ${fmtDate(x.starts_on, locale, 'UTC', { dateStyle: 'medium' })}` : ''}</option>)}
                    <option value={NEW}>{t('me.plans.new')}</option>
                  </select>}
                </Field>
              )}
              {choice === NEW && !created && (
                <Field label={t('me.plans.titleLabel')} required error={err}>
                  {(p) => <input {...p} className="input" maxLength={120} value={title} disabled={!!pending} onChange={(e) => { setTitle(e.target.value); setErr(null); }} />}
                </Field>
              )}
              <p className="hint">{t('places.hoursNotVerified')}</p>
            </form>
          )}
        </Async>
      )}
    </Dialog>
  );
}
