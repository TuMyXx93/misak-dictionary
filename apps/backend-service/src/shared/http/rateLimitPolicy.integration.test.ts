import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRbacCache } from '../auth/rbacMicroCache.js';

vi.mock('../config/prisma.js', () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ ok: 1 }]),
    user: {
      findFirst: vi.fn().mockResolvedValue({ isActive: true, mustChangePassword: false }),
      findUnique: vi.fn().mockResolvedValue({ isActive: true, mustChangePassword: false }),
    },
    rolePermission: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    systemSetting: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    homeSlot: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    campoSemantico: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    medioCultural: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
  },
}));

import { buildApp } from '../../app.js';
import { TokenService } from '../../infrastructure/auth/TokenService.js';

describe('Rate limiting integration in buildApp()', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    clearRbacCache();
    app = await buildApp();
  });

  beforeEach(() => {
    clearRbacCache();
  });

  afterAll(async () => {
    clearRbacCache();
    await app.close();
  });

  it('aplica límites independientes para /api/dictionary/* (300/m), /api/admin/* (600/m) y / (100/15m) mientras exime GET/HEAD /health', async () => {
    const tokenService = new TokenService();
    const tokenAdmin = tokenService.generateAccessToken({
      userId: 303n,
      username: 'admin.bucket',
      email: 'bucket@misak.edu',
      roles: ['admin'],
    });

    const resHealth = await app.inject({ method: 'GET', url: '/health' });
    const resHealthHead = await app.inject({ method: 'HEAD', url: '/health' });
    const resRoot = await app.inject({ method: 'GET', url: '/' });
    const resPublic = await app.inject({ method: 'GET', url: '/api/dictionary/home-slots' });
    const resAdmin = await app.inject({
      method: 'GET',
      url: '/api/admin/dictionary/sentidos',
      headers: { authorization: `Bearer ${tokenAdmin}` },
    });

    expect(resHealth.statusCode).toBe(200);
    expect(resHealth.headers['x-ratelimit-limit']).toBeUndefined();
    expect(resHealth.headers['x-ratelimit-remaining']).toBeUndefined();
    expect(resHealthHead.statusCode).toBe(200);
    expect(resHealthHead.headers['x-ratelimit-limit']).toBeUndefined();
    expect(resHealthHead.headers['x-ratelimit-remaining']).toBeUndefined();
    expect(resRoot.headers['x-ratelimit-limit']).toBe('100');
    expect(resPublic.headers['x-ratelimit-limit']).toBe('300');
    expect(resAdmin.headers['x-ratelimit-limit']).toBe('600');

    const resMe = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${tokenAdmin}` },
    });
    expect(resMe.headers['x-ratelimit-limit']).toBe('600');
  });

  it('aísla contadores admin por userId verificado bajo la misma IP de túnel/NAT', async () => {
    const tokenService = new TokenService();
    const tokenUser1 = tokenService.generateAccessToken({
      userId: 101n,
      username: 'editor.uno',
      email: 'uno@misak.edu',
      roles: ['editor'],
    });
    const tokenUser2 = tokenService.generateAccessToken({
      userId: 202n,
      username: 'editor.dos',
      email: 'dos@misak.edu',
      roles: ['editor'],
    });

    const r1 = await app.inject({
      method: 'GET',
      url: '/api/admin/dictionary/sentidos',
      headers: { authorization: `Bearer ${tokenUser1}` },
    });
    const r2 = await app.inject({
      method: 'GET',
      url: '/api/admin/dictionary/sentidos',
      headers: { authorization: `Bearer ${tokenUser2}` },
    });

    expect(r1.headers['x-ratelimit-limit']).toBe('600');
    expect(r1.headers['x-ratelimit-remaining']).toBe('599');
    expect(r2.headers['x-ratelimit-limit']).toBe('600');
    expect(r2.headers['x-ratelimit-remaining']).toBe('599');
  });

  it('exime peticiones HEAD de streaming multimedia para sondas móviles sin consumir cuota GET', async () => {
    const resHead = await app.inject({
      method: 'HEAD',
      url: '/api/media/00000000-0000-0000-0000-000000000000/stream',
    });

    expect(resHead.headers['x-ratelimit-remaining']).toBeUndefined();

    const resGetStream = await app.inject({
      method: 'GET',
      url: '/api/media/00000000-0000-0000-0000-000000000000/stream',
    });

    expect(resGetStream.headers['x-ratelimit-limit']).toBe('600');
    expect(resGetStream.headers['x-ratelimit-remaining']).toBe('599');
  });
});
