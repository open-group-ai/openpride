import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
// Self-hosted UI font (see fonts.css): no render-blocking third-party stylesheet.
import './fonts.css';
import './styles.css';
import { AppProvider, applyTheme, initialTheme } from './lib/app';
import { loadLanguage, showReload } from './lib/boot';
import { loadMessages } from './lib/i18n';
import { listenForInstall } from './lib/install';
import { initialLocale } from './lib/locale';
import { router } from './router';

// Apply the theme before first paint (no inline scripts allowed by CSP).
applyTheme(initialTheme());
listenForInstall();

const root = document.getElementById('root')!;
const render = () => createRoot(root).render(
  <StrictMode>
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>
  </StrictMode>,
);
// Only the active locale's catalogue is fetched before first render.
void loadLanguage(loadMessages, initialLocale()).then((ok) => (ok ? render() : showReload(root, initialLocale())));
