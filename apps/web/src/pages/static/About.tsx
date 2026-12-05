import { Link } from 'react-router';
import { useT } from '../../lib/app';
import { StaticDoc } from './StaticDoc';

export default function About() {
  const t = useT();
  return (
    <StaticDoc ns="about" sections={[
      { id: 's1', parts: ['p1', 'p2'] },
      { id: 's2', parts: ['p1', 'p2'] },
      { id: 's3', parts: ['p1', 'i1', 'i2', 'i3', 'i4'] },
      { id: 's4', parts: ['p1'] },
      { id: 's5', parts: ['i1', 'i2', 'i3', 'i4', 'i5'] },
      { id: 's6', parts: ['p1'] },
    ]} after={
      <div className="flex flex-wrap gap-2 mt-8">
        <Link to="/safety" className="btn btn-primary">{t('about.ctaSafety')}</Link>
        <Link to="/privacy" className="btn btn-outline">{t('about.ctaPrivacy')}</Link>
      </div>
    } />
  );
}
