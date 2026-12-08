import { Link } from 'react-router';
import { Check } from 'lucide-react';
import { PLANS } from '@openpride/shared';
import { useApp } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';
import { PageHeader } from '../../components/ui';

export default function Pricing() {
  const { t, user } = useApp();
  useDocumentTitle(t('pricing.title'));
  return (
    <div className="container-op">
      <PageHeader title={t('pricing.title')} subtitle={t('pricing.subtitle')} />
      <p className="notice notice-accent mb-6">{t('pricing.noPayment')}</p>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" role="list">
        {PLANS.map((p) => (
          <li key={p.id} className={`card p-5 flex flex-col gap-3 ${p.available ? 'card-shadow border-accent-line' : 'bg-bg2'}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-bold">{t(`pricing.plans.${p.id}.name`)}</h2>
              <span className={`badge ${p.available ? 'badge-ok' : ''}`}>{p.available ? t('pricing.available') : t('pricing.notYet')}</span>
            </div>
            <p className="text-sub text-[15px]">{t(`pricing.plans.${p.id}.desc`)}</p>
            {p.available ? (
              <p className="text-[28px] font-extrabold">{t('pricing.free')}</p>
            ) : (
              <div>
                <p className="text-[22px] font-bold text-sub">{p.priceHypothesis}</p>
                <p className="hint">{t('pricing.hypothesis')}</p>
              </div>
            )}
            {p.id === 'community' && (
              <>
                <ul className="flex flex-col gap-2 text-[15px]">
                  {['f1', 'f2', 'f3', 'f4', 'f5'].map((f) => (
                    <li key={f} className="flex gap-2"><Check size={18} className="text-ok shrink-0 mt-0.5" aria-hidden />{t(`pricing.plans.community.${f}`)}</li>
                  ))}
                </ul>
                <Link to={user ? '/discover' : '/signup'} className="btn btn-primary mt-auto">{user ? t('pricing.ctaSignedIn') : t('pricing.ctaFree')}</Link>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
