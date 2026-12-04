import { z } from 'zod';

export const loginSchema = z.object({
  emailOrPhone: z.string().trim().min(3, 'Email or mobile is required.').max(120),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const demoLoginSchema = z.object({
  role: z.enum(['owner', 'manager', 'cashier', 'inventory']),
});

export const unlockSchema = z.object({
  password: z.string().min(1, 'Password is required.').max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});
