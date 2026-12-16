import { ExternalLink } from 'lucide-react';
import { useApp } from '../lib/app';
import type { EventDetail } from '../lib/types';

export function TravelInfo({ e }: { e: Pick<EventDetail, 'metro' | 'forecast'> }) {
  const { t } = useApp();
  return <>
    {e.forecast && (
      <aside className="card p-4">
        <h2 className="font-bold">{t('metro.forecast')}</h2>
        <p>{e.forecast.temperature} °C · {t('metro.rain')} {e.forecast.precipitation}%</p>
        <a className="link" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>
      </aside>
    )}
    {e.metro && (
      <section className="card p-4 flex flex-col gap-2">
        <h2 className="font-bold">{t('metro.title')}</h2>
        <a className="link self-start" href={e.metro.url} target="_blank" rel="noopener noreferrer">
          {e.metro.station} · {e.metro.lines.join(' / ')} <ExternalLink size={14} className="inline" aria-hidden />
        </a>
        <p className="hint">{t('metro.note', { date: e.metro.validUntil })}</p>
        <p className="text-[13px] text-sub">
          <a className="link" href="https://dados.gov.pt/en/datasets/gtfs-do-metropolitano-de-lisboa" target="_blank" rel="noopener noreferrer">Metropolitano de Lisboa, EPE</a>
          {' · '}<a className="link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
        </p>
      </section>
    )}
  </>;
}
