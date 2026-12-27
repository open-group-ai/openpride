import { CopyButton } from '../../components/ui';
import { useState } from 'react';
import { Bot, Copy, Trash2 } from 'lucide-react';
import { del, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDateTime, fmtRelative } from '../../lib/format';
import { Async } from '../../components/ui';

type AgentToken = { id: string; label: string; prefix: string; scopes: string[]; created_at: string; expires_at: string; last_used_at: string | null; use_count: number };
type List = { tokens: AgentToken[]; tools: string[]; endpoint: string };

/** Task 2026-12-10 §4: member-scope MCP access — explicit consent, read-only scope, expiry and one-click revocation. */
export function AgentAccess() {
  const { t, locale, toast } = useApp();
  const list = useQuery<List>('/me/agent-tokens');
  const { pending, run } = useAction();
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(30);
  const [consent, setConsent] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run('agent:create', () => post<{ token: string; agentToken: AgentToken }>('/me/agent-tokens', { label: label.trim(), days, consent: true }), t('me.privacy.agents.created'));
    if (!r) return;
    setCreated(r.token); setLabel(''); setConsent(false);
    list.setData((d) => d && ({ ...d, tokens: [r.agentToken, ...d.tokens] }));
  };
  const revoke = async (tok: AgentToken) => {
    const r = await run(`agent:${tok.id}`, () => del(`/me/agent-tokens/${tok.id}`), t('me.privacy.agents.revoked'));
    if (r) setCreated(null);
    if (r) list.setData((d) => d && ({ ...d, tokens: d.tokens.filter((x) => x.id !== tok.id) }));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(created ?? ''); toast(t('me.privacy.agents.copied')); } catch { /* manual copy still possible */ }
  };

  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="agent-access-title">
      <h2 id="agent-access-title" className="text-[18px] font-bold flex items-center gap-2"><Bot size={20} aria-hidden />{t('me.privacy.agents.title')}</h2>
      <p className="text-sub text-[14px]">{t('me.privacy.agents.body')}</p>
      <Async q={list} rows={1}>
        {(d) => (
          <>
            <p className="text-[13px] text-sub">{t('me.privacy.agents.tools', { tools: d.tools.join(', ') })}</p>
            <div className="flex min-w-0 flex-wrap gap-2 items-center">
              <code className="min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] select-all" tabIndex={0}>{d.endpoint}</code>
              <CopyButton text={d.endpoint} label={t('me.privacy.agents.copyEndpoint')} />
            </div>
            {created && (
              <div className="notice notice-accent flex flex-col gap-2" role="status">
                <p className="font-semibold">{t('me.privacy.agents.showOnce')}</p>
                <code className="break-all rounded-[10px] bg-bg2 px-3 py-2 text-[13px]">{created}</code>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-sm btn-outline" onClick={copy}><Copy size={16} aria-hidden />{t('me.privacy.agents.copy')}</button>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCreated(null)}>{t('me.privacy.agents.done')}</button>
                </div>
              </div>
            )}
            {d.tokens.length ? (
              <><ul className="flex flex-col gap-2">
                {d.tokens.map((tok) => (
                  <li key={tok.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-bg2 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold break-all">{tok.label} <span className="text-sub font-normal text-[13px]">{tok.prefix}…</span></p>
                      <p className="text-sub text-[13px]">{t('me.privacy.agents.meta', {
                        expires: fmtDateTime(tok.expires_at, locale),
                        used: tok.last_used_at ? fmtRelative(tok.last_used_at, locale) : t('me.privacy.agents.neverUsed'),
                      })}</p>
                    </div>
                    <button type="button" className="btn btn-sm btn-outline !whitespace-normal max-w-full" disabled={pending === `agent:${tok.id}`} onClick={() => revoke(tok)}>
                      <Trash2 size={16} aria-hidden />{t('me.privacy.agents.revoke')}
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-outline self-start" disabled={!!pending} onClick={async () => {
                if (!window.confirm(t('me.privacy.agents.confirmAll'))) return;
                const r = await run('agent:all', () => del('/me/agent-tokens'), t('me.privacy.agents.allRevoked'));
                if (r) { setCreated(null); list.setData(old => old && ({ ...old, tokens: [] })); }
              }}>{t('me.privacy.agents.revokeAll')}</button></>
            ) : <p className="text-sub text-[14px]">{t('me.privacy.agents.none')}</p>}
          </>
        )}
      </Async>
      <form className="flex flex-col gap-3 border-t border-line pt-3" onSubmit={create}>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="flex flex-col gap-1 text-[14px] font-semibold">{t('me.privacy.agents.label')}
            <input className="input" value={label} maxLength={60} required onChange={(e) => setLabel(e.target.value)} placeholder={t('me.privacy.agents.labelPlaceholder')} />
          </label>
          <label className="flex flex-col gap-1 text-[14px] font-semibold">{t('me.privacy.agents.expiry')}
            <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {[7, 30, 90].map((n) => <option key={n} value={n}>{t('me.privacy.agents.days', { n })}</option>)}
            </select>
          </label>
        </div>
        <label className="check items-start text-[14px]">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{t('me.privacy.agents.consent')}</span>
        </label>
        <div><button type="submit" className="btn btn-primary btn-sm" disabled={!consent || !label.trim() || pending === 'agent:create'}>{t('me.privacy.agents.create')}</button></div>
      </form>
    </section>
  );
}
