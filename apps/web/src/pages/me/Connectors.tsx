import { useEffect, useState } from 'react';
import { BellRing, CalendarSync, ExternalLink } from 'lucide-react';
import { ApiError, del, get, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { track } from '../../lib/analytics';
import { CopyButton } from '../../components/ui';

type FeedStatus = { enabled: boolean; createdAt: string | null; rotatedAt: string | null };
type FeedLink = FeedStatus & { url: string; webcalUrl: string; googleUrl: string; rotated: boolean };

/** Private, revocable calendar subscription. The link is shown once; only its hash is stored. */
export function CalendarFeedPanel() {
  const { t, locale } = useApp();
  const q = useQuery<FeedStatus>('/me/calendar-feed');
  const { pending, run } = useAction();
  const [link, setLink] = useState<FeedLink | null>(null);
  const [consent, setConsent] = useState(false);
  const enabled = link?.enabled ?? q.data?.enabled ?? false;

  async function create(rotate: boolean) {
    if (rotate && !confirm(t('connectors.calendar.rotateConfirm'))) return;
    const r = await run(rotate ? 'rotate' : 'create', () => post<FeedLink>('/me/calendar-feed'), rotate ? t('connectors.calendar.rotated') : t('connectors.calendar.created'));
    if (r) { setLink(r); q.setData({ enabled: true, createdAt: r.createdAt, rotatedAt: r.rotatedAt }); if (!rotate) track('calendar_feed_enabled'); }
  }
  async function revoke() {
    if (!confirm(t('connectors.calendar.revokeConfirm'))) return;
    const r = await run('revoke', () => del('/me/calendar-feed'), t('connectors.calendar.revoked'));
    if (r) { setLink(null); setConsent(false); q.setData({ enabled: false, createdAt: null, rotatedAt: null }); }
  }

  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="calfeed-title">
      <div className="flex gap-3 items-start">
        <CalendarSync className="text-accent shrink-0 mt-1" aria-hidden />
        <div className="min-w-0">
          <h2 id="calfeed-title" className="font-semibold">{t('connectors.calendar.title')}</h2>
          <p className="text-sub text-[14px] max-w-xl">{t('connectors.calendar.body')}</p>
        </div>
      </div>
      <p className="notice notice-warn text-[14px]">{t('connectors.calendar.warning')}</p>
      {q.loading && !q.data ? <p className="hint">{t('common.loading')}</p> : q.error && !q.data ? <p className="err" role="alert">{t('errors.generic')}</p> : !enabled ? (
        <div className="flex flex-col gap-3">
          <label className="check items-start text-[14px]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{t('connectors.calendar.consent')}</span>
          </label>
          <div><button type="button" className="btn btn-primary" disabled={!consent || pending === 'create'} onClick={() => create(false)}>
            {pending === 'create' ? t('common.saving') : t('connectors.calendar.create')}</button></div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[14px]">{t('connectors.calendar.activeSince', { date: fmtDateTime(q.data?.rotatedAt ?? link!.rotatedAt!, locale) })}</p>
          {link ? (
            <div className="flex flex-col gap-2">
              <p className="hint">{t('connectors.calendar.onceHint')}</p>
              <input className="input font-mono text-[13px]" readOnly value={link.url} aria-label={t('connectors.calendar.urlLabel')} onFocus={(e) => e.currentTarget.select()} />
              <div className="flex flex-wrap gap-2">
                <CopyButton text={link.url} label={t('connectors.calendar.copy')} />
                <a className="btn btn-sm btn-outline" href={link.webcalUrl}>{t('connectors.calendar.openWebcal')}</a>
                <a className="btn btn-sm btn-outline" href={link.googleUrl} target="_blank" rel="noopener noreferrer">{t('connectors.calendar.addGoogle')}<ExternalLink size={14} aria-hidden /></a>
              </div>
            </div>
          ) : <p className="hint">{t('connectors.calendar.hiddenHint')}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sm btn-outline" disabled={!!pending} onClick={() => create(true)}>{pending === 'rotate' ? t('common.saving') : t('connectors.calendar.rotate')}</button>
            <button type="button" className="btn btn-sm btn-danger-outline" disabled={!!pending} onClick={revoke}>{t('connectors.calendar.revoke')}</button>
          </div>
        </div>
      )}
    </section>
  );
}

const b64ToBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/**
 * Web Push opt-in. Hidden entirely when the server has no VAPID keys (the public key endpoint answers 404).
 * The browser permission prompt is only ever triggered by the member clicking "Enable".
 */
export function PushPanel() {
  const { t, toast, errorText } = useApp();
  const [publicKey, setPublicKey] = useState<string | null | undefined>(undefined);
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(pushSupported() ? Notification.permission : 'unsupported');
  const [busy, setBusy] = useState<'enable' | 'disable' | 'test' | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    get<{ publicKey: string }>('/push/public-key')
      .then((r) => { if (alive) setPublicKey(r.publicKey); })
      .catch(() => { if (alive) setPublicKey(null); });
    if (pushSupported()) {
      navigator.serviceWorker.getRegistration('/').then((reg) => reg?.pushManager.getSubscription()).then((s) => { if (alive) setSub(s ?? null); }).catch(() => {});
    }
    return () => { alive = false; };
  }, []);

  if (!publicKey) return null; // not configured on this server (or still checking): no toggle is shown

  async function enable() {
    setBusy('enable'); setTestResult(null);
    try {
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== 'granted') { toast(t('connectors.push.denied'), 'error'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const s = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey!) });
      const j = s.toJSON();
      await post('/me/push-subscriptions', { endpoint: j.endpoint, keys: j.keys });
      setSub(s); track('push_enabled');
      toast(t('connectors.push.enabled'));
    } catch (e) {
      toast(e instanceof ApiError ? errorText(e) : t('connectors.push.failed'), 'error');
    } finally { setBusy(null); }
  }
  async function disable() {
    if (!sub) return;
    setBusy('disable'); setTestResult(null);
    try {
      await del('/me/push-subscriptions', { endpoint: sub.endpoint });
      await sub.unsubscribe().catch(() => false);
      setSub(null); toast(t('connectors.push.disabled'));
    } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(null); }
  }
  async function test() {
    setBusy('test'); setTestResult(null);
    try {
      const r = await post<{ delivered: number; attempted: number }>('/me/push-subscriptions/test');
      setTestResult(t('connectors.push.testOk', { n: r.delivered, total: r.attempted }));
    } catch (e) {
      const b = e instanceof ApiError ? (e.body as { delivered?: number; attempted?: number; results?: { error?: string }[] }) : null;
      if (b && typeof b.attempted === 'number') setTestResult(t('connectors.push.testFailed', { n: b.delivered ?? 0, total: b.attempted, error: b.results?.map((x) => x.error).filter(Boolean).join(', ') || '—' }));
      else if (e instanceof ApiError && e.code === 'no_subscriptions') setTestResult(t('connectors.push.noSubscriptions'));
      else setTestResult(errorText(e));
    } finally { setBusy(null); }
  }

  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="push-title">
      <div className="flex gap-3 items-start">
        <BellRing className="text-accent shrink-0 mt-1" aria-hidden />
        <div className="min-w-0">
          <h2 id="push-title" className="font-semibold">{t('connectors.push.title')}</h2>
          <p className="text-sub text-[14px] max-w-xl">{t('connectors.push.body')}</p>
        </div>
      </div>
      {perm === 'unsupported' ? <p className="hint">{t('connectors.push.unsupported')}</p> : perm === 'denied' && !sub ? <p className="hint">{t('connectors.push.blocked')}</p> : (
        <div className="flex flex-wrap gap-2 items-center">
          {sub
            ? <button type="button" className="btn btn-sm btn-outline" disabled={!!busy} onClick={disable}>{busy === 'disable' ? t('common.saving') : t('connectors.push.disable')}</button>
            : <button type="button" className="btn btn-sm btn-primary" disabled={!!busy} onClick={enable}>{busy === 'enable' ? t('common.saving') : t('connectors.push.enable')}</button>}
          {sub && <button type="button" className="btn btn-sm btn-outline" disabled={!!busy} onClick={test}>{busy === 'test' ? t('common.sending') : t('connectors.push.test')}</button>}
        </div>
      )}
      {testResult && <p className="text-[14px]" role="status">{testResult}</p>}
    </section>
  );
}
