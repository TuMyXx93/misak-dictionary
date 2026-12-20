/**
 * PapeleraUseCase Tests
 * Restauración de borrados lógicos de la taxonomía (404 si no está en papelera, 409 si colisiona).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../generated/prisma/client.js';

const mockDeleteObjects = vi.hoisted(() => vi.fn().mockResolvedValue({ deleted: [], failed: [] }));

vi.mock('../../../shared/audit/AuditService.js', () => ({
  AuditService: class {
    record = vi.fn().mockResolvedValue(undefined);
    recordInTx = vi.fn().mockResolvedValue(undefined);
  },
}));

vi.mock('../../../shared/storage/storage.factory.js', () => ({
  createStorageService: () => ({
    deleteObjects: mockDeleteObjects,
  }),
}));

vi.mock('../../../shared/config/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn((cb) => cb(prisma)),
    campoSemantico: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    subcampoSemantico: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    microcampo: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    sentidoLexico: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    medioCultural: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    medioVariante: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    sentidoUbicacion: { count: vi.fn() },
  },
}));

import { prisma } from '../../../shared/config/prisma.js';
import { AppError } from '../../../shared/errors/AppError.js';
import {
  clearRatifiedMediaMetaCache,
  ratifiedMediaMetaCache,
} from '../media/RatifiedMediaMetaCache.js';
import { PapeleraUseCase } from './PapeleraUseCase.js';

const actor = { userId: 1n, username: 'moderador' };

describe('PapeleraUseCase', () => {
  let useCase: PapeleraUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new PapeleraUseCase();
  });

  it('restaura un campo borrado y devuelve sin error', async () => {
    vi.mocked(prisma.campoSemantico.findUnique).mockResolvedValue({
      id: 8n,
      deletedAt: new Date('2026-10-01'),
    } as never);
    vi.mocked(prisma.campoSemantico.update).mockResolvedValue({} as never);

    await expect(useCase.restaurar('campo', 8n, actor)).resolves.toBeUndefined();

    expect(prisma.campoSemantico.update).toHaveBeenCalledWith({
      where: { id: 8n },
      data: { deletedAt: null },
    });
  });

  it('rechaza con 404 un elemento que no está en la papelera', async () => {
    vi.mocked(prisma.subcampoSemantico.findUnique).mockResolvedValue({
      id: 3n,
      deletedAt: null,
    } as never);

    await expect(useCase.restaurar('subcampo', 3n, actor)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(prisma.subcampoSemantico.update).not.toHaveBeenCalled();
  });

  it('convierte una colisión única (P2002) en 409 sin dejar la fila a medias', async () => {
    vi.mocked(prisma.microcampo.findUnique).mockResolvedValue({
      id: 9n,
      deletedAt: new Date(),
    } as never);
    vi.mocked(prisma.microcampo.update).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    const error = await useCase.restaurar('microcampo', 9n, actor).catch((e) => e);

    expect(error).toBeInstanceOf(AppError);
    expect(error.statusCode).toBe(409);
  });

  it('lista campos, subcampos y microcampos borrados ordenados por fecha', async () => {
    vi.mocked(prisma.campoSemantico.findMany).mockResolvedValue([
      {
        id: 1n,
        codigo: 'C1',
        namtrikTermino: 'Ya',
        espanolTermino: 'La casa',
        deletedAt: new Date('2026-10-01'),
      },
    ] as never);
    vi.mocked(prisma.subcampoSemantico.findMany).mockResolvedValue([]);
    vi.mocked(prisma.sentidoLexico.findMany).mockResolvedValue([]);
    vi.mocked(prisma.microcampo.findMany).mockResolvedValue([
      {
        id: 2n,
        codigo: 'C1.S1.M1',
        namtrikTermino: null,
        espanolTermino: 'Fogón',
        deletedAt: new Date('2026-10-10'),
      },
    ] as never);

    const elementos = await useCase.listar();

    expect(elementos.map((e) => [e.nivel, e.codigo, e.id])).toEqual([
      ['microcampo', 'C1.S1.M1', '2'],
      ['campo', 'C1', '1'],
    ]);
  });

  it('respeta incluirDiccionario e incluirMedios al listar papelera', async () => {
    vi.mocked(prisma.campoSemantico.findMany).mockResolvedValue([]);
    vi.mocked(prisma.subcampoSemantico.findMany).mockResolvedValue([]);
    vi.mocked(prisma.microcampo.findMany).mockResolvedValue([]);
    vi.mocked(prisma.sentidoLexico.findMany).mockResolvedValue([]);
    vi.mocked(prisma.medioCultural.findMany).mockResolvedValue([]);

    await useCase.listar({ incluirDiccionario: true, incluirMedios: false });
    expect(prisma.sentidoLexico.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.medioCultural.findMany).not.toHaveBeenCalled();

    vi.clearAllMocks();
    await useCase.listar({ incluirDiccionario: false, incluirMedios: true });
    expect(prisma.sentidoLexico.findMany).not.toHaveBeenCalled();
    expect(prisma.campoSemantico.findMany).not.toHaveBeenCalled();
    expect(prisma.medioCultural.findMany).toHaveBeenCalledTimes(1);
  });

  describe('purgar', () => {
    const superAdminActor = {
      userId: 1n,
      username: 'root',
      roles: ['super_admin'],
    };

    const adminActor = {
      userId: 2n,
      username: 'admin',
      roles: ['admin'],
    };

    it('bloquea la purga si el usuario no es super_admin (403)', async () => {
      await expect(useCase.purgar('sentido', 10n, 'C1.E001', adminActor)).rejects.toMatchObject({
        statusCode: 403,
        message: 'Solo el rol super_admin tiene autorización para purgar elementos de la papelera',
      });
    });

    it('bloquea si el código de confirmación no coincide exactamente (400)', async () => {
      vi.mocked(prisma.sentidoLexico.findUnique).mockResolvedValue({
        id: 10n,
        codigo: 'C1.E001',
        deletedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000), // 40 días
      } as never);

      await expect(
        useCase.purgar('sentido', 10n, 'CODIGO_ERRONEO', superAdminActor),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: 'El código de confirmación no coincide con el elemento a purgar',
      });
    });

    it('bloquea si no ha cumplido la retención mínima de 30 días (409)', async () => {
      vi.mocked(prisma.sentidoLexico.findUnique).mockResolvedValue({
        id: 10n,
        codigo: 'C1.E001',
        deletedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // Solo 5 días
      } as never);

      await expect(
        useCase.purgar('sentido', 10n, 'C1.E001', superAdminActor),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: 'No se puede purgar: se requiere una retención mínima de 30 días en papelera',
      });
    });

    it('bloquea la purga de un campo si tiene dependencias activas (409)', async () => {
      vi.mocked(prisma.campoSemantico.findUnique).mockResolvedValue({
        id: 1n,
        codigo: 'C1',
        deletedAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
      } as never);

      vi.mocked(prisma.subcampoSemantico.count).mockResolvedValue(2); // 2 subcampos activos

      await expect(useCase.purgar('campo', 1n, 'C1', superAdminActor)).rejects.toMatchObject({
        statusCode: 409,
        message: 'No se puede purgar: el campo tiene subcampos activos',
      });
    });

    it('purga físicamente y registra auditoría cuando se cumplen todas las condiciones', async () => {
      const fechaEliminado = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
      vi.mocked(prisma.sentidoLexico.findUnique).mockResolvedValue({
        id: 20n,
        codigo: 'C1.S1.M1.E002',
        espanolGlosa: 'río',
        deletedAt: fechaEliminado,
      } as never);

      vi.mocked(prisma.sentidoLexico.delete).mockResolvedValue({} as never);
      vi.mocked(prisma.medioCultural.count).mockResolvedValue(0);
      vi.mocked(prisma.medioCultural.findMany).mockResolvedValue([]);

      await useCase.purgar('sentido', 20n, 'C1.S1.M1.E002', superAdminActor);

      expect(prisma.sentidoLexico.delete).toHaveBeenCalledWith({
        where: { id: 20n },
      });
    });

    it('lista, restaura y purga elementos multimedia (nivel medio)', async () => {
      const deletedAt = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000);
      vi.mocked(prisma.campoSemantico.findMany).mockResolvedValue([]);
      vi.mocked(prisma.subcampoSemantico.findMany).mockResolvedValue([]);
      vi.mocked(prisma.microcampo.findMany).mockResolvedValue([]);
      vi.mocked(prisma.sentidoLexico.findMany).mockResolvedValue([]);
      vi.mocked(prisma.medioCultural.findMany).mockResolvedValue([
        {
          id: 42n,
          uuid: '22222222-2222-4222-8222-222222222222',
          originalName: 'pronunciacion.webm',
          descripcionEspanol: 'Audio de caracol',
          descripcionNamtrik: 'Milu kalik',
          hablanteAutor: 'Taita',
          deletedAt,
        } as never,
      ]);

      const lista = await useCase.listar();
      expect(lista).toHaveLength(1);
      expect(lista[0]).toMatchObject({
        nivel: 'medio',
        id: '42',
        codigo: 'MED-42',
        espanol: 'Audio de caracol',
      });

      vi.mocked(prisma.medioCultural.findUnique).mockResolvedValue({
        id: 42n,
        uuid: '22222222-2222-4222-8222-222222222222',
        filename: 'audios/file.webm',
        deletedAt,
      } as never);
      vi.mocked(prisma.medioCultural.update).mockResolvedValue({} as never);

      await useCase.restaurar('medio', 42n, actor);
      expect(prisma.medioCultural.update).toHaveBeenCalledWith({
        where: { id: 42n },
        data: { deletedAt: null },
      });

      vi.mocked(prisma.medioCultural.delete).mockResolvedValue({} as never);
      await useCase.purgar('medio', 42n, 'MED-42', superAdminActor);
      expect(prisma.medioCultural.delete).toHaveBeenCalledWith({ where: { id: 42n } });
    });

    it('soporta listar({ soloMedios: true }), bloquea 409 con medios activos y borra archivos en cascada (Spec 017 R-001, R-005)', async () => {
      vi.mocked(prisma.medioCultural.findMany).mockResolvedValue([
        {
          id: 7n,
          uuid: '77777777-7777-4777-8777-777777777777',
          originalName: 'foto.webp',
          descripcionEspanol: 'Foto paisaje',
          descripcionNamtrik: null,
          hablanteAutor: null,
          deletedAt: new Date('2026-10-01'),
        } as never,
      ]);

      const soloMedios = await useCase.listar({ soloMedios: true });
      expect(soloMedios).toHaveLength(1);
      expect(soloMedios[0]?.nivel).toBe('medio');
      expect(prisma.campoSemantico.findMany).not.toHaveBeenCalled();

      const fechaVieja = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
      vi.mocked(prisma.sentidoLexico.findUnique).mockResolvedValue({
        id: 21n,
        codigo: 'C1.S1.M1.E010',
        deletedAt: fechaVieja,
      } as never);
      vi.mocked(prisma.medioCultural.count).mockResolvedValueOnce(1);

      await expect(
        useCase.purgar('sentido', 21n, 'C1.S1.M1.E010', superAdminActor),
      ).rejects.toMatchObject({ statusCode: 409 });

      vi.mocked(prisma.medioCultural.count).mockResolvedValueOnce(0);
      vi.mocked(prisma.medioCultural.findMany).mockResolvedValueOnce([
        {
          id: 99n,
          uuid: 'uuid-99',
          filename: 'media/imagen/2026/12/uuid-99/original.jpg',
          variantes: [
            { objectKey: 'media/imagen/2026/12/uuid-99/thumb_320.webp' },
            { objectKey: 'media/imagen/2026/12/uuid-99/card_640.webp' },
          ],
        } as never,
      ]);
      vi.mocked(prisma.sentidoLexico.delete).mockResolvedValue({} as never);

      await useCase.purgar('sentido', 21n, 'C1.S1.M1.E010', superAdminActor);
      expect(prisma.sentidoLexico.delete).toHaveBeenCalledWith({ where: { id: 21n } });
      expect(mockDeleteObjects).toHaveBeenCalledWith([
        'media/imagen/2026/12/uuid-99/original.jpg',
        'media/imagen/2026/12/uuid-99/thumb_320.webp',
        'media/imagen/2026/12/uuid-99/card_640.webp',
      ]);
    });

    it('reintenta una vez cuando deleteObjects falla transitoriamente con rechazo o fallo parcial (T-012 / R-008)', async () => {
      const injectedDelete = vi
        .fn()
        .mockRejectedValueOnce(new Error('R2 socket reset'))
        .mockResolvedValueOnce({
          deleted: ['media/imagen/2026/12/uuid-retry/original.jpg'],
          failed: [{ objectKey: 'media/imagen/2026/12/uuid-retry/thumb_320.webp', reason: '503' }],
        });

      const retryUseCase = new PapeleraUseCase({
        storageService: {
          putObject: vi.fn(),
          headObject: vi.fn(),
          getObjectStream: vi.fn(),
          deleteObjects: injectedDelete,
        },
        retryDelayMs: 0,
      });

      vi.mocked(prisma.medioCultural.findUnique).mockResolvedValue({
        id: 77n,
        uuid: 'uuid-retry',
        filename: 'media/imagen/2026/12/uuid-retry/original.jpg',
        deletedAt: new Date('2026-11-01T00:00:00Z'),
        auditCode: 'MED-77',
      } as never);
      vi.mocked(prisma.medioVariante.findMany).mockResolvedValueOnce([
        { objectKey: 'media/imagen/2026/12/uuid-retry/thumb_320.webp' },
      ] as never);
      vi.mocked(prisma.medioCultural.delete).mockResolvedValue({} as never);

      await retryUseCase.purgar('medio', 77n, 'MED-77', superAdminActor);

      expect(injectedDelete).toHaveBeenCalledTimes(2);
      expect(injectedDelete).toHaveBeenNthCalledWith(1, [
        'media/imagen/2026/12/uuid-retry/original.jpg',
        'media/imagen/2026/12/uuid-retry/thumb_320.webp',
      ]);
      expect(injectedDelete).toHaveBeenNthCalledWith(2, [
        'media/imagen/2026/12/uuid-retry/original.jpg',
        'media/imagen/2026/12/uuid-retry/thumb_320.webp',
      ]);

      // Segundo caso: fallo parcial en primer intento reintenta solo la clave fallida y logra éxito
      const partialRetryDelete = vi
        .fn()
        .mockResolvedValueOnce({
          deleted: ['media/imagen/2026/12/uuid-p/original.jpg'],
          failed: [{ objectKey: 'media/imagen/2026/12/uuid-p/thumb_320.webp', reason: '503' }],
        })
        .mockResolvedValueOnce({
          deleted: ['media/imagen/2026/12/uuid-p/thumb_320.webp'],
          failed: [],
        });

      const partialRetryUseCase = new PapeleraUseCase({
        storageService: {
          putObject: vi.fn(),
          headObject: vi.fn(),
          getObjectStream: vi.fn(),
          deleteObjects: partialRetryDelete,
        },
        retryDelayMs: 0,
      });

      vi.mocked(prisma.medioCultural.findUnique).mockResolvedValue({
        id: 78n,
        uuid: 'uuid-p',
        filename: 'media/imagen/2026/12/uuid-p/original.jpg',
        deletedAt: new Date('2026-11-01T00:00:00Z'),
        auditCode: 'MED-78',
      } as never);
      vi.mocked(prisma.medioVariante.findMany).mockResolvedValueOnce([
        { objectKey: 'media/imagen/2026/12/uuid-p/thumb_320.webp' },
      ] as never);

      await partialRetryUseCase.purgar('medio', 78n, 'MED-78', superAdminActor);
      expect(partialRetryDelete).toHaveBeenCalledTimes(2);
      expect(partialRetryDelete).toHaveBeenNthCalledWith(2, [
        'media/imagen/2026/12/uuid-p/thumb_320.webp',
      ]);
    });

    it('invalida RatifiedMediaMetaCache al restaurar medio, purgar medio o purgar en cascada (T-010 / R-006)', async () => {
      clearRatifiedMediaMetaCache();
      const baseRecord = {
        id: 88n,
        uuid: 'uuid-restore-purge',
        tipo: 'imagen' as const,
        estado: 'ratificado' as const,
        filename: 'media/imagen/2026/12/uuid-restore-purge/original.jpg',
        originalName: 'img.jpg',
        mimetype: 'image/jpeg',
        sizeBytes: 1000n,
        hashSha256: 'abc12345',
        createdAt: new Date('2026-10-01'),
        updatedAt: new Date('2026-10-01'),
        deletedAt: null,
      };

      // 1) Restaurar medio
      ratifiedMediaMetaCache.set(baseRecord);
      vi.mocked(prisma.medioCultural.findUnique).mockResolvedValue({
        id: 88n,
        uuid: 'uuid-restore-purge',
        deletedAt: new Date('2026-11-01'),
      } as never);
      vi.mocked(prisma.medioCultural.update).mockResolvedValue({} as never);

      await useCase.restaurar('medio', 88n, actor);
      expect(ratifiedMediaMetaCache.get('uuid-restore-purge')).toBeNull();

      // 2) Purgar medio directamente
      ratifiedMediaMetaCache.set(baseRecord);
      await useCase.purgar('medio', 88n, 'MED-88', superAdminActor);
      expect(ratifiedMediaMetaCache.get('uuid-restore-purge')).toBeNull();

      // 3) Purgar nodo padre con medios en cascada
      const cascadedRecord = { ...baseRecord, id: 89n, uuid: 'uuid-cascade-purge' };
      ratifiedMediaMetaCache.set(cascadedRecord);
      vi.mocked(prisma.campoSemantico.findUnique).mockResolvedValue({
        id: 5n,
        codigo: 'C5',
        deletedAt: new Date('2026-10-01'),
      } as never);
      vi.mocked(prisma.subcampoSemantico.count).mockResolvedValue(0);
      vi.mocked(prisma.sentidoUbicacion.count).mockResolvedValue(0);
      vi.mocked(prisma.medioCultural.count).mockResolvedValue(0);
      vi.mocked(prisma.medioCultural.findMany).mockResolvedValue([
        {
          id: 89n,
          uuid: 'uuid-cascade-purge',
          filename: 'media/imagen/2026/12/uuid-cascade-purge/original.jpg',
          variantes: [],
        },
      ] as never);
      vi.mocked(prisma.campoSemantico.delete).mockResolvedValue({} as never);

      await useCase.purgar('campo', 5n, 'C5', superAdminActor);
      expect(ratifiedMediaMetaCache.get('uuid-cascade-purge')).toBeNull();
    });
  });
});
