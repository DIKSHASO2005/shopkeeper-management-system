import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { Errors } from '../utils/errors.js';

function containsUnsafeMongoKeys(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(containsUnsafeMongoKeys);
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
        return true;
      }
      if (containsUnsafeMongoKeys(nested)) {
        return true;
      }
    }
  }
  return false;
}

export function sanitizeInputMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (containsUnsafeMongoKeys(req.body) || containsUnsafeMongoKeys(req.query)) {
    next(Errors.validation('Input contains disallowed operator characters.'));
    return;
  }
  next();
}

export interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
