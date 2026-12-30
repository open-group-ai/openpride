import { pageMeta, publicPath } from '@openpride/shared/src/i18n/core.ts';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { authHref, primarySection } from '../lib/navigation';
import { Bell, Building2, ChevronDown, Compass, Inbox, LogOut, Moon, Settings, Shield, Sparkles, Sun, User, CalendarHeart } from 'lucide-react';
import { LOCALES, type Locale } from '@openpride/shared/src/core.ts';
import { useApp } from '../lib/app';
import type { ThemePref } from '../lib/firstView';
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

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

/** One tap between light and dark, showing the theme in use. "Same as device" is in the footer and in Settings. */
export function ThemeToggle() {
  const { theme, setTheme, t } = useApp();
  const now = theme === 'system' ? (systemDark() ? 'dark' : 'light') : theme;
  const Icon = now === 'dark' ? Moon : Sun;
  return (
    <button type="button" className="btn btn-ghost btn-icon" onClick={() => setTheme(now === 'dark' ? 'light' : 'dark')}
      aria-label={t('settings.themeToggle', { theme: t(`settings.theme.${now}`) })} title={t(`settings.theme.${now}`)}>
      <Icon size={20} aria-hidden />
    </button>
  );
}

function ThemeSelect({ id }: { id: string }) {
  const { theme, setTheme, t } = useApp();
  return (
    <select id={id} aria-label={t('settings.themeLabel')} className="input !min-h-[44px] !py-1 !w-auto !text-[14px]" value={theme} onChange={(e) => setTheme(e.target.value as ThemePref)}>
      {(['system', 'light', 'dark'] as const).map((x) => <option key={x} value={x}>{t(`settings.theme.${x}`)}</option>)}
    </select>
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
  { to: '/discover', key: 'discover', icon: Compass },
  { to: '/me/inbox', key: 'inbox', icon: Inbox },
  { to: '/me/plans', key: 'plan', icon: CalendarHeart },
  { to: '/me', key: 'personal', icon: User },
] as const;

function Header() {
  const { user, t, ready } = useApp();
  const loc = useLocation();
  const { pathname } = loc;
  const unread = user?.unreadNotifications ?? 0;
  return (
    <header className="sticky top-0 z-40 bg-bg/90 backdrop-blur-md border-b border-line">
      <div className="pride-bar" aria-hidden />
      <div className="container-op h-16 flex items-center gap-2 sm:gap-3 min-[900px]:max-[1199px]:gap-1">
        <Link to="/" className={`shrink-0 rounded-lg inline-flex items-center min-h-[44px] ${user ? 'max-[379px]:[&_.pride-ring]:hidden max-[379px]:[&>span]:!text-[16px]' : ''}`} aria-label={t('nav.homeAria')}><Logo /></Link>
        <nav aria-label={t('nav.primary')} className="hidden min-[900px]:flex items-center gap-0.5 min-[1200px]:gap-1 ml-1 min-[1200px]:ml-4">
          {PRIMARY.map((n) => (
            <Link key={n.to} to={n.to} aria-current={primarySection(pathname) === n.key ? 'page' : undefined} className={`px-2 min-[1200px]:px-3 min-h-[44px] inline-flex items-center rounded-full text-[14px] min-[1200px]:text-[15px] font-semibold whitespace-nowrap ${primarySection(pathname) === n.key ? 'bg-bg2 text-ink' : 'text-sub hover:text-ink'}`}>
              {t(`nav.${n.key}`)}
            </Link>
          ))}
        </nav>
        <div className={`ml-auto flex items-center gap-1 min-w-0 ${user ? 'max-[379px]:gap-0' : ''}`}>
          <Link to="/concierge" aria-current={primarySection(pathname) === 'concierge' ? 'page' : undefined} className="btn btn-primary btn-sm !min-h-[44px] max-[539px]:!px-3 aria-[current=page]:ring-2 aria-[current=page]:ring-accent aria-[current=page]:ring-offset-2 aria-[current=page]:ring-offset-bg">
            <Sparkles size={16} aria-hidden /><span className="max-[374px]:sr-only min-[375px]:max-[539px]:hidden min-[900px]:max-[1199px]:sr-only">{t('nav.concierge')}</span><span className="hidden min-[375px]:max-[539px]:inline">{t('nav.askShort')}</span>
          </Link>
          <div className="shrink-0 max-[539px]:hidden"><ThemeToggle /></div>
          {user && (
            <Link to="/me/notifications" className="btn btn-ghost btn-icon relative" aria-label={unread ? t('nav.notificationsUnread', { n: unread }) : t('nav.notifications')}>
              <Bell size={20} aria-hidden />
              {unread > 0 && <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-bg text-[11px] font-bold flex items-center justify-center" aria-hidden>{unread > 99 ? '99+' : unread}</span>}
            </Link>
          )}
          {!user && (
            // Phones show Sign in only; the sign-in page has Create account. Hidden but in place until the session is known, so the header does not jump.
            <div className={ready ? 'contents' : 'contents invisible'}>
              <Link to={authHref('/signin', loc)} className="btn btn-ghost btn-sm !min-h-[44px] whitespace-nowrap max-sm:bg-ink max-sm:!text-bg max-sm:hover:!bg-ink min-[900px]:max-[1199px]:!px-2.5">
                <span className="max-sm:hidden">{t('nav.signIn')}</span><span className="sm:hidden">{t('nav.signInShort')}</span>
              </Link>
              <Link to={authHref('/signup', loc)} className="btn btn-dark btn-sm !min-h-[44px] max-sm:hidden whitespace-nowrap min-[900px]:max-[1199px]:!px-3">
                {t('nav.signUp')}
              </Link>
            </div>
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
      <ul className="grid grid-cols-4">
        {PRIMARY.map((n) => (
          <li key={n.to}>
            <Link to={n.to} aria-current={primarySection(pathname) === n.key ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-0.5 min-h-[58px] text-[11px] font-semibold rounded-[18px] ${primarySection(pathname) === n.key ? 'text-accent' : 'text-sub'}`}>
              <n.icon size={22} aria-hidden strokeWidth={primarySection(pathname) === n.key ? 2.4 : 1.8} /><span>{t(`nav.${n.key}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Footer() {
  const { t } = useApp();
  const links = [['/about', 'about'], ['/support', 'support'], ['/safety', 'safety'], ['/resources', 'resources'], ['/organizations', 'organizations'], ['/news/sources', 'newsSources'], ['/pricing', 'pricing'], ['/privacy', 'privacy'], ['/terms', 'terms']];
  // QA-20261209-OP-LP-004: public, non-adult Open Group sibling apps only; plain links, no tracking parameters.
  const siblings = [['https://openparty.run/', 'OpenParty', 'siblingOpenParty'], ['https://openmedia.run/', 'OpenMedia', 'siblingOpenMedia']];
  const item = 'inline-flex min-h-[44px] items-center text-[15px] text-sub hover:text-ink';
  return (
    <footer className="mt-16 border-t border-line bg-bg2 site-footer">
      <div className="container-op py-8 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div><Logo /><p className="text-sub text-[14px] mt-1">{t('footer.tagline')}</p></div>
          <div className="flex flex-wrap items-center gap-2"><LocaleSelect id="footer-locale" /><ThemeSelect id="footer-theme" /></div>
        </div>
        <nav aria-label={t('footer.nav')} className="border-t border-line pt-3">
          <ul className="grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap">
            {links.map(([to, k]) => <li key={to}><Link to={to} className={item}>{t(`footer.${k}`)}</Link></li>)}
            <li><a href="/agents" className={item}>{t('me.privacy.agents.start')}</a></li>
          </ul>
        </nav>
        <div className="border-t border-line pt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[13px] text-sub">
          <p>{t('footer.legal', { year: new Date().getFullYear() })}</p>
          <nav aria-label={t('footer.siblingsLabel')}>
            <ul className="flex flex-wrap gap-x-5">
              {siblings.map(([href, name, k]) => <li key={href}><a href={href} rel="noopener" title={t(`footer.${k}`)} className="inline-flex min-h-[44px] items-center font-semibold hover:text-ink">{name}</a></li>)}
            </ul>
          </nav>
        </div>
      </div>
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
    // Re-run on locale change too (t changes), so the description always matches the page language.
    if (description) description.content = page?.description ?? t('home.heroBody');
    // The server names the address of the page it sends. Share sheets read it, so it has to follow the visitor.
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (link && new URL(link.href).pathname !== pathname) link.href = window.location.origin + (publicPath(pathname) ?? pathname);
  }, [pathname, t]);
  return null;
}

/**
 * Tells home/show.js that React has taken the page over: what the visitor typed or pressed before is now handed on. It
 * belongs next to the page, because React takes over what is inside a Suspense later than what is around it.
 */
function AppReady() {
  useEffect(() => { document.getElementById('root')?.dispatchEvent(new Event('app-ready')); }, []);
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
          <AppReady />
        </Suspense>
      </main>
      <Footer />
      <BottomNav />
      <ScrollRestoration />
    </>
  );
}
