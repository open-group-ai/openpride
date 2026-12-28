// Which ready-made home page this visitor gets, or nothing when the app should draw it. The same rules as AppProvider
// (src/lib/app.tsx), ThemeToggle (src/components/Layout.tsx), Home and InstallApp. build.mjs checks it.
import { applyTheme, initialTheme, likelyMember } from '../src/lib/firstView';
import { isStandalone } from '../src/lib/install';
import { initialLocale } from '../src/lib/locale';

export function pick() {
  // Somebody signed in here before: the app asks the server first who it is.
  if (location.pathname !== '/' || likelyMember()) return null;
  const theme = initialTheme();
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  return { lang: initialLocale(), theme: theme === 'system' && dark ? 'system-dark' : theme, installed: isStandalone() };
}

export function prepare({ lang }) {
  document.documentElement.lang = lang;
  applyTheme(initialTheme());
}
