import { useState } from 'react';
import { Link } from 'react-router';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { Async, Field } from '../../components/ui';
import { AuthCard, FormError, type AuthMethods } from './AuthShell';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Shared "send me an email" page for password reset and magic link — honest when email is not enabled. */
export function EmailRequest({ endpoint, prefix }: { endpoint: string; prefix: 'forgot' | 'magic' | 'join' }) {
  const { t, errorText } = useApp();
  const methods = useQuery<AuthMethods>('/auth/methods');
  const [email, setEmail] = useState('');
  const [fieldErr, setFieldErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean) || clean.length > 254) { setFieldErr(t('auth.invalidEmail')); return; }
    setFieldErr(null); setErr(null); setBusy(true);
    try { await post(endpoint, { email: clean }); setSent(true); }
    catch (ex) { setErr(errorText(ex)); }
    finally { setBusy(false); }
  }

  return (
    <AuthCard title={t(`auth.${prefix}Title`)} footer={<Link className="link" to="/signin">{t('auth.backToSignIn')}</Link>}>
      <Async q={methods} rows={1}>
        {(m) => !(prefix === 'join' ? m.emailSignup : m.magicLink) ? (
          <div className="notice flex flex-col gap-2">
            <p className="font-semibold">{t('auth.emailUnavailableTitle')}</p>
            <p>{t('auth.emailUnavailableBody')}</p>
            <Link to="/signin" className="btn btn-primary mt-2">{t('nav.signIn')}</Link>
          </div>
        ) : sent ? (
          <p className="notice notice-ok" role="status">{t(`auth.${prefix}Sent`)}</p>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <p className="text-sub">{t(`auth.${prefix}Intro`)}</p>
            <FormError msg={err} />
            <Field label={t('auth.email')} error={fieldErr} required>
              {(p) => <input {...p} type="email" className="input" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? t('common.sending') : t(`auth.${prefix}Submit`)}</button>
          </form>
        )}
      </Async>
    </AuthCard>
  );
}
