import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { pool } from './db/pool';
import { runMigrations } from './db/migrate';
import { seedDatabase } from './db/seed';
import { initDemoSimulator, stopAllSimulators } from './services/simulator';
import { RealtimeHub } from './services/realtime';
import { registerCommentaryListener } from './services/aiCommentary';

async function start() {
  await runMigrations();
  await seedDatabase();

  const app = createApp();
  const server = http.createServer(app);
  const realtimeHub = new RealtimeHub(server);
  const stopCommentary = registerCommentaryListener();

  server.listen(env.port, '0.0.0.0', async () => {
    console.log(`[Server] Krikbuzz Live backend listening on port ${env.port}`);
    try {
      await initDemoSimulator();
    } catch (err) {
      console.error('[Server] Failed to auto-start demo simulator:', err);
    }
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down...');
    stopAllSimulators();
    stopCommentary();
    await realtimeHub.close();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch(async (err) => {
  const message = err instanceof Error ? err.message : 'Unknown startup failure';
  console.error(`[Server] Startup failed: ${message}`);
  await pool.end().catch(() => undefined);
  process.exit(1);
});
