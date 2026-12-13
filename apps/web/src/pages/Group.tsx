import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Lock, Plus, Trash2 } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtRelative } from '../lib/format';
import type { Group as G, Post } from '../lib/types';
import { PostCard } from '../components/PostCard';
import { ReportButton } from '../components/ReportDialog';
import { Async, Avatar, DemoBadge, Empty, Field, SignInPrompt, Tabs } from '../components/ui';

type Detail = { group: G & { hidden?: boolean; org_id: string | null; created_at: string }; membership: { role: string; status: string } | null; canRead: boolean; posts: Post[]; pending: { user_id: string; display_name: string; created_at: string }[] };

function Composer({ groupId, isMod, onPosted }: { groupId: string; isMod: boolean; onPosted: () => void }) {
  const { t } = useApp();
  const { run, pending } = useAction();
  const [kind, setKind] = useState<'post' | 'poll' | 'announcement'>('post');
  const [body, setBody] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const valid = body.trim() && (kind !== 'poll' || opts.filter((o) => o.trim()).length >= 2);
  return (
    <form className="card p-4 flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault(); if (!valid) return;
      const payload: Record<string, unknown> = { groupId, kind, body: body.trim() };
      if (kind === 'poll') payload.pollOptions = opts.map((o) => o.trim()).filter(Boolean);
      if (await run('post', () => post('/posts', payload), t('community.posted'))) { setBody(''); setOpts(['', '']); setKind('post'); onPosted(); }
    }}>
      <div className="flex gap-2 flex-wrap" role="group" aria-label={t('community.postType')}>
        {(['post', 'poll', ...(isMod ? ['announcement'] : [])] as const).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k as typeof kind)}>{t(`community.kind.${k}`)}</button>
        ))}
      </div>
      <label htmlFor="composer" className="sr-only">{t('community.writePost')}</label>
      <textarea id="composer" className="input" maxLength={4000} placeholder={kind === 'poll' ? t('community.pollQuestion') : t('community.writePost')} value={body} onChange={(e) => setBody(e.target.value)} />
      {kind === 'poll' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="label mb-1">{t('community.pollOptions')}</legend>
          {opts.map((o, i) => (
            <div key={i} className="flex gap-2">
              <label className="sr-only" htmlFor={`opt-${i}`}>{t('community.option', { n: i + 1 })}</label>
              <input id={`opt-${i}`} className="input" maxLength={80} value={o} placeholder={t('community.option', { n: i + 1 })} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />
              {opts.length > 2 && <button type="button" className="btn btn-ghost btn-icon" aria-label={t('common.remove')} onClick={() => setOpts(opts.filter((_, j) => j !== i))}><Trash2 size={16} aria-hidden /></button>}
            </div>
          ))}
          {opts.length < 6 && <button type="button" className="btn btn-sm btn-ghost self-start" onClick={() => setOpts([...opts, ''])}><Plus size={16} aria-hidden />{t('community.addOption')}</button>}
        </fieldset>
      )}
      <button className="btn btn-dark self-end" disabled={!valid || !!pending}>{pending ? t('common.sending') : t('community.publish')}</button>
    </form>
  );
}

