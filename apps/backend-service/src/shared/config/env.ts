/**
 * Environment Configuration
 * Diccionario Misak — Backend Service
 * Validación de variables de entorno con Zod
 */

import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { z } from 'zod';

// Cargar variables de entorno
dotenv.config();

const PACKAGE_JSON_URL = new URL('../../../package.json', import.meta.url);

/**
 * Resuelve la versión real del servicio desde `apps/backend-service/package.json`.
 * Funciona tanto desde `src/` (desarrollo/tests) como desde `dist/` (producción Docker
 * con `CMD ["node", "dist/server.js"]`, donde `npm_package_version` no se inyecta).
 */
export function resolvePackageVersion(packageJsonUrl: URL = PACKAGE_JSON_URL): string {
  try {
    const raw = readFileSync(packageJsonUrl, 'utf8');
    const parsed = JSON.parse(raw) as { version?: unknown };
    if (typeof parsed.version === 'string' && parsed.version.trim() !== '') {
      return parsed.version.trim();
    }
  } catch {
    // Fallback seguro si el manifiesto no está accesible en entornos aislados
  }
  return '0.0.0';
}

const PACKAGE_VERSION = resolvePackageVersion();

/**
 * Parsea variables booleanas sin caer en Boolean('false') === true.
 */
function booleanEnv(defaultValue: boolean) {
  return z.preprocess((value) => {
    if (value === undefined || value === null) return defaultValue;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === '') return defaultValue;
      if (normalized === 'true' || normalized === '1') return true;
      if (normalized === 'false' || normalized === '0') return false;
    }
    return value;
  }, z.boolean());
}

/**
 * Schema de validación para variables de entorno
 */
