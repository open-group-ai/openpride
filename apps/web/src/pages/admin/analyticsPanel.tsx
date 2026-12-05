import { useState } from 'react';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { Async, Empty } from '../../components/ui';

type Summary = { days: number; events: { event: string; last7: number; total: number; surfaces: Record<string, number> }[]; daily: { day: string; count: number }[] };

/** Aggregate, privacy-safe product analytics (no per-user data exists to show). */
export function AnalyticsPanel() {
  const { t } = useApp();
  const [days, setDays] = useState<7 | 30>(30);
  const q = useQuery<Summary>(`/admin/analytics?days=${days}`);
  const label = (e: string) => {
    const key = e.startsWith('page_view.') ? `admin.analytics.ev.page_view` : `admin.analytics.ev.${e}`;
    const base = t(key) === key ? e : t(key);
    return e.startsWith('page_view.') ? `${base}: ${e.slice('page_view.'.length).replace(/_/g, ' ')}` : base;
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="notice text-[14px]">{t('admin.analytics.note')}</p>
      <div className="tabbar" role="group" aria-label={t('admin.analytics.range')}>
        {([7, 30] as const).map((d) => (
          <button key={d} type="button" className={`chip ${days === d ? 'is-active' : ''}`} aria-pressed={days === d} onClick={() => setDays(d)}>{t('admin.analytics.lastDays', { n: d })}</button>
        ))}
      </div>
      <Async q={q}>
        {(s) => {
          if (!s.events.length) return <Empty title={t('admin.analytics.emptyTitle')} body={t('admin.analytics.emptyBody')} />;
          const max = Math.max(1, ...s.events.map((e) => e.total));
          const sum = s.events.reduce((a, e) => a + e.total, 0);
          return (
            <>
              <p className="text-sub text-[14px]">{t('admin.analytics.total', { n: sum, days: s.days })}</p>
              <ul className="flex flex-col gap-2">
                {s.events.map((e) => (
                  <li key={e.event} className="grid grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-3 text-[14px]">
                    <span className="truncate" title={e.event}>{label(e.event)}</span>
                    <span className="h-3 rounded-full bg-bg2 overflow-hidden" aria-hidden>
                      <span className="block h-full bg-accent rounded-full" style={{ width: `${Math.max(2, Math.round((e.total / max) * 100))}%` }} />
                    </span>
                    <span className="tabular-nums font-semibold text-right">{e.total}
                      <span className="text-sub font-normal"> · {Object.entries(e.surfaces).map(([k, v]) => `${k} ${v}`).join(' · ')}</span></span>
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </Async>
    </div>
  );
}
