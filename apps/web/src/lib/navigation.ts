export function primarySection(path: string) {
  const [, root, tab] = path.split('/');
  if (root === 'concierge') return 'concierge';
  if (root === 'plans' || root === 'plan-invites') return 'plan';
  if (root === 'me') {
    if (tab === 'plans' || tab === 'calendar') return 'plan';
    if (tab === 'inbox') return 'inbox';
    return 'personal';
  }
  if (['events', 'discover', 'cities', 'places', 'organizations', 'resources', 'news', 'community'].includes(root)) return 'discover';
  return null;
}

/** Sign-in or sign-up link that returns to the page the visitor is reading. */
export function authHref(to: '/signin' | '/signup', loc: { pathname: string; search: string; hash: string }) {
  const path = loc.pathname.replace(/\/+$/, '');
  // Between the two forms, keep the destination already chosen.
  if (path === '/signin' || path === '/signup') {
    const next = new URLSearchParams(loc.search).get('next');
    return next ? `${to}?next=${encodeURIComponent(next)}` : to;
  }
  // Email links hold one-time tokens and the others have nothing to return to.
  if (!path || /^\/(auth|unsubscribe|account-deleted)(\/|$)/.test(path)) return to;
  return `${to}?next=${encodeURIComponent(loc.pathname + loc.search + loc.hash)}`;
}
