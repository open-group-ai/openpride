import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Users } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDate, fmtDateTime } from '../lib/format';
import { Async, SignInPrompt } from '../components/ui';
import { track } from '../lib/analytics';

type Preview = { state: 'ok' | 'expired' | 'revoked' | 'exhausted'; plan: { title: string; starts_on: string | null } | null; expires_at: string };

/** Join a private plan from an expiring, revocable invite link. Shows only the title and validity. */
export default function PlanJoin() {
  const { token = '' } = useParams();
  const { t, locale, user, errorText } = useApp();
  const nav = useNavigate();
  useDocumentTitle(t('plan.joinTitle'));
  const q = useQuery<Preview>(`/plan-invites/${encodeURIComponent(token)}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="container-op max-w-xl py-10">
      <p className="text-sm font-semibold text-accent flex items-center gap-2 mb-3"><Users size={16} aria-hidden />{t('plan.joinTitle')}</p>
      {q.error ? (
        <div className="card p-6 flex flex-col gap-2"><p className="font-bold text-[18px]">{t('plan.inviteInvalid')}</p><Link to="/" className="btn btn-primary self-start mt-2">{t('notFound.home')}</Link></div>
      ) : (
        <Async q={q}>
          {(d) => d.state !== 'ok' || !d.plan ? (
            <div className="card p-6 flex flex-col gap-2">
              <p className="font-bold text-[18px]">{t(`plan.inviteState.${d.state}`)}</p>
              <p className="text-sub">{t('plan.inviteAskNew')}</p>
            </div>
          ) : (
            <div className="card p-6 flex flex-col gap-3">
              <h1 className="text-[26px] font-extrabold break-words">{d.plan.title}</h1>
              {d.plan.starts_on && <p className="text-sub">{fmtDate(d.plan.starts_on, locale, 'UTC', { dateStyle: 'full' })}</p>}
              <p className="text-[15px]">{t('plan.joinBody')}</p>
              <p className="hint">{t('plan.inviteExpires', { date: fmtDateTime(d.expires_at, locale) })}</p>
              {!user ? <SignInPrompt text={t('plan.signInToJoin')} /> : (
                <button type="button" className="btn btn-primary self-start" disabled={busy} onClick={async () => {
                  setBusy(true); setErr(null);
                  try { const r = await post<{ planId: string }>(`/plan-invites/${encodeURIComponent(token)}/join`); track('plan_invite_joined'); nav(`/me/plans/${r.planId}`); }
                  catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
                }}>{busy ? t('common.sending') : t('plan.join')}</button>
              )}
              {err && <p className="err" role="alert">{err}</p>}
            </div>
          )}
        </Async>
      )}
    </div>
  );
}
