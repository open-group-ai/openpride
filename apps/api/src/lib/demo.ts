import { config } from '../config.ts';
import { one, type Q } from '../db.ts';

export const demoEnvironment = config.env === 'development' || config.env === 'test';
export const reservedDemoEmail = (email: string) => email.toLowerCase().endsWith('@openpride.invalid');

export function demoDatabase(env: string, db: string) {
  return (env === 'development' && db === 'openpride_dev')
    || ((env === 'development' || env === 'test') && /^openpride_(local|test)(_[a-z0-9]+)*$/.test(db));
}

export async function requireDemoDatabase(c: Q) {
  const row = await one<{ db: string }>('SELECT current_database() AS db', [], c);
  if (!row || !demoDatabase(config.env, row.db)) throw new Error('demo_database_required');
}

// One-click access is never an organization, staff or AI login.
export async function publicDemoMember() {
  if (!demoEnvironment) return null;
  const row = await one<{ db: string }>('SELECT current_database() AS db');
  if (!row || !demoDatabase(config.env, row.db)) return null;
  return one<{ id: string }>(`SELECT u.id FROM users u WHERE email = 'demo-member@openpride.invalid'
    AND account_type = 'demo' AND roles = ARRAY['member']::text[] AND suspended_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM org_members m WHERE m.user_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM group_members g WHERE g.user_id = u.id AND g.role <> 'member')`);
}

export async function allowReservedLogin(email: string, id: string) {
  if (!reservedDemoEmail(email)) return true;
  if (!demoEnvironment) return false;
  if (email.toLowerCase() === 'demo-member@openpride.invalid') return (await publicDemoMember())?.id === id;
  const row = await one<{ db: string }>(`SELECT current_database() AS db FROM users
    WHERE id = $1 AND account_type IN ('demo','ai') AND suspended_at IS NULL`, [id]);
  return !!row && demoDatabase(config.env, row.db);
}

export function demoId(row: { id: string } | undefined) {
  if (!row) throw new Error('demo_record_conflict');
  return row.id;
}
