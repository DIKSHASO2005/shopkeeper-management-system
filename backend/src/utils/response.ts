import { Response } from 'express';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  correlationId?: string
): void {
  res.status(statusCode).json({
    success: true,
    data,
    ...(correlationId ? { correlationId } : {}),
  });
}
