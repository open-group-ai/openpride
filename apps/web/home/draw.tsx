import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProvider } from '../src/lib/app';
import { loadMessages } from '../src/lib/i18n';
import { initialLocale } from '../src/lib/locale';
import { PHOTOS } from '../src/lib/photos';
import Home from '../src/pages/Home';
import { routes } from '../src/router';

export { pick } from './pick.js';

/** Everything the first drawing of the home page depends on. The first value of each is the usual one. */
export const axes = { lang: ['pt-PT', 'en', 'es'], theme: ['system', 'system-dark', 'light', 'dark'], installed: [false, true] };

export const browser = ({ lang, theme, installed }: { lang: string; theme: string; installed: boolean }) => ({
  storage: theme.startsWith('system') ? {} : { 'op.theme': theme },
  languages: [lang],
  media: [...(theme === 'system-dark' ? ['(prefers-color-scheme: dark)'] : []), ...(installed ? ['(display-mode: standalone)'] : [])],
});

/** For the <head> of home.html, so the photo starts with the first scripts: one link per AVIF <source> of the hero (src/pages/Home.tsx). */
const photo = (href: string, media: string) => `<link rel="preload" as="image" type="image/avif" href="${href}" media="${media}" fetchpriority="high">`;
const HERO = photo(PHOTOS.hero.avif, 'not all and (min-width: 600px)') + photo(PHOTOS.hero.avif2, '(min-width: 600px)');

/** The same steps as src/main.tsx, so React can take it over. */
export async function draw() {
  await loadMessages(initialLocale());
  return HERO + renderToString(
    <StrictMode>
      <AppProvider>
        <RouterProvider router={createMemoryRouter(routes(Home), { initialEntries: ['/'] })} />
      </AppProvider>
    </StrictMode>,
  );
}
