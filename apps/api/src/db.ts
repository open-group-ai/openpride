import pg from 'pg';
import { config } from './config.ts';

pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v))); // numeric → number
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v))); // int8 → number
pg.types.setTypeParser(1082, (v) => v); // date → 'YYYY-MM-DD' (no timezone shift)

/** Postgres refused to OPEN a connection (shared cluster out of slots, starting up, or unreachable). The statement never ran,
 * so retrying it is safe for reads and writes alike. Seen on 8–10 Dec 2026: 53300 on dev and prod (`GET /cities/lisboa` 500). */
export const TRANSIENT_CONNECT_CODES = new Set(['53300', '57P03', '53400', 'ECONNREFUSED', 'ECONNRESET']);
export const isTransientConnect = (e: any) => !!e && TRANSIENT_CONNECT_CODES.has(String(e.code)) && !e.__queryStarted;
const BACKOFF_MS = [50, 200, 600];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms + Math.floor(Math.random() * ms * 0.5)));

class ResilientPool extends pg.Pool {
  override connect(...args: any[]): any {
    if (args.length) return (super.connect as any)(...args); // callback form (used by pg internally): unchanged
    return (async () => {
      for (let i = 0; ; i++) {
        try { return await super.connect(); }
        catch (e) { if (i >= BACKOFF_MS.length || !isTransientConnect(e)) throw e; await pause(BACKOFF_MS[i]); }
      }
    })();
  }
  override query(...args: any[]): any {
    if (typeof args[args.length - 1] === 'function') return (super.query as any)(...args);
    return (async () => {
      // Acquire first (with retry), then run the statement exactly once.
      const c = await this.connect();
      // Same as pg-pool: a client whose statement failed is discarded rather than reused.
      try { const r = await (c.query as any)(...args); c.release(); return r; }
      catch (e) { if (e && typeof e === 'object') (e as any).__queryStarted = true; c.release(e as Error); throw e; }
    })();
  }
}

// Idle connections are returned quickly: the cluster is shared by many apps and slot exhaustion is the observed failure.
export const pool: pg.Pool = new ResilientPool({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 10_000 }) as unknown as pg.Pool;

export type Q = { query: pg.Pool['query'] };

export async function q<T = any>(sql: string, params: unknown[] = [], client: Q = pool): Promise<T[]> {
  const r = await client.query(sql, params as any[]);
  return r.rows as T[];
}
export async function one<T = any>(sql: string, params: unknown[] = [], client: Q = pool): Promise<T | null> {
  const rows = await q<T>(sql, params, client);
  return rows[0] ?? null;
}
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
