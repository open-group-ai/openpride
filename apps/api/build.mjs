import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
const common = { bundle: true, platform: 'node', target: 'node24', format: 'esm', sourcemap: false,
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" } };
await build({ ...common, entryPoints: { main: 'src/main.ts', worker: 'src/worker.ts', migrate: 'src/migrate.ts', seed: 'src/seed.ts', newsBackfill: 'src/newsBackfill.ts' }, outdir: 'dist' });
mkdirSync('dist/migrations', { recursive: true });
cpSync('migrations', 'dist/migrations', { recursive: true });
console.log('api built');
