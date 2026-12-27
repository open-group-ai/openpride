import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Lock, MessagesSquare, Plus, Users } from 'lucide-react';
import { groupInputSchema } from '@openpride/shared';
import { post, qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useDebounced, useDocumentTitle, useQuery } from '../lib/hooks';
import type { Group, Post } from '../lib/types';
import { ExploreNav } from '../components/ExploreNav';
import { PostCard } from '../components/PostCard';
import { Async, DemoBadge, Dialog, Empty, Field, PageHeader, SignInPrompt, Tabs } from '../components/ui';

type GroupsRes = { groups: Group[]; mine: Group[] };

export function GroupCard({ g }: { g: Group }) {
  const { t } = useApp();
  return (
    <Link to={`/groups/${g.slug}`} className="card p-5 flex flex-col gap-2 h-full hover:border-sub/40">
      <div className="flex flex-wrap gap-1.5">
        <span className="badge">{g.visibility !== 'public' && <Lock size={12} aria-hidden />}{t(`visibility.${g.visibility}`)}</span>
        {g.role && <span className="badge badge-accent">{t(`community.roles.${g.role}`)}</span>}
        <DemoBadge show={g.is_demo} />
      </div>
      <p className="font-bold text-[17px]">{g.name}</p>
      {g.description && <p className="text-[14px] text-sub line-clamp-2">{g.description}</p>}
      <p className="text-[13px] text-sub mt-auto">{[g.city, g.topic, g.members != null ? t('community.memberCount', { n: g.members }) : null].filter(Boolean).join(' · ')}</p>
    </Link>
  );
}

function CreateGroup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, errorText } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', description: '', visibility: 'public', city: '', topic: '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...f, city: f.city.trim() || null, topic: f.topic.trim() || null };
    const p = groupInputSchema.safeParse(body);
    if (!p.success) { setErr(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), t('community.invalidField')]))); return; }
    setErr({}); setBusy(true); setFormErr(null);
    try { const g = await post<{ slug: string }>('/groups', p.data); onClose(); nav(`/groups/${g.slug}`); }
    catch (ex) { setFormErr(errorText(ex)); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onClose={onClose} title={t('community.createGroup')}
      footer={<><button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" form="create-group" className="btn btn-primary" disabled={busy}>{busy ? t('common.saving') : t('common.create')}</button></>}>
      <form id="create-group" className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label={t('common.name')} required error={err.name} hint={t('community.nameHint')}>{(p) => <input {...p} className="input" maxLength={80} value={f.name} onChange={set('name')} />}</Field>
        <Field label={t('common.description')} error={err.description}>{(p) => <textarea {...p} className="input" maxLength={1000} value={f.description} onChange={set('description')} />}</Field>
        <Field label={t('common.visibility')} hint={t(`community.visHint.${f.visibility}`)}>
          {(p) => <select {...p} className="input" value={f.visibility} onChange={set('visibility')}>
            {(['public', 'private', 'invite'] as const).map((v) => <option key={v} value={v}>{t(`visibility.${v}`)}</option>)}
          </select>}
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t('common.city')} hint={t('common.optional')}>{(p) => <input {...p} className="input" maxLength={80} value={f.city} onChange={set('city')} />}</Field>
          <Field label={t('community.topic')} hint={t('common.optional')}>{(p) => <input {...p} className="input" maxLength={40} value={f.topic} onChange={set('topic')} />}</Field>
        </div>
        {formErr && <p className="err" role="alert">{formErr}</p>}
      </form>
    </Dialog>
  );
}

export default function Community() {
  const { t, user } = useApp();
  useDocumentTitle(t('community.title'));
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as 'feed' | 'groups') || 'feed';
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [creating, setCreating] = useState(false);
  const groups = useQuery<GroupsRes>(`/groups${qs({ q: dq })}`);
  const feed = useQuery<{ posts: Post[] }>(tab === 'feed' ? '/feed' : null);
  const myIds = new Set(groups.data?.mine.map((g) => g.id) ?? []);
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('community.title')} subtitle={t('community.subtitle')}
        actions={user ? <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={18} aria-hidden />{t('community.createGroup')}</button> : undefined} />
      <Tabs label={t('community.title')} value={tab} onChange={(v) => setSp({ tab: v }, { replace: true })}
        items={[{ id: 'feed', label: t('community.feed') }, { id: 'groups', label: t('community.groups') }]} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px] mt-5">
        <div>
          {tab === 'feed' ? (
            <Async q={feed}>
              {(d) => d.posts.length ? (
                <div className="flex flex-col gap-3">
                  {d.posts.map((p) => <PostCard key={p.id} p={p} showGroup canWrite={!!p.group_id && myIds.has(p.group_id)} onChange={feed.reload} />)}
                </div>
              ) : <Empty icon={<MessagesSquare size={28} />} title={t('community.feedEmpty')} body={t('community.feedEmptyUseful')}
                  action={<div className="flex flex-wrap gap-2 justify-center">
                    {user ? <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />{t('community.createGroup')}</button>
                      : <Link to="/signup" className="btn btn-primary btn-sm">{t('community.emptyJoin')}</Link>}
                    <Link to="/discover" className="btn btn-outline btn-sm">{t('community.emptyEvents')}</Link>
                    <Link to="/resources" className="btn btn-ghost btn-sm">{t('community.emptyResources')}</Link>
                  </div>} />}
            </Async>
          ) : (
            <>
              <label htmlFor="g-q" className="sr-only">{t('common.search')}</label>
              <input id="g-q" type="search" className="input mb-4 sm:max-w-md" placeholder={t('community.searchGroups')} value={q} onChange={(e) => setQ(e.target.value)} />
              <Async q={groups}>
                {(d) => d.groups.length ? (
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{d.groups.map((g) => <li key={g.id}><GroupCard g={g} /></li>)}</ul>
                ) : <Empty icon={<Users size={28} />} title={t('community.noGroups')} body={t('community.noGroupsBody')}
                  action={user ? <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={16} aria-hidden />{t('community.createGroup')}</button>
                    : <Link to="/signup" className="btn btn-primary btn-sm">{t('community.emptyJoin')}</Link>} />}
              </Async>
            </>
          )}
        </div>
        <aside className="flex flex-col gap-4">
          {!user && !!(tab === 'feed' ? feed.data?.posts : groups.data?.groups)?.length && <SignInPrompt text={t('community.signInToJoin')} />}
          {user && (
            <section className="card p-5">
              <h2 className="font-bold text-[17px] mb-3">{t('community.myGroups')}</h2>
              {groups.data?.mine.length ? (
                <ul className="flex flex-col gap-1">
                  {groups.data.mine.map((g) => <li key={g.id}><Link to={`/groups/${g.slug}`} className="flex justify-between gap-2 min-h-[40px] items-center hover:underline"><span className="truncate font-medium">{g.name}</span><span className="text-sub text-[13px]">{g.members}</span></Link></li>)}
                </ul>
              ) : <p className="text-sub text-[14px]">{t('community.noMyGroups')}</p>}
            </section>
          )}
          <section className="card p-5 text-[14px]">
            <h2 className="font-bold text-[17px] mb-2">{t('community.guidelinesTitle')}</h2>
            <p className="text-sub">{t('community.guidelinesBody')}</p>
            <Link to="/safety" className="link mt-2 inline-block">{t('footer.safety')}</Link>
          </section>
        </aside>
      </div>
      {user && <CreateGroup open={creating} onClose={() => setCreating(false)} />}
    </div>
  );
}
