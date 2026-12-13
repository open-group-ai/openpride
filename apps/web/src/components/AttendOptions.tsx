import { useEffect, useState } from 'react';
import { ExternalLink, Globe2, MapPin } from 'lucide-react';
import { ApiError, del, get, put } from '../lib/api';
import { useApp } from '../lib/app';
import { fmtDateTime } from '../lib/format';

/* Ways to attend (OP-EVO-2026-12-09-03 §3). OpenPride describes the host's options and links to the host's public page.
   It never holds a seat or a room link, and the member's choice is private (owner-only, never shown to anyone else). */
export type AttendOption = {
  mode: 'in_person' | 'online'; registration: 'required' | 'optional' | 'walk_in' | 'unknown'; action_url: string | null;
  cutoff_at: string | null; cutoff_tz: string | null; status: 'scheduled' | 'cancelled' | 'full' | 'closed';
  price_status: 'free' | 'paid' | 'unknown'; cost_min: number | null; currency: string | null; language: string | null; access_note: string | null;
};
type Choice = { mode: 'in_person' | 'online'; revision: number; changes: { field: string; from: unknown; to: unknown }[] } | null;

/** The viewer's own zone, read locally for display only: never sent, stored or put in a link. */
const viewerZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } };

export function AttendOptions({ eventId, startsAt, eventTz, format, options, withdrawn = [] }: { eventId: string; startsAt: string; eventTz: string; format: string; options: AttendOption[]; withdrawn?: { mode: 'in_person' | 'online' }[] }) {
  const { t, locale, user, errorText } = useApp();
  const [choice, setChoice] = useState<Choice>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const vz = viewerZone();
  useEffect(() => {
    if (!user || !options.length) return;
    get<{ choice: Choice }>(`/me/event-options/${eventId}`).then((r) => setChoice(r.choice)).catch(() => {});
  }, [user, eventId, options.length]);
  if ((format === 'unknown' && !withdrawn.length) || (!options.length && !withdrawn.length && format === 'in_person')) return null;

  async function choose(mode: 'in_person' | 'online' | null) {
    setBusy(true); setErr(null);
    try {
      if (mode === null) { await del(`/me/event-options/${eventId}${choice ? `?revision=${choice.revision}` : ''}`); setChoice(null); }
      else setChoice((await put<{ choice: Choice }>(`/me/event-options/${eventId}`, { mode, ...(choice ? { revision: choice.revision } : {}) })).choice);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'stale') { setChoice((e.body as any).choice ?? null); setErr(t('attend.stale')); } else setErr(errorText(e));
    } finally { setBusy(false); }
  }
  const reg = (o: AttendOption) => t(`attend.reg.${o.registration}`);
  const price = (o: AttendOption) => o.price_status === 'free' ? t('attend.free') : o.price_status === 'paid' && o.cost_min != null && o.currency
    ? new Intl.NumberFormat(locale, { style: 'currency', currency: o.currency }).format(o.cost_min) : o.price_status === 'paid' ? t('attend.paid') : t('event.checkPrice');

  return (
    <section className="card p-5 flex flex-col gap-3" aria-labelledby="attend-h">
      <div>
        <h2 id="attend-h" className="text-[17px] font-bold">{t('attend.title')}</h2>
        <p className="text-[13px] text-sub">{t(`attend.format.${format}`)}</p>
        {vz && vz !== eventTz && <p className="text-[13px] text-sub">{t('attend.yourTime', { time: fmtDateTime(startsAt, locale, vz) } as any)}</p>}
      </div>
      {choice && choice.changes.length > 0 && <div className="notice notice-warn text-[14px]" role="status">
        <p className="font-semibold">{t('attend.changed')}</p>
        <ul className="list-disc pl-5">{choice.changes.map((c) => <li key={c.field}>{t(`attend.field.${c.field}`)}: {fmtChange(c.from, locale, t)} → {fmtChange(c.to, locale, t)}</li>)}</ul>
      </div>}
      {withdrawn.map((w) => <p key={w.mode} className="notice text-[14px] flex items-center gap-1.5" role="status">{w.mode === 'online' ? <Globe2 size={15} aria-hidden /> : <MapPin size={15} aria-hidden />}{t(`attend.withdrawnNote.${w.mode}`)}</p>)}
      <ul className="flex flex-col gap-3">
        {options.map((o) => (
          <li key={o.mode} className="flex flex-col gap-1 text-[14px]">
            <p className="font-semibold flex items-center gap-1.5">{o.mode === 'online' ? <Globe2 size={15} aria-hidden /> : <MapPin size={15} aria-hidden />}{t(`attend.mode.${o.mode}`)}
              {o.status !== 'scheduled' && <span className={`badge ${o.status === 'cancelled' ? 'badge-danger' : 'badge-warn'}`}>{t(`attend.status.${o.status}`)}</span>}</p>
            <p className="text-sub">{reg(o)} · {price(o)}{o.language ? ` · ${o.language.toUpperCase()}` : ''}</p>
            {o.cutoff_at && <p className="text-sub">{t('attend.cutoff', { time: fmtDateTime(o.cutoff_at, locale, vz ?? o.cutoff_tz ?? eventTz) } as any)}</p>}
            {o.access_note && <p className="text-sub">{o.access_note}</p>}
            {o.action_url && o.status !== 'cancelled' && <a href={o.action_url} target="_blank" rel="noopener noreferrer nofollow" className="link inline-flex items-center gap-1 self-start">
              {t('attend.hostPage')}<ExternalLink size={13} aria-hidden /></a>}
          </li>
        ))}
      </ul>
      {user && (choice || options.some(o => o.status !== 'cancelled')) && <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="text-[14px] font-semibold">{t('attend.myChoice')}</legend>
        <div className="flex flex-wrap gap-2">
          {options.filter((o) => o.status !== 'cancelled' || choice?.mode === o.mode).map((o) => (
            <button key={o.mode} type="button" className={`btn btn-sm ${choice?.mode === o.mode ? 'btn-primary' : 'btn-outline'}`} aria-pressed={choice?.mode === o.mode}
              disabled={o.status === 'cancelled'} onClick={() => choose(o.mode)}>{t(`attend.choose.${o.mode}`)}</button>
          ))}
          {choice && <button type="button" className="btn btn-sm btn-ghost" onClick={() => choose(null)}>{t('attend.clear')}</button>}
        </div>
        <p className="hint">{t('attend.privateHint')}</p>
        {err && <p className="text-danger text-[13px]" role="alert">{err}</p>}
      </fieldset>}
      <p className="hint">{t('attend.hostHint')}</p>
    </section>
  );
}

function fmtChange(v: unknown, locale: string, t: (k: string) => string): string {
  if (v == null) return t('attend.none');
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDateTime(v, locale, viewerZone());
  if (typeof v === 'string' && ['scheduled', 'cancelled', 'full', 'closed', 'removed', 'withdrawn'].includes(v)) return t(`attend.status.${v}`);
  if (typeof v === 'string' && ['required', 'optional', 'walk_in', 'unknown'].includes(v)) return t(`attend.reg.${v}`);
  return String(v);
}
