import { useState } from 'react';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { Async, Field, Section } from '../../components/ui';
import { Table } from './panels';

/** OP-EVO-2026-12-06-02 E2: aggregate pilot metrics vs the latest baseline. Aggregates only; small member counts are suppressed. */
type Cmp = Record<string, { baseline: number | null; current: number | null; delta: number | null }>;
type Resp = { current: Record<string, any>; baseline: { id: number; capturedAt: string; label: string; revision: string | null } | null; comparison: Cmp | null;
  baselines: { id: number; captured_at: string; window_days: number; label: string; revision: string | null }[] };
const SECTIONS = ['funnel', 'zeroResult', 'watches', 'organizer', 'plans', 'corrections', 'inventory', 'providers', 'cost', 'repeatUse'] as const;

export function PilotMetricsPanel() {
  const { t, locale } = useApp();
  const [days, setDays] = useState(30);
  const [label, setLabel] = useState('');
  const q = useQuery<Resp>(`/admin/pilot-metrics?days=${days}`);
  const { run, pending } = useAction();
  const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'number' ? String(v) : String(v));
  return (
    <div className="flex flex-col gap-4">
      <p className="hint">{t('admin.metrics.intro')}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40"><Field label={t('admin.metrics.window')}>{(p) => (
          <select {...p} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 30, 90].map((d) => <option key={d} value={d}>{t('admin.metrics.days', { n: d })}</option>)}
          </select>)}</Field></div>
        <div className="w-full sm:w-72"><Field label={t('admin.metrics.label')}>{(p) => <input {...p} className="input" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />}</Field></div>
        <button type="button" className="btn btn-sm btn-primary" disabled={label.trim().length < 2 || pending === 'cap'}
          onClick={async () => { if (await run('cap', () => post('/admin/pilot-metrics/baselines', { days, label: label.trim() }), t('admin.metrics.captured'))) { setLabel(''); q.reload(); } }}>
          {t('admin.metrics.capture')}
        </button>
      </div>
      <Async q={q}>
        {(d) => (
          <>
            <p className="text-[14px]">{d.baseline ? t('admin.metrics.comparedTo', { label: d.baseline.label, date: fmtDateTime(d.baseline.capturedAt, locale) }) : t('admin.metrics.noBaseline')}</p>
            {d.current.repeatUse?.suppressed && <p className="notice text-[14px]">{t('admin.metrics.suppressed', { k: d.current.kMin })}</p>}
            {SECTIONS.map((sec) => {
              const rows = Object.entries(d.current[sec] ?? {}).filter(([, v]) => typeof v === 'number' || v === null);
              const note = sec === 'funnel' || sec === 'cost' || sec === 'zeroResult' || sec === 'watches' || sec === 'organizer' ? t(`admin.metrics.note.${sec}`, { k: d.current.kMin }) : undefined;
              return (
                <Section key={sec} title={t(`admin.metrics.sec.${sec}`)}>
                  {note && <p className="hint mb-2">{note}</p>}
                  <Table head={[t('admin.metrics.metric'), t('admin.metrics.current'), t('admin.metrics.baseline'), t('admin.metrics.change')]}>
                    {rows.map(([k, v]) => { const c = d.comparison?.[`${sec}.${k}`];
                      return <tr key={k}><td className="font-mono text-[13px]">{k}</td><td>{show(v)}</td><td>{show(c?.baseline)}</td>
                        <td>{c?.delta == null ? '—' : c.delta > 0 ? `+${c.delta}` : String(c.delta)}</td></tr>; })}
                  </Table>
                </Section>
              );
            })}
            <Section title={t('admin.metrics.history')}>
              <Table empty={!d.baselines.length} head={[t('common.date'), t('admin.metrics.label'), t('admin.metrics.window'), t('admin.metrics.revision')]}>
                {d.baselines.map((b) => <tr key={b.id}><td>{fmtDateTime(b.captured_at, locale)}</td><td>{b.label}</td><td>{t('admin.metrics.days', { n: b.window_days })}</td><td className="font-mono text-[13px]">{b.revision ?? '—'}</td></tr>)}
              </Table>
            </Section>
          </>
        )}
      </Async>
    </div>
  );
}
