import { Phone } from '../auth/Phone';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { del, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';

const providers = {openidentity:'OpenIdentity',google:'Google',apple:'Apple',meta:'Facebook',instagram:'Instagram'};
export function Identities() {
  const { t, toast, errorText } = useApp();
  const [query] = useSearchParams();
  const methods = useQuery<Record<string,boolean>>('/auth/methods');
  const status = useQuery<{linked:string[]|null}>('/me/identities');
  const [busy,setBusy] = useState(false);
  const [password,setPassword] = useState('');
  const linked = status.data?.linked;
  const available = Object.keys(providers).filter(k=>methods.data?.[k] || linked?.includes(k));
  if (!linked || (!available.length && !methods.data?.sms && !methods.data?.whatsapp && !linked.includes('phone'))) return null;
  async function change(provider:string,remove:boolean) {
    setBusy(true);
    try {
      if (remove) {
        await del('/me/identities/'+provider);
        status.reload();
      } else {
        const r = await post<{url:string}>('/auth/identity/'+provider,{link:true,password});
        window.location.assign(r.url);
      }
    } catch (e) { toast(errorText(e),'error'); }
    finally { setBusy(false); setPassword(''); }
  }
  return <section className="card p-4 flex flex-col gap-3">
    <h2 className="text-[18px] font-bold">{t('auth.connections')}</h2>
    {query.get('identity')==='failed' && <p role="alert">{t('auth.identityFailed')}</p>}
    {available.some(k=>!linked.includes(k)) && <label>{t('auth.password')}
      <input className="input" type="password" autoComplete="current-password" disabled={busy}
        value={password} onChange={e=>setPassword(e.target.value)} />
    </label>}
    {available.map(k=><button key={k} type="button" className="btn btn-outline"
      disabled={busy || (!linked.includes(k) && !password)} onClick={()=>change(k,linked.includes(k))}>
      {t(linked.includes(k) ? 'auth.unlink' : 'auth.link')} {providers[k as keyof typeof providers]}
    </button>)}
    {linked.includes('phone') ? <button type="button" className="btn btn-outline" disabled={busy}
      onClick={()=>change('phone',true)}>{t('auth.unlink')} {t('auth.phoneNumber')}</button>
      : <Phone methods={methods.data} onLinked={()=>status.reload()} />}
  </section>;
}
