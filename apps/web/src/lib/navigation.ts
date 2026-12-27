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
