import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ShieldCheck } from 'lucide-react';
import { emailSignupSchema, signupSchema } from '@openpride/shared';
import { ApiError, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import type { Me } from '../../lib/types';
import { Field } from '../../components/ui';
import { useQuery } from '../../lib/hooks';
import { EmailRequest } from './EmailRequest';
import { type AuthMethods, AuthCard, FormError, PasswordInput, safeNext } from './AuthShell';

export default function SignUp() {
  const { t, user, ready, signedIn, errorText } = useApp();
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const nav = useNavigate();
  const methods = useQuery<AuthMethods>('/auth/methods');
  const token = new URLSearchParams(window.location.hash.slice(1)).get('join');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accept, setAccept] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (ready && user && !busy) return <Navigate to={next} replace />;

  if (!token && sp.get('method') === 'email') return <EmailRequest endpoint="/auth/email-signup" prefix="join" />;

  const msgFor = (k: string) => ({
    email: t('auth.invalidEmail'), password: t('auth.passwordTooShort'), displayName: t('auth.displayNameRequired'), acceptTerms: t('auth.acceptTermsRequired'),
  } as Record<string, string>)[k] ?? t('errors.invalid');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const p = token ? emailSignupSchema.safeParse({ email, token, displayName, acceptTerms: accept }) : signupSchema.safeParse({ email, password, displayName, acceptTerms: accept });
    if (!p.success) {
      const f: Record<string, string> = {};
      for (const i of p.error.issues) { const k = String(i.path[0]); f[k] = msgFor(k); }
      if (f.token) setErr(t('auth.verifyFailed'));
      setErrs(f); return;
    }
    setErrs({}); setBusy(true);
    try {
      const r = await post<{ user: Me; csrf: string }>('/auth/signup', p.data);
      signedIn(r.user, r.csrf);
      // Optional, skippable personalization before continuing to where the person was going.
      nav(`/welcome?next=${encodeURIComponent(next)}`, { replace: true });
    } catch (ex) {
      setBusy(false);
      if (ex instanceof ApiError && ex.code === 'email_in_use') { setErrs({ email: errorText(ex) }); return; }
      if (ex instanceof ApiError && ex.code === 'invalid' && Array.isArray(ex.body.issues)) {
        const f: Record<string, string> = {};
        for (const k of ex.body.issues as string[]) f[k.split('.')[0]] = msgFor(k.split('.')[0]);
        setErrs(f);
      }
      setErr(errorText(ex));
    }
  }

  return (
    <AuthCard title={t('auth.signUpTitle')} subtitle={t(token ? 'auth.joinConfirm' : 'auth.signUpSubtitle')}
      footer={<>{t('auth.haveAccount')} <Link className="link" to={`/signin${sp.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>{t('nav.signIn')}</Link></>}>
      {!token && methods.data?.emailSignup && <Link to="/signup?method=email" className="btn btn-outline">{t('auth.joinTitle')}</Link>}
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError msg={err} />
        <Field label={t('auth.displayName')} hint={t('auth.displayNameHint')} error={errs.displayName} required>
          {(p) => <input {...p} className="input" autoComplete="nickname" maxLength={60} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />}
        </Field>
        <Field label={t('auth.email')} error={errs.email} required>
          {(p) => <input {...p} type="email" className="input" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        {!token && <Field label={t('auth.password')} hint={t('auth.passwordHint')} error={errs.password} required>
          {(p) => <PasswordInput p={p} value={password} onChange={setPassword} autoComplete="new-password" />}
        </Field>}
        <div className="flex flex-col gap-1">
          <label className="check !items-start">
            <input type="checkbox" className="mt-0.5" checked={accept} onChange={(e) => setAccept(e.target.checked)} required
              aria-invalid={!!errs.acceptTerms} aria-describedby={errs.acceptTerms ? 'accept-err' : undefined} />
            <span>
              {t('auth.acceptTermsBefore')} <Link to="/terms" className="link" target="_blank">{t('auth.acceptTermsTerms')}</Link>{' '}
              {t('auth.acceptTermsAnd')} <Link to="/privacy" className="link" target="_blank">{t('auth.acceptTermsPrivacy')}</Link>.
            </span>
          </label>
          {errs.acceptTerms && <p id="accept-err" className="err">{errs.acceptTerms}</p>}
        </div>
        <p className="flex items-start gap-2 text-[14px] text-sub"><ShieldCheck size={18} className="text-accent shrink-0 mt-0.5" aria-hidden />{t('auth.identityNote')}</p>
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? t('auth.creating') : t('auth.submitSignUp')}</button>
      </form>
    </AuthCard>
  );
}
