import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ITokenService } from '../../domain/interfaces/IAuthServices.js';
import {
  createPublicAccessGuard,
  createPublicPreviewResponseHook,
  PUBLIC_ACCESS_RESTRICTED_CODE,
  PUBLIC_ACCESS_RESTRICTED_MESSAGE,
  PUBLIC_ACCESS_RETRY_AFTER_SECONDS,
  verifyEditorialPreviewSession,
} from './publicAccessGuard.js';

describe('publicAccessGuard & verifyEditorialPreviewSession', () => {
  let app: FastifyInstance;
  let publicAccessEnabled = true;
  let activeAccount = true;
  let mustChangePassword = false;
  let verifyTokenMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    publicAccessEnabled = true;
    activeAccount = true;
    mustChangePassword = false;

    verifyTokenMock = vi.fn((token: string) => {
      if (token === 'valid-admin-jwt') {
        return {
          userId: 1n,
          username: 'admin',
          email: 'admin@misak.org',
          roles: ['super_admin'],
        };
      }
      if (token === 'valid-editor-jwt') {
        return {
          userId: 2n,
          username: 'editor',
          email: 'editor@misak.org',
          roles: ['content_admin'],
        };
      }
      if (token === 'non-editorial-jwt') {
        return {
          userId: 3n,
          username: 'viewer',
          email: 'viewer@misak.org',
          roles: ['guest_role'],
        };
      }
      return null;
    });

    const tokenService: Pick<ITokenService, 'verifyAccessToken'> = {
      verifyAccessToken: verifyTokenMock,
    };

    const deps = {
      settingsService: {
        getPublicAccessEnabled: async () => publicAccessEnabled,
      },
      tokenService,
      findUserAccountById: async (userId: bigint) => {
        if (userId === 999n) return null;
        return { isActive: activeAccount, mustChangePassword };
      },
    };

    app = Fastify();
    await app.register(cookie);

    app.get('/api/public/status', async (request, reply) => {
      const previewAllowed = await verifyEditorialPreviewSession(request, deps);
      reply.header('Cache-Control', 'no-store');
      return reply.code(200).send({
        publicAccessEnabled,
        previewAllowed,
        message: publicAccessEnabled ? 'OK' : PUBLIC_ACCESS_RESTRICTED_MESSAGE,
      });
    });

    await app.register(async (publicApp) => {
      publicApp.addHook('preHandler', createPublicAccessGuard(deps));
      publicApp.addHook('onSend', createPublicPreviewResponseHook());

      publicApp.get('/api/dictionary/sample', async (request, reply) => {
        if (request.headers['if-none-match'] === '"etag-public"') {
          return reply.code(304).send();
        }
        reply.header('ETag', '"etag-public"');
        reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
        return reply.code(200).send({ items: ['ya'] });
      });
    });

    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('permite acceso público normal con ETag y caché pública cuando PUBLIC_ACCESS_ENABLED=true', async () => {
    publicAccessEnabled = true;

    const res = await app.inject({ method: 'GET', url: '/api/dictionary/sample' });
    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).toBe('"etag-public"');
    expect(res.headers['cache-control']).toBe('public, max-age=60, stale-while-revalidate=300');
    expect(res.headers['x-misak-preview']).toBeUndefined();
  });

  it('responde 503 PUBLIC_ACCESS_RESTRICTED + no-store + Retry-After: 3600 para anónimos y tokens inválidos/suspendidos', async () => {
    publicAccessEnabled = false;

    const anonRes = await app.inject({ method: 'GET', url: '/api/dictionary/sample' });
    expect(anonRes.statusCode).toBe(503);
    expect(anonRes.headers['cache-control']).toBe('no-store');
    expect(anonRes.headers['retry-after']).toBe(String(PUBLIC_ACCESS_RETRY_AFTER_SECONDS));
    expect(anonRes.json()).toMatchObject({
      statusCode: 503,
      code: PUBLIC_ACCESS_RESTRICTED_CODE,
      retryAfterSeconds: 3600,
    });

    const invalidTokenRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: { authorization: 'Bearer expired-or-bad' },
    });
    expect(invalidTokenRes.statusCode).toBe(503);

    const nonEditorialRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: { cookie: 'misak_at=non-editorial-jwt' },
    });
    expect(nonEditorialRes.statusCode).toBe(503);

    activeAccount = false;
    const suspendedRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: { authorization: 'Bearer valid-admin-jwt' },
    });
    expect(suspendedRes.statusCode).toBe(503);
  });

  it('permite vista previa editorial vía cookie misak_at o Bearer, forzando Cache-Control: private, no-store, X-Misak-Preview: 1 y sin ETag/304', async () => {
    publicAccessEnabled = false;

    const cookiePreviewRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: {
        cookie: 'misak_at=valid-editor-jwt',
        'if-none-match': '"etag-public"',
      },
    });
    expect(cookiePreviewRes.statusCode).toBe(200);
    expect(cookiePreviewRes.headers['cache-control']).toBe('private, no-store');
    expect(cookiePreviewRes.headers['x-misak-preview']).toBe('1');
    expect(cookiePreviewRes.headers.etag).toBeUndefined();
    expect(cookiePreviewRes.json()).toEqual({ items: ['ya'] });

    const bearerPreviewRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: {
        authorization: 'Bearer valid-admin-jwt',
      },
    });
    expect(bearerPreviewRes.statusCode).toBe(200);
    expect(bearerPreviewRes.headers['cache-control']).toBe('private, no-store');
    expect(bearerPreviewRes.headers['x-misak-preview']).toBe('1');
    expect(bearerPreviewRes.headers.etag).toBeUndefined();
  });

  it('GET /api/public/status siempre responde 200 con no-store sin exponer datos de cuenta', async () => {
    publicAccessEnabled = false;

    const anonStatus = await app.inject({ method: 'GET', url: '/api/public/status' });
    expect(anonStatus.statusCode).toBe(200);
    expect(anonStatus.headers['cache-control']).toBe('no-store');
    expect(anonStatus.json()).toEqual({
      publicAccessEnabled: false,
      previewAllowed: false,
      message: PUBLIC_ACCESS_RESTRICTED_MESSAGE,
    });

    const editorStatus = await app.inject({
      method: 'GET',
      url: '/api/public/status',
      headers: { cookie: 'misak_at=valid-editor-jwt' },
    });
    expect(editorStatus.statusCode).toBe(200);
    expect(editorStatus.headers['cache-control']).toBe('no-store');
    const body = editorStatus.json();
    expect(body).toEqual({
      publicAccessEnabled: false,
      previewAllowed: true,
      message: PUBLIC_ACCESS_RESTRICTED_MESSAGE,
    });
    expect(JSON.stringify(body)).not.toContain('editor@misak.org');
  });

  it('bloquea vista previa editorial cuando la cuenta requiere cambio obligatorio de contraseña (mustChangePassword=true)', async () => {
    publicAccessEnabled = false;
    mustChangePassword = true;

    const bearerRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: { authorization: 'Bearer valid-admin-jwt' },
    });
    expect(bearerRes.statusCode).toBe(503);
    expect(bearerRes.headers['cache-control']).toBe('no-store');
    expect(bearerRes.json()).toMatchObject({ code: PUBLIC_ACCESS_RESTRICTED_CODE });

    const cookieRes = await app.inject({
      method: 'GET',
      url: '/api/dictionary/sample',
      headers: { cookie: 'misak_at=valid-editor-jwt' },
    });
    expect(cookieRes.statusCode).toBe(503);

    const statusRes = await app.inject({
      method: 'GET',
      url: '/api/public/status',
      headers: { authorization: 'Bearer valid-admin-jwt' },
    });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json()).toEqual({
      publicAccessEnabled: false,
      previewAllowed: false,
      message: PUBLIC_ACCESS_RESTRICTED_MESSAGE,
    });
  });
});
