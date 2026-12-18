import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_VERSION, envSchema, parseEnv, resolvePackageVersion } from './env.js';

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

  it('aplica defaults R2/media y exige variables S3_* cuando STORAGE_DRIVER=s3', () => {
    const defaultsResult = envSchema.parse(BASE_REQUIRED_ENV);
    expect(defaultsResult.STORAGE_DRIVER).toBe('local');
    expect(defaultsResult.MEDIA_DELIVERY_MODE).toBe('proxy');
    expect(defaultsResult.MEDIA_DOWNLOAD_DELIVERY).toBe('redirect');
    expect(defaultsResult.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS).toBe(300);
    expect(defaultsResult.MEDIA_PRESIGN_ADMIN_TTL_SECONDS).toBe(60);
    expect(defaultsResult.S3_REGION).toBe('auto');
    expect(defaultsResult.S3_FORCE_PATH_STYLE).toBe(true);

    const incompleteS3 = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      STORAGE_DRIVER: 's3',
    });
    expect(incompleteS3.success).toBe(false);
    if (!incompleteS3.success) {
      const fields = incompleteS3.error.issues.map((issue) => issue.path.join('.'));
      expect(fields).toEqual(
        expect.arrayContaining([
          'S3_ENDPOINT',
          'S3_BUCKET',
          'S3_ACCESS_KEY_ID',
          'S3_SECRET_ACCESS_KEY',
        ]),
      );
    }

    const validS3 = envSchema.parse({
      ...BASE_REQUIRED_ENV,
      STORAGE_DRIVER: 's3',
      MEDIA_DELIVERY_MODE: 'redirect',
      MEDIA_DOWNLOAD_DELIVERY: 'proxy',
      MEDIA_PRESIGN_PUBLIC_TTL_SECONDS: '240',
      MEDIA_PRESIGN_ADMIN_TTL_SECONDS: '45',
      S3_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com',
      S3_BUCKET: 'misak-media-staging',
      S3_ACCESS_KEY_ID: 'r2-access-key',
      S3_SECRET_ACCESS_KEY: 'r2-secret-key',
      S3_FORCE_PATH_STYLE: 'false',
    });
    expect(validS3.MEDIA_DELIVERY_MODE).toBe('redirect');
    expect(validS3.MEDIA_DOWNLOAD_DELIVERY).toBe('proxy');
    expect(validS3.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS).toBe(240);
    expect(validS3.MEDIA_PRESIGN_ADMIN_TTL_SECONDS).toBe(45);
    expect(validS3.S3_FORCE_PATH_STYLE).toBe(false);
  });

  it('valida EDGE_PROXY_ENFORCE=true exigiendo EDGE_PROXY_SECRET de al menos 32 caracteres', () => {
    const defaultsResult = envSchema.parse(BASE_REQUIRED_ENV);
    expect(defaultsResult.EDGE_PROXY_ENFORCE).toBe(false);
    expect(defaultsResult.EDGE_PROXY_SECRET).toBeUndefined();

    const missingSecret = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      EDGE_PROXY_ENFORCE: 'true',
    });
    expect(missingSecret.success).toBe(false);
    if (!missingSecret.success) {
      expect(missingSecret.error.issues.some((i) => i.path.includes('EDGE_PROXY_SECRET'))).toBe(
        true,
      );
    }

    const shortSecret = envSchema.safeParse({
      ...BASE_REQUIRED_ENV,
      EDGE_PROXY_ENFORCE: 'true',
      EDGE_PROXY_SECRET: 'demasiado-corto',
    });
    expect(shortSecret.success).toBe(false);

    const validEdge = envSchema.parse({
      ...BASE_REQUIRED_ENV,
      EDGE_PROXY_ENFORCE: 'true',
      EDGE_PROXY_SECRET: 'edge-proxy-secret-valido-con-mas-de-32-caracteres',
    });
    expect(validEdge.EDGE_PROXY_ENFORCE).toBe(true);
    expect(validEdge.EDGE_PROXY_SECRET).toBe('edge-proxy-secret-valido-con-mas-de-32-caracteres');
  });

  it('resuelve APP_VERSION desde package.json incluso sin npm_package_version (producción Docker CMD node dist/server.js)', () => {
    const pkg = JSON.parse(
      readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
    ) as { version: string };

    expect(resolvePackageVersion()).toBe(pkg.version);
    expect(resolvePackageVersion()).not.toBe('0.5.0');
    expect(APP_VERSION).toBe(pkg.version);

    const parsedWithoutNpmVar = parseEnv(BASE_REQUIRED_ENV);
    expect(parsedWithoutNpmVar.npm_package_version).toBe(pkg.version);

    const parsedWithBlankNpmVar = parseEnv({
      ...BASE_REQUIRED_ENV,
      npm_package_version: '   ',
    });
    expect(parsedWithBlankNpmVar.npm_package_version).toBe(pkg.version);

    const parsedWithExplicitNpmVar = parseEnv({
      ...BASE_REQUIRED_ENV,
      npm_package_version: '9.9.9',
    });
    expect(parsedWithExplicitNpmVar.npm_package_version).toBe('9.9.9');

    expect(resolvePackageVersion(new URL('./non-existent-package.json', import.meta.url))).toBe(
      '0.0.0',
    );
  });
});
