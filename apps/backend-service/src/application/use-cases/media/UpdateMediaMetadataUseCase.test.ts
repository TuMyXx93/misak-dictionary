import { describe, expect, it, vi } from 'vitest';
import type { MedioCultural } from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { clearRatifiedMediaMetaCache, ratifiedMediaMetaCache } from './RatifiedMediaMetaCache.js';
import { UpdateMediaMetadataUseCase } from './UpdateMediaMetadataUseCase.js';

function createBaseMedia(overrides: Partial<MedioCultural> = {}): MedioCultural {
  return {
    id: 10n,
    uuid: '11111111-1111-4111-8111-111111111111',
    sentidoId: 1351n,
    formaId: 200n,
    campoSemanticoId: 4n,
    subcampoSemanticoId: 6n,
    microcampoId: null,
    tipo: 'audio',
    proposito: 'pronunciacion_lema',
    filename: 'media/audio/2026/12/uuid/original.webm',
    originalName: 'milu-kalik.webm',
    mimetype: 'audio/webm',
    sizeBytes: 12000n,
    hashSha256: 'abc123',
    duracionSegundos: 2.5,
    anchoPx: null,
    altoPx: null,
    posterUuid: null,
    metadata: null,
    estado: 'borrador',
    hablanteAutor: 'Taita Lorenzo',
    varianteDialectal: 'Guambia',
    descripcionEspanol: 'Pronunciación de Milu kalik',
    descripcionNamtrik: 'Milu kalik',
    licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
    altText: null,
    consentimientoComunitario: false,
    consentimientoVerificado: false,
    version: 1,
    subidoPorId: 1n,
    ultimoEditorId: null,
    ultimoEditorAt: null,
    ratificadoPorId: null,
    ratificadoAt: null,
    createdAt: new Date('2026-11-10T00:00:00Z'),
    updatedAt: new Date('2026-11-10T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

function createMocks(existing: MedioCultural | null, options?: { withTx?: boolean }) {
  const mediaRepo = {
    findById: vi.fn().mockResolvedValue(existing),
    findSentidoIdByFormaId: vi.fn().mockResolvedValue(1351n),
    updateMetadata: vi.fn().mockImplementation(async (_id, payload) =>
      createBaseMedia({
        ...(existing ?? {}),
        ...payload,
        version: (existing?.version ?? 1) + 1,
      }),
    ),
    ...(options?.withTx
      ? {
          withTransaction: vi.fn(async (cb) => cb(mediaRepo, { tx: true })),
        }
      : {}),
  } as unknown as IMedioCulturalRepository;

  const auditService = {
    record: vi.fn().mockResolvedValue(undefined),
    recordInTx: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;

  return { mediaRepo, auditService };
}

describe('UpdateMediaMetadataUseCase', () => {
  it('lanza 404 si el medio cultural no existe', async () => {
    const { mediaRepo, auditService } = createMocks(null);
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);

    await expect(
      useCase.execute({
        id: 999n,
        payload: { descripcionEspanol: 'Nuevo texto' },
        actorUserId: 1n,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('lanza 409 VERSION_CONFLICT enriquecido cuando expectedVersion no coincide', async () => {
    const existing = createBaseMedia({ version: 3 });
    const { mediaRepo, auditService } = createMocks(existing);
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);

    await expect(
      useCase.execute({
        id: 10n,
        payload: { descripcionEspanol: 'Cambio concurrente' },
        expectedVersion: 1,
        actorUserId: 2n,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
      details: {
        serverVersion: 3,
        serverData: expect.objectContaining({ version: 3 }),
      },
    });
    expect(mediaRepo.updateMetadata).not.toHaveBeenCalled();
  });

  it('rechaza con 400 ALT_TEXT_INVALID si una imagen recibe altText solo con espacios', async () => {
    const existing = createBaseMedia({ tipo: 'imagen', mimetype: 'image/jpeg' });
    const { mediaRepo, auditService } = createMocks(existing);
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);

    await expect(
      useCase.execute({
        id: 10n,
        payload: { altText: '    ' },
        actorUserId: 2n,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'ALT_TEXT_INVALID',
    });
  });

  it('limpia formaId huérfano al desvincular sentidoId (null) y registra auditoría MEDIA_UPDATE', async () => {
    const existing = createBaseMedia({ estado: 'borrador' });
    const { mediaRepo, auditService } = createMocks(existing);
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);

    const updated = await useCase.execute({
      id: 10n,
      payload: { sentidoId: null },
      actorUserId: 2n,
      actorUsername: 'media_admin',
    });

    expect(mediaRepo.updateMetadata).toHaveBeenCalledWith(
      10n,
      expect.objectContaining({
        sentidoId: null,
        formaId: null,
        ultimoEditorId: 2n,
        ultimoEditorAt: expect.any(Date),
      }),
      undefined,
    );
    expect(updated.sentidoId).toBeNull();
    expect(updated.formaId).toBeNull();
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'MEDIA_UPDATE',
        entity: 'medios_culturales',
        entityId: '10',
        actorUserId: 2n,
      }),
    );
  });

  it('auto-resuelve el sentidoId padre cuando se vincula por formaId sobre un medio sin sentido', async () => {
    const existing = createBaseMedia({ sentidoId: null, formaId: null });
    const { mediaRepo, auditService } = createMocks(existing);
    if (mediaRepo.findSentidoIdByFormaId) {
      vi.mocked(mediaRepo.findSentidoIdByFormaId).mockResolvedValueOnce(1351n);
    }
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);

    const updated = await useCase.execute({
      id: 10n,
      payload: { formaId: 205n },
      actorUserId: 2n,
    });

    expect(mediaRepo.updateMetadata).toHaveBeenCalledWith(
      10n,
      expect.objectContaining({
        formaId: 205n,
        sentidoId: 1351n,
        ultimoEditorId: 2n,
      }),
      undefined,
    );
    expect(updated.sentidoId).toBe(1351n);
  });

  it('rechaza con 400 si formaId no existe o pertenece a otro sentido', async () => {
    const existing = createBaseMedia({ sentidoId: 1351n });
    const { mediaRepo, auditService } = createMocks(existing);
    if (mediaRepo.findSentidoIdByFormaId) {
      vi.mocked(mediaRepo.findSentidoIdByFormaId).mockResolvedValueOnce(9999n);
    }
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);

    await expect(
      useCase.execute({
        id: 10n,
        payload: { formaId: 888n },
        actorUserId: 2n,
      }),
    ).rejects.toThrow(AppError);
  });

  it('aplica R-010 solo ante diff real en un medio ratificado y conserva ratificado en no-op', async () => {
    const existing = createBaseMedia({
      estado: 'ratificado',
      ratificadoPorId: 9n,
      ratificadoAt: new Date('2026-11-11T00:00:00Z'),
    });
    const { mediaRepo: repoNoop, auditService: auditNoop } = createMocks(existing, {
      withTx: true,
    });
    const useCaseNoop = new UpdateMediaMetadataUseCase(repoNoop, auditNoop);

    const untouched = await useCaseNoop.execute({
      id: 10n,
      payload: { descripcionEspanol: existing.descripcionEspanol },
      expectedVersion: 1,
      actorUserId: 3n,
      ipAddress: '127.0.0.1',
      userAgent: 'Vitest',
    });

    expect(untouched.estado).toBe('ratificado');
    expect(auditNoop.recordInTx).toHaveBeenCalledWith(
      { tx: true },
      expect.objectContaining({
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest',
        newData: expect.objectContaining({ revertedToDraft: false }),
      }),
    );

    const { mediaRepo, auditService } = createMocks(existing, { withTx: true });
    const useCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);
    const updated = await useCase.execute({
      id: 10n,
      payload: { descripcionEspanol: 'Descripción corregida' },
      expectedVersion: 1,
      actorUserId: 3n,
      actorUsername: 'editor',
    });

    expect(mediaRepo.updateMetadata).toHaveBeenCalledWith(
      10n,
      expect.objectContaining({
        descripcionEspanol: 'Descripción corregida',
        estado: 'borrador',
        ratificadoPorId: null,
        ratificadoAt: null,
        ultimoEditorId: 3n,
      }),
      1,
    );
    expect(updated.estado).toBe('borrador');
  });

  it('invalida RatifiedMediaMetaCache al actualizar metadatos con y sin transacción (T-010 / R-006)', async () => {
    clearRatifiedMediaMetaCache();
    const existing = createBaseMedia({ estado: 'ratificado' });
    ratifiedMediaMetaCache.set(existing);
    expect(ratifiedMediaMetaCache.get(existing.uuid)).not.toBeNull();

    const { mediaRepo: repoTx, auditService: auditTx } = createMocks(existing, { withTx: true });
    const txUseCase = new UpdateMediaMetadataUseCase(repoTx, auditTx);
    await txUseCase.execute({
      id: existing.id,
      payload: { descripcionEspanol: 'Actualizado en tx' },
      actorUserId: 4n,
    });
    expect(ratifiedMediaMetaCache.get(existing.uuid)).toBeNull();

    ratifiedMediaMetaCache.set(existing);
    const { mediaRepo: repoNoTx, auditService: auditNoTx } = createMocks(existing, {
      withTx: false,
    });
    const noTxUseCase = new UpdateMediaMetadataUseCase(repoNoTx, auditNoTx);
    await noTxUseCase.execute({
      id: existing.id,
      payload: { descripcionEspanol: 'Actualizado sin tx' },
      actorUserId: 4n,
    });
    expect(ratifiedMediaMetaCache.get(existing.uuid)).toBeNull();
  });
});
