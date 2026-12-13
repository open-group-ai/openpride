import { emailToken } from '../../lib/email-token';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { Field } from '../../components/ui';
import { AuthCard, FormError, PasswordInput } from './AuthShell';

export default function Reset() {
  const { t, errorText, setUser } = useApp();
  const [sp] = useSearchParams();
  const token = emailToken(sp, window.location.hash);
  const [password, setPassword] = useState('');
  const [fieldErr, setFieldErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 10 || password.length > 200) { setFieldErr(t('auth.passwordTooShort')); return; }
    setFieldErr(null); setErr(null); setBusy(true);
    try {
      await post('/auth/password-reset/confirm', { token, password });
      setUser(null); // the API revokes every session, including this one
      setDone(true);
    } catch (ex) { setErr(errorText(ex)); }
    finally { setBusy(false); }
  }

  return (
    <AuthCard title={t('auth.resetTitle')} footer={<Link className="link" to="/signin">{t('auth.backToSignIn')}</Link>}>
      {!token ? (
        <div className="flex flex-col gap-3" role="alert">
          <p className="notice notice-danger">{t('auth.missingToken')}</p>
          <Link to="/auth/forgot" className="btn btn-primary">{t('auth.requestNewLink')}</Link>
        </div>
      ) : done ? (
        <div className="flex flex-col gap-3" role="status">
          <p className="notice notice-ok">{t('auth.resetDone')}</p>
          <Link to="/signin" className="btn btn-primary">{t('nav.signIn')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <FormError msg={err} />
          {err && <Link to="/auth/forgot" className="link">{t('auth.requestNewLink')}</Link>}
          <Field label={t('auth.newPassword')} hint={t('auth.passwordHint')} error={fieldErr} required>
            {(p) => <PasswordInput p={p} value={password} onChange={setPassword} autoComplete="new-password" />}
          </Field>
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? t('common.saving') : t('auth.resetSubmit')}</button>
        </form>
      )}
    </AuthCard>
  );
}
