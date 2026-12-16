import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Bot, ShieldCheck } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { useQuery } from '../lib/hooks';
import { Async } from '../components/ui';

type Consent = { client: { id: string; name: string; redirectHost: string }; tools: string[]; days: number; activeTokens: number; maxTokens: number };

/** OAuth consent for MCP clients (task 2026-12-10 §4): explicit, scoped, expiring, revocable from Privacy. */
export default function OAuthConsent() {
  const { t, user, ready, errorText, toast } = useApp();
  const loc = useLocation();
  const request = useMemo(() => Object.fromEntries(new URLSearchParams(loc.search)), [loc.search]);
  const q = useQuery<Consent>(user ? `/oauth/consent${loc.search}` : null);
  const [busy, setBusy] = useState(false);

  const decide = async (approve: boolean) => {
    setBusy(true);
    try {
      const r = await post<{ redirect: string }>('/oauth/consent', { request, approve });
      window.location.assign(r.redirect);
    } catch (e) { toast(errorText(e), 'error'); setBusy(false); }
  };

  if (!ready) return null;
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <section className="card p-6 flex flex-col gap-4" aria-labelledby="oauth-title">
        <h1 id="oauth-title" className="text-[22px] font-bold flex items-center gap-2"><Bot size={24} aria-hidden />{t('oauth.title')}</h1>
        {!user ? (
          <>
            <p className="text-sub">{t('oauth.signInFirst')}</p>
            <div><Link className="btn btn-primary" to={`/signin?next=${encodeURIComponent(loc.pathname + loc.search)}`}>{t('nav.signIn')}</Link></div>
          </>
        ) : (
          <Async q={q} rows={3}>
            {(d) => (
              <>
                <p className="text-[16px]">{t(d.tools.includes('inbox.add') ? 'oauth.askWrite' : 'oauth.ask', { client: d.client.name, host: d.client.redirectHost })}</p>
                <div className="notice notice-accent flex gap-2 items-start">
                  <ShieldCheck size={18} className="shrink-0 mt-0.5 text-accent" aria-hidden />
                  <div className="flex flex-col gap-1 text-[14px]">
                    <p>{t('oauth.canRead', { tools: d.tools.join(', ') })}</p>
                    {d.tools.includes('inbox.list') && <p>{t('oauth.readInbox')}</p>}
                    <p>{t(d.tools.includes('inbox.add') ? 'oauth.canAdd' : 'oauth.cannot')}</p>
                    <p>{t('oauth.expiry', { days: d.days })}</p>
                  </div>
                </div>
                <p className="text-sub text-[13px]">{t('oauth.signedInAs', { name: user.display_name })}</p>
                {d.activeTokens >= d.maxTokens && <p className="notice" role="alert">{t('oauth.tooMany', { max: d.maxTokens })}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" disabled={busy || d.activeTokens >= d.maxTokens} onClick={() => decide(true)}>{t(d.tools.includes('inbox.add') ? 'oauth.allowListed' : 'oauth.allow')}</button>
                  <button type="button" className="btn btn-outline" disabled={busy} onClick={() => decide(false)}>{t('oauth.deny')}</button>
                </div>
              </>
            )}
          </Async>
        )}
      </section>
    </div>
  );
}
