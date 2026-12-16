import { Link } from 'react-router';
import { useApp } from '../lib/app';

export function PortugalContext() {
  const { t } = useApp();
  return <aside className="card p-4 text-sm space-y-2">
    <strong>{t('concierge.beforeTrip')}</strong>
    <p>{t('concierge.portugalPolicy')}</p>
    <div className="flex flex-wrap gap-3">
      <a className="link" target="_blank" rel="noopener noreferrer" href="https://rainbowmap.ilga-europe.org/files/uploads/2026/05/rainbow-index-2026.pdf">ILGA-Europe · Rainbow Map 2026</a>
      <a className="link" target="_blank" rel="noopener noreferrer" href="https://www.equaldex.com/region/portugal">Equaldex · Portugal</a>
      <Link className="link" to="/resources">{t('resources.title')}</Link>
    </div>
  </aside>;
}
