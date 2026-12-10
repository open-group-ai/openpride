import { Link } from 'react-router';
import { useApp } from '../../lib/app';
import { useQuery } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { Async } from '../../components/ui';
import { Table } from './panels';

/** §3.4 Unserved cities: coarse, consented, k-suppressed saved-search demand against 30-day supply. Never shows who searched. */
type City = { city: string; slug: string | null; launchStatus: string | null; members: string; upcomingEvents30d: number; categories30d: number; gate: number; gap: number };
type Resp = { kMin: number; cities: City[]; computedAt: string };

export function UnservedPanel() {
  const { t, locale } = useApp();
  const q = useQuery<Resp>('/admin/unserved-cities');
  return (
    <Async q={q}>
      {(d) => (
        <div className="flex flex-col gap-3" data-testid="unserved-cities">
          <p className="hint">{t('admin.unserved.intro', { k: d.kMin })}</p>
          {d.cities.length === 0 ? <p className="text-sub">{t('admin.unserved.empty')}</p> : (
            <Table head={[t('admin.unserved.city'), t('admin.unserved.members'), t('admin.unserved.supply'), t('admin.unserved.categories'), t('admin.unserved.gap'), t('admin.unserved.status')]}>
              {d.cities.map((c) => (
                <tr key={c.city}>
                  <td>{c.city}</td>
                  <td>{c.members}</td>
                  <td>{c.upcomingEvents30d} / {c.gate}</td>
                  <td>{c.categories30d}</td>
                  <td>{c.gap}</td>
                  <td>{c.slug ? <Link className="link" to="/admin/launch">{c.launchStatus} · {t('admin.unserved.open')}</Link> : t('admin.unserved.noHub')}</td>
                </tr>
              ))}
            </Table>
          )}
          <p className="hint text-[12px]">{fmtDateTime(d.computedAt, locale)}</p>
        </div>
      )}
    </Async>
  );
}
