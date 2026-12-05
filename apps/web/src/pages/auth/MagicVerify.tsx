import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import type { Me } from '../../lib/types';
import { Spinner } from '../../components/ui';
import { AuthCard } from './AuthShell';

export default function MagicVerify() {
  const { t, signedIn, errorText } = useApp();
  const [sp] = useSearchParams();
  const token = sp.get('token');
  const nav = useNavigate();
  const started = useRef(false);
  const [err, setErr] = useState<string | null>(token ? null : t('auth.missingToken'));

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // StrictMode runs effects twice; tokens are single-use.
    post<{ user: Me; csrf: string }>('/auth/magic-link/verify', { token })
      .then((r) => { signedIn(r.user, r.csrf); nav('/', { replace: true }); })
      .catch((ex) => setErr(errorText(ex)));
  }, [token, signedIn, nav, errorText]);

  return (
    <AuthCard title={t('auth.verifyTitle')}>
      {err ? (
        <div className="flex flex-col gap-3" role="alert">
          <p className="notice notice-danger"><strong>{t('auth.verifyFailed')}</strong> {err}</p>
          <Link to="/auth/magic-link" className="btn btn-primary">{t('auth.requestNewLink')}</Link>
          <Link to="/signin" className="btn btn-outline">{t('auth.backToSignIn')}</Link>
        </div>
      ) : <Spinner label={t('auth.verifying')} />}
    </AuthCard>
  );
}
