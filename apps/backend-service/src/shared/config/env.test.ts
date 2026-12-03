import { describe, expect, it } from 'vitest';
import { envSchema, parseEnv } from './env.js';

const BASE_REQUIRED_ENV: Record<string, string> = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/misak_test',
  JWT_SECRET: 'test-jwt-secret-key-for-testing-only-32chars-minimum',
  JWT_REFRESH_SECRET: 'test-refresh-secret-key-for-testing-only-32chars-minimum',
};

describe('envSchema y parseEnv (Spec 018 T-001)', () => {
  it('aplica los valores por defecto esperados para pool, timeout, cookies, proxy y video', () => {
    const parsed = parseEnv(BASE_REQUIRED_ENV);

    expect(parsed.PG_POOL_MAX).toBe(15);
    expect(parsed.PG_CONNECT_TIMEOUT_MS).toBe(5000);
    expect(parsed.FAIL_ON_DB_STARTUP_ERROR).toBe(false);
    expect(parsed.COOKIE_SAME_SITE).toBe('lax');
    expect(parsed.TRUST_PROXY_HOPS).toBe(1);
    expect(parsed.MAX_VIDEO_UPLOAD_MB).toBe(100);
  });

  it('acepta valores de staging para Neon Free y contenedores de 512 MB RAM', () => {
    const parsed = parseEnv({
      ...BASE_REQUIRED_ENV,
      NODE_ENV: 'production',
      PG_POOL_MAX: '8',
      PG_CONNECT_TIMEOUT_MS: '15000',
      FAIL_ON_DB_STARTUP_ERROR: 'true',
      COOKIE_SAME_SITE: 'NONE',
      TRUST_PROXY_HOPS: '2',
      MAX_VIDEO_UPLOAD_MB: '25',
      ROOT_BOOTSTRAP_EMAIL: 'root@misak.org',
      ROOT_BOOTSTRAP_PASSWORD: 'RootPasswordMin15',
    });

    expect(parsed.PG_POOL_MAX).toBe(8);
    expect(parsed.PG_CONNECT_TIMEOUT_MS).toBe(15000);
    expect(parsed.FAIL_ON_DB_STARTUP_ERROR).toBe(true);
    expect(parsed.COOKIE_SAME_SITE).toBe('none');
    expect(parsed.TRUST_PROXY_HOPS).toBe(2);
    expect(parsed.MAX_VIDEO_UPLOAD_MB).toBe(25);
  });

  it('parsea correctamente FAIL_ON_DB_STARTUP_ERROR="false" como booleano false (evita trampa Boolean("false"))', () => {
    const parsedFalse = parseEnv({
      ...BASE_REQUIRED_ENV,
      FAIL_ON_DB_STARTUP_ERROR: 'false',
    });
    const parsedZero = parseEnv({
      ...BASE_REQUIRED_ENV,
      FAIL_ON_DB_STARTUP_ERROR: '0',
    });
    const parsedEmpty = parseEnv({
      ...BASE_REQUIRED_ENV,
      FAIL_ON_DB_STARTUP_ERROR: '',
    });

    expect(parsedFalse.FAIL_ON_DB_STARTUP_ERROR).toBe(false);
    expect(parsedZero.FAIL_ON_DB_STARTUP_ERROR).toBe(false);
    expect(parsedEmpty.FAIL_ON_DB_STARTUP_ERROR).toBe(false);
  });

  it('rechaza ROOT_BOOTSTRAP_PASSWORD menor a 15 caracteres, COOKIE_SAME_SITE inválido y MAX_VIDEO_UPLOAD_MB fuera de rango', () => {
    const shortRootPwd = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      ROOT_BOOTSTRAP_PASSWORD: 'TooShort14Char',
    });
    expect(shortRootPwd.success).toBe(false);

    const invalidSameSite = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      COOKIE_SAME_SITE: 'invalid',
    });
    expect(invalidSameSite.success).toBe(false);

    const videoOutOfRange = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      MAX_VIDEO_UPLOAD_MB: '150',
    });
    expect(videoOutOfRange.success).toBe(false);

    const timeoutOutOfRange = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      PG_CONNECT_TIMEOUT_MS: '500',
    });
    expect(timeoutOutOfRange.success).toBe(false);
  });
});
