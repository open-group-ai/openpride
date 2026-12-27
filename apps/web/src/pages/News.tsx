import { Link, useSearchParams } from 'react-router';
import { ExternalLink, Newspaper, Sparkles } from 'lucide-react';
import { NEWS_TOPICS } from '@openpride/shared';
import { qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtRelative } from '../lib/format';
import type { NewsItem } from '../lib/types';
import { ExploreNav } from '../components/ExploreNav';
import { SourceCover } from '../components/SourceCover';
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

/** Headline first. The summary and the original link live on the story page. */
export function NewsCard({ n, lead = false }: { n: NewsItem; lead?: boolean }) {
  const { locale } = useApp();
  return (
    <article className={`card h-full overflow-hidden relative flex flex-col hover:border-sub/40 transition-colors ${lead ? 'md:grid md:grid-cols-2' : 'max-sm:flex-row'}`}>
      <SourceCover name={n.source_name} large={lead} className={lead ? '' : 'max-sm:w-[104px] max-sm:shrink-0 max-sm:p-3'} />
      <div className={`flex flex-1 flex-col gap-3 ${lead ? 'p-5 sm:p-8 md:min-h-[240px] md:justify-center' : 'p-4'}`}>
        <NewsFlags n={n} />
        <h2 className={`font-bold leading-snug [overflow-wrap:anywhere] ${lead ? 'text-[22px] sm:text-[28px]' : 'text-[17px] line-clamp-4'}`}><Link to={`/news/${n.id}`} className="after:absolute after:inset-0">{n.title}</Link></h2>
        <time dateTime={n.published_at} className={`text-sub text-[13px] ${lead ? '' : 'mt-auto'}`}>{fmtRelative(n.published_at, locale)}</time>
      </div>
    </article>
  );
}

export default function News() {
  const { t } = useApp();
  useDocumentTitle(t('news.title'));
  const [sp, setSp] = useSearchParams();
  const topic = sp.get('topic') ?? ''; const kind = sp.get('kind') ?? ''; const region = sp.get('region') ?? '';
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const res = useQuery<{ news: NewsItem[] }>(`/news${qs({ topic, kind, region, limit: 40 })}`);
  return (
    <div className="container-op">
      <ExploreNav />
      <PageHeader title={t('news.title')} subtitle={t('news.subtitle')} actions={<Link to="/news/sources" className="btn btn-outline btn-sm">{t('news.sourcesLink')}</Link>} />
      <div className="flex flex-col gap-3 mb-5">
        <div className="tabbar" role="group" aria-label={t('news.topic')}>
          <button type="button" className="chip" aria-pressed={!topic} onClick={() => set('topic', '')}>{t('common.all')}</button>
          {NEWS_TOPICS.map((tp) => <button key={tp} type="button" className="chip" aria-pressed={topic === tp} onClick={() => set('topic', tp)}>{t(`news.topics.${tp}`)}</button>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex items-center gap-2 text-[14px]"><span className="label">{t('news.region')}</span>
            <select className="input !w-auto" value={region} onChange={(e) => set('region', e.target.value)}>
              <option value="">{t('common.all')}</option>
              {['pt', 'es', 'eu', 'global'].map((r) => <option key={r} value={r}>{t(`news.regions.${r}`)}</option>)}
            </select></label>
        </div>
      </div>
      <Async q={res}>
        {(d) => d.news.length ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.news.map((n, i) => <li key={n.id} className={i === 0 ? 'sm:col-span-2 lg:col-span-3' : ''}><NewsCard n={n} lead={i === 0} /></li>)}</ul>
        ) : <Empty icon={<Newspaper size={28} />} title={t('news.empty')} body={t('news.emptyBody')} action={<Link to="/news/sources" className="btn btn-outline">{t('news.sourcesLink')}</Link>} />}
      </Async>
    </div>
  );
}
