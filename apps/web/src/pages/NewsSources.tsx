import { Link } from 'react-router';
import { ExternalLink, Rss } from 'lucide-react';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtRelative } from '../lib/format';
import { Async, Empty, PageHeader } from '../components/ui';

type Source = { id: string; name: string; owner: string; homepage: string; type: string; geography: string; language: string; topics: string[]; default_kind: string; reliability_notes: string; access_method: string; last_fetched_at: string | null; healthy: boolean };

export default function NewsSources() {
  const { t, locale } = useApp();
  useDocumentTitle(t('news.sourcesTitle'));
  const q = useQuery<{ sources: Source[] }>('/news-sources');
  return (
    <div className="container-op">
      <PageHeader title={t('news.sourcesTitle')} subtitle={t('news.sourcesSubtitle')} actions={<Link to="/news" className="btn btn-outline btn-sm">{t('news.title')}</Link>} />
      <div className="prose-op max-w-3xl mb-8">
        <h2>{t('news.howTitle')}</h2>
        <ul>
          <li>{t('news.how1')}</li><li>{t('news.how2')}</li><li>{t('news.how3')}</li><li>{t('news.how4')}</li>
        </ul>
      </div>
      <Async q={q}>
        {(d) => d.sources.length ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {d.sources.map((s) => (
              <li key={s.id} className="card p-5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="font-bold text-[17px]">{s.name}</h3><p className="text-[14px] text-sub">{t('news.owner', { owner: s.owner })}</p></div>
                  <span className={`badge ${s.healthy ? 'badge-ok' : 'badge-warn'}`}>{s.healthy ? t('news.healthy') : t('news.unhealthy')}</span>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[14px]">
                  <dt className="text-sub">{t('news.region')}</dt><dd>{s.geography}</dd>
                  <dt className="text-sub">{t('settings.language')}</dt><dd>{s.language}</dd>
                  <dt className="text-sub">{t('news.kind')}</dt><dd>{t(`news.kinds.${s.default_kind}`)}</dd>
                  <dt className="text-sub">{t('news.access')}</dt><dd className="inline-flex items-center gap-1"><Rss size={14} aria-hidden />{s.access_method}</dd>
                  <dt className="text-sub">{t('news.lastFetched')}</dt><dd>{s.last_fetched_at ? fmtRelative(s.last_fetched_at, locale) : t('news.never')}</dd>
                </dl>
                {s.reliability_notes && <p className="text-[14px] notice">{s.reliability_notes}</p>}
                <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="link text-[14px] inline-flex items-center gap-1 self-start">{t('news.visitSource')}<ExternalLink size={13} aria-hidden /></a>
              </li>
            ))}
          </ul>
        ) : <Empty icon={<Rss size={28} />} title={t('news.noSources')} />}
      </Async>
    </div>
  );
}
