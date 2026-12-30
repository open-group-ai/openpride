import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AppProvider } from '../src/lib/app';
import { loadMessages } from '../src/lib/i18n';
import { initialLocale } from '../src/lib/locale';
import { PHOTOS } from '../src/lib/photos';
import { readyRoutes } from '../src/router';

export { pick } from './pick.js';

/** The public pages, with the file that holds the code of each. test/public-pages.test.ts keeps them in step with the sitemap. */
export const pages: Record<string, string> = {
  '/': 'src/pages/Home.tsx',
  '/discover': 'src/pages/Discover.tsx',
  '/cities': 'src/pages/cities/Cities.tsx',
  '/places': 'src/pages/cities/Places.tsx',
  '/organizations': 'src/pages/Organizations.tsx',
  '/news': 'src/pages/News.tsx',
  '/community': 'src/pages/Community.tsx',
  '/resources': 'src/pages/Resources.tsx',
  '/support': 'src/pages/static/Support.tsx',
  '/concierge': 'src/pages/Concierge.tsx',
  '/capture': 'src/pages/Capture.tsx',
  '/about': 'src/pages/static/About.tsx',
  '/safety': 'src/pages/static/Safety.tsx',
  '/privacy': 'src/pages/static/Privacy.tsx',
  '/terms': 'src/pages/static/Terms.tsx',
  '/pricing': 'src/pages/static/Pricing.tsx',
};

/** Everything the first drawing of a page depends on. The first value of each is the usual one. */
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
export async function draw(path: string) {
  await loadMessages(initialLocale());
  const router = createMemoryRouter(await readyRoutes(path), { initialEntries: [path] });
  return (path === '/' ? HERO : '') + renderToString(
    <StrictMode>
      <AppProvider>
        <RouterProvider router={router} />
      </AppProvider>
    </StrictMode>,
  );
}
