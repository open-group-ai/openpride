import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Bookmark, BookmarkCheck, ListChecks } from 'lucide-react';
import type { PracticalField, PracticalSummary } from '@openpride/shared/src/practical.ts';
import { post, put } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction } from '../../lib/hooks';
import { fmtRange, presetRange } from '../../lib/format';
import { track } from '../../lib/analytics';
import type { AccessQuestions, EventItem } from '../../lib/types';
import { priceLabel } from '../../components/EventCard';
import { AskAccess, NextAction, StatusIcon } from '../../components/BeforeYouGo';
import { NeedsPicker } from '../Compare';
import { Spinner } from '../../components/ui';

type Match = { event: EventItem & { practical: PracticalSummary }; criteria: { field: PracticalField; status: PracticalSummary['fields'][number]['status']; match: 'match' | 'uncertain' }[]; matched: number; uncertain: number; access?: AccessQuestions };
type Result = { source: 'rules'; considered: number; excluded: number; matches: Match[] };

function dayAfter(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return presetRange('today', date).from!;
}

/**
 * "Find options I can attend": rules-based shortlist over published events. Needs are kept in component state and sent
 * only in the POST body; they never enter the URL, storage, analytics or a model prompt.
 */
export function ShortlistPanel({ initialCity }: { initialCity?: string }) {
  const { t, locale, user, errorText } = useApp();
  const [needs, setNeeds] = useState<PracticalField[]>([]);
  const [city, setCity] = useState(initialCity ?? '');
  const [from, setFrom] = useState(() => dayAfter(0));
  const [to, setTo] = useState(() => dayAfter(30));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const { run, pending } = useAction();

  // A response only describes the criteria present when the request started.
  const request = useRef(0);
  function invalidate() {
    request.current++;
    setBusy(false);
    setErr(null);
    setRes(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!needs.length) { setErr(t('practical.shortlistNeedOne')); return; }
    const id = ++request.current;
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await post<Result>('/discover/shortlist', { needs, ...(city.trim() ? { city: city.trim() } : {}), from, to });
      if (request.current !== id) return;
      setRes(r); track('shortlist_shown');
    } catch (x: any) {
      if (request.current === id) setErr(x?.status === 404 ? t('practical.unavailable') : errorText(x));
    } finally {
      if (request.current === id) setBusy(false);
    }
  }
  async function save(id: string) {
    if (await run(id, () => put(`/me/saved/event/${id}`), t('event.savedToast'))) { setSaved((s) => new Set(s).add(id)); track('shortlist_saved'); }
  }

  return (
    <section className="card p-5" aria-labelledby="sl-h" data-testid="shortlist">
      <h2 id="sl-h" className="text-[20px] font-bold flex items-center gap-2"><ListChecks size={20} className="text-accent" aria-hidden />{t('practical.shortlistTitle')}</h2>
      <p className="text-[14px] text-sub mt-1">{t('practical.shortlistIntro')}</p>
      <form className="mt-4 flex flex-col gap-4" onSubmit={submit} noValidate>
        <NeedsPicker value={needs} onChange={(v) => { invalidate(); setNeeds(v); }} legend={t('practical.whatMatters')} />
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
          <div><label htmlFor="sl-city" className="label">{t('practical.shortlistCity')}</label><input id="sl-city" className="input" maxLength={80} value={city} onChange={(e) => { invalidate(); setCity(e.target.value); }} autoComplete="address-level2" />
            <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label={t('practical.shortlistCity')}>{['Lisboa', 'Porto'].map((c) => <button key={c} type="button" className="chip" aria-pressed={city === c} onClick={() => { invalidate(); setCity(city === c ? '' : c); }}>{c}</button>)}</div></div>
          <div><label htmlFor="sl-from" className="label">{t('practical.shortlistFrom')}</label><input id="sl-from" type="date" className="input min-w-0" value={from} onChange={(e) => { invalidate(); setFrom(e.target.value); }} /></div>
          <div><label htmlFor="sl-to" className="label">{t('practical.shortlistTo')}</label><input id="sl-to" type="date" className="input min-w-0" value={to} min={from} onChange={(e) => { invalidate(); setTo(e.target.value); }} /></div>
        </div>
        {err && <p className="notice notice-danger" role="alert">{err}</p>}
        <button className="btn btn-primary self-start" disabled={busy}>{busy ? <Spinner label={t('common.loading')} /> : t('practical.shortlistRun')}</button>
      </form>
      <div aria-live="polite" className="mt-5">
        {res && (
          <>
            {res.considered > 0 && <p className="text-[14px] text-sub">{t('practical.shortlistResult', { n: res.matches.length, total: res.considered })}</p>}
            {res.excluded > 0 && <p className="text-[14px] text-sub">{t('practical.shortlistExcluded', { n: res.excluded })}</p>}
            {res.matches.length === 0 ? <p className="mt-1 font-semibold">{t(res.considered ? 'practical.shortlistNone' : 'practical.shortlistEmpty')}</p> : (
              <ol className="mt-3 flex flex-col gap-3">
                {res.matches.map((m) => (
                  <li key={m.event.id} className="border border-line rounded-[14px] p-4 flex flex-col gap-2 min-w-0">
                    <h3 className="font-bold text-[16px] break-words"><Link to={`/events/${m.event.slug}`} className="link">{m.event.title}</Link></h3>
                    <p className="text-[14px] text-sub">{fmtRange(m.event.starts_at, m.event.ends_at, locale, m.event.timezone)} · {m.event.venue_name || m.event.city} · {priceLabel(m.event, locale, t)}</p>
                    <ul className="flex flex-col gap-1 text-[14px]">
                      {m.criteria.map((c) => (
                        <li key={c.field} className="flex flex-wrap items-center gap-2">
                          <StatusIcon s={c.status} size={16} />
                          <span>{t(`practical.field.${c.field}`)}</span>
                          {c.match === 'match' ? <span className="badge badge-ok">{t('practical.matchYes')}</span> : (
                            <>
                              <span className="badge badge-warn">{t('practical.matchUnsure')}</span>
                              {c.status !== 'unknown' && <span>{t(`practical.status.${c.status}`)}</span>}
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-3 mt-1">
                      <Link to={`/events/${m.event.slug}`} className="btn btn-sm btn-outline">{t('practical.openEvent')}</Link>
                      {user && (saved.has(m.event.id)
                        ? <span className="inline-flex items-center gap-1 text-[14px] text-ok" role="status"><BookmarkCheck size={16} aria-hidden />{t('practical.savedToMyLife')}</span>
                        : <button type="button" className="btn btn-sm btn-outline" disabled={pending === m.event.id} onClick={() => save(m.event.id)}><Bookmark size={16} aria-hidden />{t('practical.saveToMyLife')}</button>)}
                      {m.uncertain > 0 && <NextAction p={m.event.practical} className="text-[14px]" />}
                    </div>
                    {m.access?.canAsk && <AskAccess p={{ ...m.event.practical, fields: m.event.practical.fields.filter((f) => needs.includes(f.field)) }} eventId={m.event.id} access={m.access}
                      onAsked={(access) => setRes((r) => r && { ...r, matches: r.matches.map((x) => (x.event.id === m.event.id ? { ...x, access } : x)) })} />}
                  </li>
                ))}
              </ol>
            )}
            {user && res.matches.length > 0 && <p className="hint mt-3">{t('practical.planHint')}</p>}
          </>
        )}
      </div>
    </section>
  );
}
