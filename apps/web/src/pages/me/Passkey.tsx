import { useState } from 'react';
import { del, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';

export function Passkey() {
  const { t, toast, errorText } = useApp();
  const methods = useQuery<{passkeys:boolean}>('/auth/methods');
  const status = useQuery<{eligible:boolean; enrolled:boolean}>(methods.data?.passkeys ? '/me/passkey' : null);
  const [busy,setBusy] = useState(false);
  const [password,setPassword] = useState('');
  if (!status.data?.eligible || typeof PublicKeyCredential === 'undefined') return null;
  const enrolled = status.data.enrolled;
  async function change() {
    setBusy(true);
    try {
      if (enrolled) await del('/me/passkey');
      else {
        const { startRegistration } = await import('@simplewebauthn/browser');
        const response = await startRegistration({optionsJSON:await post('/me/passkey/options',{})});
        await post('/me/passkey',{password,response});
      }
      status.reload();
    } catch (e) { toast(errorText(e),'error'); }
    finally { setPassword(''); setBusy(false); }
  }
  return <section className="card p-4 flex flex-col gap-3">
    <h2 className="text-[18px] font-bold">{t('auth.passkey')}</h2>
    {!enrolled && <label>{t('auth.password')}<input className="input" type="password" autoComplete="current-password"
      value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} /></label>}
    <button className="btn btn-outline" type="button" disabled={busy || (!enrolled && !password)} onClick={change}>
      {t(enrolled ? 'auth.removeKey' : 'auth.addKey')}
    </button>
  </section>;
}
