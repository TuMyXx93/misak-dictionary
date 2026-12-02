import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeroSlideRepository } from '../../../infrastructure/repositories/HeroSlideRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import type { prisma as defaultPrisma } from '../../../shared/config/prisma.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { ManageHeroSlidesUseCase } from './ManageHeroSlidesUseCase.js';

describe('ManageHeroSlidesUseCase', () => {
  const actorEditor = {
    userId: 10n,
    username: 'editor1',
    roles: ['content_admin'],
    ipAddress: '127.0.0.1',
    userAgent: 'Vitest',
  };

  const actorReviewer = {
    userId: 20n,
    username: 'reviewer1',
    roles: ['cultural_reviewer'],
  };

  const actorSuperAdmin = {
    userId: 10n,
    username: 'superadmin',
    roles: ['super_admin'],
  };

  let mockTxRepo: {
    getNextOrden: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    updateWithVersion: ReturnType<typeof vi.fn>;
    ratifyWithVersion: ReturnType<typeof vi.fn>;
    reorderInTx: ReturnType<typeof vi.fn>;
    softDeleteWithVersion: ReturnType<typeof vi.fn>;
  };

  let mockHeroRepo: {
    findAllAdmin: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findActiveByMedioId: ReturnType<typeof vi.fn>;
    withTransaction: ReturnType<typeof vi.fn>;
  };

  let mockPrisma: {
    medioCultural: {
      findFirst: ReturnType<typeof vi.fn>;
    };
  };

  let mockAudit: { recordInTx: ReturnType<typeof vi.fn> };
  let useCase: ManageHeroSlidesUseCase;

  const baseSlide = {
    id: 1n,
    uuid: 'slide-uuid-1',
    medioId: 50n,
    orden: 0,
    activo: true,
    estado: 'borrador',
    version: 1,
    tituloCortoNamtrik: 'Nupirau',
    tituloCortoEspanol: 'Territorio',
    altTextOverride: 'Territorio Misak',
    scrimIntensity: 'medio',
    focalX: 50,
    focalY: 50,
    mobileFocalX: 50,
    mobileFocalY: 50,
    vigenteDesde: null,
    vigenteHasta: null,
    creadoPorId: 10n,
    ultimoEditorId: null,
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    medio: {
      id: 50n,
      uuid: 'medio-uuid-50',
      tipo: 'imagen',
      estado: 'ratificado',
      deletedAt: null,
      altText: 'Alt del medio',
    },
  };

  beforeEach(() => {
    mockTxRepo = {
      getNextOrden: vi.fn().mockResolvedValue(2),
      create: vi.fn(),
      updateWithVersion: vi.fn(),
      ratifyWithVersion: vi.fn(),
      reorderInTx: vi.fn(),
      softDeleteWithVersion: vi.fn(),
    };

    mockHeroRepo = {
      findAllAdmin: vi.fn().mockResolvedValue([]),
      findById: vi.fn(),
      findActiveByMedioId: vi.fn().mockResolvedValue(null),
      withTransaction: vi.fn(async (cb: (repo: unknown, tx: unknown) => unknown) =>
        cb(mockTxRepo, {}),
      ),
    };

    mockPrisma = {
      medioCultural: {
        findFirst: vi.fn(),
      },
    };

    mockAudit = {
      recordInTx: vi.fn().mockResolvedValue(undefined),
    };

    useCase = new ManageHeroSlidesUseCase(
      mockHeroRepo as unknown as HeroSlideRepository,
      mockAudit as unknown as AuditService,
      mockPrisma as unknown as typeof defaultPrisma,
    );
  });

  it('crea un slide válido a partir de un medio tipo imagen y registra auditoría', async () => {
    mockPrisma.medioCultural.findFirst.mockResolvedValue({
      id: 50n,
      uuid: 'medio-uuid-50',
      tipo: 'imagen',
      estado: 'ratificado',
    });
    mockTxRepo.create.mockResolvedValue({ ...baseSlide, orden: 2 });

    const created = await useCase.create({ medioId: 50n }, actorEditor);

    expect(created.orden).toBe(2);
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'HERO_SLIDE_CREATE',
        entity: 'hero_slides',
      }),
    );
  });

  it('rechaza medios que no son tipo imagen con 400 INVALID_MEDIA_TYPE', async () => {
    mockPrisma.medioCultural.findFirst.mockResolvedValue({
      id: 51n,
      uuid: 'audio-51',
      tipo: 'audio',
      estado: 'ratificado',
    });

    await expect(useCase.create({ medioId: 51n }, actorEditor)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_MEDIA_TYPE',
    });
  });

  it('rechaza rango inválido donde vigenteHasta <= vigenteDesde', async () => {
    await expect(
      useCase.create(
        {
          medioId: 50n,
          vigenteDesde: new Date('2026-12-10T00:00:00.000Z'),
          vigenteHasta: new Date('2026-12-09T00:00:00.000Z'),
        },
        actorEditor,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DATE_RANGE',
    });
  });

  it('revierte estado ratificado a borrador cuando hay diff editorial y audita', async () => {
    mockHeroRepo.findById.mockResolvedValue({
      ...baseSlide,
      estado: 'ratificado',
      version: 3,
    });
    mockTxRepo.updateWithVersion.mockResolvedValue({
      ...baseSlide,
      estado: 'borrador',
      version: 4,
      scrimIntensity: 'alto',
    });

    const updated = await useCase.update(1n, { scrimIntensity: 'alto', version: 3 }, actorEditor);

    expect(updated.estado).toBe('borrador');
    expect(mockTxRepo.updateWithVersion).toHaveBeenCalledWith(
      1n,
      3,
      expect.objectContaining({
        estado: 'borrador',
        ratificadoPorId: null,
        ratificadoAt: null,
      }),
    );
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'HERO_SLIDE_UPDATE',
        newData: expect.objectContaining({ revertedToDraft: true }),
      }),
    );
  });

  it('ratifica con otro usuario diferente al autor y registra auditoría', async () => {
    mockHeroRepo.findById.mockResolvedValue({ ...baseSlide, version: 1 });
    mockTxRepo.ratifyWithVersion.mockResolvedValue({
      ...baseSlide,
      estado: 'ratificado',
      version: 2,
    });

    const ratified = await useCase.ratify(1n, 1, actorReviewer);

    expect(ratified.estado).toBe('ratificado');
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'HERO_SLIDE_RATIFY' }),
    );
  });

  it('bloquea auto-ratificación salvo para super_admin (409 SELF_RATIFICATION_FORBIDDEN)', async () => {
    mockHeroRepo.findById.mockResolvedValue({ ...baseSlide, version: 1, creadoPorId: 10n });

    await expect(useCase.ratify(1n, 1, actorEditor)).rejects.toMatchObject({
      statusCode: 409,
      code: 'SELF_RATIFICATION_FORBIDDEN',
    });

    mockTxRepo.ratifyWithVersion.mockResolvedValue({
      ...baseSlide,
      estado: 'ratificado',
      version: 2,
    });
    const bypassed = await useCase.ratify(1n, 1, actorSuperAdmin);
    expect(bypassed.estado).toBe('ratificado');
  });

  it('rechaza ratificación cuando el medio no está ratificado (422) o falta altText (422) o hay conflicto de versión (409)', async () => {
    mockHeroRepo.findById.mockResolvedValueOnce({ ...baseSlide, version: 5 });
    await expect(useCase.ratify(1n, 1, actorReviewer)).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
    });

    mockHeroRepo.findById.mockResolvedValueOnce({
      ...baseSlide,
      medio: { ...baseSlide.medio, estado: 'borrador' },
    });
    await expect(useCase.ratify(1n, 1, actorReviewer)).rejects.toMatchObject({
      statusCode: 422,
      code: 'SLIDE_MEDIA_NOT_RATIFIED',
    });

    mockHeroRepo.findById.mockResolvedValueOnce({
      ...baseSlide,
      altTextOverride: '  ',
      medio: { ...baseSlide.medio, altText: null },
    });
    await expect(useCase.ratify(1n, 1, actorReviewer)).rejects.toMatchObject({
      statusCode: 422,
      code: 'ALT_TEXT_REQUIRED',
    });
  });

  it('reordena slides en transacción y registra auditoría bulk', async () => {
    mockTxRepo.reorderInTx.mockResolvedValue([{ ...baseSlide, orden: 1 }]);

    const list = await useCase.reorder([{ id: 1n, orden: 1, version: 1 }], actorEditor);

    expect(list).toHaveLength(1);
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'HERO_SLIDE_REORDER', entityId: 'bulk' }),
    );
  });

  it('realiza soft-delete con versión opcional y registra auditoría', async () => {
    mockHeroRepo.findById.mockResolvedValue(baseSlide);
    mockTxRepo.softDeleteWithVersion.mockResolvedValue(undefined);

    await useCase.remove(1n, 1, actorEditor);

    expect(mockTxRepo.softDeleteWithVersion).toHaveBeenCalledWith(1n, 1);
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'HERO_SLIDE_DELETE' }),
    );
  });

  it('rechaza vincular dos veces el mismo medio al Hero con 409 HERO_SLIDE_ALREADY_EXISTS', async () => {
    mockPrisma.medioCultural.findFirst.mockResolvedValue({
      id: 50n,
      uuid: 'medio-uuid-50',
      tipo: 'imagen',
      estado: 'ratificado',
    });
    mockHeroRepo.findActiveByMedioId.mockResolvedValue(baseSlide);

    await expect(useCase.create({ medioId: 50n }, actorEditor)).rejects.toMatchObject({
      statusCode: 409,
      code: 'HERO_SLIDE_ALREADY_EXISTS',
    });
    expect(mockTxRepo.create).not.toHaveBeenCalled();
  });

  it('propaga AppError 404 al eliminar un slide inexistente', async () => {
    mockHeroRepo.findById.mockResolvedValue(null);
    await expect(useCase.remove(99n, 1, actorEditor)).rejects.toBeInstanceOf(AppError);
  });
});
