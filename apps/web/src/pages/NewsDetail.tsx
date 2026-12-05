import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { NEWS_TOPICS } from '@openpride/shared';
import { del, put } from '../lib/api';
import { useApp } from '../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../lib/hooks';
import { fmtDate, fmtDateTime } from '../lib/format';
import type { NewsItem } from '../lib/types';
import { ReportButton } from '../components/ReportDialog';
import { Async } from '../components/ui';
import { AiSummary } from './News';

type Detail = { news: NewsItem; corrections: { note: string; kind: string; created_at: string }[]; related: { id: string; title: string; source_name: string; published_at: string }[] };

export default function NewsDetail() {
  const { id } = useParams();
  const { t, locale, user } = useApp();
  const q = useQuery<Detail>(`/news/${encodeURIComponent(id ?? '')}`);
  const { run, pending } = useAction();
  const [saved, setSaved] = useState(false);
  useDocumentTitle(q.data?.news.title);
  return (
    <div className="container-op max-w-3xl">
      <Link to="/news" className="inline-flex items-center gap-1 text-sub hover:text-ink mt-5 min-h-[44px] text-[15px]"><ArrowLeft size={16} aria-hidden />{t('news.title')}</Link>
      <Async q={q}>
        {(d) => {
          const n = d.news;
          return (
            <article className="mt-2">
              <p className="text-[14px] flex flex-wrap gap-2 items-center">
                <span className="font-bold">{n.source_name}</span>
                {n.source_owner && <span className="text-sub">({n.source_owner})</span>}
                <span className="text-sub">· <time dateTime={n.published_at}>{fmtDateTime(n.published_at, locale)}</time></span>
                <span className="badge">{t(`news.kinds.${n.kind}`)}</span>
                {n.status === 'retracted' && <span className="badge badge-danger">{t('news.retracted')}</span>}
              </p>
              <h1 className="text-[28px] sm:text-[36px] font-extrabold mt-3 leading-tight">{n.title}</h1>
              {n.status === 'retracted' && <p className="notice notice-danger mt-4">{t('news.retractedNotice')}</p>}
              {n.excerpt && <blockquote className="mt-5 border-l-4 border-line pl-4 text-[16px] text-sub"><p className="text-[12px] font-semibold uppercase tracking-wide mb-1">{t('news.excerptFrom', { source: n.source_name })}</p>{n.excerpt}</blockquote>}
              <div className="mt-5"><AiSummary n={n} /></div>
              <div className="flex flex-wrap gap-2 mt-5">
                <a href={n.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">{t('news.readOriginal', { source: n.source_name })}<ExternalLink size={16} aria-hidden /></a>
                {user && <button type="button" className="btn btn-outline" aria-pressed={saved} disabled={!!pending}
                  onClick={async () => { const r = await run('s', () => (saved ? del(`/me/saved/news/${n.id}`) : put(`/me/saved/news/${n.id}`)), saved ? t('event.unsaved') : t('event.savedToast')); if (r) setSaved(!saved); }}>{saved ? t('event.saved') : t('event.save')}</button>}
                <ReportButton kind="news" id={n.id} />
              </div>
              <div className="flex flex-wrap gap-1.5 mt-5">{n.topics.map((tp) => <span key={tp} className="badge">{(NEWS_TOPICS as readonly string[]).includes(tp) ? t(`news.topics.${tp}`) : tp}</span>)}</div>

              <section className="mt-8" aria-labelledby="corr-h">
                <h2 id="corr-h" className="text-[20px] font-bold mb-3">{t('news.corrections')}</h2>
                {d.corrections.length ? (
                  <ol className="flex flex-col gap-2">
                    {d.corrections.map((c, i) => (
                      <li key={i} className="notice notice-warn">
                        <p className="text-[12px] font-semibold">{t(`news.correctionKind.${c.kind === 'retraction' ? 'retraction' : 'correction'}`)} · {fmtDate(c.created_at, locale)}</p>
                        <p>{c.note}</p>
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-sub">{t('news.noCorrections')}</p>}
                <p className="hint mt-2">{t('common.lastVerified', { date: fmtDate(n.updated_at, locale) })}</p>
              </section>

              {d.related.length > 0 && (
                <section className="mt-8">
                  <h2 className="text-[20px] font-bold mb-3">{t('news.related')}</h2>
                  <ul className="card divide-y divide-line">
                    {d.related.map((r) => <li key={r.id} className="p-3"><Link to={`/news/${r.id}`} className="font-semibold hover:underline">{r.title}</Link><p className="text-[13px] text-sub">{r.source_name} · {fmtDate(r.published_at, locale)}</p></li>)}
                  </ul>
                </section>
              )}
              <p className="hint mt-8">{t('news.transparency')} <Link to="/news/sources" className="link">{t('news.sourcesLink')}</Link></p>
            </article>
          );
        }}
      </Async>
    </div>
  );
}
