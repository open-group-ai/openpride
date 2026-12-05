import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pool } from './db.ts';

/** Forward-only migrations, each applied once inside a transaction, guarded by an advisory lock. */
export async function migrate(dir?: string): Promise<string[]> {
  const candidates = [dir, new URL('./migrations', import.meta.url).pathname, new URL('../migrations', import.meta.url).pathname].filter(Boolean) as string[];
  const mdir = candidates.find((d) => existsSync(d))!;
  const c = await pool.connect();
  const applied: string[] = [];
  try {
    await c.query('SELECT pg_advisory_lock(727001)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const f of readdirSync(mdir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await c.query('BEGIN');
      try {
        await c.query(readFileSync(join(mdir, f), 'utf8'));
        await c.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
        await c.query('COMMIT');
        applied.push(f);
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      }
    }
  } finally {
    await c.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    c.release();
  }
  return applied;
}

if (process.argv[1] && /migrate\.(ts|js)$/.test(process.argv[1])) {
  migrate().then((a) => { console.log(JSON.stringify({ migrated: a })); return pool.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
