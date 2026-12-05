import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';

/** Unsubscribe landing for digest emails. Requires a click (POST) so mail link scanners cannot unsubscribe people. */
export default function Unsubscribe() {
  const { t } = useApp();
  useDocumentTitle(t('unsubscribe.title'));
  const [sp] = useSearchParams();
  const token = sp.get('token') ?? '';
  const [state, setState] = useState<'idle' | 'busy' | 'digest' | 'all' | 'invalid'>(token.length >= 16 ? 'idle' : 'invalid');
  const go = async (scope: 'digest' | 'all') => {
    setState('busy');
    try { await post('/unsubscribe', { token, scope }); setState(scope); } catch { setState('invalid'); }
  };
  return (
    <div className="container-op max-w-xl py-10 sm:py-16">
      <h1 className="text-[28px] font-extrabold">{t('unsubscribe.title')}</h1>
      <div className="card p-5 mt-4" aria-live="polite">
        {state === 'digest' || state === 'all' ? <p>{t(state === 'all' ? 'unsubscribe.doneAll' : 'unsubscribe.done')}</p>
          : state === 'invalid' ? <p>{t('unsubscribe.invalid')}</p>
          : <>
            <p>{t('unsubscribe.body')}</p>
            <div className="flex flex-wrap gap-3 mt-4">
              <button type="button" className="btn btn-primary" disabled={state === 'busy'} onClick={() => void go('digest')}>{t('unsubscribe.digest')}</button>
              <button type="button" className="btn btn-outline" disabled={state === 'busy'} onClick={() => void go('all')}>{t('unsubscribe.all')}</button>
            </div>
          </>}
      </div>
      <p className="mt-4 text-[14px]"><Link to="/me/profile#alerts" className="link">{t('me.profile.notifications')}</Link></p>
    </div>
  );
}
