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

/**
 * nginx sends the files of a page in the order the page names them, and Vite names the styles last. A page shows nothing
 * without its styles, so they go first and the scripts follow.
 */
const stylesFirst = {
  name: 'styles-first',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html: string) {
      const link = / *<link rel="stylesheet"[^>]*>\n/g;
      const script = / *<script type="module"/;
      const styles = (html.match(link) ?? []).join('');
      return script.test(html) ? html.replace(link, '').replace(script, (first) => styles + first) : html;
    },
  },
} satisfies Plugin;

export default defineConfig({
  plugins: [react(), tailwindcss(), startScript(), stylesFirst],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:29977', changeOrigin: false } },
  },
  build: {
    outDir: 'dist',
    // For home/build.mjs, which removes it again.
    manifest: true,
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
