import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { UpdateSentidoSchema } from '../../dtos/AdminSentidoDto.js';
import { UpdateSentidoUseCase } from './UpdateSentidoUseCase.js';

describe('UpdateSentidoUseCase', () => {
  const createMockPrisma = () => {
    const prisma = {
      $transaction: vi.fn((callback: (tx: unknown) => unknown) => callback(prisma)),
      sentidoLexico: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      formaNamtrik: {
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      medioCultural: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    return prisma;
  };
  let mockPrisma: ReturnType<typeof createMockPrisma>;
  let mockAuditService: { recordInTx: ReturnType<typeof vi.fn> };
  let useCase: UpdateSentidoUseCase;

  const actor = {
    userId: 10n,
    username: 'content_admin_user',
  };

  beforeEach(() => {
    mockPrisma = createMockPrisma();

    mockAuditService = {
      recordInTx: vi.fn().mockResolvedValue(undefined),
    };

    useCase = new UpdateSentidoUseCase(
      mockPrisma as unknown as PrismaClient,
      mockAuditService as unknown as AuditService,
    );
  });

  it('actualiza exitosamente e incrementa versión', async () => {
    const sentidoActual = {
      id: 50n,
      version: 1,
      estado: 'borrador',
      espanolGlosa: 'árbol antiguo',
      espanolExplicacion: null,
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: 'antigua nota',
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: null,
      ratificadoAt: null,
      deletedAt: null,
      formas: [
        {
          id: 1n,
          orden: 1,
          lema: 'mɵk',
        },
      ],
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 2,
      observacionEditorial: 'nueva nota editorial',
      formas: sentidoActual.formas,
    });

    const result = await useCase.execute(
      50n,
      {
        version: 1,
        observacionEditorial: 'nueva nota editorial',
      },
      actor,
    );

    expect(mockPrisma.sentidoLexico.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 50n },
        data: expect.objectContaining({
          version: 2,
          observacionEditorial: 'nueva nota editorial',
          ultimoEditorId: 10n,
        }),
      }),
    );

    expect(mockAuditService.recordInTx).toHaveBeenCalled();
    expect(result.version).toBe(2);
  });

  it('lanza 409 enriquecido con serverVersion y serverData si la versión enviada no coincide', async () => {
    const updatedAt = new Date('2026-11-10T10:00:00.000Z');
    mockPrisma.sentidoLexico.findUnique.mockResolvedValue({
      id: 50n,
      version: 3, // Ya está en versión 3
      espanolGlosa: 'agua',
      updatedAt,
      deletedAt: null,
      formas: [{ id: 1n, orden: 1, lema: 'pi' }],
    });

    await expect(
      useCase.execute(
        50n,
        {
          version: 2, // Se envía versión obsoleta 2
          espanolGlosa: 'intento desactualizado',
        },
        actor,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
      message: 'Conflicto de concurrencia: el sentido ha sido modificado por otro usuario',
      details: {
        serverVersion: 3,
        serverData: {
          lema: 'pi',
          glosa: 'agua',
          updatedAt: updatedAt.toISOString(),
        },
      },
    });
  });

  it('degrada automáticamente a borrador y limpia ratificado_* si se edita contenido cultural en un sentido ratificado (R-010)', async () => {
    const sentidoActual = {
      id: 50n,
      version: 2,
      estado: 'ratificado',
      espanolGlosa: 'montaña',
      espanolExplicacion: 'antigua explicacion',
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: null,
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: 99n,
      ratificadoAt: new Date('2026-10-10'),
      deletedAt: null,
      formas: [{ id: 1n, orden: 1, lema: 'pish' }],
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 3,
      estado: 'borrador',
      espanolGlosa: 'montaña alta',
      ratificadoPorId: null,
      ratificadoAt: null,
    });

    await useCase.execute(
      50n,
      {
        version: 2,
        espanolGlosa: 'montaña alta', // Cambio en campo cultural
      },
      actor,
    );

    expect(mockPrisma.sentidoLexico.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 50n },
        data: expect.objectContaining({
          version: 3,
          estado: 'borrador',
          ratificadoPorId: null,
          ratificadoAt: null,
        }),
      }),
    );
  });

  it('no degrada a borrador si la edición no es cultural (solo observacionEditorial)', async () => {
    const sentidoActual = {
      id: 50n,
      version: 2,
      estado: 'ratificado',
      espanolGlosa: 'montaña',
      espanolExplicacion: null,
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: 'antigua nota',
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: 99n,
      ratificadoAt: new Date('2026-10-10'),
      deletedAt: null,
      formas: [{ id: 1n, orden: 1, lema: 'pish' }],
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 3,
      observacionEditorial: 'nueva nota solo editorial',
    });

    await useCase.execute(
      50n,
      {
        version: 2,
        observacionEditorial: 'nueva nota solo editorial',
      },
      actor,
    );

    expect(mockPrisma.sentidoLexico.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 50n },
        data: expect.objectContaining({
          version: 3,
          estado: 'ratificado', // Mantiene ratificado
          ratificadoPorId: 99n,
        }),
      }),
    );
  });

  it('aplica normalización ɵ al actualizar formas preservando el id existente sin borrado masivo', async () => {
    const sentidoActual = {
      id: 50n,
      version: 1,
      estado: 'borrador',
      espanolGlosa: 'casa',
      espanolExplicacion: null,
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: null,
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: null,
      ratificadoAt: null,
      deletedAt: null,
      formas: [{ id: 1n, orden: 1, lema: 'yal' }],
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 2,
      formas: [{ id: 1n, orden: 1, lema: 'yɵl' }],
    });

    await useCase.execute(
      50n,
      {
        version: 1,
        formas: [{ lema: 'yəl' }], // 'ə' se normaliza a 'ɵ'
      },
      actor,
    );

    expect(mockPrisma.formaNamtrik.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.formaNamtrik.createMany).not.toHaveBeenCalled();
    expect(mockPrisma.formaNamtrik.update).toHaveBeenCalledWith({
      where: { id: 1n },
      data: expect.objectContaining({
        orden: 1,
        lema: 'yɵl',
      }),
    });
  });

  it('reconcilia formas por id, desvincula medios de formas removidas y usa offset temporal al reordenar (Spec 017 R-001)', async () => {
    const sentidoActual = {
      id: 50n,
      version: 1,
      estado: 'borrador',
      espanolGlosa: 'casa',
      espanolExplicacion: null,
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: null,
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: null,
      ratificadoAt: null,
      deletedAt: null,
      formas: [
        { id: 11n, orden: 1, lema: 'ya' },
        { id: 12n, orden: 2, lema: 'yal' },
        { id: 13n, orden: 3, lema: 'yik' },
      ],
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 2,
      formas: [
        { id: 12n, orden: 1, lema: 'yal' },
        { id: 11n, orden: 2, lema: 'ya' },
      ],
    });

    await useCase.execute(
      50n,
      {
        version: 1,
        formas: [
          { id: '12', orden: 1, lema: 'yal' },
          { id: '11', orden: 2, lema: 'ya' },
          { orden: 3, lema: 'yɵl' },
        ],
      },
      actor,
    );

    // La forma 13n fue eliminada: primero desvincula sus medios al sentido y luego borra solo id 13n
    expect(mockPrisma.medioCultural.updateMany).toHaveBeenCalledWith({
      where: { formaId: { in: [13n] } },
      data: { formaId: null },
    });
    expect(mockPrisma.formaNamtrik.deleteMany).toHaveBeenCalledWith({
      where: { sentidoId: 50n, id: { in: [13n] } },
    });

    // Como 11n y 12n intercambiaron orden, primero usa offset > 10000 para no violar @@unique([sentidoId, orden])
    const updateCalls = mockPrisma.formaNamtrik.update.mock.calls;
    expect(updateCalls.some((c) => (c[0] as { data: { orden: number } }).data.orden > 10000)).toBe(
      true,
    );
    expect(mockPrisma.formaNamtrik.update).toHaveBeenCalledWith({
      where: { id: 12n },
      data: expect.objectContaining({ orden: 1, lema: 'yal' }),
    });
    expect(mockPrisma.formaNamtrik.update).toHaveBeenCalledWith({
      where: { id: 11n },
      data: expect.objectContaining({ orden: 2, lema: 'ya' }),
    });
    expect(mockPrisma.formaNamtrik.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ orden: 3, lema: 'yɵl', sentidoId: 50n })],
    });
  });

  it('lanza 404 si el sentido no existe', async () => {
    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(null);

    await expect(
      useCase.execute(999n, { version: 1, espanolGlosa: 'test' }, actor),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: 'Sentido no encontrado',
    });
  });

  it('UpdateSentidoSchema no inyecta defaults destructivos y preserva rasgosGramaticales, etiquetaOriginal, categoria, variante y neologismo en PATCH parcial', async () => {
    const parsed = UpdateSentidoSchema.parse({
      version: 2,
      formas: [{ id: '1', orden: 1, lema: 'mɵk' }],
    });

    expect(parsed.formas?.[0]).not.toHaveProperty('rasgosGramaticales');
    expect(parsed.formas?.[0]).not.toHaveProperty('esNeologismo');

    const sentidoActual = {
      id: 50n,
      version: 2,
      estado: 'ratificado',
      espanolGlosa: 'árbol',
      espanolExplicacion: null,
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: null,
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: 77n,
      ratificadoAt: new Date('2026-10-10'),
      deletedAt: null,
      formas: [
        {
          id: 1n,
          orden: 1,
          lema: 'mɵk',
          acepcionHomonima: 2,
          categoriaGramatical: 's., bot.',
          variante: 'V. 1',
          esNeologismo: true,
          rasgosGramaticales: ['s.', 'bot.'],
          etiquetaOriginal: 's., bot.',
        },
      ],
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 3,
    });

    await useCase.execute(50n, parsed, actor);

    expect(mockPrisma.formaNamtrik.update).toHaveBeenCalledWith({
      where: { id: 1n },
      data: {
        orden: 1,
        lema: 'mɵk',
        acepcionHomonima: 2,
        categoriaGramatical: 's., bot.',
        variante: 'V. 1',
        esNeologismo: true,
        rasgosGramaticales: ['s.', 'bot.'],
        etiquetaOriginal: 's., bot.',
      },
    });
    // Sin cambios reales: conserva estado ratificado
    expect(mockPrisma.sentidoLexico.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'ratificado',
          ratificadoPorId: 77n,
        }),
      }),
    );
  });

  it('degrada a borrador (R-010) y audita oldData/newData al editar categoría, rasgos, variante o neologismo de una forma', async () => {
    const sentidoActual = {
      id: 50n,
      version: 2,
      estado: 'ratificado',
      espanolGlosa: 'montaña',
      espanolExplicacion: null,
      namtrikContexto: null,
      nombreCientifico: null,
      observacionEditorial: null,
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      ratificadoPorId: 99n,
      ratificadoAt: new Date('2026-10-10'),
      deletedAt: null,
      formas: [
        {
          id: 1n,
          orden: 1,
          lema: 'pish',
          acepcionHomonima: null,
          categoriaGramatical: 's.',
          variante: null,
          esNeologismo: false,
          rasgosGramaticales: ['s.'],
          etiquetaOriginal: 's.',
        },
      ],
    };

    const updatedForm = {
      id: 1n,
      orden: 1,
      lema: 'pish',
      acepcionHomonima: null,
      categoriaGramatical: 'adj.',
      variante: 'Occidental',
      esNeologismo: true,
      rasgosGramaticales: ['adj.', 'neol.'],
      etiquetaOriginal: 's.',
    };

    mockPrisma.sentidoLexico.findUnique.mockResolvedValue(sentidoActual);
    mockPrisma.sentidoLexico.update.mockResolvedValue({
      ...sentidoActual,
      version: 3,
      estado: 'borrador',
      ratificadoPorId: null,
      ratificadoAt: null,
      formas: [updatedForm],
    });

    await useCase.execute(
      50n,
      {
        version: 2,
        formas: [
          {
            id: '1',
            orden: 1,
            lema: 'pish',
            categoriaGramatical: 'adj.',
            variante: 'Occidental',
            esNeologismo: true,
            rasgosGramaticales: ['adj.', 'neol.'],
          },
        ],
      },
      actor,
    );

    expect(mockPrisma.sentidoLexico.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'borrador',
          ratificadoPorId: null,
          ratificadoAt: null,
        }),
      }),
    );

    expect(mockAuditService.recordInTx).toHaveBeenCalledWith(
      mockPrisma,
      expect.objectContaining({
        oldData: expect.objectContaining({
          formas: [
            expect.objectContaining({
              categoriaGramatical: 's.',
              variante: null,
              esNeologismo: false,
              rasgosGramaticales: ['s.'],
              etiquetaOriginal: 's.',
            }),
          ],
        }),
        newData: expect.objectContaining({
          huboEdicionCultural: true,
          formas: [
            expect.objectContaining({
              categoriaGramatical: 'adj.',
              variante: 'Occidental',
              esNeologismo: true,
              rasgosGramaticales: ['adj.', 'neol.'],
              etiquetaOriginal: 's.',
            }),
          ],
        }),
      }),
    );
  });
});
