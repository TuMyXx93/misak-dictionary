import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRbacCache } from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { adminSettingsRoutes } from './adminSettingsRoutes.js';

const mockGetPublicOnlyRatified = vi.fn();
const mockSetPublicOnlyRatified = vi.fn();
const mockGetPublicAccessEnabled = vi.fn();
const mockSetPublicAccessEnabled = vi.fn();
const mockGetHomeHeroConfig = vi.fn();
const mockUpdateHomeHeroConfig = vi.fn();

vi.mock('../../../shared/settings/SystemSettingsService.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../shared/settings/SystemSettingsService.js')>();
  return {
    ...actual,
    SystemSettingsService: class {
      getPublicOnlyRatified = mockGetPublicOnlyRatified;
      setPublicOnlyRatified = mockSetPublicOnlyRatified;
      getPublicAccessEnabled = mockGetPublicAccessEnabled;
      setPublicAccessEnabled = mockSetPublicAccessEnabled;
      getHomeHeroConfig = mockGetHomeHeroConfig;
      updateHomeHeroConfig = mockUpdateHomeHeroConfig;
    },
  };
});

let mockUserPermissions: string[] = [];
let mockMustChangePassword = false;

vi.mock('../../../infrastructure/repositories/PermissionRepository.js', () => ({
  PermissionRepository: class {
    findPermissionNamesForUser = vi.fn(async () => mockUserPermissions);
  },
}));

vi.mock('../../../infrastructure/repositories/UserRepository.js', () => ({
  UserRepository: class {
    checkMustChangePassword = vi.fn(async () => mockMustChangePassword);
  },
}));

vi.mock('../../../infrastructure/auth/TokenService.js', () => ({
  TokenService: class {
    verifyAccessToken = vi.fn((token: string) => {
      if (token === 'admin-token') {
        return { userId: 1n, username: 'admin', roles: ['super_admin'] };
      }
      return null;
    });
  },
}));

