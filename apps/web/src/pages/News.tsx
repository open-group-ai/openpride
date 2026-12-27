import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ExternalLink, Newspaper, Sparkles } from 'lucide-react';
import { NEWS_TOPICS } from '@openpride/shared';
import { qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtRelative } from '../lib/format';
import type { NewsItem } from '../lib/types';
import { ExploreNav } from '../components/ExploreNav';
import { OrgLogo } from '../components/OrgLogo';
import { Async, Empty, PageHeader } from '../components/ui';

export function summaryFor(n: NewsItem, locale: string) {
  const tr = n.summary_translations ?? {};
  return tr[locale] ?? tr[locale.slice(0, 2)] ?? n.summary;
}

export function AiSummary({ n, clamp = false }: { n: NewsItem; clamp?: boolean }) {
  const { t, locale } = useApp();
  const s = summaryFor(n, locale);
  if (!s) return null;
  return (
    <div className="text-[14px] text-sub">
      <p className={clamp ? 'line-clamp-3' : undefined}><span className="badge mr-1.5 align-[1px]"><Sparkles size={12} aria-hidden />{t('news.aiSummary')}</span>{s}</p>
      {!clamp && <a href={n.url} target="_blank" rel="noopener noreferrer" className="link text-[13px] mt-2 inline-flex items-center gap-1">{t('news.readOriginal', { source: n.source_name })}<ExternalLink size={12} aria-hidden /></a>}
    </div>
  );
}

function NewsFlags({ n }: { n: NewsItem }) {
  const { t } = useApp();
  if (n.kind === 'reporting' && n.status !== 'retracted' && !n.corrections) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {n.kind !== 'reporting' && <span className={`badge ${n.kind === 'opinion' ? 'badge-warn' : ''}`}>{t(`news.kinds.${n.kind}`)}</span>}
      {n.status === 'retracted' && <span className="badge badge-danger">{t('news.retracted')}</span>}
      {!!n.corrections && <span className="badge badge-warn">{t('news.corrected', { n: n.corrections })}</span>}
    </span>
  );
}

/** Who published it, then the headline. The summary and the original link live on the story page. */
export function NewsCard({ n, lead = false }: { n: NewsItem; lead?: boolean }) {
  const { locale } = useApp();
  const text = lead ? summaryFor(n, locale) : null;
  return (
    <article className={`card group relative h-full transition-[border-color,box-shadow] hover:border-accent-line hover:shadow-card ${lead ? 'overflow-hidden md:grid md:grid-cols-[1fr_300px]' : ''}`}>
      <div className={`flex h-full flex-col ${lead ? 'gap-4 p-5 sm:p-9 md:justify-center' : 'gap-3 p-4 sm:p-5'}`}>
        <p className="flex items-center gap-2.5 text-[13px] text-sub">
          <OrgLogo url={n.source_homepage} name={n.source_name} size={32} className={lead ? 'md:hidden' : ''} />
          <span className="min-w-0"><span className="block truncate font-semibold text-ink leading-tight">{n.source_name}</span><time dateTime={n.published_at} className="block leading-tight mt-0.5">{fmtRelative(n.published_at, locale)}</time></span>
        </p>
        <h2 className={`font-bold leading-snug text-pretty [overflow-wrap:anywhere] ${lead ? 'text-[24px] sm:text-[34px] sm:leading-[1.15]' : 'text-[17px] line-clamp-4'}`}>
          <Link to={`/news/${n.id}`} className="after:absolute after:inset-0 group-hover:text-accent transition-colors">{n.title}</Link>
        </h2>
        {text && <p className="text-[16px] text-sub line-clamp-2 max-w-[60ch]">{text}</p>}
        <NewsFlags n={n} />
      </div>
      {lead && <div className="hidden md:flex items-center justify-center bg-accent-soft"><OrgLogo url={n.source_homepage} name={n.source_name} size={132} className="shadow-card" /></div>}
    </article>
  );
}

/** Tap a publisher to see only its stories. Built from the stories on the page, so no choice comes up empty. */
function SourcePicker({ all, value, onPick }: { all: NewsItem[]; value: string; onPick: (name: string) => void }) {
  const { t } = useApp();
  const sources = [...new Map(all.map((n) => [n.source_name, n.source_homepage]))];
  if (sources.length < 2) return null;
  return (
    <ul aria-label={t('news.sourcesTitle')} className="flex gap-1 overflow-x-auto snap-x -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 mb-5">
      {sources.map(([name, home]) => (
        <li key={name} className="snap-start shrink-0">
          <button type="button" aria-pressed={value === name} onClick={() => onPick(value === name ? '' : name)}
            className="group w-[92px] rounded-[18px] px-1 py-2.5 flex flex-col items-center gap-2 cursor-pointer transition-colors hover:bg-bg2 aria-pressed:bg-accent-soft">
            <OrgLogo url={home} name={name} size={56} className="group-aria-pressed:ring-2 group-aria-pressed:ring-accent" />
            <span className="w-full truncate text-center text-[12px] font-semibold text-sub group-aria-pressed:text-accent">{name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The lead story and four rows of three. */
const PAGE = 13;

export default function News() {
  const { t } = useApp();
  useDocumentTitle(t('news.title'));
  const [sp, setSp] = useSearchParams();
  const topic = sp.get('topic') ?? ''; const kind = sp.get('kind') ?? ''; const region = sp.get('region') ?? '';
  const [source, setSource] = useState('');
  const [shown, setShown] = useState(PAGE);
  const pick = (name: string) => { setSource(name); setShown(PAGE); };
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); pick(''); setSp(n, { replace: true }); };
  const res = useQuery<{ news: NewsItem[] }>(`/news${qs({ topic, kind, region, limit: 40 })}`);
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('news.title')} subtitle={t('news.subtitle')} />
      <div className="flex flex-col gap-3 mb-4 md:flex-row md:items-center md:justify-between">
        <div className="tabbar" role="group" aria-label={t('news.topic')}>
          <button type="button" className="chip" aria-pressed={!topic} onClick={() => set('topic', '')}>{t('common.all')}</button>
          {NEWS_TOPICS.map((tp) => <button key={tp} type="button" className="chip" aria-pressed={topic === tp} onClick={() => set('topic', tp)}>{t(`news.topics.${tp}`)}</button>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex items-center gap-2 text-[14px]"><span className="label text-sub">{t('news.region')}</span>
            <select className="input !w-auto" value={region} onChange={(e) => set('region', e.target.value)}>
              <option value="">{t('common.all')}</option>
              {['pt', 'es', 'eu', 'global'].map((r) => <option key={r} value={r}>{t(`news.regions.${r}`)}</option>)}
            </select></label>
        </div>
      </div>
      <Async q={res}>
        {(d) => { const list = d.news.filter((n) => !source || n.source_name === source); return d.news.length ? (<>
          <SourcePicker all={d.news} value={source} onPick={pick} />
          <ul className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.slice(0, shown).map((n, i) => <li key={n.id} className={i === 0 ? 'sm:col-span-2 lg:col-span-3' : ''}><NewsCard n={n} lead={i === 0} /></li>)}</ul>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {list.length > shown && <button type="button" className="btn btn-outline" onClick={() => setShown(shown + PAGE - 1)}>{t('common.showMore')}</button>}
            <Link to="/news/sources" className="btn btn-ghost">{t('news.sourcesLink')}</Link>
          </div>
        </>) : <Empty icon={<Newspaper size={28} />} title={t('news.empty')} body={t('news.emptyBody')} action={<Link to="/news/sources" className="btn btn-outline">{t('news.sourcesLink')}</Link>} />; }}
      </Async>
    </div>
  );
}