export const envSchema = z
  .object({
    // Server
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.string().default('3000').transform(Number).pipe(z.number().min(1).max(65535)),
    HOST: z.string().default('0.0.0.0'),
    TRUST_PROXY_HOPS: z
      .string()
      .default('1')
      .transform(Number)
      .pipe(z.number().int().min(0).max(10)),
    EDGE_PROXY_ENFORCE: booleanEnv(false),
    EDGE_PROXY_SECRET: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(32).optional(),
    ),

    // Database
    DATABASE_URL: z.string().url().min(1),
    PG_POOL_MAX: z.string().default('15').transform(Number).pipe(z.number().int().min(1).max(50)),
    PG_CONNECT_TIMEOUT_MS: z
      .string()
      .default('5000')
      .transform(Number)
      .pipe(z.number().int().min(1000).max(60000)),
    FAIL_ON_DB_STARTUP_ERROR: booleanEnv(false),

    // JWT
    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    COOKIE_SAME_SITE: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim().toLowerCase() : undefined),
      z.enum(['lax', 'strict', 'none']).default('lax'),
    ),

    // Security — Argon2id (Spec 002) defaults alineados a OWASP Password Storage
    ARGON2_MEMORY_KIB: z.string().default('65536').transform(Number).pipe(z.number().min(19456)),
    ARGON2_TIME_COST: z.string().default('3').transform(Number).pipe(z.number().min(2)),
    ARGON2_PARALLELISM: z.string().default('4').transform(Number).pipe(z.number().min(1)),
    CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:3000'),
    RATE_LIMIT_MAX: z.string().default('100').transform(Number).pipe(z.number().min(1)),
    RATE_LIMIT_TIMEWINDOW: z.string().default('15m'),
    PUBLIC_RATE_LIMIT_MAX: z.string().default('300').transform(Number).pipe(z.number().min(1)),
    PUBLIC_RATE_LIMIT_WINDOW: z.string().default('1m'),
    ADMIN_RATE_LIMIT_MAX: z.string().default('600').transform(Number).pipe(z.number().min(1)),
    ADMIN_RATE_LIMIT_WINDOW: z.string().default('1m'),
    STREAM_RATE_LIMIT_MAX: z.string().default('600').transform(Number).pipe(z.number().min(1)),
    STREAM_RATE_LIMIT_WINDOW: z.string().default('1m'),
    // Rate limiting específico de auth (Spec 002 R-003)
    AUTH_RATE_LIMIT_MAX: z.string().default('5').transform(Number).pipe(z.number().min(1)),
    AUTH_RATE_LIMIT_WINDOW: z.string().default('15m'),

    // Root bootstrap (Spec 002 R-008) — opcional, solo primer arranque.
    // Docker Compose pasa variables no definidas como string vacío:
    // se normalizan a undefined para que .optional() aplique.
    ROOT_BOOTSTRAP_EMAIL: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.string().email().optional(),
    ),
    ROOT_BOOTSTRAP_PASSWORD: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.string().min(15).optional(),
    ),

    // Logging
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug', 'trace']).default('info'),

    // Almacenamiento y carga de medios (DAM)
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    MEDIA_DELIVERY_MODE: z.enum(['proxy', 'redirect']).default('proxy'),
    MEDIA_DOWNLOAD_DELIVERY: z.enum(['proxy', 'redirect']).default('redirect'),
    MEDIA_PRESIGN_PUBLIC_TTL_SECONDS: z
      .string()
      .default('300')
      .transform(Number)
      .pipe(z.number().int().min(60).max(3600)),
    MEDIA_PRESIGN_ADMIN_TTL_SECONDS: z
      .string()
      .default('60')
      .transform(Number)
      .pipe(z.number().int().min(30).max(300)),
    S3_ENDPOINT: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().url().optional(),
    ),
    S3_REGION: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(1).default('auto'),
    ),
    S3_BUCKET: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(1).optional(),
    ),
    S3_ACCESS_KEY_ID: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(1).optional(),
    ),
    S3_SECRET_ACCESS_KEY: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(1).optional(),
    ),
    S3_FORCE_PATH_STYLE: booleanEnv(true),
    MAX_VIDEO_UPLOAD_MB: z
      .string()
      .default('100')
      .transform(Number)
      .pipe(z.number().int().min(1).max(100)),
    MEDIA_STORAGE_DIR: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().min(1).optional(),
    ),
    MEDIA_PUBLIC_BASE_URL: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().url().optional(),
    ),

    // Seed admin (opcional para prisma/seed.ts; mínimo 15 caracteres)
    SEED_ADMIN_PASSWORD: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.string().min(15).optional(),
    ),
    npm_package_version: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().default(PACKAGE_VERSION),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.STORAGE_DRIVER === 's3') {
      const requiredS3Keys = [
        'S3_ENDPOINT',
        'S3_BUCKET',
        'S3_ACCESS_KEY_ID',
        'S3_SECRET_ACCESS_KEY',
      ] as const;

      for (const key of requiredS3Keys) {
        if (!data[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} es obligatorio cuando STORAGE_DRIVER=s3`,
          });
        }
      }
    }

    if (
      data.EDGE_PROXY_ENFORCE &&
      (!data.EDGE_PROXY_SECRET || data.EDGE_PROXY_SECRET.length < 32)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EDGE_PROXY_SECRET'],
        message:
          'EDGE_PROXY_SECRET (>= 32 caracteres) es obligatorio cuando EDGE_PROXY_ENFORCE=true',
      });
    }
  });

/**
 * Tipo inferido del schema de entorno
 */
export type Env = z.infer<typeof envSchema>;

/**
 * Validar y parsear variables de entorno
 */
export const parseEnv = (source: Record<string, string | undefined> = process.env): Env => {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    console.error('❌ Error validando variables de entorno:');
    console.error(result.error.format());
    throw new Error('Invalid environment variables');
  }

  return result.data;
};

/**
 * Variables de entorno validadas y tipadas
 */
export const env = parseEnv();

/**
 * Helper para verificar si estamos en desarrollo
 */
export const isDevelopment = env.NODE_ENV === 'development';

/**
 * Configuración de CORS origins como array
 */
export const corsOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());

/**
 * Logging configuration object
 */
// biome-ignore lint/suspicious/noExplicitAny: opciones dinámicas de transporte pino-pretty en desarrollo
export const logConfig: any = isDevelopment
  ? {
      level: env.LOG_LEVEL,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'HH:MM:ss',
          ignore: 'pid,hostname',
        },
      },
    }
  : {
      level: env.LOG_LEVEL,
    };

/**
 * Versión semántica del servicio (sincronizada con package.json)
 */
export const APP_VERSION = env.npm_package_version;
