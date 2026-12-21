import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default('postgresql://tripsphere:tripsphere_local_pass@localhost:5432/tripsphere?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://127.0.0.1:3000'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
  JWT_ACCESS_SECRET: z.string().min(16).default('change_me_access_secret_min_32_characters_long_local_only'),
  JWT_REFRESH_SECRET: z.string().min(16).default('change_me_refresh_secret_min_32_characters_long_local_only'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECURE: z.string().optional().transform((v) => v === 'true'),
  PYTHON_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  PYTHON_SERVICE_API_KEY: z.string().default('change_me_internal_service_key_local_only'),
  PYTHON_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  HOLD_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  PAYMENT_PROVIDER: z.string().default('local_sandbox'),
  PAYMENT_WEBHOOK_SECRET: z.string().default('change_me_webhook_hmac_secret_local_only'),
  PAYMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  PAYMENT_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  EMAIL_PROVIDER: z.string().default('local_sandbox'),
  MAPS_PROVIDER: z.string().default('local_sandbox'),
  INVENTORY_SYNC_PROVIDER: z.string().default('local_sandbox'),
});

export const env = envSchema.parse(process.env);
