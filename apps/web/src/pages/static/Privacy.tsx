import { useT } from '../../lib/app';
import { StaticDoc } from './StaticDoc';

export default function Privacy() {
  const t = useT();
  const email = t('privacy.s9.email');
  return (
    <StaticDoc ns="privacy" updated sections={[
      { id: 's1', parts: ['p1'] },
      { id: 's2', parts: ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7'] },
      { id: 's3', parts: ['i1', 'i2', 'i3', 'i4'] },
      { id: 's4', parts: ['i1', 'i2', 'i3', 'i4'] },
      { id: 's5', parts: ['p1'] },
      { id: 's6', parts: ['p1'] },
      { id: 's7', parts: ['p1'], link: '/me/privacy' },
      { id: 's8', parts: ['p1'] },
      { id: 's9', parts: ['p1'], extra: <p><a className="link" href={`mailto:${email}`}>{email}</a></p> },
    ]} />
  );
}
