import { Link } from 'react-router';
import { Phone } from 'lucide-react';
import { useT } from '../../lib/app';
import { StaticDoc } from './StaticDoc';

export default function Safety() {
  const t = useT();
  return (
    <StaticDoc ns="safety"
      before={
        <div className="notice notice-danger flex gap-3 items-start mb-6" role="note">
          <Phone size={20} aria-hidden className="mt-0.5 shrink-0 text-danger" />
          <div>
            <p className="font-bold">{t('safety.crisisTitle')}</p>
            <p>{t('safety.crisisBody')}</p>
            <Link to="/resources?category=crisis" className="link inline-flex min-h-[44px] items-center">{t('safety.crisisLink')}</Link>
          </div>
        </div>
      }
      sections={[
        { id: 's1', parts: ['i1', 'i2', 'i3', 'i4'] },
        { id: 's2', parts: ['intro', 'i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7', 'i8'] },
        { id: 's3', parts: ['p1', 'i1', 'i2', 'i3', 'i4'] },
        { id: 's4', parts: ['p1'], link: '/me/blocks' },
        { id: 's5', parts: ['p1'], link: '/me/moderation' },
        { id: 's6', parts: ['i1', 'i2', 'i3', 'i4', 'i5'] },
        { id: 's7', parts: ['p1'], link: '/resources?category=crisis' },
      ]} />
  );
}
