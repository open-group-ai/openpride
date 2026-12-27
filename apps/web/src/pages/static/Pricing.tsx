import { Link } from 'react-router';
import { Check } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';

/** Only what people can use today. Paid ideas stay out of the page until they exist. */
export default function Pricing() {
  const { t, user } = useApp();
  useDocumentTitle(t('pricing.title'));
  return (
    <div className="container-op pt-10 sm:pt-16">
      <div className="mx-auto max-w-[520px] text-center">
        <h1 className="text-[32px] sm:text-[44px] font-extrabold text-balance">{t('pricing.title')}</h1>
        <div className="card card-shadow relative overflow-hidden mt-8 p-6 sm:p-8 text-left">
          <div className="pride-bar absolute inset-x-0 top-0" aria-hidden />
          <p className="flex items-baseline justify-between gap-3"><span className="text-[40px] font-extrabold leading-none">{t('pricing.free')}</span><span className="text-sub text-[15px]">{t('pricing.noPayment')}</span></p>
          <ul className="mt-6 flex flex-col gap-3 text-[16px]">
            {['f1', 'f2', 'f3', 'f4', 'f5'].map((f) => (
              <li key={f} className="flex gap-3"><Check size={20} className="text-ok shrink-0 mt-0.5" aria-hidden />{t(`pricing.plans.community.${f}`)}</li>
            ))}
          </ul>
          <Link to={user ? '/discover' : '/signup'} className="btn btn-primary w-full mt-7">{user ? t('pricing.ctaSignedIn') : t('pricing.ctaFree')}</Link>
        </div>
      </div>
    </div>
  );
}
