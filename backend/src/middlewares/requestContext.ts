import { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.js';
import { makeCorrelationId } from '../utils/id.js';

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const headerCorr = req.header('x-correlation-id');
  const correlationId = headerCorr && headerCorr.trim().length <= 64 ? headerCorr.trim() : makeCorrelationId();
  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);

  const startedAt = Date.now();
  res.on('finish', () => {
    logger.info('http_request', {
      correlationId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
      shopId: req.tenant?.shopId,
      userId: req.auth?.userId,
    });
  });

  next();
}
