import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LOCALES, type Locale } from '@openpride/shared/src/core.ts';
import { isLoaded, loadMessages, t as translate } from './i18n';
import { ApiError, get, onAuthLost, patch, post, setCsrf } from './api';
import type { Me } from './types';

export type ThemePref = 'system' | 'light' | 'dark';
type Toast = { id: number; text: string; tone: 'ok' | 'error' | 'info' };

type AppCtx = {
  user: Me | null;
  ready: boolean;
  locale: Locale;
  setLocale: (l: Locale) => void;
  theme: ThemePref;
  setTheme: (t: ThemePref) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** Localised message for an API error code. */
  errorText: (e: unknown) => string;
  signedIn: (user: Me, csrf: string) => void;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setUser: (u: Me | null) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  isStaff: boolean;
  hasRole: (...r: string[]) => boolean;
};

const Ctx = createContext<AppCtx | null>(null);

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

/** A non-sensitive on-device hint that this browser was last signed in. Guests get the landing page without
 * waiting for /me (it is the LCP element); members keep the loading state until their session is confirmed. */
export const likelyMember = () => store.get('op.member') === '1';

function normaliseLocale(l: string | null | undefined): Locale | null {
  if (!l) return null;
  if ((LOCALES as readonly string[]).includes(l)) return l as Locale;
  if (l.startsWith('pt')) return 'pt-PT';
  if (l.startsWith('es')) return 'es';
  if (l.startsWith('en')) return 'en';
  return null;
}

export function initialLocale(): Locale {
  // A persisted manual choice wins; otherwise the first supported browser language; Portugal-first default.
  const browser = typeof navigator !== 'undefined' ? [...(navigator.languages ?? []), navigator.language] : [];
  return normaliseLocale(store.get('op.locale')) ?? browser.map(normaliseLocale).find((l): l is Locale => !!l) ?? 'pt-PT';
}

export function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', dark ? 'dark' : 'light');
}
export const initialTheme = (): ThemePref => (store.get('op.theme') as ThemePref) || 'system';

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [theme, setThemeState] = useState<ThemePref>(initialTheme);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const explicitLocale = useRef(!!store.get('op.locale'));

  // Bumped when a catalogue arrives so text re-renders in the newly loaded locale.
  const [catalogs, setCatalogs] = useState(0);
  useEffect(() => {
    if (isLoaded(locale)) return;
    let live = true;
    loadMessages(locale).then(() => { if (live) setCatalogs((n) => n + 1); }).catch(() => { /* keeps the last loaded locale; retried on next change */ });
    return () => { live = false; };
  }, [locale]);
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale, catalogs]); // eslint-disable-line react-hooks/exhaustive-deps

  const errorText = useCallback((e: unknown) => {
    const code = e instanceof ApiError ? e.code : 'generic';
    const after = e instanceof ApiError && e.status === 429 ? Number(e.body.retryAfter) : NaN;
    if (Number.isFinite(after) && after > 0) {
      const mins = Math.ceil(after / 60);
      return after < 90 ? translate(locale, 'errors.rate_limited_seconds', { n: Math.ceil(after) }) : translate(locale, 'errors.rate_limited_minutes', { n: mins });
    }
    const msg = translate(locale, `errors.${code}`);
    return msg === `errors.${code}` ? translate(locale, 'errors.generic') : msg;
  }, [locale, catalogs]); // eslint-disable-line react-hooks/exhaustive-deps

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = ++toastId.current;
    setToasts((x) => [...x, { id, text, tone }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 5000);
  }, []);

  const authVersion = useRef(0);
  const refreshMe = useCallback(async () => {
    const version = ++authVersion.current;
    try {
      const r = await get<{ user: Me | null; csrf: string | null }>('/me');
      if (version !== authVersion.current) return;
      setCsrf(r.csrf, r.user?.id ?? null);
      setUser(r.user);
    } catch { /* offline: stay signed-out view */ }
    finally { setReady(true); }
  }, []);

  useEffect(() => { void refreshMe(); }, [refreshMe]);
  useEffect(() => { if (ready) { if (user) store.set('op.member', '1'); else store.del('op.member'); } }, [ready, user]);
  // Tell other tabs to drop in-memory plan views without sending account or plan identifiers.
  const lastMember = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ready) return;
    const id = user?.id ?? null;
    if (lastMember.current !== undefined && lastMember.current !== id) {
      try {
        const channel = new BroadcastChannel('op-session');
        channel.postMessage('changed');
        channel.close();
      } catch { /* storage events still cover logout in older browsers */ }
    }
    lastMember.current = id;
  }, [ready, user?.id]);
  useEffect(() => onAuthLost(() => { authVersion.current++; setUser(null); }), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    // A preference cookie (not tracking) so the server's first HTML matches the chosen language.
    try { document.cookie = `op_locale=${encodeURIComponent(locale)}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`; } catch { /* cookies blocked */ }
  }, [locale]);
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = () => applyTheme('system');
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [theme]);

  const requestedLocale = useRef(0);
  // Account preferences must switch dates, document language and copy together.
  useEffect(() => {
    if (!user || explicitLocale.current) return;
    const accountLocale = normaliseLocale(user.locale);
    if (!accountLocale || accountLocale === locale) return;
    let current = true;
    void loadMessages(accountLocale).then(() => {
      if (current && !explicitLocale.current) setLocaleState(accountLocale);
    }).catch(() => { /* retain the current catalogue when offline */ });
    return () => { current = false; };
  }, [user?.id, user?.locale, locale]);

  const setLocale = useCallback(async (l: Locale) => {
    const request = ++requestedLocale.current;
    try { await loadMessages(l); } catch { if (request === requestedLocale.current) toast(translate(locale, 'errors.generic')); return; }
    if (request !== requestedLocale.current) return;
    setLocaleState(l);
    explicitLocale.current = true;
    store.set('op.locale', l);
    if (user) patch('/me', { locale: l }).catch(() => {});
  }, [user, locale, toast]);

  const setTheme = useCallback((p: ThemePref) => { setThemeState(p); store.set('op.theme', p); }, []);

  const signedIn = useCallback((u: Me, csrf: string) => {
    authVersion.current++;
    setCsrf(csrf, u.id);
    setUser(u);
    // Keep an explicit on-device choice; otherwise adopt the account's language.
    if (explicitLocale.current) { if (u.locale !== locale) patch('/me', { locale }).catch(() => {}); }
  }, [locale]);

  const signOut = useCallback(async () => {
    const version = ++authVersion.current;
    try { await post('/auth/logout'); } catch { /* cookie may already be gone */ }
    if (version !== authVersion.current) return;
    setCsrf(null, null);
    setUser(null);
  }, []);

  const hasRole = useCallback((...r: string[]) => !!user && (user.roles.includes('admin') || r.some((x) => user.roles.includes(x))), [user]);
  const isStaff = hasRole('admin', 'moderator', 'editor');

  const value = useMemo<AppCtx>(() => ({ user, ready, locale, setLocale, theme, setTheme, t, errorText, signedIn, signOut, refreshMe, setUser, toast, isStaff, hasRole }),
    [user, ready, locale, setLocale, theme, setTheme, t, errorText, signedIn, signOut, refreshMe, toast, isStaff, hasRole]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="fixed z-50 left-1/2 -translate-x-1/2 bottom-28 min-[900px]:bottom-6 flex flex-col gap-2 w-[min(92vw,420px)]" role="status" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className={`card card-shadow px-4 py-3 text-[15px] font-medium ${x.tone === 'error' ? 'notice-danger' : x.tone === 'ok' ? '' : ''}`}>
            {x.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}
export const useT = () => useApp().t;
