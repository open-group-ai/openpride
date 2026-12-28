import { Identities } from './Identities';
import { Passkey } from './Passkey';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Download, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { del, get, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import type { ThemePref } from '../../lib/firstView';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDateTime, fmtRelative } from '../../lib/format';
import { Async, Empty, Field } from '../../components/ui';
import { LocaleSelect } from '../../components/Layout';
import { AgentAccess } from './AgentAccess';

type Session = { id: string; user_agent: string; created_at: string; last_seen_at: string; current: boolean };
type History = { history: { action: string; created_at: string }[]; consents: { kind: string; granted: boolean; created_at: string }[] };
const CONSENTS = ['product_emails', 'ai_personalisation', 'analytics'] as const;

function describeAgent(ua: string, t: (k: string) => string) {
  if (!ua) return t('me.privacy.unknownDevice');
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /curl|node|undici/i.test(ua) ? 'API' : '';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return [browser, os].filter(Boolean).join(' · ') || ua.slice(0, 60);
}

export function PrivacyTab() {
  const { t, locale, theme, setTheme, signOut, setUser, toast, errorText } = useApp();
  const nav = useNavigate();
  const sessions = useQuery<{ sessions: Session[] }>('/me/sessions');
  const hist = useQuery<History>('/me/access-history');
  const { pending, run } = useAction();
  const [confirmText, setConfirmText] = useState('');
  const [exporting, setExporting] = useState(false);

  const revoke = async (s: Session) => {
    const r = await run(`s:${s.id}`, () => del(`/me/sessions/${s.id}`), t('me.privacy.revoked'));
    if (!r) return;
    if (s.current) { await signOut(); nav('/'); return; }
    sessions.setData((d) => d && ({ sessions: d.sessions.filter((x) => x.id !== s.id) }));
  };

  const consentState = (kind: string) => hist.data?.consents.find((c) => c.kind === kind)?.granted ?? false; // rows are newest first
  const setConsent = async (kind: string, granted: boolean) => {
    const r = await run(`c:${kind}`, () => post('/me/consents', { kind, granted }), t('me.privacy.consentSaved'));
    if (r) hist.setData((d) => d && ({ ...d, consents: [{ kind, granted, created_at: new Date().toISOString() }, ...d.consents] }));
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const data = await get('/me/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `openpride-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(t('me.privacy.exportReady'));
      hist.reload();
    } catch (e) { toast(errorText(e), 'error'); }
    finally { setExporting(false); }
  };

  const deleteAccount = async () => {
    const r = await run('delete', () => post('/me/delete', { confirm: 'DELETE' }));
    if (r) { setUser(null); nav('/account-deleted', { replace: true }); }
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <p className="notice notice-accent flex gap-2 items-start"><ShieldCheck size={18} className="shrink-0 mt-0.5 text-accent" aria-hidden />{t('me.privacy.intro')}</p>

      <section className="card p-5 flex flex-col gap-4">
        <h2 className="text-[18px] font-bold">{t('me.privacy.preferences')}</h2>
        <div className="flex flex-wrap gap-6">
          <div className="field"><label htmlFor="privacy-locale" className="label">{t('settings.language')}</label><LocaleSelect id="privacy-locale" labelledExternally /></div>
          <Field label={t('me.privacy.theme')}>
            {(p) => (
              <select {...p} className="input !w-auto" value={theme} onChange={(e) => setTheme(e.target.value as ThemePref)}>
                {(['system', 'light', 'dark'] as const).map((x) => <option key={x} value={x}>{t(`settings.theme.${x}`)}</option>)}
              </select>
            )}
          </Field>
        </div>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">{t('me.privacy.sessions')}</h2>
        <p className="text-sub text-[14px]">{t('me.privacy.sessionsBody')}</p>
        <Async q={sessions} rows={2}>
          {(d) => d.sessions.length ? (
            <ul className="flex flex-col gap-2">
              {d.sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-bg2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{describeAgent(s.user_agent, t)} {s.current && <span className="badge badge-ok ml-1">{t('me.privacy.thisDevice')}</span>}</p>
                    <p className="text-sub text-[13px]">{t('me.privacy.sessionMeta', { created: fmtDateTime(s.created_at, locale), seen: fmtRelative(s.last_seen_at, locale) })}</p>
                  </div>
                  <button type="button" className="btn btn-sm btn-outline" disabled={pending === `s:${s.id}`} onClick={() => revoke(s)}>
                    <LogOut size={16} aria-hidden />{s.current ? t('nav.signOut') : t('me.privacy.revoke')}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sub">{t('common.none')}</p>}
        </Async>
      </section>

      <Passkey />
      <Identities />
      <AgentAccess />

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">{t('me.privacy.consents')}</h2>
        <Async q={hist} rows={2}>
          {() => (
            <div className="flex flex-col">
              {CONSENTS.map((k) => (
                <label key={k} className="check justify-between border-b border-line last:border-0 py-2">
                  <span><span className="font-semibold block">{t(`me.privacy.consent.${k}`)}</span><span className="hint">{t(`me.privacy.consentHint.${k}`)}</span></span>
                  <input type="checkbox" checked={consentState(k)} disabled={pending === `c:${k}`} onChange={(e) => setConsent(k, e.target.checked)} />
                </label>
              ))}
            </div>
          )}
        </Async>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">{t('me.privacy.history')}</h2>
        <Async q={hist} rows={2}>
          {(d) => d.history.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {d.history.slice(0, 20).map((h, i) => (
                <li key={i} className="py-2 flex justify-between gap-3 text-[14px]">
                  <span>{t(`me.privacy.action.${h.action}`) === `me.privacy.action.${h.action}` ? h.action : t(`me.privacy.action.${h.action}`)}</span>
                  <time className="text-sub" dateTime={h.created_at}>{fmtDateTime(h.created_at, locale)}</time>
                </li>
              ))}
            </ul>
          ) : <p className="text-sub">{t('common.none')}</p>}
        </Async>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">{t('me.privacy.export')}</h2>
        <p className="text-sub text-[14px]">{t('me.privacy.exportBody')}</p>
        <div><button type="button" className="btn btn-outline" disabled={exporting} onClick={exportData}><Download size={18} aria-hidden />{exporting ? t('common.loading') : t('me.privacy.exportButton')}</button></div>
      </section>

      <section className="card p-5 flex flex-col gap-3 border-danger/40">
        <h2 className="text-[18px] font-bold text-danger">{t('me.privacy.deleteTitle')}</h2>
        <p className="text-[15px]">{t('me.privacy.deleteBody')}</p>
        <Field label={t('me.privacy.deleteConfirmLabel')} hint={t('me.privacy.deleteConfirmHint')}>
          {(p) => <input {...p} className="input max-w-xs" autoComplete="off" spellCheck={false} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />}
        </Field>
        <div>
          <button type="button" className="btn btn-danger" disabled={confirmText !== 'DELETE' || pending === 'delete'} onClick={deleteAccount}>
            <Trash2 size={18} aria-hidden />{t('me.privacy.deleteButton')}
          </button>
        </div>
      </section>
    </div>
  );
}

export function BlocksTab() {
  const { t } = useApp();
  const q = useQuery<{ blocks: { id: string; kind: string; display_name: string }[] }>('/me/blocks');
  const { pending, run } = useAction();
  const unblock = async (id: string, kind: string) => {
    const r = await run(id + kind, () => del(`/me/blocks/${id}?kind=${kind === 'mute' ? 'mute' : 'block'}`), t('me.blocks.unblocked'));
    if (r) q.setData((d) => d && ({ blocks: d.blocks.filter((b) => !(b.id === id && b.kind === kind)) }));
  };
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <p className="text-sub">{t('me.blocks.intro')}</p>
      <Async q={q}>
        {(d) => d.blocks.length ? (
          <ul className="flex flex-col gap-2">
            {d.blocks.map((b) => (
              <li key={b.id + b.kind} className="card p-4 flex items-center justify-between gap-3">
                <div><p className="font-semibold">{b.display_name}</p><p className="text-sub text-[13px]">{t(`me.blocks.kind.${b.kind === 'mute' ? 'mute' : 'block'}`)}</p></div>
                <button type="button" className="btn btn-sm btn-outline" disabled={pending === b.id + b.kind} onClick={() => unblock(b.id, b.kind)}>
                  {b.kind === 'mute' ? t('me.blocks.unmute') : t('me.blocks.unblock')}
                </button>
              </li>
            ))}
          </ul>
        ) : <Empty title={t('me.blocks.empty')} body={<>{t('me.blocks.emptyBody')} <Link to="/safety" className="link">{t('footer.safety')}</Link></>} />}
      </Async>
    </div>
  );
}

type Decision = { id: string; target_kind: string; reason: string; status: string; resolution: string | null; resolved_at: string | null; appeal: string | null };

export function ModerationTab() {
  const { t } = useApp();
  const q = useQuery<{ decisions: Decision[] }>('/me/moderation');
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <p className="text-sub">{t('me.moderation.intro')}</p>
      <Async q={q}>
        {(d) => d.decisions.length ? (
          <ul className="flex flex-col gap-3">
            {d.decisions.map((x) => <DecisionCard key={x.id} d={x} onAppealed={q.reload} />)}
          </ul>
        ) : <Empty icon={<ShieldCheck size={28} />} title={t('me.moderation.empty')} body={t('me.moderation.emptyBody')} />}
      </Async>
    </div>
  );
}

