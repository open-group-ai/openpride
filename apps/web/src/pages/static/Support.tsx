import { StaticDoc } from './StaticDoc';

const supportEmail = 'support@openpride.run';

export default function Support() {
  return <StaticDoc ns="support" sections={[
    {
      id: 'contact',
      parts: ['p1'],
      extra: <p><a className="link" href={`mailto:${supportEmail}`}>{supportEmail}</a></p>,
    },
    { id: 'privacy', parts: ['p1'], link: '/privacy' },
  ]} />;
}
