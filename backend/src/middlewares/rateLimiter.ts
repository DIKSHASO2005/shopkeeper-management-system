import rateLimit from 'express-rate-limit';
import { getEnv } from '../config/env.js';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => (getEnv().NODE_ENV === 'test' ? 1000 : 25),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
    code: 'RATE_LIMITED',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: () => (getEnv().NODE_ENV === 'test' ? 5000 : 300),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please slow down.',
    code: 'RATE_LIMITED',
  },
});
