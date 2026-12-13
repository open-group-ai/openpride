import { config } from './config.ts';
import { migrate } from './migrate.ts';
import { buildServer } from './server.ts';

const applied = await migrate();
const app = await buildServer();
await app.listen({ port: config.port, host: config.host });
app.log.info({ revision: config.revision, env: config.env, migrated: applied }, 'openpride_api_started');

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => { app.close().finally(() => process.exit(0)); });
}
