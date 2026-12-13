import { useState } from 'react';
import { Link } from 'react-router';
import { priceLabel } from '../../components/EventCard';
import type { AttendOption } from '../../components/AttendOptions';
import { Dialog } from '../../components/ui';
import { ApiError, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { fmtDateTime, fmtMoney } from '../../lib/format';
import type { EventDetail } from '../../lib/types';

type Review = {
  review: string; expiresAt: string;
  event: Omit<EventDetail, 'lat' | 'lng' | 'address_private'> & { revision: number };
  options: (AttendOption & { accessibility: string[] })[];
  facts: { field: string; value: string; note: string; source_label: string; source_url: string | null; expires_at: string | null }[];
  candidates: { id: string; mine: boolean; title: string; slug: string; startsAt: string; city: string | null }[];
};

function Snapshot({ data }: { data: Review }) {
  const { t, locale } = useApp();
  const e = data.event;
  const time = (s: string) => fmtDateTime(s, locale, e.timezone);
  const access = (tags: string[]) => tags.map(k => t(`organize.access.${k}`)).join(', ');
  const rows: [string, string | null][] = [
    [t('organize.event.org'), e.org_name || t('organize.event.personal')],
    [t('common.visibility'), t(`visibility.${e.visibility}`)],
    [t('organize.event.category'), t(`categories.${e.category}`)],
    [t('organize.event.start'), [time(e.starts_at), e.ends_at && time(e.ends_at), e.timezone].filter(Boolean).join(' · ')],
    [t('organize.event.venue'), e.city ? [e.venue_name, e.city, e.country].filter(Boolean).join(', ') : t('attend.onlineOnly')],
    [t('organize.event.sectionPrice'), priceLabel(e, locale, t)],
    [t('organize.event.capacity'), e.capacity == null ? null : String(e.capacity)],
    [t('organize.event.age'), e.age_suitability === 'all' ? t('organize.event.ageAll') : e.age_suitability],
    [t('organize.event.familyFriendly'), e.family_friendly ? t('common.yes') : t('common.unknown')],
    [t('organize.event.alcoholFree'), e.alcohol_free ? t('common.yes') : t('common.unknown')],
    [t('organize.event.languages'), e.languages.join(', ')],
    [t('organize.event.accessibility'), access(e.accessibility) || t('common.unknown')],
    [t('organize.event.sourceUrl'), e.source_url || t('common.unknown')],
    [t('organize.event.ticketUrl'), e.ticket_url],
    [t('organize.event.imageUrl'), e.image_url],
    [t('organize.event.imageAlt'), e.image_alt],
  ];
  return <div className="grid gap-3 text-[15px] [overflow-wrap:anywhere]">
    <p className="notice">{t('organize.event.reviewHint', { n: e.revision, time: fmtDateTime(data.expiresAt, locale) })}</p>
    <h3 className="font-bold">{e.title}</h3>
    {e.summary && <p>{e.summary}</p>}
    {e.description && <p className="whitespace-pre-wrap">{e.description}</p>}
    <dl className="grid gap-2">{rows.map(([name, value]) => value && <div key={name}>
      <dt className="font-semibold">{name}</dt><dd>{value}</dd>
    </div>)}</dl>
    {data.options.map(o => <section key={o.mode} className="border-t border-line pt-3">
      <h4 className="font-bold">{t(`attend.mode.${o.mode}`)}</h4>
      <p>{[t(`attend.status.${o.status}`), t(`attend.reg.${o.registration}`),
        o.price_status === 'free' ? t('event.free') : (o.price_status === 'paid' && o.currency && fmtMoney(o.cost_min, o.currency, locale)) || t('event.checkPrice'),
        o.language, o.cutoff_at && time(o.cutoff_at), access(o.accessibility), o.access_note, o.action_url].filter(Boolean).join(' · ')}</p>
    </section>)}
    {data.facts.map((f, i) => <p key={i}>
      {[t(`practical.field.${f.field}`), t(`practical.editorValue.${f.value}`), f.note, f.source_label, f.source_url,
        f.expires_at && t('watch.expiresOn', { date: time(f.expires_at) })].filter(Boolean).join(' · ')}
    </p>)}
    {data.candidates.length > 0 && <section className="notice notice-warn">
      <h4 className="font-semibold">{t('organize.dupes.title', { n: data.candidates.length })}</h4>
      {data.candidates.map(d => <p key={d.id}>
        <Link className="link" target="_blank" rel="noopener" to={d.mine ? `/organize/events/${d.id}` : `/events/${d.slug}`}>{d.title}</Link>
        {' · '}{[time(d.startsAt), d.city].filter(Boolean).join(' · ')}
      </p>)}
    </section>}
  </div>;
}

export function PublicationReview({ id, reload }: { id: string; reload: () => void }) {
  const { t, toast, errorText } = useApp();
  const [data, setData] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const close = () => { setData(null); setAccepted(false); setProblem(null); };
  const review = async () => {
    if (busy) return;
    setBusy(true);
    try { setData(await post<Review>(`/organize/events/${id}/publication-review`, {})); }
    catch (e) { toast(errorText(e), 'error'); }
    finally { setBusy(false); }
  };
  const publish = async () => {
    if (!accepted || !data || busy) return;
    setBusy(true); setProblem(null);
    try {
      await post(`/organize/events/${id}/publish`, { review: data.review, rightsConfirmed: true });
      close(); toast(t('organize.event.published'), 'ok'); reload();
    } catch (e) {
      if (e instanceof ApiError && [400, 403, 404, 409, 422].includes(e.status)) {
        close(); toast(errorText(e), 'error'); reload();
      } else { setProblem(errorText(e)); }
    } finally { setBusy(false); }
  };
  return <>
    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={review}>
      {busy && !data ? t('common.loading') : t('organize.event.review')}
    </button>
    <Dialog wide open={!!data} onClose={() => { if (!busy) close(); }} title={t('organize.event.review')}
      footer={<>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={close}>{t('common.back')}</button>
        <button type="button" className="btn btn-primary" disabled={!accepted || busy} onClick={publish}>
          {busy ? t('common.loading') : t('organize.event.publish')}
        </button>
      </>}>
      {data && <Snapshot data={data} />}
      <label className="check mt-4">
        <input type="checkbox" checked={accepted} disabled={busy} onChange={e => setAccepted(e.target.checked)} />
        {t('organize.event.reviewRights')}
      </label>
      {problem && <p role="alert">{problem}</p>}
    </Dialog>
  </>;
}