function Members({ groupId, isMod, myId }: { groupId: string; isMod: boolean; myId: string }) {
  const { t } = useApp();
  const q = useQuery<{ members: { id: string; display_name: string; role: string }[] }>(`/groups/${groupId}/members`);
  const { run, pending } = useAction();
  const act = async (userId: string, action: string) => { if (await run(userId + action, () => post(`/groups/${groupId}/members/${userId}`, { action }), t('common.done'))) q.reload(); };
  return (
    <Async q={q}>
      {(d) => (
        <ul className="card divide-y divide-line">
          {d.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 p-3">
              <Avatar name={m.display_name} />
              <span className="font-medium flex-1 min-w-0 truncate">{m.display_name}{m.id === myId && <span className="text-sub"> ({t('common.you')})</span>}</span>
              <span className="badge">{t(`community.roles.${m.role}`)}</span>
              {isMod && m.id !== myId && m.role !== 'owner' && (
                <span className="flex gap-1">
                  {m.role === 'member' ? <button type="button" className="btn btn-sm btn-ghost" disabled={!!pending} onClick={() => act(m.id, 'promote')}>{t('community.promote')}</button>
                    : <button type="button" className="btn btn-sm btn-ghost" disabled={!!pending} onClick={() => act(m.id, 'demote')}>{t('community.demote')}</button>}
                  <button type="button" className="btn btn-sm btn-danger-outline" disabled={!!pending} onClick={() => { if (confirm(t('community.banConfirm', { name: m.display_name }))) void act(m.id, 'ban'); }}>{t('community.ban')}</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Async>
  );
}

function Invite({ groupId }: { groupId: string }) {
  const { t } = useApp();
  const { run, pending } = useAction();
  const [email, setEmail] = useState('');
  return (
    <form className="card p-4 flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run('inv', () => post(`/groups/${groupId}/invite`, { email }), t('community.inviteSent'))) setEmail(''); }}>
      <Field label={t('community.inviteTitle')} hint={t('community.inviteHint')}>{(p) => <input {...p} type="email" autoComplete="off" className="input" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <button className="btn btn-sm btn-dark self-start" disabled={!!pending || !email}>{t('common.invite')}</button>
    </form>
  );
}

export default function Group() {
  const { slug } = useParams();
  const { t, user, locale } = useApp();
  const q = useQuery<Detail>(`/groups/${encodeURIComponent(slug ?? '')}`);
  const { run, pending } = useAction();
  const [tab, setTab] = useState<'posts' | 'members' | 'manage'>('posts');
  useDocumentTitle(q.data?.group.name);
  return (
    <div className="container-op">
      <Link to="/community?tab=groups" className="inline-flex items-center gap-1 text-sub hover:text-ink mt-5 min-h-[44px] text-[15px]"><ArrowLeft size={16} aria-hidden />{t('community.groups')}</Link>
      <Async q={q}>
        {(d) => {
          const g = d.group; const m = d.membership;
          const active = m?.status === 'active';
          const isMod = active && (m!.role === 'owner' || m!.role === 'moderator');
          const join = async () => { const r = await run('join', () => post<{ status: string }>(`/groups/${g.id}/join`)); if (r) q.reload(); };
          const leave = async () => { if (confirm(t('community.leaveConfirm')) && await run('leave', () => post(`/groups/${g.id}/leave`))) q.reload(); };
          return (
            <>
              <header className="card p-6 sm:p-8 mt-2 flex flex-col sm:flex-row gap-5 sm:items-start">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    <span className="badge">{g.visibility !== 'public' && <Lock size={12} aria-hidden />}{t(`visibility.${g.visibility}`)}</span>
                    {active && <span className="badge badge-accent">{t(`community.roles.${m!.role}`)}</span>}
                    <DemoBadge show={g.is_demo} />
                  </div>
                  <h1 className="text-[28px] sm:text-[34px] font-extrabold">{g.name}</h1>
                  <p className="text-sub">{[g.city, g.topic, g.members != null ? t('community.memberCount', { n: g.members }) : null].filter(Boolean).join(' · ')}</p>
                  {g.description && <p className="mt-3 whitespace-pre-line">{g.description}</p>}
                </div>
                <div className="flex sm:flex-col gap-2 flex-wrap sm:items-end">
                  {!user ? null : active ? <button type="button" className="btn btn-outline" disabled={!!pending} onClick={leave}>{t('community.leave')}</button>
                    : m?.status === 'pending' ? <><span className="badge badge-warn">{t('community.requestPending')}</span><button type="button" className="btn btn-sm btn-ghost" disabled={!!pending} onClick={leave}>{t('community.cancelRequest')}</button></>
                    : m?.status === 'banned' ? <span className="badge badge-danger">{t('errors.banned')}</span>
                    : m?.status === 'invited' ? <button type="button" className="btn btn-primary" disabled={!!pending} onClick={join}>{t('community.acceptInvite')}</button>
                    : <button type="button" className="btn btn-primary" disabled={!!pending} onClick={join}>{g.visibility === 'public' ? t('community.join') : t('community.requestJoin')}</button>}
                  <ReportButton kind="group" id={g.id} />
                </div>
              </header>
              {g.hidden && <p className="notice notice-warn mt-4">{t('errors.group_restricted')}</p>}
              {!user && <div className="mt-4"><SignInPrompt text={t('community.signInToJoin')} /></div>}
              {g.visibility !== 'public' && !d.canRead && <p className="notice mt-4"><Lock size={14} className="inline mr-1" aria-hidden />{t('community.privateNotice')}</p>}

              {active && (
                <div className="mt-6">
                  <Tabs label={g.name} value={tab} onChange={setTab} items={[
                    { id: 'posts', label: t('community.posts') }, { id: 'members', label: t('common.members') },
                    ...(isMod && !g.hidden ? [{ id: 'manage' as const, label: t('community.manage'), count: d.pending.length }] : []),
                  ]} />
                </div>
              )}
              <div className="mt-5 max-w-3xl">
                {tab === 'posts' && d.canRead && (
                  <div className="flex flex-col gap-3">
                    {active && !g.hidden && <Composer groupId={g.id} isMod={isMod} onPosted={q.reload} />}
                    {d.posts.length ? d.posts.map((p) => <PostCard key={p.id} p={p} canWrite={active && !g.hidden} canModerate={isMod} onChange={q.reload} />)
                      : <Empty title={t('community.noPosts')} body={active && !g.hidden ? t('community.noPostsMember') : undefined} />}
                  </div>
                )}
                {tab === 'members' && active && <Members groupId={g.id} isMod={isMod && !g.hidden} myId={user!.id} />}
                {tab === 'manage' && isMod && !g.hidden && (
                  <div className="flex flex-col gap-5">
                    <section>
                      <h2 className="font-bold text-[18px] mb-3">{t('community.pendingRequests')}</h2>
                      {d.pending.length ? (
                        <ul className="card divide-y divide-line">
                          {d.pending.map((p) => (
                            <li key={p.user_id} className="flex flex-wrap items-center gap-3 p-3">
                              <Avatar name={p.display_name} />
                              <span className="flex-1 min-w-0"><span className="font-medium">{p.display_name}</span><span className="text-sub text-[13px] block">{fmtRelative(p.created_at, locale)}</span></span>
                              <button type="button" className="btn btn-sm btn-primary" disabled={!!pending} onClick={async () => { if (await run('a', () => post(`/groups/${g.id}/members/${p.user_id}`, { action: 'approve' }), t('community.approved'))) q.reload(); }}>{t('common.approve')}</button>
                              <button type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={async () => { if (await run('r', () => post(`/groups/${g.id}/members/${p.user_id}`, { action: 'reject' }), t('common.done'))) q.reload(); }}>{t('common.reject')}</button>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-sub">{t('community.noPending')}</p>}
                    </section>
                    <Invite groupId={g.id} />
                  </div>
                )}
              </div>
            </>
          );
        }}
      </Async>
    </div>
  );
}
