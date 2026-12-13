import { emailToken } from '../../lib/email-token';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import type { Me } from '../../lib/types';
import { AuthCard } from './AuthShell';

export default function MagicVerify() {
  const { t, signedIn, errorText } = useApp();
  const [sp] = useSearchParams();
  const token = emailToken(sp, window.location.hash);
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(token ? null : t('auth.missingToken'));

  async function confirm() {
    if (!token || busy) return;
    setBusy(true);
    try {
      const r = await post<{ user: Me; csrf: string }>('/auth/magic-link/verify', { token });
      signedIn(r.user, r.csrf);
      nav('/', { replace: true });
    } catch (ex) {
      setErr(errorText(ex));
      setBusy(false);
    }
  }

  return (
    <AuthCard title={t('auth.signInTitle')}>
      {err ? (
        <div className="flex flex-col gap-3" role="alert">
          <p className="notice notice-danger"><strong>{t('auth.verifyFailed')}</strong> {err}</p>
          <Link to="/auth/magic-link" className="btn btn-primary">{t('auth.requestNewLink')}</Link>
          <Link to="/signin" className="btn btn-outline">{t('auth.backToSignIn')}</Link>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
            {busy ? t('auth.verifying') : t('nav.signIn')}
          </button>
          <Link to="/signin" replace className="btn btn-outline">{t('auth.backToSignIn')}</Link>
        </>
      )}
    </AuthCard>
  );
}