describe('adminSettingsRoutes (app.inject)', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    vi.clearAllMocks();
    clearRbacCache();
    mockUserPermissions = [];
    mockMustChangePassword = false;

    app = Fastify();
    app.setErrorHandler((err, _req, reply) => {
      if (err instanceof AppError) {
        return reply.code(err.statusCode).send({
          statusCode: err.statusCode,
          error: err.name,
          message: err.message,
          code: err.code,
          details: err.details,
        });
      }
      return reply.code(500).send({ message: 'Internal Error' });
    });
    await app.register(adminSettingsRoutes, { prefix: '/api/admin/settings' });
    await app.ready();
  });

  afterEach(async () => {
    clearRbacCache();
    await app.close();
  });

  it('retorna 401 sin token y 403 sin permiso settings:manage', async () => {
    const res401 = await app.inject({ method: 'GET', url: '/api/admin/settings/home-hero' });
    expect(res401.statusCode).toBe(401);

    mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];
    const res403 = await app.inject({
      method: 'GET',
      url: '/api/admin/settings/home-hero',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(res403.statusCode).toBe(403);
  });

  it('GET /home-hero retorna config, version y updatedAt con permiso settings:manage', async () => {
    mockUserPermissions = [PERMISSIONS.AJUSTES_GESTIONAR];
    mockGetHomeHeroConfig.mockResolvedValue({
      config: {
        autoRotateEnabled: true,
        intervalSeconds: 8,
        transitionDurationMs: 700,
        transitionStyle: 'crossfade',
        pauseOnHoverOrFocus: true,
        showIndicators: true,
        showCreditsChip: false,
      },
      version: 3,
      updatedAt: new Date('2026-12-01T12:00:00.000Z'),
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/settings/home-hero',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.version).toBe(3);
    expect(body.config.intervalSeconds).toBe(8);
  });

  it('PUT y PATCH /home-hero validan Zod (400), actualizan (200) y propagan 409 VERSION_CONFLICT', async () => {
    mockUserPermissions = [PERMISSIONS.AJUSTES_GESTIONAR];

    const badRes = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings/home-hero',
      headers: { authorization: 'Bearer admin-token' },
      payload: { intervalSeconds: 99, version: 1 },
    });
    expect(badRes.statusCode).toBe(400);

    mockUpdateHomeHeroConfig.mockResolvedValueOnce({
      config: {
        autoRotateEnabled: false,
        intervalSeconds: 12,
        transitionDurationMs: 700,
        transitionStyle: 'subtle-zoom',
        pauseOnHoverOrFocus: true,
        showIndicators: true,
        showCreditsChip: true,
      },
      version: 4,
      updatedAt: new Date('2026-12-01T12:15:00.000Z'),
    });

    const okRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings/home-hero',
      headers: { authorization: 'Bearer admin-token' },
      payload: { intervalSeconds: 12, transitionStyle: 'subtle-zoom', version: 3 },
    });
    expect(okRes.statusCode).toBe(200);
    expect(JSON.parse(okRes.payload).version).toBe(4);

    mockUpdateHomeHeroConfig.mockRejectedValueOnce(
      new AppError('Conflicto de versión', 409, true, 'VERSION_CONFLICT', { serverVersion: 5 }),
    );
    const conflictRes = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings/home-hero',
      headers: { authorization: 'Bearer admin-token' },
      payload: { intervalSeconds: 10, version: 1 },
    });
    expect(conflictRes.statusCode).toBe(409);
    expect(JSON.parse(conflictRes.payload).details.serverVersion).toBe(5);
  });

  it('GET y PATCH /api/admin/settings gestionan publicOnlyRatified y publicAccessEnabled con settings:manage', async () => {
    const unauthRes = await app.inject({ method: 'GET', url: '/api/admin/settings' });
    expect(unauthRes.statusCode).toBe(401);

    mockUserPermissions = [PERMISSIONS.DICCIONARIO_LEER];
    const forbiddenRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      headers: { authorization: 'Bearer admin-token' },
      payload: { publicAccessEnabled: false },
    });
    expect(forbiddenRes.statusCode).toBe(403);

    mockUserPermissions = [PERMISSIONS.AJUSTES_GESTIONAR];
    clearRbacCache();
    mockGetPublicOnlyRatified.mockResolvedValue(true);
    mockGetPublicAccessEnabled.mockResolvedValue(true);

    const getRes = await app.inject({
      method: 'GET',
      url: '/api/admin/settings',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(getRes.statusCode).toBe(200);
    expect(JSON.parse(getRes.payload)).toEqual({
      publicOnlyRatified: true,
      publicAccessEnabled: true,
    });

    const badPatch = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      headers: { authorization: 'Bearer admin-token' },
      payload: {},
    });
    expect(badPatch.statusCode).toBe(400);

    mockSetPublicAccessEnabled.mockResolvedValueOnce(false);
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      headers: { authorization: 'Bearer admin-token' },
      payload: { publicAccessEnabled: false },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(mockSetPublicAccessEnabled).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ userId: 1n, username: 'admin' }),
    );
    expect(JSON.parse(patchRes.payload)).toEqual({
      publicOnlyRatified: true,
      publicAccessEnabled: false,
    });
  });

  it('GET, PUT y PATCH /api/admin/settings/public-access-enabled operan con auditoría', async () => {
    mockUserPermissions = [PERMISSIONS.AJUSTES_GESTIONAR];
    mockGetPublicAccessEnabled.mockResolvedValueOnce(false);

    const getRes = await app.inject({
      method: 'GET',
      url: '/api/admin/settings/public-access-enabled',
      headers: { authorization: 'Bearer admin-token' },
    });
    expect(getRes.statusCode).toBe(200);
    expect(JSON.parse(getRes.payload)).toEqual({
      enabled: false,
      value: false,
      publicAccessEnabled: false,
    });

    mockSetPublicAccessEnabled.mockResolvedValueOnce(true);
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings/public-access-enabled',
      headers: { authorization: 'Bearer admin-token' },
      payload: { publicAccessEnabled: true },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(JSON.parse(patchRes.payload)).toEqual({
      enabled: true,
      value: true,
      publicAccessEnabled: true,
    });
  });
});
