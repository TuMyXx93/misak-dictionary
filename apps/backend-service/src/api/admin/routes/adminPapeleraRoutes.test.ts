import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRbacCache } from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { adminPapeleraRoutes } from './adminPapeleraRoutes.js';

const mockListar = vi.fn();
const mockBuscarEliminado = vi.fn();
const mockRestaurar = vi.fn();
const mockPurgar = vi.fn();

vi.mock('../../../application/use-cases/admin/PapeleraUseCase.js', () => ({
  NIVELES_PAPELERA: ['campo', 'subcampo', 'microcampo', 'sentido', 'medio'] as const,
  PapeleraUseCase: class {
    listar = mockListar;
    buscarEliminado = mockBuscarEliminado;
    restaurar = mockRestaurar;
    purgar = mockPurgar;
  },
}));

let mockPermissions: string[] = [];

vi.mock('../../../infrastructure/repositories/PermissionRepository.js', () => ({
  PermissionRepository: class {
    findPermissionNamesForUser = vi.fn(async () => mockPermissions);
  },
}));

vi.mock('../../../infrastructure/repositories/UserRepository.js', () => ({
  UserRepository: class {
    checkMustChangePassword = vi.fn(async () => false);
    findById = vi.fn(async () => ({ isActive: true, mustChangePassword: false }));
  },
}));

vi.mock('../../../presentation/middleware/authMiddleware.js', () => ({
  authMiddleware: async (req: { user?: unknown }) => {
    req.user = {
      userId: BigInt(10),
      username: 'media_admin_user',
      email: 'media@namtrik.org',
      roles: ['media_admin'],
    };
  },
}));

describe('adminPapeleraRoutes — Acceso acotado de media_admin (Spec 017 R-005)', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    vi.clearAllMocks();
    clearRbacCache();
    mockPermissions = [];
    app = Fastify();
    app.setErrorHandler((err, _req, reply) => {
      if (err instanceof AppError) {
        return reply
          .code(err.statusCode)
          .send({ statusCode: err.statusCode, message: err.message });
      }
      return reply.code(500).send({ statusCode: 500, message: err.message });
    });
    await app.register(adminPapeleraRoutes);
    await app.ready();
  });

  afterEach(async () => {
    clearRbacCache();
    await app.close();
  });

  it('permite a media_admin (solo media:delete) listar únicamente medios en papelera', async () => {
    mockPermissions = [PERMISSIONS.MEDIOS_BORRAR];
    mockListar.mockResolvedValue([
      {
        nivel: 'medio',
        id: '7',
        codigo: 'MED-7',
        namtrik: null,
        espanol: 'paisaje.webp',
        eliminadoAt: new Date('2026-10-01T00:00:00.000Z'),
      },
    ]);

    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(mockListar).toHaveBeenCalledWith({
      incluirDiccionario: false,
      incluirMedios: true,
    });
    expect(res.json()).toHaveLength(1);
    expect(res.json()[0].nivel).toBe('medio');
  });

  it('bloquea con 403 a media_admin al intentar restaurar un sentido o nodo taxonómico, pero permite restaurar un medio', async () => {
    mockPermissions = [PERMISSIONS.MEDIOS_BORRAR];

    const resSentido = await app.inject({ method: 'POST', url: '/sentido/15/restaurar' });
    expect(resSentido.statusCode).toBe(403);
    expect(mockRestaurar).not.toHaveBeenCalled();

    mockRestaurar.mockResolvedValueOnce(undefined);
    const resMedio = await app.inject({ method: 'POST', url: '/medio/7/restaurar' });
    expect(resMedio.statusCode).toBe(204);
    expect(mockRestaurar).toHaveBeenCalledWith(
      'medio',
      7n,
      expect.objectContaining({ userId: 10n }),
    );
  });

  it('rechaza con 403 a usuarios sin dictionary:delete ni media:delete', async () => {
    mockPermissions = [PERMISSIONS.MEDIOS_LEER];

    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(403);
  });

  it('acota a admin (solo dictionary:delete sin media:delete) a entidades de diccionario', async () => {
    mockPermissions = [PERMISSIONS.DICCIONARIO_BORRAR];
    mockListar.mockResolvedValue([]);

    const resList = await app.inject({ method: 'GET', url: '/' });
    expect(resList.statusCode).toBe(200);
    expect(mockListar).toHaveBeenCalledWith({
      incluirDiccionario: true,
      incluirMedios: false,
    });

    const resMedio = await app.inject({ method: 'POST', url: '/medio/7/restaurar' });
    expect(resMedio.statusCode).toBe(403);
    expect(mockRestaurar).not.toHaveBeenCalled();

    mockRestaurar.mockResolvedValueOnce(undefined);
    const resSentido = await app.inject({ method: 'POST', url: '/sentido/15/restaurar' });
    expect(resSentido.statusCode).toBe(204);
    expect(mockRestaurar).toHaveBeenCalledWith(
      'sentido',
      15n,
      expect.objectContaining({ userId: 10n }),
    );
  });
});
