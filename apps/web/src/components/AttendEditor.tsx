import { useEffect, useState } from 'react';
import { get, put } from '../lib/api';
import { useApp } from '../lib/app';
import { localInputToIso } from '../lib/format';
import type { AttendOption } from './AttendOptions';

/* Organizer editor for ways to attend (OP-EVO-2026-12-09-03 §3). Links must be the public registration page:
   a meeting/room link is refused locally and by the API, and never echoed back. */
type Row = { on: boolean; registration: AttendOption['registration']; actionUrl: string; cutoff: string; status: AttendOption['status']; priceStatus: AttendOption['price_status']; language: string };
const blank = (mode: 'in_person' | 'online'): Row => ({ on: false, registration: mode === 'in_person' ? 'walk_in' : 'required', actionUrl: '', cutoff: '', status: 'scheduled', priceStatus: 'unknown', language: '' });
const toLocalInput = (iso: string | null, tz: string) => {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

export function AttendEditor({ eventId, timezone, laterDates = 0 }: { eventId: string; timezone: string; laterDates?: number }) {
  const { t, errorText, toast } = useApp();
  const [rows, setRows] = useState<Record<'in_person' | 'online', Row> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Each date keeps its own options (a per-date override); applying to later dates is an explicit choice.
  const [future, setFuture] = useState(false);
  useEffect(() => {
    get<{ event: { attendance_options?: AttendOption[] } }>(`/events/${eventId}`).then((d) => {
      const next = { in_person: blank('in_person'), online: blank('online') };
      for (const o of d.event.attendance_options ?? []) next[o.mode] = { on: true, registration: o.registration, actionUrl: o.action_url ?? '', cutoff: toLocalInput(o.cutoff_at, o.cutoff_tz ?? timezone), status: o.status, priceStatus: o.price_status, language: o.language ?? '' };
      setRows(next);
    }).catch(() => setRows({ in_person: blank('in_person'), online: blank('online') }));
  }, [eventId, timezone]);
  if (!rows) return null;
  const upd = (m: 'in_person' | 'online', patch: Partial<Row>) => setRows({ ...rows, [m]: { ...rows[m], ...patch } });

  async function save() {
    setBusy(true); setErr(null);
    try {
      const options = (['in_person', 'online'] as const).filter((m) => rows![m].on).map((m) => {
        const r = rows![m];
        const withCutoff = r.cutoff && (r.registration === 'required' || r.registration === 'optional');
        return { mode: m, registration: r.registration, actionUrl: r.actionUrl.trim() || null, status: r.status, priceStatus: r.priceStatus, language: r.language.trim() || null,
          cutoffAt: withCutoff ? localInputToIso(r.cutoff, timezone) : null, cutoffTz: withCutoff ? timezone : null };
      });
      const res = await put<{ applied: number; skipped: string[] }>(`/organize/events/${eventId}/attendance-options`, { options, ...(future ? { scope: 'future' } : {}) });
      toast(future ? t('attend.savedSeries', { n: res.applied, s: res.skipped.length } as any) : t('attend.saved'));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <section className="card p-5 flex flex-col gap-4 mb-8" aria-labelledby="attend-edit-h">
      <div><h2 id="attend-edit-h" className="text-[20px] font-bold">{t('attend.title')}</h2><p className="hint">{t('attend.editHint')}</p></div>
      {(['in_person', 'online'] as const).map((m) => { const r = rows[m]; const id = `ae-${m}`; return (
        <fieldset key={m} className="flex flex-col gap-2 border-t border-line pt-3">
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={r.on} onChange={(e) => upd(m, { on: e.target.checked })} />{t(`attend.mode.${m}`)}</label>
          {r.on && <div className="grid sm:grid-cols-2 gap-3">
            <div className="field"><label className="label" htmlFor={`${id}-reg`}>{t('attend.field.registration')}</label>
              <select id={`${id}-reg`} className="input" value={r.registration} onChange={(e) => upd(m, { registration: e.target.value as Row['registration'] })}>
                {(m === 'in_person' ? ['walk_in', 'required', 'optional', 'unknown'] : ['required', 'optional', 'unknown']).map((v) => <option key={v} value={v}>{t(`attend.reg.${v}`)}</option>)}
              </select></div>
            <div className="field"><label className="label" htmlFor={`${id}-status`}>{t('attend.field.status')}</label>
              <select id={`${id}-status`} className="input" value={r.status} onChange={(e) => upd(m, { status: e.target.value as Row['status'] })}>
                {['scheduled', 'full', 'closed', 'cancelled'].map((v) => <option key={v} value={v}>{t(`attend.status.${v}`)}</option>)}
              </select></div>
            <div className="field sm:col-span-2"><label className="label" htmlFor={`${id}-url`}>{t('attend.field.action_url')}</label>
              <input id={`${id}-url`} className="input" type="url" inputMode="url" placeholder="https://" maxLength={2048} value={r.actionUrl} onChange={(e) => upd(m, { actionUrl: e.target.value })} aria-describedby={`${id}-url-h`} />
              <p id={`${id}-url-h`} className="hint">{t('attend.urlHint')}</p></div>
            {(r.registration === 'required' || r.registration === 'optional') && <div className="field"><label className="label" htmlFor={`${id}-cut`}>{t('attend.field.cutoff_at')}</label>
              <input id={`${id}-cut`} className="input" type="datetime-local" value={r.cutoff} onChange={(e) => upd(m, { cutoff: e.target.value })} aria-describedby={`${id}-cut-h`} />
              <p id={`${id}-cut-h`} className="hint">{t('attend.cutoffHint', { tz: timezone } as any)}</p></div>}
            <div className="field"><label className="label" htmlFor={`${id}-price`}>{t('attend.field.price_status')}</label>
              <select id={`${id}-price`} className="input" value={r.priceStatus} onChange={(e) => upd(m, { priceStatus: e.target.value as Row['priceStatus'] })}>
                <option value="unknown">{t('attend.priceUnknown')}</option><option value="free">{t('attend.free')}</option><option value="paid">{t('attend.paid')}</option>
              </select></div>
            <div className="field"><label className="label" htmlFor={`${id}-lang`}>{t('attend.field.language')}</label>
              <input id={`${id}-lang`} className="input" maxLength={12} placeholder="pt" value={r.language} onChange={(e) => upd(m, { language: e.target.value })} /></div>
          </div>}
        </fieldset>
      ); })}
      {err && <p className="text-danger text-[14px]" role="alert">{err}</p>}
      {laterDates > 0 && <label className="check"><input type="checkbox" checked={future} onChange={(e) => setFuture(e.target.checked)} />{t('attend.applyFuture')}</label>}
      <button type="button" className="btn btn-primary self-start" disabled={busy} onClick={save}>{t('attend.save')}</button>
    </section>
  );
}
