import { Link } from 'react-router';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { fmtDateTime, fmtRelative } from '../../lib/format';
import { Async } from '../../components/ui';

/** §3.4 Combined operations view: one read-only page that shows what needs an operator and links to the tab that acts on it. */
type Section = { count: number; tab: string; oldest?: string | null; items: any[]; [k: string]: any };
type Resp = { computedAt: string; attention: number; sections: Record<'sourceHealth' | 'rights' | 'held' | 'corrections' | 'duplicates' | 'jobs' | 'rollback', Section> };
const ORDER = ['sourceHealth', 'rights', 'held', 'corrections', 'duplicates', 'jobs', 'rollback'] as const;

export function OpsPanel() {
  const { t, locale } = useApp();
  const q = useQuery<Resp>('/admin/ops');
  const line = (key: (typeof ORDER)[number], it: any) => {
    switch (key) {
      case 'sourceHealth': return `${it.name} · ${t(`admin.ops.health.${it.enabled ? it.health : 'disabled'}`)}${it.lastError ? ` · ${it.lastError}` : ''}`;
      case 'rights': return `${it.name} · ${t(`admin.ops.rights.${it.state}`)}${it.reviewDueAt ? ` · ${fmtDateTime(it.reviewDueAt, locale)}` : ''}`;
      case 'held': return `${it.reason} · ${it.count}`;
      case 'corrections': case 'duplicates': return `${t(`admin.ops.entity.${it.entityKind}`)} · ${it.body}`;
      case 'jobs': return `${it.name} · ${t(`admin.ops.job.${it.status}`)}${it.lastError ? ` · ${it.lastError}` : ''}`;
      case 'rollback': return `${it.source} · ${t(`admin.ops.batch.${it.status}`)} · ${t('admin.ops.events', { n: it.events })} · ${fmtDateTime(it.rolledBackAt ?? it.committedAt, locale)}`;
    }
  };
  return (
    <Async q={q}>
      {(d) => (
        <div className="flex flex-col gap-3" data-testid="admin-ops">
          <p className="hint">{t('admin.ops.intro')}</p>
          <p className="font-semibold">{d.attention === 0 ? t('admin.ops.allClear') : t('admin.ops.attention', { n: d.attention })}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {ORDER.map((key) => {
              const s = d.sections[key];
              const extra = key === 'jobs' && s.outboxDead > 0 ? t('admin.ops.outboxDead', { n: s.outboxDead })
                : key === 'duplicates' && s.news > 0 ? t('admin.ops.newsDupes', { n: s.news })
                : key === 'rollback' ? t('admin.ops.lookback', { n: s.lookbackDays }) : null;
              return (
                <section key={key} className={`card p-4 flex flex-col gap-2 ${s.count > 0 && key !== 'rollback' ? 'border-accent-line' : ''}`} aria-labelledby={`ops-${key}`} data-testid={`ops-${key}`}>
                  <h2 id={`ops-${key}`} className="font-bold flex items-center justify-between gap-2">
                    <span>{t(`admin.ops.s.${key}`)}</span><span className="chip" aria-label={t('admin.ops.countLabel', { n: s.count })}>{s.count}</span>
                  </h2>
                  {s.oldest && <p className="hint">{t('admin.ops.oldest', { when: fmtRelative(s.oldest, locale) })}</p>}
                  {extra && <p className="hint">{extra}</p>}
                  {s.items.length > 0 && (
                    <ul className="flex flex-col gap-1 text-[14px]">
                      {s.items.map((it, i) => <li key={it.id ?? it.name ?? it.reason ?? i} className="break-words">{line(key, it)}</li>)}
                    </ul>
                  )}
                  <Link className="link self-start" to={`/admin/${s.tab}`}>{t(`admin.ops.open.${s.tab}`)}</Link>
                </section>
              );
            })}
          </div>
          <p className="hint text-[12px]">{fmtDateTime(d.computedAt, locale)}</p>
        </div>
      )}
    </Async>
  );
}
