import { Link, useSearchParams } from 'react-router';
import { ExternalLink, Newspaper, Sparkles } from 'lucide-react';
import { NEWS_KINDS, NEWS_TOPICS } from '@openpride/shared';
import { qs } from '../lib/api';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDate } from '../lib/format';
import type { NewsItem } from '../lib/types';
import { Async, Empty, PageHeader } from '../components/ui';

export function summaryFor(n: NewsItem, locale: string) {
  const tr = n.summary_translations ?? {};
  return tr[locale] ?? tr[locale.slice(0, 2)] ?? n.summary;
}

export function AiSummary({ n }: { n: NewsItem }) {
  const { t, locale } = useApp();
  const s = summaryFor(n, locale);
  if (!s) return null;
  return (
    <div className="rounded-[14px] bg-bg2 border border-line p-3 text-[14px]">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-sub mb-1"><Sparkles size={13} aria-hidden />{t('news.aiSummary')}</p>
      <p>{s}</p>
      <a href={n.url} target="_blank" rel="noopener noreferrer" className="link text-[13px] mt-1 inline-flex items-center gap-1">{t('news.readOriginal', { source: n.source_name })}<ExternalLink size={12} aria-hidden /></a>
    </div>
  );
}

export function NewsCard({ n }: { n: NewsItem }) {
  const { t, locale } = useApp();
  return (
    <article className="card p-5 flex flex-col gap-2">
      <p className="text-[13px] flex flex-wrap items-center gap-x-2 gap-y-1">
        <a href={n.source_homepage} target="_blank" rel="noopener noreferrer" className="font-bold text-ink hover:underline">{n.source_name}</a>
        <span className="text-sub">· <time dateTime={n.published_at}>{fmtDate(n.published_at, locale)}</time></span>
        <span className={`badge ${n.kind === 'opinion' ? 'badge-warn' : ''}`}>{t(`news.kinds.${n.kind}`)}</span>
        {n.status === 'retracted' && <span className="badge badge-danger">{t('news.retracted')}</span>}
        {!!n.corrections && <span className="badge badge-warn">{t('news.corrected', { n: n.corrections })}</span>}
      </p>
      <h2 className="text-[18px] font-bold leading-snug"><Link to={`/news/${n.id}`} className="hover:underline">{n.title}</Link></h2>
      {n.excerpt && !summaryFor(n, locale) && <p className="text-[14px] text-sub line-clamp-3">{n.excerpt}</p>}
      <AiSummary n={n} />
      <div className="flex flex-wrap gap-1.5">{n.topics.map((tp) => <span key={tp} className="badge">{(NEWS_TOPICS as readonly string[]).includes(tp) ? t(`news.topics.${tp}`) : tp}</span>)}</div>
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
      <PageHeader title={t('news.title')} subtitle={t('news.subtitle')} actions={<Link to="/news/sources" className="btn btn-outline btn-sm">{t('news.sourcesLink')}</Link>} />
      <div className="flex flex-col gap-3 mb-5">
        <div className="tabbar" role="group" aria-label={t('news.topic')}>
          <button type="button" className="chip" aria-pressed={!topic} onClick={() => set('topic', '')}>{t('common.all')}</button>
          {NEWS_TOPICS.map((tp) => <button key={tp} type="button" className="chip" aria-pressed={topic === tp} onClick={() => set('topic', tp)}>{t(`news.topics.${tp}`)}</button>)}
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex items-center gap-2 text-[14px]"><span className="label">{t('news.kind')}</span>
            <select className="input !w-auto" value={kind} onChange={(e) => set('kind', e.target.value)}>
              <option value="">{t('common.all')}</option>
              {NEWS_KINDS.map((k) => <option key={k} value={k}>{t(`news.kinds.${k}`)}</option>)}
            </select></label>
          <label className="flex items-center gap-2 text-[14px]"><span className="label">{t('news.region')}</span>
            <select className="input !w-auto" value={region} onChange={(e) => set('region', e.target.value)}>
              <option value="">{t('common.all')}</option>
              {['pt', 'es', 'eu', 'global'].map((r) => <option key={r} value={r}>{t(`news.regions.${r}`)}</option>)}
            </select></label>
        </div>
      </div>
      <p className="notice mb-5 text-[14px]">{t('news.policy')}</p>
      <Async q={res}>
        {(d) => d.news.length ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{d.news.map((n) => <li key={n.id}><NewsCard n={n} /></li>)}</ul>
        ) : <Empty icon={<Newspaper size={28} />} title={t('news.empty')} body={t('news.emptyBody')} action={<Link to="/news/sources" className="btn btn-outline">{t('news.sourcesLink')}</Link>} />}
      </Async>
    </div>
  );
}
