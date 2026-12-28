// What this device knows before the server answers. The ready-made home page (home/pick.js) uses it too: no React here.
import { store } from './locale';

export type ThemePref = 'system' | 'light' | 'dark';

/** A non-sensitive on-device hint that this browser was last signed in. Guests get the landing page without
 * waiting for /me (it is the LCP element); members keep the loading state until their session is confirmed. */
export const likelyMember = () => store.get('op.member') === '1';

export function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', dark ? 'dark' : 'light');
}
export const initialTheme = (): ThemePref => (store.get('op.theme') as ThemePref) || 'system';
