import pg from 'pg';
import { config } from './config.ts';

pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v))); // numeric → number
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v))); // int8 → number
pg.types.setTypeParser(1082, (v) => v); // date → 'YYYY-MM-DD' (no timezone shift)

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 30_000 });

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
