import 'dotenv/config';
import { createApp } from './app.js';
import { createPool, initializeSchema } from './config/database.js';
import { loadConfig } from './config/env.js';

async function main() {
  const config = loadConfig(process.env);
  const pool = createPool(config.db);

  if (config.autoInitSchema) {
    try {
      await initializeSchema(pool, config.db.name);
      console.log('[db] Schema verified');
    } catch (err) {
      console.error('[db] Schema initialization warning:', err.message);
    }
  }

  const app = createApp({ config, pool });

  const server = app.listen(config.port, () => {
    console.log(`Floor Designer server listening on port ${config.port} (${config.nodeEnv})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