function DecisionCard({ d, onAppealed }: { d: Decision; onAppealed: () => void }) {
  const { t, locale } = useApp();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const tooShort = body.trim().length < 10;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tooShort) return;
    const r = await run('appeal', () => post(`/reports/${d.id}/appeal`, { body: body.trim() }), t('me.moderation.appealSent'));
    if (r) { setOpen(false); setBody(''); onAppealed(); }
  };
  const action = d.resolution?.split(':')[0] ?? '';
  return (
    <li className="card p-5 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2 items-center">
        <span className="badge badge-danger">{t(`me.moderation.action.${['hide', 'suspend_author'].includes(action) ? action : 'other'}`)}</span>
        <span className="badge">{t(`me.moderation.target.${d.target_kind}`)}</span>
        <span className="badge">{t(`report.reasons.${d.reason}`)}</span>
      </div>
      {d.resolved_at && <p className="text-sub text-[14px]">{t('me.moderation.decidedOn', { date: fmtDateTime(d.resolved_at, locale) })}</p>}
      {d.appeal ? (
        <p className="notice">{t('me.moderation.appealStatus', { status: t(`me.moderation.appealState.${d.appeal}`) })}</p>
      ) : open ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label={t('me.moderation.appealLabel')} hint={t('me.moderation.appealHint')} error={body && tooShort ? t('me.moderation.appealTooShort') : null}>
            {(p) => <textarea {...p} className="input" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />}
          </Field>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={tooShort || pending === 'appeal'}>{t('me.moderation.appealSubmit')}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      ) : (
        <div><button type="button" className="btn btn-sm btn-outline" onClick={() => setOpen(true)}>{t('me.moderation.appeal')}</button></div>
      )}
    </li>
  );
}
