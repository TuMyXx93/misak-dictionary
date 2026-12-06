import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRbacCache } from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { adminHomeRoutes } from './adminHomeRoutes.js';

const mockSlidesList = vi.fn();
const mockSlidesCreate = vi.fn();
const mockSlidesUpdate = vi.fn();
const mockSlidesReorder = vi.fn();
const mockSlidesRatify = vi.fn();
const mockSlidesRemove = vi.fn();

const mockSlotsList = vi.fn();
const mockSlotsUpdate = vi.fn();

vi.mock('../../../application/use-cases/home/ManageHeroSlidesUseCase.js', () => ({
  ManageHeroSlidesUseCase: class {
    list = mockSlidesList;
    create = mockSlidesCreate;
    update = mockSlidesUpdate;
    reorder = mockSlidesReorder;
    ratify = mockSlidesRatify;
    remove = mockSlidesRemove;
  },
}));

vi.mock('../../../application/use-cases/home/ManageHomeSlotsUseCase.js', () => ({
  ManageHomeSlotsUseCase: class {
    list = mockSlotsList;
    update = mockSlotsUpdate;
  },
}));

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
      if (token === 'editor-token') {
        return { userId: 11n, username: 'content_admin', roles: ['content_admin'] };
      }
      return null;
    });
  },
}));

