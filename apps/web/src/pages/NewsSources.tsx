import { Link } from 'react-router';
import { ArrowUpRight, BadgeCheck, ExternalLink, Newspaper, Sparkles, type LucideIcon } from 'lucide-react';
import { useApp } from '../lib/app';
import { useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtLanguages } from '../lib/format';
import { regionLabel } from '../components/ResourceTile';
import { OrgLogo } from '../components/OrgLogo';
import { Async, Empty, PageHeader } from '../components/ui';

type Source = { id: string; name: string; owner: string; homepage: string; geography: string; language: string; default_kind: string; healthy: boolean };

const PROMISES: [LucideIcon, string][] = [[BadgeCheck, 'how1'], [ExternalLink, 'how2'], [Sparkles, 'how3']];
/** Feeds use "africa" and "oceania", which are not country codes. */
const AREAS: Record<string, string> = { africa: '002', oceania: '009', eu: 'europe' };

export default function NewsSources() {
  const { t, locale } = useApp();
  useDocumentTitle(t('news.sourcesTitle'));
  const q = useQuery<{ sources: Source[] }>('/news-sources');
  return (
    <div className="container-op">
      <PageHeader title={t('news.sourcesTitle')} subtitle={t('news.sourcesSubtitle')} actions={<Link to="/news" className="btn btn-outline btn-sm">{t('news.title')}</Link>} />
      <ul className="grid gap-3 sm:grid-cols-3 mb-8">
        {PROMISES.map(([Icon, k]) => (
          <li key={k} className="rounded-[18px] bg-accent-soft p-4 flex items-center gap-3 font-semibold text-[15px] leading-snug"><Icon size={22} aria-hidden className="shrink-0 text-accent" />{t(`news.${k}`)}</li>
        ))}
      </ul>
      <Async q={q}>
        {(d) => d.sources.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {d.sources.map((s) => (
              <li key={s.id}>
                <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="card group h-full p-4 flex items-center gap-4 transition-[border-color,box-shadow] hover:border-accent-line hover:shadow-card">
                  <OrgLogo url={s.homepage} name={s.name} size={56} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-[17px] leading-snug group-hover:text-accent transition-colors">{s.name}</span>
                    <span className="block text-[13px] text-sub">{regionLabel(AREAS[s.geography] ?? s.geography, locale, t)} · {fmtLanguages([s.language], locale)}</span>
                    {s.owner !== s.name && <span className="block text-[13px] text-sub line-clamp-2">{t('news.owner', { owner: s.owner })}</span>}
                    {(s.default_kind !== 'reporting' || !s.healthy) && <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {s.default_kind !== 'reporting' && <span className="badge">{t(`news.kinds.${s.default_kind}`)}</span>}
                      {!s.healthy && <span className="badge badge-warn">{t('news.unhealthy')}</span>}
                    </span>}
                  </span>
                  <ArrowUpRight size={18} aria-hidden className="shrink-0 self-start text-sub transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </li>
            ))}
          </ul>
        ) : <Empty icon={<Newspaper size={28} />} title={t('news.noSources')} />}
      </Async>
    </div>
  );
}
