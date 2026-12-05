import { Link } from 'react-router';
import { useApp } from '../lib/app';
import { useDocumentTitle } from '../lib/hooks';

export default function NotFound() {
  const { t } = useApp();
  useDocumentTitle(t('notFound.title'));
  return (
    <div className="container-op py-20 text-center flex flex-col items-center gap-4">
      <span className="pride-ring w-16 h-16" aria-hidden />
      <h1 className="text-[32px] font-extrabold">{t('notFound.title')}</h1>
      <p className="text-sub max-w-md">{t('notFound.body')}</p>
      <div className="flex flex-wrap gap-2 justify-center">
        <Link to="/" className="btn btn-primary">{t('notFound.home')}</Link>
        <Link to="/discover" className="btn btn-outline">{t('nav.discover')}</Link>
        <Link to="/concierge" className="btn btn-outline">{t('nav.concierge')}</Link>
      </div>
    </div>
  );
}
