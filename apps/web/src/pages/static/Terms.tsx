import { StaticDoc } from './StaticDoc';

export default function Terms() {
  return (
    <StaticDoc ns="terms" updated sections={[
      { id: 's1', parts: ['p1'] },
      { id: 's2', parts: ['p1'] },
      { id: 's3', parts: ['p1'], link: '/safety' },
      { id: 's4', parts: ['p1'] },
      { id: 's5', parts: ['p1', 'p2'] },
      { id: 's6', parts: ['p1'] },
      { id: 's7', parts: ['p1'] },
      { id: 's8', parts: ['p1'] },
    ]} />
  );
}