describe('adminHomeRoutes (app.inject)', () => {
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
    await app.register(adminHomeRoutes, { prefix: '/api/admin/home' });
    await app.ready();
  });

  afterEach(async () => {
    clearRbacCache();
    await app.close();
  });

  it('requiere autenticación y permisos diferenciados en /hero-slides', async () => {
    const res401 = await app.inject({ method: 'GET', url: '/api/admin/home/hero-slides' });
    expect(res401.statusCode).toBe(401);

    mockUserPermissions = [PERMISSIONS.DICCIONARIO_LEER];
    const res403List = await app.inject({
      method: 'GET',
      url: '/api/admin/home/hero-slides',
      headers: { authorization: 'Bearer editor-token' },
    });
    expect(res403List.statusCode).toBe(403);

    clearRbacCache();
    mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];
    const res403Ratify = await app.inject({
      method: 'POST',
      url: '/api/admin/home/hero-slides/1/ratificar',
      headers: { authorization: 'Bearer editor-token' },
      payload: { version: 1 },
    });
    expect(res403Ratify.statusCode).toBe(403);
  });

  it('soporta CRUD, PUT /reordenar antes de /:id, ratificación y DELETE 204', async () => {
    mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR, PERMISSIONS.TAXONOMIA_RATIFICAR];

    mockSlidesList.mockResolvedValueOnce([{ id: 1n, orden: 0, version: 1 }]);
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/admin/home/hero-slides',
      headers: { authorization: 'Bearer editor-token' },
    });
    expect(listRes.statusCode).toBe(200);
    expect(JSON.parse(listRes.payload).data[0].id).toBe('1');

    mockSlidesCreate.mockResolvedValueOnce({ id: 2n, medioId: 10n, orden: 1, version: 1 });
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/home/hero-slides',
      headers: { authorization: 'Bearer editor-token' },
      payload: { medioId: '10', scrimIntensity: 'alto' },
    });
    expect(createRes.statusCode).toBe(201);
    expect(JSON.parse(createRes.payload).data.id).toBe('2');

    mockSlidesReorder.mockResolvedValueOnce([{ id: 2n, orden: 0, version: 2 }]);
    const reorderRes = await app.inject({
      method: 'PUT',
      url: '/api/admin/home/hero-slides/reordenar',
      headers: { authorization: 'Bearer editor-token' },
      payload: { items: [{ id: '2', orden: 0, version: 1 }] },
    });
    expect(reorderRes.statusCode).toBe(200);
    expect(mockSlidesReorder).toHaveBeenCalledTimes(1);

    mockSlidesUpdate.mockResolvedValueOnce({ id: 2n, version: 3, scrimIntensity: 'suave' });
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/home/hero-slides/2',
      headers: { authorization: 'Bearer editor-token' },
      payload: { scrimIntensity: 'suave', version: 2 },
    });
    expect(patchRes.statusCode).toBe(200);

    mockSlidesRatify.mockResolvedValueOnce({ id: 2n, estado: 'ratificado', version: 4 });
    const ratifyRes = await app.inject({
      method: 'POST',
      url: '/api/admin/home/hero-slides/2/ratificar',
      headers: { authorization: 'Bearer editor-token' },
      payload: { version: 3 },
    });
    expect(ratifyRes.statusCode).toBe(200);
    expect(JSON.parse(ratifyRes.payload).data.estado).toBe('ratificado');

    mockSlidesRemove.mockResolvedValueOnce(undefined);
    const deleteRes = await app.inject({
      method: 'DELETE',
      url: '/api/admin/home/hero-slides/2',
      headers: { authorization: 'Bearer editor-token' },
      payload: { version: 4 },
    });
    expect(deleteRes.statusCode).toBe(204);
  });

  it('expone /slots (GET con permisos de lectura y PATCH con settings:manage)', async () => {
    mockUserPermissions = [PERMISSIONS.DICCIONARIO_LEER];
    mockSlotsList.mockResolvedValueOnce({
      slots: [{ id: 1n, clave: 'ya', etiqueta: 'Ya', posicion: 1, version: 1 }],
      campos: [],
    });

    const getRes = await app.inject({
      method: 'GET',
      url: '/api/admin/home/slots',
      headers: { authorization: 'Bearer editor-token' },
    });
    expect(getRes.statusCode).toBe(200);
    expect(JSON.parse(getRes.payload).data.slots[0].id).toBe('1');

    const forbiddenPatch = await app.inject({
      method: 'PATCH',
      url: '/api/admin/home/slots/1',
      headers: { authorization: 'Bearer editor-token' },
      payload: { etiqueta: 'Ya nuevo', version: 1 },
    });
    expect(forbiddenPatch.statusCode).toBe(403);

    clearRbacCache();
    mockUserPermissions = [PERMISSIONS.AJUSTES_GESTIONAR];
    mockSlotsUpdate.mockRejectedValueOnce(
      new AppError('Conflicto de versión', 409, true, 'VERSION_CONFLICT', { serverVersion: 2 }),
    );
    const conflictPatch = await app.inject({
      method: 'PATCH',
      url: '/api/admin/home/slots/1',
      headers: { authorization: 'Bearer editor-token' },
      payload: { etiqueta: 'Ya nuevo', version: 1 },
    });
    expect(conflictPatch.statusCode).toBe(409);
    expect(JSON.parse(conflictPatch.payload).details.serverVersion).toBe(2);
  });

  it('permite GET /hero-slides a MEDIOS_LEER, AJUSTES_GESTIONAR y TAXONOMIA_RATIFICAR y bloquea mutaciones sin MEDIOS_ESCRIBIR', async () => {
    for (const perm of [
      PERMISSIONS.MEDIOS_LEER,
      PERMISSIONS.AJUSTES_GESTIONAR,
      PERMISSIONS.TAXONOMIA_RATIFICAR,
    ]) {
      clearRbacCache();
      mockUserPermissions = [perm];
      mockSlidesList.mockResolvedValueOnce([]);
      const listRes = await app.inject({
        method: 'GET',
        url: '/api/admin/home/hero-slides',
        headers: { authorization: 'Bearer editor-token' },
      });
      expect(listRes.statusCode).toBe(200);
    }

    clearRbacCache();
    mockUserPermissions = [PERMISSIONS.MEDIOS_LEER, PERMISSIONS.AJUSTES_GESTIONAR];

    const resPost = await app.inject({
      method: 'POST',
      url: '/api/admin/home/hero-slides',
      headers: { authorization: 'Bearer editor-token' },
      payload: { medioId: '10' },
    });
    expect(resPost.statusCode).toBe(403);

    const resReorder = await app.inject({
      method: 'PUT',
      url: '/api/admin/home/hero-slides/reordenar',
      headers: { authorization: 'Bearer editor-token' },
      payload: { items: [{ id: '1', orden: 0, version: 1 }] },
    });
    expect(resReorder.statusCode).toBe(403);

    const resPatch = await app.inject({
      method: 'PATCH',
      url: '/api/admin/home/hero-slides/1',
      headers: { authorization: 'Bearer editor-token' },
      payload: { activo: false, version: 1 },
    });
    expect(resPatch.statusCode).toBe(403);

    const resDelete = await app.inject({
      method: 'DELETE',
      url: '/api/admin/home/hero-slides/1',
      headers: { authorization: 'Bearer editor-token' },
      payload: { version: 1 },
    });
    expect(resDelete.statusCode).toBe(403);
  });
});
