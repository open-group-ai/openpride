import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { ACCESSIBILITY_NEEDS, EVENT_CATEGORIES, ONBOARDING_ROLES } from '@openpride/shared';
import { put } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useDocumentTitle, useQuery } from '../../lib/hooks';
import type { Me } from '../../lib/types';
import { Spinner } from '../../components/ui';
import { LocaleSelect } from '../../components/Layout';
import { safeNext } from '../auth/AuthShell';

/**
 * Optional, skippable onboarding (OP-EVO-2026-12-06-01 §2.2). Asks only for what improves the next result:
 * city, topics, accessibility needs, an optional role preference and language. Never sensitive identity data.
 */
export default function Welcome() {
  const { t, user, ready, locale, setUser, toast, errorText } = useApp();
  useDocumentTitle(t('welcome.title'));
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const cities = useQuery<{ hubs: { slug: string; name: string }[] }>('/cities');
  const [city, setCity] = useState('');
  const [topics, setTopics] = useState<string[]>([]);
  const [access, setAccess] = useState<string[]>([]);
  const [role, setRole] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // Pre-fill from earlier choices so the page doubles as "edit what I follow".
  useEffect(() => {
    if (!user) return;
    setTopics(user.interests.filter((i) => (EVENT_CATEGORIES as readonly string[]).includes(i)));
    setAccess(user.onboarding?.accessibility ?? []);
    setRole(user.onboarding?.role ?? '');
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const hubs = cities.data?.hubs ?? [];
    if (!city && user?.city) { const m = hubs.find((h) => h.name.toLowerCase() === user.city!.toLowerCase()); if (m) setCity(m.slug); }
  }, [cities.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="container-op py-10"><Spinner /></div>;
  if (!user) return <Navigate to={`/signin?next=${encodeURIComponent('/welcome')}`} replace />;

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const finish = async (body: Record<string, unknown>, msg?: string) => {
    setBusy(true);
    try {
      const r = await put<{ user: Me }>('/me/onboarding', body);
      setUser(r.user); if (msg) toast(msg); nav(next, { replace: true });
    } catch (e) { toast(errorText(e), 'error'); setBusy(false); }
  };
  const hubs = cities.data?.hubs ?? [];

  return (
    <div className="container-op max-w-2xl py-8 sm:py-12">
      <h1 className="text-[28px] sm:text-[34px] font-extrabold">{t('welcome.title')}</h1>
      <p className="text-sub mt-1">{t('welcome.sub')}</p>
      <p className="notice notice-accent text-[14px] mt-4">{t('welcome.privacy')}</p>
      <form className="flex flex-col gap-6 mt-6" onSubmit={(e) => { e.preventDefault(); void finish({ citySlug: city || null, categories: topics, accessibility: access, role: role || null, locale }, t('welcome.saved')); }}>
        <section className="card p-5 flex flex-col gap-3">
          <label htmlFor="welcome-city" className="font-bold text-[17px]">{t('welcome.city')}</label>
          {cities.loading ? <Spinner /> : hubs.length === 0 ? <p className="text-sub text-[14px]">{t('welcome.cityNone')}</p> : (
            <select id="welcome-city" className="input" value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">{t('welcome.cityAny')}</option>
              {hubs.map((h) => <option key={h.slug} value={h.slug}>{h.name}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2 text-[14px]"><label htmlFor="welcome-locale" className="font-semibold">{t('welcome.language')}</label><LocaleSelect id="welcome-locale" labelledExternally /></div>
        </section>
        <fieldset className="card p-5 flex flex-col gap-3">
          <legend className="font-bold text-[17px] px-1">{t('welcome.topics')}</legend>
          <p className="hint">{t('welcome.topicsHint')}</p>
          <div className="flex flex-wrap gap-2">
            {EVENT_CATEGORIES.map((c) => <button key={c} type="button" className="chip" aria-pressed={topics.includes(c)} onClick={() => toggle(topics, setTopics, c)}>{t(`categories.${c}`)}</button>)}
          </div>
        </fieldset>
        <fieldset className="card p-5 flex flex-col gap-3">
          <legend className="font-bold text-[17px] px-1">{t('welcome.access')}</legend>
          <p className="hint">{t('welcome.accessHint')}</p>
          <div className="flex flex-wrap gap-2">
            {ACCESSIBILITY_NEEDS.map((a) => <button key={a} type="button" className="chip" aria-pressed={access.includes(a)} onClick={() => toggle(access, setAccess, a)}>{t(`organize.access.${a}`)}</button>)}
          </div>
        </fieldset>
        <fieldset className="card p-5 flex flex-col gap-2">
          <legend className="font-bold text-[17px] px-1">{t('welcome.role')}</legend>
          <p className="hint mb-1">{t('welcome.roleHint')}</p>
          {['', ...ONBOARDING_ROLES].map((r) => (
            <label key={r || 'none'} className="check"><input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} /> {r ? t(`welcome.roles.${r}`) : t('welcome.roleNone')}</label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>{t('welcome.save')}</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void finish({ skipped: true })}>{t('welcome.skip')}</button>
        </div>
      </form>
    </div>
  );
}
