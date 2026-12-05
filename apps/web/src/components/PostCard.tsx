import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Ban, Heart, Megaphone, MessageSquare, Trash2 } from 'lucide-react';
import { del, get, post, put } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction } from '../lib/hooks';
import { fmtRelative } from '../lib/format';
import type { Comment, Post } from '../lib/types';
import { ReportButton } from './ReportDialog';
import { Avatar, DemoBadge, Dialog } from './ui';

function BlockButton({ userId, name, onDone }: { userId: string; name: string; onDone?: () => void }) {
  const { t, user } = useApp();
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);
  if (!user || user.id === userId) return null;
  return (
    <>
      <button type="button" className="btn btn-sm btn-ghost text-sub" onClick={() => setOpen(true)} aria-label={t('community.blockUser', { name })}><Ban size={16} aria-hidden /></button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('community.blockTitle', { name })}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-outline" disabled={!!pending} onClick={async () => { if (await run('mute', () => put(`/me/blocks/${userId}`, { kind: 'mute' }), t('community.muted'))) { setOpen(false); onDone?.(); } }}>{t('community.mute')}</button>
          <button type="button" className="btn btn-danger" disabled={!!pending} onClick={async () => { if (await run('block', () => put(`/me/blocks/${userId}`, { kind: 'block' }), t('community.blocked'))) { setOpen(false); onDone?.(); } }}>{t('community.block')}</button>
        </>}>
        <p className="text-[15px]">{t('community.blockBody')}</p>
        <p className="hint mt-2">{t('community.blockManage')} <Link to="/me/blocks" className="link">{t('community.blockLink')}</Link></p>
      </Dialog>
    </>
  );
}

