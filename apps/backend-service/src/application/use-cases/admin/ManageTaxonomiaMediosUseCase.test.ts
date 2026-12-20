import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { ManageTaxonomiaMediosUseCase } from './ManageTaxonomiaMediosUseCase.js';

describe('ManageTaxonomiaMediosUseCase (Spec 017 T-025)', () => {
  const actor = {
    userId: 10n,
    username: 'content_admin',
    ipAddress: '127.0.0.1',
    userAgent: 'Vitest',
  };

  let mockPrisma: {
    $transaction: ReturnType<typeof vi.fn>;
    campoSemantico: { findFirst: ReturnType<typeof vi.fn> };
    subcampoSemantico: { findFirst: ReturnType<typeof vi.fn> };
    microcampo: { findFirst: ReturnType<typeof vi.fn> };
    medioCultural: { findFirst: ReturnType<typeof vi.fn> };
    taxonomiaMedio: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };
  let mockAudit: { recordInTx: ReturnType<typeof vi.fn> };
  let useCase: ManageTaxonomiaMediosUseCase;

  const baseLinkRow = {
    id: 500n,
    uuid: 'tm-uuid-500',
    medioId: 20n,
    rol: 'portada',
    orden: 0,
    focalX: 45,
    focalY: 55,
    caption: 'Casa tradicional Misak',
    version: 1,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    medio: {
      id: 20n,
      uuid: 'med-uuid-20',
      tipo: 'imagen',
      estado: 'ratificado',
      altText: 'Casa tradicional',
      descripcionEspanol: 'Descripción',
      descripcionNamtrik: 'Ya',
      hablanteAutor: 'Colectivo',
      licenciaComunitaria: 'CC-BY-NC-SA',
      anchoPx: 1200,
      altoPx: 800,
      variantes: [],
    },
  };

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => cb(mockPrisma)),
      campoSemantico: { findFirst: vi.fn() },
      subcampoSemantico: { findFirst: vi.fn() },
      microcampo: { findFirst: vi.fn() },
      medioCultural: { findFirst: vi.fn() },
      taxonomiaMedio: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    mockAudit = {
      recordInTx: vi.fn().mockResolvedValue(undefined),
    };
    useCase = new ManageTaxonomiaMediosUseCase(
      mockPrisma as unknown as PrismaClient,
      mockAudit as unknown as AuditService,
    );
  });

  it('asigna portada reemplazando transaccionalmente una portada previa y audita IP/UA', async () => {
    mockPrisma.medioCultural.findFirst.mockResolvedValue({
      id: 20n,
      uuid: 'med-uuid-20',
      tipo: 'imagen',
      estado: 'ratificado',
    });
    mockPrisma.campoSemantico.findFirst.mockResolvedValue({
      id: 1n,
      version: 2,
      updatedAt: new Date('2026-12-01T09:00:00.000Z'),
    });
    mockPrisma.taxonomiaMedio.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    mockPrisma.taxonomiaMedio.create.mockResolvedValue({ id: 500n });
    mockPrisma.taxonomiaMedio.findMany.mockResolvedValue([baseLinkRow]);

    const res = await useCase.assign(
      'campo',
      1n,
      { medioId: 20n, rol: 'portada', focalX: 45, focalY: 55, caption: 'Casa tradicional Misak' },
      actor,
    );

    expect(mockPrisma.taxonomiaMedio.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ campoSemanticoId: 1n, rol: 'portada', deletedAt: null }),
      }),
    );
    expect(res.portada?.medioId).toBe('20');
    expect(res.portada?.heroSlide).toBeNull();
    expect(res.galeria).toEqual([]);
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      mockPrisma,
      expect.objectContaining({
        action: 'TAXONOMIA_MEDIA_ASSIGN',
        entity: 'taxonomia_medios',
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest',
      }),
    );
  });

  it('rechaza medios no imagen con 400 INVALID_MEDIA_TYPE', async () => {
    mockPrisma.medioCultural.findFirst.mockResolvedValue({
      id: 30n,
      uuid: 'audio-30',
      tipo: 'audio',
      estado: 'ratificado',
    });

    await expect(
      useCase.assign(
        'subcampo',
        5n,
        { medioId: 30n, rol: 'galeria', focalX: 50, focalY: 50 },
        actor,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_MEDIA_TYPE',
    });
  });

  it('reordena galería de microcampo/subnivel y lanza 409 VERSION_CONFLICT ante versión obsoleta', async () => {
    mockPrisma.microcampo.findFirst.mockResolvedValue({
      id: 7n,
      version: 1,
      updatedAt: new Date(),
    });
    mockPrisma.taxonomiaMedio.updateMany.mockResolvedValueOnce({ count: 0 });
    mockPrisma.taxonomiaMedio.findUnique.mockResolvedValueOnce({
      ...baseLinkRow,
      id: 501n,
      version: 4,
      deletedAt: null,
    });

    await expect(
      useCase.reorderGaleria('subnivel', 7n, [{ id: 501n, orden: 0, version: 1 }], actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
    });
  });

  it('desvincula medio con versión verificada (409 en conflicto) y registra auditoría', async () => {
    mockPrisma.campoSemantico.findFirst.mockResolvedValue({
      id: 1n,
      version: 1,
      updatedAt: new Date(),
    });
    mockPrisma.taxonomiaMedio.findFirst.mockResolvedValue(baseLinkRow);
    mockPrisma.taxonomiaMedio.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.taxonomiaMedio.findMany.mockResolvedValue([]);

    const res = await useCase.unlink('campo', 1n, 500n, 1, actor);

    expect(res.portada).toBeNull();
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      mockPrisma,
      expect.objectContaining({ action: 'TAXONOMIA_MEDIA_UNLINK', entityId: '500' }),
    );
  });

  it('proyecta heroSlide cuando una imagen taxonómica está vinculada al Hero (R-023)', async () => {
    mockPrisma.campoSemantico.findFirst.mockResolvedValue({
      id: 1n,
      version: 1,
      updatedAt: new Date(),
    });
    mockPrisma.taxonomiaMedio.findMany.mockResolvedValue([
      {
        ...baseLinkRow,
        medio: {
          ...baseLinkRow.medio,
          heroSlides: [
            {
              id: 88n,
              activo: true,
              estado: 'ratificado',
              orden: 0,
              version: 3,
            },
          ],
        },
      },
    ]);

    const res = await useCase.list('campo', 1n);

    expect(res.portada?.heroSlide).toEqual({
      id: '88',
      activo: true,
      estado: 'ratificado',
      orden: 0,
      version: 3,
    });
  });

  it('conserva focalX, focalY y caption en existingSameMedio cuando se omiten y usa 50 al crear', async () => {
    mockPrisma.medioCultural.findFirst.mockResolvedValue({
      id: 20n,
      uuid: 'med-uuid-20',
      tipo: 'imagen',
      estado: 'ratificado',
    });
    mockPrisma.campoSemantico.findFirst.mockResolvedValue({
      id: 1n,
      version: 2,
      updatedAt: new Date('2026-12-01T09:00:00.000Z'),
    });
    mockPrisma.taxonomiaMedio.findFirst.mockResolvedValueOnce(baseLinkRow);
    mockPrisma.taxonomiaMedio.update.mockResolvedValue({ id: 500n });
    mockPrisma.taxonomiaMedio.findMany.mockResolvedValue([baseLinkRow]);

    await useCase.assign('campo', 1n, { medioId: 20n, rol: 'portada' }, actor);

    const updateArg = mockPrisma.taxonomiaMedio.update.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(updateArg.data).not.toHaveProperty('focalX');
    expect(updateArg.data).not.toHaveProperty('focalY');
    expect(updateArg.data).not.toHaveProperty('caption');

    mockPrisma.taxonomiaMedio.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    mockPrisma.taxonomiaMedio.create.mockResolvedValue({ id: 501n });

    await useCase.assign('campo', 1n, { medioId: 20n, rol: 'galeria' }, actor);

    expect(mockPrisma.taxonomiaMedio.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          focalX: 50,
          focalY: 50,
          caption: null,
        }),
      }),
    );
  });
});
