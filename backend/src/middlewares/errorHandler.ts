import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { getEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: 'Route not found.',
    code: 'NOT_FOUND',
    correlationId: _req.correlationId,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const correlationId = req.correlationId;

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      correlationId,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors = err.errors.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    res.status(400).json({
      success: false,
      message: fieldErrors[0]?.message || 'Validation failed.',
      code: 'VALIDATION_ERROR',
      correlationId,
      errors: fieldErrors,
    });
    return;
  }

  // Handle MongoDB duplicate key errors cleanly
  const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown> };
  if (mongoErr && mongoErr.code === 11000) {
    const fields = Object.keys(mongoErr.keyPattern || {}).filter((k) => k !== 'shopId');
    res.status(409).json({
      success: false,
      message: fields.length
        ? `Duplicate value for ${fields.join(', ')}.`
        : 'A record with these unique details already exists.',
      code: 'CONFLICT',
      correlationId,
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const fieldErrors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    res.status(400).json({
      success: false,
      message: fieldErrors[0]?.message || 'Validation failed.',
      code: 'VALIDATION_ERROR',
      correlationId,
      errors: fieldErrors,
    });
    return;
  }

  logger.error('unhandled_error', {
    correlationId,
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.message : String(err),
    stack: getEnv().NODE_ENV !== 'production' && err instanceof Error ? err.stack : undefined,
  });

  const isProd = getEnv().NODE_ENV === 'production';
  res.status(500).json({
    success: false,
    message: isProd
      ? 'An internal server error occurred.'
      : err instanceof Error
      ? err.message
      : 'Internal server error.',
    code: 'INTERNAL_ERROR',
    correlationId,
  });
}
