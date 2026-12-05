import { config } from './config.ts';
import { pool } from './db.ts';
import { migrate } from './migrate.ts';
import { buildServer } from './server.ts';

const applied = await migrate();
// Grant admin to configured operator emails (idempotent; never removes roles).
if (config.admins.length) {
  await pool.query(`UPDATE users SET roles = array_append(roles, 'admin') WHERE lower(email::text) = ANY($1) AND NOT ('admin' = ANY(roles))`, [config.admins]);
}
const app = await buildServer();
await app.listen({ port: config.port, host: config.host });
app.log.info({ revision: config.revision, env: config.env, migrated: applied }, 'openpride_api_started');

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => { app.close().finally(() => process.exit(0)); });
}
