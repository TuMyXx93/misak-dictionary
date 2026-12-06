import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRbacCache } from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { adminTaxonomyRoutes } from './adminTaxonomyRoutes.js';

const mockObtenerArbol = vi.fn();
const mockActualizarCampo = vi.fn();

const mockMediosList = vi.fn();
const mockMediosAssign = vi.fn();
const mockMediosUpdate = vi.fn();
const mockMediosReorder = vi.fn();
const mockMediosUnlink = vi.fn();

vi.mock('../../../application/use-cases/admin/ManageTaxonomiaUseCase.js', () => ({
  ManageTaxonomiaUseCase: class {
    obtenerArbol = mockObtenerArbol;
    actualizarCampo = mockActualizarCampo;
  },
}));

vi.mock('../../../application/use-cases/admin/ManageTaxonomiaMediosUseCase.js', () => ({
  ManageTaxonomiaMediosUseCase: class {
    list = mockMediosList;
    assign = mockMediosAssign;
    updateLink = mockMediosUpdate;
    reorderGaleria = mockMediosReorder;
    unlink = mockMediosUnlink;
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

describe('adminTaxonomyRoutes — medios taxonómicos y OCC (Spec 017)', () => {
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
    await app.register(adminTaxonomyRoutes, { prefix: '/api/admin/dictionary/taxonomia' });
    await app.ready();
  });

  afterEach(async () => {
    clearRbacCache();
    await app.close();
  });

  it('requiere autenticación (401) y permisos en /:nivel/:id/medios (403 sin permisos)', async () => {
    const res401 = await app.inject({
      method: 'GET',
      url: '/api/admin/dictionary/taxonomia/campo/1/medios',
    });
    expect(res401.statusCode).toBe(401);

    mockUserPermissions = [PERMISSIONS.AUDITORIA_LEER];
    const res403 = await app.inject({
      method: 'GET',
      url: '/api/admin/dictionary/taxonomia/campo/1/medios',
      headers: { authorization: 'Bearer editor-token' },
    });
    expect(res403.statusCode).toBe(403);
  });

  it('soporta GET/POST/PUT reordenar/PATCH/DELETE /:nivel/:id/medios*', async () => {
    mockUserPermissions = [PERMISSIONS.DICCIONARIO_LEER, PERMISSIONS.MEDIOS_ESCRIBIR];

    mockMediosList.mockResolvedValueOnce({ portada: null, galeria: [] });
    const getRes = await app.inject({
      method: 'GET',
      url: '/api/admin/dictionary/taxonomia/campo/1/medios',
      headers: { authorization: 'Bearer editor-token' },
    });
    expect(getRes.statusCode).toBe(200);

    mockMediosAssign.mockResolvedValueOnce({ portada: { id: '5', medioId: '9' }, galeria: [] });
    const postRes = await app.inject({
      method: 'POST',
      url: '/api/admin/dictionary/taxonomia/campo/1/medios',
      headers: { authorization: 'Bearer editor-token' },
      payload: { medioId: '9', rol: 'portada', focalX: 40, focalY: 60 },
    });
    expect(postRes.statusCode).toBe(201);

    mockMediosReorder.mockResolvedValueOnce({ portada: null, galeria: [{ id: '6', orden: 0 }] });
    const reorderRes = await app.inject({
      method: 'PUT',
      url: '/api/admin/dictionary/taxonomia/subcampo/2/medios/reordenar',
      headers: { authorization: 'Bearer editor-token' },
      payload: { items: [{ id: '6', orden: 0, version: 1 }] },
    });
    expect(reorderRes.statusCode).toBe(200);
    expect(mockMediosReorder).toHaveBeenCalledTimes(1);

    mockMediosUpdate.mockResolvedValueOnce({ portada: { id: '5', focalX: 30 }, galeria: [] });
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/dictionary/taxonomia/campo/1/medios/5',
      headers: { authorization: 'Bearer editor-token' },
      payload: { focalX: 30, version: 1 },
    });
    expect(patchRes.statusCode).toBe(200);

    mockMediosUnlink.mockResolvedValueOnce({ portada: null, galeria: [] });
    const delRes = await app.inject({
      method: 'DELETE',
      url: '/api/admin/dictionary/taxonomia/campo/1/medios/5',
      headers: { authorization: 'Bearer editor-token' },
      payload: { version: 2 },
    });
    expect(delRes.statusCode).toBe(200);
  });

  it('propaga 409 VERSION_CONFLICT al editar un campo con versión obsoleta', async () => {
    mockUserPermissions = [PERMISSIONS.DICCIONARIO_ESCRIBIR];
    mockActualizarCampo.mockRejectedValueOnce(
      new AppError('Conflicto de versión', 409, true, 'VERSION_CONFLICT', { serverVersion: 4 }),
    );

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/dictionary/taxonomia/campos/1',
      headers: { authorization: 'Bearer editor-token' },
      payload: { espanolTermino: 'Nuevo', version: 1 },
    });

    expect(res.statusCode).toBe(409);
    expect(JSON.parse(res.payload).details.serverVersion).toBe(4);
  });
});
