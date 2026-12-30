// Which ready-made page this visitor gets at this address, or nothing when the app should draw it. The same rules as AppProvider
// (src/lib/app.tsx), ThemeToggle (src/components/Layout.tsx), Home and InstallApp. build.mjs checks it.
import { applyTheme, initialTheme, likelyMember } from '../src/lib/firstView';
import { isStandalone } from '../src/lib/install';
import { initialLocale } from '../src/lib/locale';

export function pick(path) {
  // Somebody signed in here before: the app asks the server first who it is.
  if (location.pathname !== path || likelyMember()) return null;
  // A link with a search, or a step back to one: the page starts with it.
  if (path !== '/' && (location.search || location.hash || history.state?.usr)) return null;
  const theme = initialTheme();
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  return { lang: initialLocale(), theme: theme === 'system' && dark ? 'system-dark' : theme, installed: isStandalone() };
}

export function prepare({ lang }) {
  document.documentElement.lang = lang;
  applyTheme(initialTheme());
}
