import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const START = fileURLToPath(new URL('./src/start.ts', import.meta.url));

/** Tags src/start.ts as a script of its own. Written in index.html, Vite would merge it into the app's script. */
function startScript(): Plugin {
  return {
    name: 'openpride-start-script',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const start = Object.values(bundle ?? {}).find((f) => f.type === 'chunk' && f.facadeModuleId === START);
        if (!start) throw new Error('src/start.ts was not built');
        return [{ tag: 'script', attrs: { type: 'module', async: true, crossorigin: true, src: `/${start.fileName}` }, injectTo: 'head' }];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), startScript()],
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
      input: { index: fileURLToPath(new URL('./index.html', import.meta.url)), start: START },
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
