import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
// Self-hosted (OFL-1.1) so the font ships with the app CSS instead of behind a render-blocking third-party stylesheet.
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import './styles.css';
import { AppProvider, applyTheme, initialLocale, initialTheme } from './lib/app';
import { loadMessages } from './lib/i18n';
import { router } from './router';

// Apply the theme before first paint (no inline scripts allowed by CSP).
applyTheme(initialTheme());

const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>
  </StrictMode>,
);
// Only the active locale's catalogue is fetched before first render; a failure falls back to Portuguese.
loadMessages(initialLocale()).catch(() => loadMessages('pt-PT')).catch(() => undefined).finally(render);
