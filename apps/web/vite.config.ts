import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'app-store-banner',
      transformIndexHtml() {
        const appId = process.env.OPENPRIDE_PUBLIC_APP_STORE_ID?.trim();
        if (!appId) return [];
        if (!/^[1-9][0-9]+$/.test(appId)) {
          throw new Error('OPENPRIDE_PUBLIC_APP_STORE_ID must be a numeric App Store ID');
        }
        return [{ tag: 'meta', attrs: { name: 'apple-itunes-app', content: `app-id=${appId}` }, injectTo: 'head' }];
      },
    },
  ],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:29977', changeOrigin: false } },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    // Strict CSP (script-src 'self'): never inline the module preload polyfill.
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules') || id.includes('@fontsource')) return undefined;
          if (/[\\/](react|react-dom|react-router|scheduler)[\\/]/.test(id)) return 'react';
          if (id.includes('/zod/')) return 'zod';
          if (id.includes('lucide-react')) return 'icons';
          return 'vendor';
        },
      },
    },
  },
});
