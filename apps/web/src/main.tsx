import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
// Self-hosted UI font (see fonts.css): no render-blocking third-party stylesheet.
import './fonts.css';
import './styles.css';
import { AppProvider } from './lib/app';
import { loadLanguage, showReload } from './lib/boot';
import { applyTheme, initialTheme } from './lib/firstView';
import { loadMessages } from './lib/i18n';
import { listenForInstall } from './lib/install';
import { initialLocale } from './lib/locale';
import { readyRoutes, routes } from './router';

// Apply the theme before first paint (no inline scripts allowed by CSP).
applyTheme(initialTheme());
listenForInstall();

const root = document.getElementById('root')!;
async function start() {
  // A public page can already be on screen (home/build.mjs): React takes it over once the page's own code is here too.
  const readyMade = root.hasAttribute('data-ready-made') ? readyRoutes(window.location.pathname).catch(() => undefined) : undefined;
  // Only the active locale's catalogue is fetched before first render.
  if (!(await loadLanguage(loadMessages, initialLocale()))) return showReload(root, initialLocale());
  const ready = await readyMade;
  const app = (
    <StrictMode>
      <AppProvider>
        <RouterProvider router={createBrowserRouter(ready ?? routes())} />
      </AppProvider>
    </StrictMode>
  );
  if (ready) hydrateRoot(root, app);
  else createRoot(root).render(app);
}
void start();
