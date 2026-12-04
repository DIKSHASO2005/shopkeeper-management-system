export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'SESSION_EXPIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'TAX_NOT_CONFIGURED'
  | 'DISCOUNT_LIMIT_EXCEEDED'
  | 'SUBSCRIPTION_SUSPENDED'
  | 'INTERNAL_ERROR';

export interface FieldError {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly errors?: FieldError[];
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    errors?: FieldError[],
    isOperational = true
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  validation: (message: string, errors?: FieldError[], code: ErrorCode = 'VALIDATION_ERROR') =>
    new AppError(400, code, message, errors),
  unauthorized: (message = 'Authentication required.', code: ErrorCode = 'UNAUTHORIZED') =>
    new AppError(401, code, message),
  sessionExpired: (message = 'Your session has expired or is locked. Please re-authenticate.') =>
    new AppError(401, 'SESSION_EXPIRED', message),
  forbidden: (message = 'Access denied.', code: ErrorCode = 'FORBIDDEN') =>
    new AppError(403, code, message),
  notFound: (message = 'Record not found.') =>
    new AppError(404, 'NOT_FOUND', message),
  conflict: (message: string) =>
    new AppError(409, 'CONFLICT', message),
  rateLimited: (message = 'Too many requests. Please try again later.') =>
    new AppError(429, 'RATE_LIMITED', message),
};
