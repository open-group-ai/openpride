import { Phone } from './Phone';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { loginSchema } from '@openpride/shared';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import type { Me } from '../../lib/types';
import { Field } from '../../components/ui';
import { AuthCard, FormError, PasswordInput, safeNext, type AuthMethods } from './AuthShell';

/** A guest sent here from a private page is told what signing in gets them. */
const why = (next: string) => next.startsWith('/me/inbox') ? 'auth.whyInbox' : next.startsWith('/me/plans') ? 'auth.whyPlans' : next.startsWith('/organize') ? 'auth.whyPublish' : 'auth.signInSubtitle';

export default function SignIn() {
  const { t, user, ready, signedIn, errorText } = useApp();
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const nav = useNavigate();
  const methods = useQuery<AuthMethods>('/auth/methods');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (ready && user && !busy) return <Navigate to={next} replace />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const p = loginSchema.safeParse({ email, password });
    if (!p.success) {
      const f: Record<string, string> = {};
      for (const i of p.error.issues) {
        const k = String(i.path[0]);
        f[k] = k === 'email' ? t('auth.invalidEmail') : t('auth.passwordRequired');
      }
      setErrs(f); return;
    }
    setErrs({}); setBusy(true);
    try {
      const r = await post<{ user: Me; csrf: string }>('/auth/login', p.data);
      signedIn(r.user, r.csrf);
      nav(next, { replace: true });
    } catch (ex) { setErr(errorText(ex)); setBusy(false); }
  }

  async function identity(provider:string) {
    setBusy(true);
    try {
      const r = await post<{url:string}>('/auth/identity/'+provider,{});
      window.location.assign(r.url);
    } catch (ex) { setErr(errorText(ex)); setBusy(false); }
  }

  async function passkey() {
    setErr(null); setBusy(true);
    try {
      const { startAuthentication } = await import('@simplewebauthn/browser');
      const response = await startAuthentication({ optionsJSON:await post('/auth/passkey/options',{}) });
      const r = await post<{user:Me;csrf:string}>('/auth/passkey',response);
      signedIn(r.user,r.csrf);
      nav(next,{replace:true});
    } catch (ex) { setErr(errorText(ex)); setBusy(false); }
  }

  async function demo() {
    setErr(null); setBusy(true);
    try {
      const r = await post<{ user: Me; csrf: string }>('/auth/demo', {});
      signedIn(r.user, r.csrf);
      nav(next, { replace: true });
    } catch (ex) { setErr(errorText(ex)); setBusy(false); }
  }

  const magic = methods.data?.magicLink;
  return (
    <AuthCard title={t('auth.signInTitle')} subtitle={t(why(next))}
      footer={<>{t('auth.noAccount')} <Link className="btn btn-sm btn-outline" to={`/signup${sp.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>{t('nav.signUp')}</Link></>}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError msg={err ?? (sp.get('identity')==='failed' ? t('auth.identityFailed') : null)} />
        <Field label={t('auth.email')} error={errs.email} required>
          {(p) => <input {...p} type="email" className="input" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label={t('auth.password')} error={errs.password} required>
          {(p) => <PasswordInput p={p} value={password} onChange={setPassword} autoComplete="current-password" />}
        </Field>
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? t('auth.signingIn') : t('auth.submitSignIn')}</button>
        {(['openidentity','google','apple','meta','instagram'] as const).map(k=>methods.data?.[k] &&
          <button key={k} type="button" className="btn btn-outline w-full" disabled={busy} onClick={()=>identity(k)}>
            {t('auth.signWith')} {({openidentity:'OpenIdentity',google:'Google',apple:'Apple',meta:'Facebook',instagram:'Instagram'})[k]}
          </button>)}
        {methods.data?.passkeys && typeof PublicKeyCredential !== 'undefined' &&
          <button type="button" className="btn btn-outline w-full" disabled={busy} onClick={passkey}>{t('auth.useKey')}</button>}
        {magic && (
          <div className="flex flex-col gap-1 items-center text-[15px]">
            <Link to="/auth/forgot" className="link inline-flex min-h-[44px] items-center">{t('auth.forgot')}</Link>
            <Link to="/auth/magic-link" className="btn btn-outline w-full">{t('auth.magicLinkCta')}</Link>
          </div>
        )}
        {methods.data?.demo && (
          <div className="notice notice-warn flex flex-col gap-2">
            <p>{t('auth.demoNote')}</p>
            <button type="button" className="btn btn-outline w-full" onClick={demo} disabled={busy}>{t('auth.demoCta')}</button>
          </div>
        )}
      </form>
      <Phone methods={methods.data} />
    </AuthCard>
  );
}