function Comments({ postId, canWrite }: { postId: string; canWrite: boolean }) {
  const { t, locale, user } = useApp();
  const [items, setItems] = useState<Comment[] | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [body, setBody] = useState('');
  const { run, pending } = useAction();
  const load = () => get<{ comments: Comment[] }>(`/posts/${postId}/comments`).then((d) => setItems(d.comments)).catch(setErr);
  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [postId]);
  return (
    <div className="mt-3 border-t border-line pt-3 flex flex-col gap-3">
      {err ? <p className="err">{t('errors.generic')}</p> : items === null ? <p className="hint">{t('common.loading')}</p> : items.length === 0 ? <p className="hint">{t('community.noComments')}</p> : (
        <ul className="flex flex-col gap-3">
          {items.map((c) => (
            <li key={c.id} className="flex gap-2">
              <Avatar name={c.author_name} size={28} />
              <div className="flex-1 min-w-0 bg-bg2 rounded-[14px] px-3 py-2">
                <div className="flex items-center gap-2 text-[13px]"><span className="font-semibold">{c.author_name}</span><span className="text-sub">{fmtRelative(c.created_at, locale)}</span>
                  <span className="ml-auto flex"><ReportButton kind="comment" id={c.id} compact /><BlockButton userId={c.author_id} name={c.author_name} onDone={load} /></span></div>
                <p className="text-[14px] whitespace-pre-line break-words">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {user && canWrite && (
        <form className="flex gap-2" onSubmit={async (e) => {
          e.preventDefault(); if (!body.trim()) return;
          if (await run('c', () => post(`/posts/${postId}/comments`, { body: body.trim() }))) { setBody(''); void load(); }
        }}>
          <label className="sr-only" htmlFor={`c-${postId}`}>{t('community.writeComment')}</label>
          <input id={`c-${postId}`} className="input" maxLength={2000} placeholder={t('community.writeComment')} value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="btn btn-dark" disabled={!!pending || !body.trim()}>{t('common.send')}</button>
        </form>
      )}
    </div>
  );
}

/** A community post. `interactive` toggles reactions/comments/polls (requires membership server-side). */
export function PostCard({ p, canWrite, canModerate, showGroup, onChange, interactive = true }: { p: Post; canWrite: boolean; canModerate?: boolean; showGroup?: boolean; onChange?: () => void; interactive?: boolean }) {
  const { t, locale, user } = useApp();
  const { run, pending } = useAction();
  const [reacted, setReacted] = useState(p.reacted);
  const [count, setCount] = useState(p.reactions);
  const [showComments, setShowComments] = useState(false);
  const [vote, setVote] = useState<number | null>(p.my_vote);
  const counts = new Map((p.poll_counts ?? []).map((x) => [x.i, x.n]));
  const totalVotes = [...counts.values()].reduce((a, b) => a + b, 0);
  const mine = user?.id === p.author_id;

  return (
    <article className={`card p-4 sm:p-5 ${p.kind === 'announcement' ? 'border-accent-line bg-accent-soft/40' : ''}`}>
      <header className="flex items-start gap-3">
        <Avatar name={p.author_name} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[15px] flex flex-wrap items-center gap-2">
            {p.author_name}
            {p.kind === 'announcement' && <span className="badge badge-accent"><Megaphone size={12} aria-hidden />{t('community.announcement')}</span>}
            {p.kind === 'poll' && <span className="badge">{t('community.poll')}</span>}
            <DemoBadge show={p.is_demo} />
          </p>
          <p className="text-sub text-[13px]">
            <time dateTime={p.created_at}>{fmtRelative(p.created_at, locale)}</time>
            {showGroup && p.group && <> · <Link to={`/groups/${p.group.slug}`} className="hover:underline">{p.group.name}</Link></>}
          </p>
        </div>
        <div className="flex items-center">
          <ReportButton kind="post" id={p.id} compact />
          <BlockButton userId={p.author_id} name={p.author_name} onDone={onChange} />
          {(mine || canModerate) && (
            <button type="button" className="btn btn-sm btn-ghost text-sub" aria-label={t('community.deletePost')} disabled={!!pending}
              onClick={async () => { if (confirm(t('community.deleteConfirm')) && await run('del', () => del(`/posts/${p.id}`), t('community.deleted'))) onChange?.(); }}>
              <Trash2 size={16} aria-hidden />
            </button>
          )}
        </div>
      </header>
      <p className="mt-3 text-[15px] whitespace-pre-line break-words">{p.body}</p>
      {p.image_url && <img src={p.image_url} alt={p.alt_text ?? ''} className="mt-3 rounded-[14px] max-h-96 object-cover" loading="lazy" />}
      {p.kind === 'poll' && p.poll_options && (
        <fieldset className="mt-3 flex flex-col gap-2">
          <legend className="sr-only">{t('community.poll')}</legend>
          {p.poll_options.map((o, i) => {
            const n = counts.get(i) ?? 0;
            const pct = totalVotes ? Math.round((n / totalVotes) * 100) : 0;
            return (
              <button key={i} type="button" disabled={!user || !canWrite || !interactive || !!pending} aria-pressed={vote === i}
                className={`relative text-left min-h-[44px] px-4 rounded-[12px] border ${vote === i ? 'border-accent' : 'border-line'} overflow-hidden disabled:cursor-default`}
                onClick={async () => { if (await run('vote', () => post(`/posts/${p.id}/vote`, { option: i }))) { setVote(i); onChange?.(); } }}>
                <span className="absolute inset-y-0 left-0 bg-accent-soft" style={{ width: `${pct}%` }} aria-hidden />
                <span className="relative flex justify-between gap-3 text-[14px]"><span className="font-medium">{o}</span><span className="text-sub">{pct}% · {n}</span></span>
              </button>
            );
          })}
          <p className="hint">{t('community.votes', { n: totalVotes })}</p>
        </fieldset>
      )}
      {interactive && (
        <footer className="mt-3 flex items-center gap-1">
          <button type="button" className="btn btn-sm btn-ghost" aria-pressed={reacted} disabled={!user || !canWrite}
            title={!user ? t('auth.signInToContinue') : !canWrite ? t('community.joinToInteract') : undefined}
            onClick={async () => {
              const prev = reacted; setReacted(!prev); setCount((c) => c + (prev ? -1 : 1));
              const r = await run('react', () => post<{ reacted: boolean }>(`/posts/${p.id}/react`));
              if (!r) { setReacted(prev); setCount((c) => c + (prev ? 1 : -1)); }
            }}>
            <Heart size={16} aria-hidden fill={reacted ? 'currentColor' : 'none'} className={reacted ? 'text-danger' : ''} />
            <span>{count}</span><span className="sr-only">{t('community.reactions')}</span>
          </button>
          <button type="button" className="btn btn-sm btn-ghost" aria-expanded={showComments} onClick={() => setShowComments((s) => !s)}>
            <MessageSquare size={16} aria-hidden /><span>{p.comments}</span><span className="sr-only">{t('community.comments')}</span>
          </button>
        </footer>
      )}
      {interactive && showComments && <Comments postId={p.id} canWrite={canWrite} />}
    </article>
  );
}

export { BlockButton };
