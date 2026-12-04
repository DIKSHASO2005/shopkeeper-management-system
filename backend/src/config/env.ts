import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/shopkeeper_ms?replicaSet=rs0'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters')
    .default('dev-only-change-this-secret-32-chars!!'),
  JWT_ACCESS_TTL: z.string().min(2).default('15m'),
  SESSION_TTL_HOURS: z.coerce.number().positive().default(8),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  ENABLE_DEMO_AUTH: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().min(500).default(5000),
  BACKUP_DIR: z.string().min(1).default('.backups'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
    }
    if (
      parsed.data.NODE_ENV === 'production' &&
      parsed.data.JWT_ACCESS_SECRET.startsWith('dev-only')
    ) {
      throw new Error('JWT_ACCESS_SECRET must be explicitly set in production');
    }
    if (parsed.data.NODE_ENV === 'production' && !process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI must be explicitly set in production');
    }
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
