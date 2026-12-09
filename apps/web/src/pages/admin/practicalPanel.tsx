import { PRACTICAL_STATUSES } from '@openpride/shared/src/practical.ts';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { Async } from '../../components/ui';

type Health = { events: number; windowDays: number; enabled: boolean; byField: Record<string, Record<string, number>>; review: Record<string, number> };

/** Aggregate missing/stale/disputed counts only; no member or selection data exists to show. */
export function PracticalPanel() {
  const { t } = useApp();
  const q = useQuery<Health>('/admin/practical-health');
  return (
    <section aria-labelledby="ph-h">
      <h2 id="ph-h" className="text-[20px] font-bold">{t('practical.adminTitle')}</h2>
      <Async q={q}>
        {(h) => (
          <>
            <p className="hint">{t('practical.adminIntro', { days: h.windowDays })} {t('practical.adminEvents', { n: h.events })}</p>
            {!h.enabled && <p className="notice notice-warn mt-2" role="status">{t('practical.adminOff')}</p>}
            <p className="text-[14px] mt-2">{t('practical.adminDisputed', { n: h.review.disputed ?? 0 })} · {t('practical.adminPending', { n: h.review.pending ?? 0 })}</p>
            <div className="overflow-x-auto mt-3">
              <table className="table text-[14px]">
                <thead><tr><th scope="col">{t('practical.title')}</th>{PRACTICAL_STATUSES.map((s) => <th key={s} scope="col">{t(`practical.statusShort.${s}`)}</th>)}</tr></thead>
                <tbody>
                  {Object.entries(h.byField).map(([f, c]) => (
                    <tr key={f}><th scope="row">{t(`practical.field.${f}`)}</th>{PRACTICAL_STATUSES.map((s) => <td key={s}>{c[s] ?? 0}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Async>
    </section>
  );
}
