/**
 * App Configuration Tests (T-027, R-024)
 * Verifica que buildApp() registra correctamente las rutas y añade la cabecera
 * Cache-Control: no-store en rutas administrativas y de autenticación.
 */

import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app.js';
import { authRateLimitKey } from './presentation/routes/authRoutes.js';
import { prisma } from './shared/config/prisma.js';
import { SystemSettingsService } from './shared/settings/SystemSettingsService.js';

describe('Fastify buildApp configuration (T-027)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('el endpoint /health responde 200 y no tiene no-store obligatorio', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('ok');
  });

  it('las rutas de /auth inyectan Cache-Control: no-store (R-024)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
    });

    // Aunque retorne 401 por falta de token, la respuesta debe tener Cache-Control: no-store
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('las rutas de /api/admin inyectan Cache-Control: no-store (R-024)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/governance/progreso',
    });

    // Aunque retorne 401 por falta de token, la respuesta debe tener Cache-Control: no-store
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('las rutas no administrativas públicas (ej. /health o /) no inyectan Cache-Control: no-store', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/',
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control'] ?? '').not.toContain('no-store');
  });

  it('POST /auth/refresh con Content-Type: application/json y body vacío no falla con 400 FST_ERR_CTP_EMPTY_JSON_BODY (Spec 008 R-001)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        'content-type': 'application/json',
        'x-client': 'web-admin',
      },
      payload: '',
    });

    // Sin cookie misak_rt debe responder 401 del controlador, nunca 400 del parser JSON
    expect(res.statusCode).toBe(401);
  });

  it('authRateLimitKey genera claves aisladas por IP e identificador normalizado (username o email)', () => {
    const keyUserA = authRateLimitKey({
      ip: '127.0.0.1',
      body: { username: 'Admin@Misak.Local' },
    });
    const keyUserB = authRateLimitKey({
      ip: '127.0.0.1',
      body: { username: 'test.uno' },
    });
    const keyUserC = authRateLimitKey({
      ip: '127.0.0.1',
      body: { email: 'test2@misak.com' },
    });

    expect(keyUserA).toBe('127.0.0.1:admin@misak.local');
    expect(keyUserB).toBe('127.0.0.1:test.uno');
    expect(keyUserC).toBe('127.0.0.1:test2@misak.com');
    expect(keyUserA).not.toBe(keyUserB);
    expect(keyUserB).not.toBe(keyUserC);
  });

  it('GET /health es liveness puro sin consultar Prisma y GET /health/ready valida SELECT 1 y rate limit 10 req/min', async () => {
    const querySpy = vi.spyOn(prisma, '$queryRaw').mockResolvedValueOnce([{ '?column?': 1 }]);

    const resHealth = await app.inject({
      method: 'GET',
      url: '/health',
    });
    expect(resHealth.statusCode).toBe(200);
    expect(querySpy).not.toHaveBeenCalled();

    const resReadyOk = await app.inject({
      method: 'GET',
      url: '/health/ready',
    });
    expect(resReadyOk.statusCode).toBe(200);
    expect(JSON.parse(resReadyOk.payload)).toMatchObject({
      status: 'ready',
      database: 'up',
    });
    expect(querySpy).toHaveBeenCalledTimes(1);

    querySpy.mockRejectedValueOnce(new Error('Neon waking up timeout'));
    const resReadyDown = await app.inject({
      method: 'GET',
      url: '/health/ready',
    });
    expect(resReadyDown.statusCode).toBe(503);
    expect(JSON.parse(resReadyDown.payload)).toMatchObject({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      status: 'not_ready',
      database: 'down',
    });

    querySpy.mockResolvedValue([{ '?column?': 1 }]);
    for (let i = 0; i < 10; i++) {
      const ok = await app.inject({
        method: 'GET',
        url: '/health/ready',
        remoteAddress: '10.0.0.99',
      });
      expect(ok.statusCode).toBe(200);
    }

    const limited = await app.inject({
      method: 'GET',
      url: '/health/ready',
      remoteAddress: '10.0.0.99',
    });
    expect(limited.statusCode).toBe(429);
    expect(JSON.parse(limited.payload).code).toBe('RATE_LIMITED');
  });

  it('edgeProxyGuard en onRequest bloquea 403 antes de rate-limit y Prisma cuando EDGE_PROXY_ENFORCE=true', async () => {
    const { env } = await import('./shared/config/env.js');
    const prevEnforce = env.EDGE_PROXY_ENFORCE;
    const prevSecret = env.EDGE_PROXY_SECRET;
    const secret = 'app-test-edge-proxy-secret-minimo-32-chars';
    const querySpy = vi.spyOn(prisma, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);

    try {
      env.EDGE_PROXY_ENFORCE = true;
      env.EDGE_PROXY_SECRET = secret;

      // /health permanece accesible sin secreto
      const healthRes = await app.inject({ method: 'GET', url: '/health' });
      expect(healthRes.statusCode).toBe(200);
      expect(querySpy).not.toHaveBeenCalled();

      // 12 intentos sin secreto sobre /health/ready deben responder 403 siempre sin consumir cuota (no 429) ni tocar Prisma
      for (let i = 0; i < 12; i++) {
        const res = await app.inject({
          method: 'GET',
          url: '/health/ready',
          remoteAddress: '198.51.100.77',
          headers: { 'x-misak-client-ip': '203.0.113.10' },
        });
        expect(res.statusCode).toBe(403);
        expect(JSON.parse(res.payload).code).toBe('EDGE_PROXY_REQUIRED');
      }
      expect(querySpy).not.toHaveBeenCalled();

      // Petición autorizada con secreto y nueva IP efectiva sí alcanza Prisma
      const readyWithSecret = await app.inject({
        method: 'GET',
        url: '/health/ready',
        remoteAddress: '198.51.100.77',
        headers: {
          'x-misak-edge-secret': secret,
          'x-misak-client-ip': '203.0.113.10',
        },
      });
      expect(readyWithSecret.statusCode).toBe(200);
      expect(querySpy).toHaveBeenCalledTimes(1);

      // /api/* y /auth/* sin secreto responden 403 antes de lógica de ruta
      const apiDirect = await app.inject({ method: 'GET', url: '/api/dictionary/home-hero' });
      expect(apiDirect.statusCode).toBe(403);
      expect(JSON.parse(apiDirect.payload).code).toBe('EDGE_PROXY_REQUIRED');

      const authDirect = await app.inject({ method: 'GET', url: '/auth/me' });
      expect(authDirect.statusCode).toBe(403);
      expect(JSON.parse(authDirect.payload).code).toBe('EDGE_PROXY_REQUIRED');
    } finally {
      env.EDGE_PROXY_ENFORCE = prevEnforce;
      env.EDGE_PROXY_SECRET = prevSecret;
    }
  });

  it('cuando PUBLIC_ACCESS_ENABLED=false bloquea /api/dictionary/* y /api/media/* con 503 pero nunca /health, /auth/*, /api/admin/* ni /api/public/status', async () => {
    vi.spyOn(SystemSettingsService.prototype, 'getPublicAccessEnabled').mockResolvedValue(false);

    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(200);

    const statusRes = await app.inject({ method: 'GET', url: '/api/public/status' });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.headers['cache-control']).toBe('no-store');
    expect(JSON.parse(statusRes.payload)).toMatchObject({
      publicAccessEnabled: false,
      previewAllowed: false,
    });

    const authMeRes = await app.inject({ method: 'GET', url: '/auth/me' });
    expect(authMeRes.statusCode).toBe(401);

    const authRefreshRes = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { 'x-client': 'web-admin' },
    });
    expect(authRefreshRes.statusCode).toBe(401);

    const adminRes = await app.inject({ method: 'GET', url: '/api/admin/governance/progreso' });
    expect(adminRes.statusCode).toBe(401);

    const dictRes = await app.inject({ method: 'GET', url: '/api/dictionary/home-slots' });
    expect(dictRes.statusCode).toBe(503);
    expect(dictRes.headers['cache-control']).toBe('no-store');
    expect(dictRes.headers['retry-after']).toBe('3600');
    expect(JSON.parse(dictRes.payload).code).toBe('PUBLIC_ACCESS_RESTRICTED');

    const mediaRes = await app.inject({
      method: 'GET',
      url: '/api/media/123e4567-e89b-12d3-a456-426614174000/stream',
    });
    expect(mediaRes.statusCode).toBe(503);
    expect(mediaRes.headers['cache-control']).toBe('no-store');
    expect(mediaRes.headers['retry-after']).toBe('3600');
    expect(JSON.parse(mediaRes.payload).code).toBe('PUBLIC_ACCESS_RESTRICTED');
  });
});
