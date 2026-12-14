import { pageMeta } from '@openpride/shared/src/i18n/core.ts';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { isExplorePath } from './ExploreNav';
import { Bell, Building2, ChevronDown, Compass, Home, LogIn, LogOut, Monitor, Moon, Newspaper, Settings, Shield, Sparkles, Sun, User, UserPlus, Users, CalendarHeart } from 'lucide-react';
import { LOCALES, type Locale } from '@openpride/shared/src/core.ts';
import { useApp, type ThemePref } from '../lib/app';
import { useOnClickOutside } from '../lib/hooks';
import { Spinner } from './ui';
import { routeGroup, track } from '../lib/analytics';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold text-[19px] tracking-tight ${className}`}>
      <span className="pride-ring w-7 h-7 inline-block" aria-hidden />
      <span>Open<span className="text-accent">Pride</span></span>
    </span>
  );
}

const LOCALE_LABEL: Record<Locale, string> = { 'pt-PT': 'Português', en: 'English', es: 'Español' };

/** `labelledExternally`: the page shows its own visible <label htmlFor={id}>, so no hidden duplicate label is rendered (QA-20261209-OP-WEB-008). */
export function LocaleSelect({ id = 'locale-select', className = '', labelledExternally = false }: { id?: string; className?: string; labelledExternally?: boolean }) {
  const { locale, setLocale, t } = useApp();
  const select = (
    <select id={id} className="input !min-h-[44px] !py-1 !w-auto !text-[14px]" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
      {LOCALES.map((l) => <option key={l} value={l} lang={l}>{LOCALE_LABEL[l]}</option>)}
    </select>
  );
  if (labelledExternally) return select;
  return (
    <label className={`inline-flex items-center gap-2 ${className}`}>
      <span className="sr-only">{t('settings.language')}</span>
      {select}
    </label>
  );
}

export function ThemeToggle() {
  const { theme, setTheme, t } = useApp();
  const next: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  return (
    <button type="button" className="btn btn-ghost btn-icon" onClick={() => setTheme(next[theme])}
      aria-label={t('settings.themeToggle', { theme: t(`settings.theme.${theme}`) })} title={t(`settings.theme.${theme}`)}>
      <Icon size={20} aria-hidden />
    </button>
  );
}

function AccountMenu() {
  const { user, t, signOut, isStaff } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  useOnClickOutside(ref, () => setOpen(false), open);
  if (!user) return null;
  const item = 'flex items-center gap-3 px-3 min-h-[44px] rounded-[12px] hover:bg-bg2 text-[15px] w-full text-left';
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn btn-ghost !px-2 min-w-[44px] max-[379px]:!px-1 gap-1" aria-label={t('nav.account')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="inline-flex w-8 h-8 rounded-full bg-accent-soft text-accent items-center justify-center font-bold text-[14px]" aria-hidden>
          {(user.chosen_name || user.display_name).slice(0, 1).toUpperCase()}
        </span>
        <span className="sr-only">{t('nav.account')}</span>
        <ChevronDown size={16} aria-hidden className="max-[379px]:hidden" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-64 card card-shadow p-2 z-50" onClick={() => setOpen(false)}>
          <div className="px-3 py-2 border-b border-line mb-1">
            <p className="font-semibold truncate">{user.chosen_name || user.display_name}</p>
            <p className="text-[13px] text-sub truncate">{user.email}</p>
          </div>
          <Link role="menuitem" to="/me/profile" className={item}><User size={18} aria-hidden />{t('nav.profile')}</Link>
          <Link role="menuitem" to="/organize" className={item}><Building2 size={18} aria-hidden />{t('nav.organize')}</Link>
          {isStaff && <Link role="menuitem" to="/admin" className={item}><Shield size={18} aria-hidden />{t('nav.admin')}</Link>}
          <Link role="menuitem" to="/me/privacy" className={item}><Settings size={18} aria-hidden />{t('nav.settings')}</Link>
          <button role="menuitem" type="button" className={item} onClick={async () => { await signOut(); nav('/'); }}><LogOut size={18} aria-hidden />{t('nav.signOut')}</button>
        </div>
      )}
    </div>
  );
}

const PRIMARY = [
  { to: '/', key: 'home', icon: Home, end: true },
  { to: '/discover', key: 'explore', icon: Compass },
  { to: '/community', key: 'community', icon: Users },
  { to: '/news', key: 'news', icon: Newspaper },
  { to: '/me', key: 'myLife', icon: CalendarHeart },
] as const;

/** Explore stays highlighted across its sections (events, cities, places, organizations, resources); News keeps its own tab. */
const navActive = (key: string, isActive: boolean, pathname: string) =>
  key === 'explore' ? isExplorePath(pathname) && !pathname.startsWith('/news') : isActive;

function Header() {
  const { user, t, ready } = useApp();
  const { pathname } = useLocation();
  const unread = user?.unreadNotifications ?? 0;
  return (
    <header className="sticky top-0 z-40 bg-bg/90 backdrop-blur-md border-b border-line">
      <div className="pride-bar" aria-hidden />
      <div className="container-op h-16 flex items-center gap-2 sm:gap-3 min-[900px]:max-[1199px]:gap-1">
        <Link to="/" className="shrink-0 rounded-lg inline-flex items-center min-h-[44px] max-[379px]:[&_.pride-ring]:hidden max-[379px]:[&>span]:!text-[16px]" aria-label={t('nav.homeAria')}><Logo /></Link>
        <nav aria-label={t('nav.primary')} className="hidden min-[900px]:flex items-center gap-0.5 min-[1200px]:gap-1 ml-1 min-[1200px]:ml-4">
          {PRIMARY.map((n) => (
            <NavLink key={n.to} to={n.to} end={'end' in n} aria-current={navActive(n.key, false, pathname) ? 'page' : undefined} className={({ isActive }) => `${n.key === 'home' ? 'max-[1199px]:hidden ' : ''}px-2 min-[1200px]:px-3 min-h-[44px] inline-flex items-center rounded-full text-[14px] min-[1200px]:text-[15px] font-semibold whitespace-nowrap ${navActive(n.key, isActive, pathname) ? 'bg-bg2 text-ink' : 'text-sub hover:text-ink'}`}>
              {t(`nav.${n.key}`)}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 max-[379px]:gap-0 min-w-0">
          <Link to="/concierge" className="btn btn-primary btn-sm !min-h-[44px] max-[539px]:!px-3">
            <Sparkles size={16} aria-hidden /><span className="max-[539px]:sr-only min-[900px]:max-[1199px]:sr-only">{t('nav.concierge')}</span>
          </Link>
          <div className="shrink-0"><ThemeToggle /></div>
          {user && (
            <Link to="/me/notifications" className="btn btn-ghost btn-icon relative" aria-label={unread ? t('nav.notificationsUnread', { n: unread }) : t('nav.notifications')}>
              <Bell size={20} aria-hidden />
              {unread > 0 && <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-bg text-[11px] font-bold flex items-center justify-center" aria-hidden>{unread > 99 ? '99+' : unread}</span>}
            </Link>
          )}
          {ready && !user && (
            <>
              <Link to="/signin" className="btn btn-ghost btn-sm !min-h-[44px] max-[459px]:!px-2.5 min-[900px]:max-[1199px]:!px-2.5">
                <LogIn size={18} aria-hidden className="hidden max-[459px]:inline" /><span className="max-[459px]:sr-only">{t('nav.signIn')}</span>
              </Link>
              <Link to="/signup" className="btn btn-dark btn-sm !min-h-[44px] max-sm:!px-2 whitespace-nowrap min-[900px]:max-[1199px]:!px-3">
                <UserPlus size={18} aria-hidden className="sm:hidden" /><span className="max-sm:sr-only">{t('nav.signUp')}</span>
              </Link>
            </>
          )}
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const { t } = useApp();
  const { pathname } = useLocation();
  return (
    <nav aria-label={t('nav.primary')} className="bottom-nav min-[900px]:hidden">
      <ul className="grid min-[440px]:grid-cols-5">
        {PRIMARY.map((n) => (
          <li key={n.to}>
            <NavLink to={n.to} end={'end' in n} aria-current={navActive(n.key, false, pathname) ? 'page' : undefined} className={({ isActive }) => `flex flex-col items-center justify-center gap-0.5 min-h-[58px] text-[11px] font-semibold rounded-[18px] ${navActive(n.key, isActive, pathname) ? 'text-accent' : 'text-sub'}`}>
              {({ isActive }) => (<><n.icon size={22} aria-hidden strokeWidth={navActive(n.key, isActive, pathname) ? 2.4 : 1.8} /><span>{t(`nav.${n.key}`)}</span></>)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Footer() {
  const { t } = useApp();
  const links = [['/about', 'about'], ['/support', 'support'], ['/safety', 'safety'], ['/resources', 'resources'], ['/organizations', 'organizations'], ['/news/sources', 'newsSources'], ['/pricing', 'pricing'], ['/privacy', 'privacy'], ['/terms', 'terms']];
  return (
    <footer className="mt-20 border-t border-line bg-bg2 site-footer">
      <div className="container-op py-10 flex flex-col gap-6 md:flex-row md:justify-between">
        <div className="max-w-sm flex flex-col gap-3">
          <Logo />
          <p className="text-sub text-[14px]">{t('footer.tagline')}</p>
          <a href="/agents" className="link font-semibold min-h-[44px] inline-flex items-center">{t('me.privacy.agents.start')}</a>
          {/* QA-20261209-OP-LP-004: public, non-adult Open Group sibling apps only; plain links, no tracking parameters. */}
          <nav aria-label={t('footer.siblingsLabel')} className="text-[14px]">
            <p className="text-sub">{t('footer.siblingsLabel')}</p>
            <ul className="flex flex-wrap gap-x-4">
              <li><a href="https://openparty.run/" rel="noopener" className="link inline-flex min-h-[44px] items-center">OpenParty<span className="text-sub ml-1">· {t('footer.siblingOpenParty')}</span></a></li>
              <li><a href="https://openmedia.run/" rel="noopener" className="link inline-flex min-h-[44px] items-center">OpenMedia<span className="text-sub ml-1">· {t('footer.siblingOpenMedia')}</span></a></li>
            </ul>
          </nav>
          <div className="flex items-center gap-2"><LocaleSelect id="footer-locale" /><ThemeToggle /></div>
        </div>
        <nav aria-label={t('footer.nav')}>
          <ul className="grid grid-cols-2 gap-x-10 gap-y-1">
            {links.map(([to, k]) => <li key={to}><Link to={to} className="inline-flex min-h-[44px] items-center text-[15px] text-sub hover:text-ink">{t(`footer.${k}`)}</Link></li>)}
          </ul>
        </nav>
      </div>
      <div className="container-op pb-8 text-[13px] text-sub">{t('footer.legal', { year: new Date().getFullYear() })}</div>
    </footer>
  );
}

/** Moves focus to the main region on navigation so screen readers announce the new page. */
function RouteFocus() {
  const loc = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [loc.pathname]);
  return null;
}

/** Counts a page view per coarse route group only (no URL, id or referrer is sent). */
function PageViews() {
  const { pathname } = useLocation();
  const { t } = useApp();
  const previousPath = useRef(pathname);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const g = routeGroup(pathname);
    if (g) track(`page_view.${g}`);
  }, [pathname]);
  useEffect(() => {
    const page = pageMeta(pathname, t);
    if (page) document.title = page.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description && (page || previousPath.current !== pathname)) description.content = page?.description ?? t('home.heroBody');
    previousPath.current = pathname;
  }, [pathname, t]);
  return null;
}

export function Layout() {
  const { t } = useApp();
  return (
    <>
      <a href="#main" className="skip-link">{t('nav.skip')}</a>
      <Header />
      <RouteFocus />
      <PageViews />
      <main id="main" tabIndex={-1} className="outline-none min-h-[calc(100svh-4rem)]">
        <Suspense fallback={<div className="container-op py-16"><Spinner /></div>}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <BottomNav />
      <ScrollRestoration />
    </>
  );
}
