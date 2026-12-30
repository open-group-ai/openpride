// Locale-independent i18n helpers. Importing this module never pulls a catalogue into a bundle, so the web app can
// load only the active locale (apps/web/src/lib/i18n.ts) while the API keeps all catalogues (./index.ts).
import type { pt } from './pt-PT.ts';

export type Messages = typeof pt;
export type CatalogLocale = 'pt-PT' | 'en' | 'es';

/** The catalogue for a BCP 47 tag: pt*, es*, en*, else the Portugal-first default. */
export function catalogLocale(locale: string | null | undefined): CatalogLocale {
  return locale?.startsWith('pt') ? 'pt-PT' : locale?.startsWith('es') ? 'es' : locale?.startsWith('en') ? 'en' : 'pt-PT';
}

const pluralRules = new Map<string, Intl.PluralRules>();
/** 'one' or 'other' for a count in the given locale (pt-PT: 0 is plural; en/es likewise). */
export function pluralCategory(locale: string, n: number): 'one' | 'other' {
  let r = pluralRules.get(locale);
  if (!r) { r = new Intl.PluralRules(locale); pluralRules.set(locale, r); }
  return r.select(n) === 'one' ? 'one' : 'other';
}

/**
 * Resolve a dotted key in `messages` (then `fallback`, then the key itself) with {var} interpolation.
 * Plurals: `{n|evento|eventos}` picks the singular when vars.n is 1 (per locale rules), else the plural.
 */
export function formatMessage(messages: Messages | undefined, fallback: Messages | undefined, locale: CatalogLocale, key: string, vars: Record<string, string | number> = {}): string {
  const pick = (m: any) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), m);
  const value = pick(messages) ?? pick(fallback);
  const raw = key.startsWith('categories.') && typeof value !== 'string'
    ? messages?.categories.other ?? fallback?.categories.other ?? 'Event' : value ?? key;
  if (typeof raw !== 'string') return key;
  return raw
    .replace(/\{(\w+)\|([^|{}]*)\|([^|{}]*)\}/g, (_, v, one, other) => {
      const n = Number(vars[v]);
      return Number.isFinite(n) && pluralCategory(locale, n) === 'one' ? one : other;
    })
    .replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? `{${v}}`));
}

/** Flatten nested catalog keys (used by the parity test). */
export function flatKeys(o: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

/** Shared by the first HTML response and client-side navigation. Never include private route parameters. */
export function pageMeta(pathname: string, t: (key: string) => string) {
  const path = pathname.replace(/\/$/, '') || '/';
  const pairs: Record<string, [string, string]> = {
    '/': ['home.landingTitle', 'home.heroBody'],
    '/news/sources': ['news.sourcesTitle', 'news.sourcesSubtitle'],
    '/concierge': ['nav.concierge', 'concierge.subtitle'],
    '/organizations': ['orgs.title', 'orgs.subtitle'],
    '/capture': ['capture.title', 'capture.lead'],
  };
  for (const key of ['about', 'support', 'safety', 'privacy', 'terms', 'pricing', 'discover', 'cities', 'places', 'resources', 'news', 'community']) {
    pairs['/' + key] = [key + '.title', key + '.subtitle'];
  }
  const keys = pairs[path];
  return keys ? { title: t(keys[0]) + ' · OpenPride', description: t(keys[1]) } : null;
}

/** The pages search engines are told about: the sitemap names them, and the web build draws each one (apps/web/home). */
export const PUBLIC_PAGES = ['/', '/discover', '/cities', '/places', '/organizations', '/news', '/community', '/resources',
  '/support', '/concierge', '/capture', '/about', '/safety', '/privacy', '/terms', '/pricing'];
/** The one address search engines and share sheets should use for a public page, or null for every other page. */
export function publicPath(pathname: string) {
  const path = pathname.replace(/\/$/, '').toLowerCase() || '/';
  return PUBLIC_PAGES.includes(path) ? path : null;
}

/** Every page the web app has (kept in step with apps/web/src/router.tsx by a test). Anything else is answered as 404. */
export const WEB_ROUTES = ['', 'discover', 'events/:slug', 'compare', 'cities', 'cities/:slug', 'places', 'places/:slug', 'passport/shared/:token',
  'plan-invites/:token', 'plans', 'passport', 'plans/join/:token', 'organizations', 'organizations/:slug', 'resources', 'community', 'groups/:slug',
  'news', 'news/sources', 'news/:id', 'concierge', 'capture', 'capture/r/:token', 'me', 'me/plans/:id', 'me/inbox', 'me/saved-searches', 'me/:tab',
  'organize', 'organize/events/new', 'organize/events/:id', 'organize/orgs/new', 'organize/orgs/:id', 'organize/orgs/:id/overview',
  'organize/orgs/:id/review', 'admin', 'admin/:tab', 'welcome', 'unsubscribe', 'signin', 'signup', 'auth/forgot', 'auth/magic-link', 'auth/magic',
  'auth/verify', 'auth/reset', 'about', 'support', 'safety', 'privacy', 'terms', 'pricing', 'account-deleted', 'oauth/consent'];
const webRoute = new RegExp(`^/(?:${WEB_ROUTES.map((r) => r.replace(/:\w+/g, '[^/]+')).join('|')})/?$`, 'i');
export const isWebPage = (pathname: string) => webRoute.test(pathname);
