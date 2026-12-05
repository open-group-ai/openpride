import { useState } from 'react';
import { Flag } from 'lucide-react';
import { post } from '../lib/api';
import { useApp } from '../lib/app';
import { Dialog, Field } from './ui';

export const REPORT_REASONS = ['harassment', 'hate', 'misgendering', 'outing', 'doxxing', 'impersonation', 'scam', 'spam', 'adult', 'misinformation', 'other'] as const;
export type ReportTarget = 'user' | 'post' | 'comment' | 'event' | 'group' | 'organization' | 'news';

/** Report button + dialog. Works signed-out too (the API accepts anonymous reports, rate limited). */
export function ReportButton({ kind, id, compact, className }: { kind: ReportTarget; id: string; compact?: boolean; className?: string }) {
  const { t, toast, errorText } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) { setErr(t('report.chooseReason')); return; }
    setBusy(true); setErr(null);
    try {
      await post('/reports', { targetKind: kind, targetId: id, reason, details });
      setOpen(false); setReason(''); setDetails('');
      toast(t('report.received'));
    } catch (ex) { setErr(errorText(ex)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <button type="button" className={className ?? (compact ? 'btn btn-sm btn-ghost text-sub' : 'btn btn-sm btn-outline')} onClick={() => setOpen(true)} aria-label={compact ? t('report.title') : undefined}>
        <Flag size={16} aria-hidden />{!compact && t('report.action')}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('report.title')}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          <button type="submit" form={`report-${id}`} className="btn btn-primary" disabled={busy}>{busy ? t('common.sending') : t('report.submit')}</button>
        </>}>
        <form id={`report-${id}`} onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-sub text-[15px]">{t('report.intro')}</p>
          <fieldset className="flex flex-col gap-1">
            <legend className="label mb-2">{t('report.reason')}</legend>
            <div className="grid sm:grid-cols-2 gap-x-4">
              {REPORT_REASONS.map((r) => (
                <label key={r} className="check">
                  <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                  {t(`report.reasons.${r}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label={t('report.details')} hint={t('report.detailsHint')}>
            {(p) => <textarea {...p} className="input" maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />}
          </Field>
          {(reason === 'outing' || reason === 'doxxing') && <p className="notice notice-warn">{t('report.urgentNote')}</p>}
          {err && <p className="err" role="alert">{err}</p>}
        </form>
      </Dialog>
    </>
  );
}
