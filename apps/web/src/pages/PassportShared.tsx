import { Link, useParams } from 'react-router';
import { BookHeart, Lock } from 'lucide-react';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDate } from '../lib/format';
import { Async } from '../components/ui';
import { KindBadge, refLink } from './me/Passport';

type Shared = { entry: { kind: string; ref_kind: string | null; title: string; body: string; occurred_on: string | null; attestation: string; shared_at: string | null; ref: { kind: string; id: string; slug: string | null; name: string } | null } };

/** Public view of exactly one shared Passport entry. No member identity, no other entries. */
export default function PassportShared() {
  const { token = '' } = useParams();
  const { t, locale } = useApp();
  useDocumentTitle(t('passport.sharedTitle'));
  const q = useQuery<Shared>(`/passport/shared/${encodeURIComponent(token)}`);
  return (
    <div className="container-op max-w-2xl py-10">
      <p className="text-sm font-semibold text-accent flex items-center gap-2 mb-3"><BookHeart size={16} aria-hidden />{t('passport.sharedTitle')}</p>
      {q.error ? (
        <div className="card p-6 flex flex-col gap-2"><p className="font-bold text-[18px]">{t('passport.sharedGone')}</p><p className="text-sub">{t('passport.sharedGoneBody')}</p>
          <Link to="/" className="btn btn-primary self-start mt-2">{t('notFound.home')}</Link></div>
      ) : (
        <Async q={q}>
          {({ entry: e }) => {
            const to = e.ref ? refLink(e.ref.kind, e.ref.id, e.ref.slug) : null;
            return (
              <article className="card p-6 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2"><KindBadge kind={e.kind} />
                  {e.occurred_on && <span className="text-sub text-[14px]">{fmtDate(e.occurred_on, locale, 'UTC')}</span>}</div>
                <h1 className="text-[26px] font-extrabold break-words">{e.title}</h1>
                {e.body && <p className="whitespace-pre-line break-words">{e.body}</p>}
                {e.ref && <p className="text-[15px]">{t('passport.relatesTo')} {to ? <Link to={to} className="link">{e.ref.name}</Link> : e.ref.name}</p>}
                {e.attestation === 'self_reported' && <p className="hint">{t('passport.selfReportedPublic')}</p>}
                <p className="hint flex gap-1.5"><Lock size={14} className="shrink-0 mt-0.5" aria-hidden />{t('passport.sharedPrivacy')}</p>
              </article>
            );
          }}
        </Async>
      )}
    </div>
  );
}
