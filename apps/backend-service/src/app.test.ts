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
});
