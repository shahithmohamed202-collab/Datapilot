import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') {
  // Resolve relative to server/src/config (or server/dist/config) so loading works from any cwd.
  const serverEnvPath = path.resolve(__dirname, '../../.env');
  const rootEnvPath = path.resolve(__dirname, '../../../.env');
  for (const candidate of [serverEnvPath, rootEnvPath]) {
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate, override: false });
    }
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  API_PREFIX: z
    .string()
    .trim()
    .min(1)
    .refine((val) => val.startsWith('/'), 'API_PREFIX must start with "/"')
    .default('/api/v1'),
  CLIENT_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  MONGODB_URI: z
    .string()
    .trim()
    .min(1, 'MONGODB_URI is required')
    .refine((val) => /^mongodb(\+srv)?:\/\//.test(val), 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters')
    .optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default('7d'),
  ACCESS_COOKIE_NAME: z.string().trim().min(1).default('datapilot_access'),
  REFRESH_COOKIE_NAME: z.string().trim().min(1).default('datapilot_refresh'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  PASSWORD_RESET_EXPIRES_MINUTES: z.coerce.number().int().min(5).max(120).default(15),
  EMAIL_VERIFY_EXPIRES_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).default(20),
  STORAGE_LOCAL_DIR: z.string().trim().min(1).default('storage/private'),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().min(1).max(200).default(25),
  MAX_DATASET_ROWS: z.coerce.number().int().min(10).max(500000).default(100000),
  MAX_DATASET_COLUMNS: z.coerce.number().int().min(1).max(1000).default(250),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid server environment configuration:\n${details}`);
}

const allowedOrigins = parsed.data.CLIENT_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = Object.freeze({
  ...parsed.data,
  JWT_REFRESH_SECRET: parsed.data.JWT_REFRESH_SECRET ?? parsed.data.JWT_SECRET,
  ALLOWED_ORIGINS: allowedOrigins,
});

export type Env = typeof env;
