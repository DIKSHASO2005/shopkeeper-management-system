import { getEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { processPendingOutboxEvents } from '../services/outboxService.js';

let timer: NodeJS.Timeout | null = null;
let running = false;

export function startOutboxWorker(): void {
  if (timer) return;
  const intervalMs = getEnv().OUTBOX_POLL_INTERVAL_MS;
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await processPendingOutboxEvents();
    } catch (err) {
      logger.error('outbox_worker_tick_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
  logger.info('Outbox worker started', { intervalMs });
}

export function stopOutboxWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info('Outbox worker stopped');
  }
}
