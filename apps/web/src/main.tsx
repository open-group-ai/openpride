import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import './styles.css';
import { AppProvider, applyTheme, initialTheme } from './lib/app';
import { router } from './router';

// Apply the theme before first paint (no inline scripts allowed by CSP).
applyTheme(initialTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>
  </StrictMode>,
);
