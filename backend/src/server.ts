import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { startOutboxWorker, stopOutboxWorker } from './jobs/outboxWorker.js';

async function connectWithRetry(shouldStop: () => boolean): Promise<void> {
  while (!shouldStop()) {
    try {
      await connectDatabase();
      startOutboxWorker();
      return;
    } catch (err) {
      logger.error('MongoDB connection failed; retrying in 10s', {
        error: err instanceof Error ? err.message : String(err),
      });
      await new Promise((resolve) => setTimeout(resolve, 10000));
    }
  }
}

async function bootstrap(): Promise<void> {
  const env = getEnv();
  let shuttingDown = false;

  const app = createApp();
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    logger.info('Backend API listening', { port: env.PORT, env: env.NODE_ENV });
  });

  void connectWithRetry(() => shuttingDown);

  const shutdown = async (signal: string) => {
    shuttingDown = true;
    logger.info('Shutdown signal received', { signal });
    stopOutboxWorker();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start backend server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
