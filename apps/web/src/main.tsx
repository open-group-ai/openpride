import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
// Self-hosted UI font (see fonts.css): no render-blocking third-party stylesheet.
import './fonts.css';
import './styles.css';
import { AppProvider, applyTheme, initialLocale, initialTheme } from './lib/app';
import { loadMessages } from './lib/i18n';
import { listenForInstall } from './lib/install';
import { router } from './router';

// Apply the theme before first paint (no inline scripts allowed by CSP).
applyTheme(initialTheme());
listenForInstall();

const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>
  </StrictMode>,
);
// Only the active locale's catalogue is fetched before first render; a failure falls back to Portuguese.
loadMessages(initialLocale()).catch(() => loadMessages('pt-PT')).catch(() => undefined).finally(render);
