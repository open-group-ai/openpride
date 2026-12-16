import { useState } from 'react';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import type { Me } from '../../lib/types';
import type { AuthMethods } from './AuthShell';

export function Phone({ methods, onLinked }: { methods?: Partial<AuthMethods> | null, onLinked?:()=>void }) {
  const {t,signedIn,errorText} = useApp();
  const [phone,setPhone] = useState('');
  const [password,setPassword] = useState('');
  const [pending,setPending] = useState<{ticket:string,channel:string}>();
  const [code,setCode] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  if (!methods?.sms && !methods?.whatsapp) return null;
  async function send(channel:string) {
    setBusy(true);
    setError('');
    try {
      const {ticket} = await post<{ticket:string}>('/auth/phone/start',{
        phone:phone.replace(/[ ()-]/g,''),channel,link:!!onLinked,...(onLinked?{password}:{})
      });
      setPending({ticket,channel});
    } catch(e) { setError(errorText(e)); }
    finally { setBusy(false); setPassword(''); }
  }
  async function verify() {
    setBusy(true);
    try {
      const result = await post<{user:Me,csrf:string}>('/auth/phone/finish',{...pending,code});
      if (onLinked) onLinked();
      else signedIn(result.user,result.csrf);
    } catch { setError(t('auth.phoneRetry')); }
    finally { setBusy(false); setPending(undefined); setCode(''); }
  }
  return <details className="mt-3">
    <summary className="cursor-pointer py-3">{t(onLinked?'auth.link':'auth.signWith')} {t('auth.phoneNumber')}</summary>
    <fieldset disabled={busy} className="flex flex-col gap-3">
      {error && <p role="alert">{error}</p>}
      {pending ? <>
        <label>{t('auth.phoneCode')}<input className="input" inputMode="numeric" autoComplete="one-time-code"
          maxLength={6} value={code} onChange={e=>setCode(e.target.value)} /></label>
        <button type="button" className="btn btn-primary" disabled={!/^\d{6}$/.test(code)} onClick={verify}>{t('auth.verifyPhone')}</button>
        <button type="button" className="btn btn-outline" onClick={()=>{setPending(undefined);setCode('');}}>{t('auth.changeNumber')}</button>
      </> : <>
        <label>{t('auth.phoneNumber')}<input className="input" type="tel" autoComplete="tel" placeholder="+351 …"
          value={phone} onChange={e=>setPhone(e.target.value)} /></label>
        {onLinked && <label>{t('auth.password')}<input className="input" type="password" autoComplete="current-password"
          value={password} onChange={e=>setPassword(e.target.value)} /></label>}
        {(['sms','whatsapp'] as const).map(k=>methods[k] && <button type="button" key={k} className="btn btn-outline"
          disabled={!phone || (!!onLinked && !password)} onClick={()=>send(k)}>{t('auth.sendCode')} {k==='sms'?'SMS':'WhatsApp'}</button>)}
      </>}
    </fieldset>
  </details>;
}
