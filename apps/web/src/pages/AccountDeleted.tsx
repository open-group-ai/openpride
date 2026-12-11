import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { CheckCircle2 } from 'lucide-react';
import { useApp } from '../lib/app';
import { useDocumentTitle } from '../lib/hooks';

/* QA-20261209-OP-WEB-008: deletion is confirmed on a signed-out page that stays put (not a toast that vanishes on navigation). */
export default function AccountDeleted() {
  const { t, user } = useApp();
  useDocumentTitle(t('accountDeleted.title'));
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  return (
    <div className="container-op py-20 text-center flex flex-col items-center gap-4">
      <CheckCircle2 size={48} className="text-ok" aria-hidden />
      <h1 ref={h} tabIndex={-1} className="text-[32px] font-extrabold outline-none">{t('accountDeleted.title')}</h1>
      <p className="text-sub max-w-md">{t('accountDeleted.body')}</p>
      {!user && <p className="text-sub max-w-md text-[14px]">{t('accountDeleted.signedOut')}</p>}
      <div className="flex flex-wrap gap-2 justify-center">
        <Link to="/" className="btn btn-primary">{t('notFound.home')}</Link>
        <Link to="/privacy" className="btn btn-outline">{t('accountDeleted.policy')}</Link>
      </div>
    </div>
  );
}
