import { redirect, useRouteError, isRouteErrorResponse, Link, type RouteObject } from 'react-router';
import type { ComponentType } from 'react';
import { Layout } from './components/Layout';
import { useT } from './lib/app';

type Mod = { default: ComponentType };
const page = (load: () => Promise<Mod>) => ({ lazy: async () => ({ Component: (await load()).default }) });

function RouteError() {
  const err = useRouteError();
  const t = useT();
  // A stale chunk after a deploy: reload once to fetch the new build.
  const msg = err instanceof Error ? err.message : '';
  if (/dynamically imported module|Importing a module script failed/i.test(msg) && !sessionStorage.getItem('op.reloaded')) {
    sessionStorage.setItem('op.reloaded', '1');
    window.location.reload();
    return null;
  }
  const missing = isRouteErrorResponse(err) && err.status === 404;
  return (
    <div className="container-op py-20 text-center flex flex-col items-center gap-4">
      <h1 className="text-[28px] font-extrabold">{missing ? t('notFound.title') : t('errors.generic')}</h1>
      {!missing && <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>{t('common.retry')}</button>}
      <Link to="/" className={`btn ${missing ? 'btn-primary' : 'btn-outline'}`}>{t('notFound.home')}</Link>
    </div>
  );
}

/** The routes with the code of the page at this address loaded already, so the first drawing has the page. */
export async function readyRoutes(address: string): Promise<RouteObject[]> {
  const [layout] = routes();
  const children = await Promise.all((layout.children ?? []).map(async (route): Promise<RouteObject> => {
    if (address !== `/${route.path ?? ''}` || typeof route.lazy !== 'function') return route;
    const { lazy, ...rest } = route;
    return { ...rest, ...(await lazy()) } as RouteObject;
  }));
  return [{ ...layout, children } as RouteObject];
}

export const routes = (): RouteObject[] => [
  {
    path: '/',
    Component: Layout,
    ErrorBoundary: RouteError,
    children: [
      { index: true, ...page(() => import('./pages/Home')) },
      { path: 'discover', ...page(() => import('./pages/Discover')) },
      { path: 'events/:slug', ...page(() => import('./pages/EventDetail')) },
      { path: 'compare', ...page(() => import('./pages/Compare')) },
      { path: 'cities', ...page(() => import('./pages/cities/Cities')) },
      { path: 'cities/:slug', ...page(() => import('./pages/cities/CityHub')) },
      { path: 'places', ...page(() => import('./pages/cities/Places')) },
      { path: 'places/:slug', ...page(() => import('./pages/cities/PlaceDetail')) },
      { path: 'passport/shared/:token', ...page(() => import('./pages/PassportShared')) },
      { path: 'plan-invites/:token', ...page(() => import('./pages/PlanJoin')) },
      // Intuitive short URLs (QA-20261210-OP-WEB-005): keep the query string, replace history so Back is not a loop.
      { path: 'plans', loader: ({ request }) => redirect(`/me/plans${new URL(request.url).search}`) },
      { path: 'passport', loader: ({ request }) => redirect(`/me/passport${new URL(request.url).search}`) },
      { path: 'plans/join/:token', loader: ({ params }) => redirect(`/plan-invites/${encodeURIComponent(params.token ?? '')}`) },
      { path: 'organizations', ...page(() => import('./pages/Organizations')) },
      { path: 'organizations/:slug', ...page(() => import('./pages/OrganizationDetail')) },
      { path: 'resources', ...page(() => import('./pages/Resources')) },
      { path: 'community', ...page(() => import('./pages/Community')) },
      { path: 'groups/:slug', ...page(() => import('./pages/Group')) },
      { path: 'news', ...page(() => import('./pages/News')) },
      { path: 'news/sources', ...page(() => import('./pages/NewsSources')) },
      { path: 'news/:id', ...page(() => import('./pages/NewsDetail')) },
      { path: 'concierge', ...page(() => import('./pages/Concierge')) },
      { path: 'capture', ...page(() => import('./pages/Capture')) },
      { path: 'capture/r/:token', lazy: async () => ({ Component: (await import('./pages/Capture')).CaptureResume }) },
      { path: 'me', ...page(() => import('./pages/me/MyLife')) },
      { path: 'me/plans/:id', ...page(() => import('./pages/me/PlanDetail')) },
      { path: 'me/inbox', ...page(() => import('./pages/Inbox')) },
      { path: 'me/saved-searches', loader: ({ request }) => redirect(`/me/saved${new URL(request.url).search}`) },
      { path: 'me/:tab', ...page(() => import('./pages/me/MyLife')) },
      { path: 'organize', ...page(() => import('./pages/organize/Organize')) },
      { path: 'organize/events/new', ...page(() => import('./pages/organize/EventEditor')) },
      { path: 'organize/events/:id', ...page(() => import('./pages/organize/EventEditor')) },
      { path: 'organize/orgs/new', ...page(() => import('./pages/organize/OrgEditor')) },
      { path: 'organize/orgs/:id', ...page(() => import('./pages/organize/OrgEditor')) },
      { path: 'organize/orgs/:id/overview', ...page(() => import('./pages/organize/OrgOverview')) },
      { path: 'organize/orgs/:id/review', ...page(() => import('./pages/organize/OrgReview')) },
      { path: 'admin', ...page(() => import('./pages/admin/Admin')) },
      { path: 'admin/:tab', ...page(() => import('./pages/admin/Admin')) },
      { path: 'welcome', ...page(() => import('./pages/me/Welcome')) },
      { path: 'unsubscribe', ...page(() => import('./pages/static/Unsubscribe')) },
      { path: 'signin', ...page(() => import('./pages/auth/SignIn')) },
      ...['sign-in', 'login', 'auth/signin', 'auth/sign-in'].map((path) => ({ path, loader: ({ request }: { request: Request }) => redirect(`/signin${new URL(request.url).search}`) })),
      ...['sign-up', 'register', 'auth/signup'].map((path) => ({ path, loader: ({ request }: { request: Request }) => redirect(`/signup${new URL(request.url).search}`) })),
      { path: 'signup', ...page(() => import('./pages/auth/SignUp')) },
      { path: 'auth/forgot', ...page(() => import('./pages/auth/Forgot')) },
      { path: 'auth/magic-link', ...page(() => import('./pages/auth/MagicRequest')) },
      { path: 'auth/magic', ...page(() => import('./pages/auth/MagicVerify')) },
      { path: 'auth/verify', ...page(() => import('./pages/auth/MagicVerify')) },
      { path: 'auth/reset', ...page(() => import('./pages/auth/Reset')) },
      { path: 'about', ...page(() => import('./pages/static/About')) },
      { path: 'support', ...page(() => import('./pages/static/Support')) },
      { path: 'safety', ...page(() => import('./pages/static/Safety')) },
      { path: 'privacy', ...page(() => import('./pages/static/Privacy')) },
      { path: 'terms', ...page(() => import('./pages/static/Terms')) },
      { path: 'pricing', ...page(() => import('./pages/static/Pricing')) },
      { path: 'account-deleted', ...page(() => import('./pages/AccountDeleted')) },
      { path: 'oauth/consent', ...page(() => import('./pages/OAuthConsent')) },
      { path: '*', ...page(() => import('./pages/NotFound')) },
    ],
  },
];
