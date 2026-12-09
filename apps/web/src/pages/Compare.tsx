import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Columns3, ExternalLink, X } from 'lucide-react';
import { PRACTICAL_COMPARE_MAX, PRACTICAL_FIELDS, matchFor, type PracticalField } from '@openpride/shared/src/practical.ts';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtRange } from '../lib/format';
import { setCompare, toggleCompare, useCompare } from '../lib/compare';
import { track } from '../lib/analytics';
import type { EventItem, PracticalSummary } from '../lib/types';
import { priceLabel } from '../components/EventCard';
import { Empty, ErrorState, Loading, PageHeader } from '../components/ui';
import { NextAction, StatusIcon } from '../components/BeforeYouGo';

type Row = EventItem & { practical: PracticalSummary };

/** Add/remove an event from the session compare tray (ids only). */
export function CompareToggle({ id }: { id: string }) {
  const { t, toast } = useApp();
  const ids = useCompare();
  const on = ids.includes(id);
  return (
    <>
      <button type="button" className="btn btn-sm btn-outline" aria-pressed={on} onClick={() => { if (toggleCompare(id) === 'full') toast(t('practical.compareFull'), 'error'); }}>
        <Columns3 size={16} aria-hidden />{on ? t('practical.inCompare') : t('practical.compare')}
      </button>
      {ids.length > 0 && <Link to={`/compare?ids=${ids.join(',')}`} className="btn btn-sm btn-dark">{t('practical.compareGo', { n: ids.length })}</Link>}
    </>
  );
}

/** Practical-need picker; state lives only in the component (never in the URL, storage or analytics). */
export function NeedsPicker({ value, onChange, legend, hint }: { value: PracticalField[]; onChange: (v: PracticalField[]) => void; legend: string; hint?: string }) {
  const { t } = useApp();
  return (
    <fieldset>
      <legend className="label">{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="flex flex-wrap gap-2 mt-2">
        {PRACTICAL_FIELDS.map((f) => (
          <label key={f} className="chip cursor-pointer has-[:checked]:bg-ink has-[:checked]:text-bg min-h-[44px]">
            <input type="checkbox" className="mr-1.5 accent-current" checked={value.includes(f)} onChange={(e) => onChange(e.target.checked ? [...value, f] : value.filter((x) => x !== f))} />
            {t(`practical.field.${f}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function Compare() {
  const { t, locale } = useApp();
  useDocumentTitle(t('practical.compareTitle'));
  const [sp, setSp] = useSearchParams();
  const tray = useCompare();
  const urlIds = (sp.get('ids') ?? '').split(',').filter(Boolean).slice(0, PRACTICAL_COMPARE_MAX);
  const ids = urlIds.length ? urlIds : tray;
  const [needs, setNeeds] = useState<PracticalField[]>([]);
  const q = useQuery<{ events: Row[]; unavailable: string[] }>(ids.length ? `/events/compare?ids=${ids.join(',')}` : null);
  useEffect(() => { if (ids.length) track('compare_opened'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Opening a shared compare link adopts its ids into this tab's tray; unpublished events drop out.
  useEffect(() => { if (q.data) setCompare(q.data.events.map((e) => e.id)); }, [q.data]);
  // Removing a card updates both the tray and a shared ?ids= link, so the card really disappears.
  const remove = (id: string) => {
    toggleCompare(id);
    const rest = ids.filter((x) => x !== id);
    setSp(rest.length ? { ids: rest.join(',') } : {}, { replace: true });
  };
  const fields = useMemo(() => (needs.length ? PRACTICAL_FIELDS.filter((f) => needs.includes(f)) : PRACTICAL_FIELDS), [needs]);

  return (
    <div className="container-op pb-10">
      <PageHeader title={t('practical.compareTitle')} subtitle={t('practical.compareIntro')} />
      {!ids.length ? <Empty icon={<Columns3 size={28} />} title={t('practical.compareEmpty')} action={<Link to="/discover" className="btn btn-primary">{t('nav.discover')}</Link>} />
        : q.loading && !q.data ? <Loading rows={3} />
        : q.error && !q.data ? <ErrorState error={q.error} onRetry={q.reload} />
        : q.data ? (
          <>
            <NeedsPicker value={needs} onChange={setNeeds} legend={t('practical.whatMatters')} hint={t('practical.whatMattersHint')} />
            {q.data.unavailable.length > 0 && <p className="notice notice-warn mt-4" role="status">{t('practical.compareUnavailable', { n: q.data.unavailable.length })}</p>}
            {q.data.events.length === 0 ? <div className="mt-4"><Empty title={t('practical.compareEmpty')} /></div> : (
              <ul className="mt-5 grid gap-4 grid-cols-1 md:grid-cols-3" aria-label={t('practical.compareTitle')}>
                {q.data.events.map((e) => (
                  <li key={e.id} className="card p-4 flex flex-col gap-3 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold text-[17px] break-words min-w-0"><Link to={`/events/${e.slug}`} className="link">{e.title}</Link></h2>
                      <button type="button" className="btn btn-sm btn-ghost shrink-0" aria-label={t('practical.compareRemove', { title: e.title })} onClick={() => remove(e.id)}><X size={16} aria-hidden /></button>
                    </div>
                    <dl className="text-[14px] flex flex-col gap-1">
                      <div><dt className="sr-only">{t('practical.when')}</dt><dd>{fmtRange(e.starts_at, e.ends_at, locale, e.timezone)}</dd></div>
                      <div><dt className="sr-only">{t('practical.price')}</dt><dd>{t('practical.price')}: {priceLabel(e, locale, t)}</dd></div>
                      <div className="text-sub"><dd>{e.venue_name || e.city || t('attend.placeOnline')}</dd></div>
                    </dl>
                    <ul className="flex flex-col gap-1.5 text-[14px]">
                      {fields.map((f) => {
                        const x = e.practical.fields.find((y) => y.field === f)!;
                        const m = matchFor(x.status);
                        return (
                          <li key={f} className={`flex gap-2 ${needs.includes(f) && m !== 'match' ? 'font-semibold' : ''}`}>
                            <StatusIcon s={x.status} size={16} />
                            <span>{t(`practical.field.${f}`)}: {t(`practical.statusShort.${x.status}`)}</span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="mt-auto flex flex-wrap gap-3 text-[14px]">
                      <NextAction p={e.practical} />
                      {e.source_url && e.practical.nextAction.kind !== 'source' && <a href={e.source_url} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1">{t('practical.askSource')}<ExternalLink size={14} aria-hidden /></a>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
    </div>
  );
}
