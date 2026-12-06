import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MedioCultural } from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { RatifiedMediaMetaCache } from './RatifiedMediaMetaCache.js';
import { RatifyMediaUseCase } from './RatifyMediaUseCase.js';

describe('RatifyMediaUseCase', () => {
  let useCase: RatifyMediaUseCase;
  let mockMediaRepo: IMedioCulturalRepository;
  let mockAuditService: AuditService;

  const mockDraftMedio: MedioCultural = {
    id: BigInt(5),
    uuid: 'draft-uuid-5555',
    sentidoId: BigInt(12),
    formaId: null,
    campoSemanticoId: null,
    subcampoSemanticoId: null,
    microcampoId: null,
    tipo: 'audio',
    proposito: 'pronunciacion_lema',
    filename: 'media/audio/2026/12/uuid/original.mp3',
    originalName: 'audio.mp3',
    mimetype: 'audio/mpeg',
    sizeBytes: BigInt(50000),
    hashSha256: 'hash555',
    duracionSegundos: 2.1,
    anchoPx: null,
    altoPx: null,
    posterUuid: null,
    metadata: null,
    estado: 'borrador',
    hablanteAutor: 'Taita Manuel',
    varianteDialectal: null,
    descripcionEspanol: null,
    descripcionNamtrik: null,
    licenciaComunitaria: 'Licencia Misak',
    altText: null,
    consentimientoComunitario: false,
    consentimientoVerificado: false,
    version: 1,
    subidoPorId: BigInt(1),
    ultimoEditorId: null,
    ultimoEditorAt: null,
    ratificadoPorId: null,
    ratificadoAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  beforeEach(() => {
    mockMediaRepo = {
      findById: vi.fn(),
      findByUuid: vi.fn(),
      findByHash: vi.fn(),
      findBySentidoId: vi.fn(),
      findByFormaId: vi.fn(),
      create: vi.fn(),
      updateMetadata: vi.fn(),
      ratify: vi.fn(),
      softDelete: vi.fn(),
      list: vi.fn(),
      withTransaction: vi.fn(async (cb) => cb(mockMediaRepo, { tx: true })),
    };

    mockAuditService = {
      record: vi.fn().mockResolvedValue(undefined),
      recordInTx: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;

    useCase = new RatifyMediaUseCase(mockMediaRepo, mockAuditService);
  });

  it('ratifica exitosamente un medio y registra el evento MEDIA_RATIFY en auditoría (R-003)', async () => {
    vi.mocked(mockMediaRepo.findById).mockResolvedValue(mockDraftMedio);
    const ratifiedMedio = {
      ...mockDraftMedio,
      estado: 'ratificado' as const,
      version: 2,
      ratificadoPorId: BigInt(9),
      ratificadoAt: new Date(),
    };
    vi.mocked(mockMediaRepo.ratify).mockResolvedValue(ratifiedMedio);

    const result = await useCase.execute({
      id: BigInt(5),
      expectedVersion: 1,
      actorUserId: BigInt(9),
      actorUsername: 'cultural_checker',
      ipAddress: '127.0.0.1',
      userAgent: 'Vitest',
    });

    expect(result.estado).toBe('ratificado');
    expect(mockMediaRepo.ratify).toHaveBeenCalledWith(BigInt(5), BigInt(9), 1);
    expect(mockAuditService.recordInTx).toHaveBeenCalledWith(
      { tx: true },
      expect.objectContaining({
        action: 'MEDIA_RATIFY',
        entity: 'medios_culturales',
        entityId: '5',
        actorUserId: BigInt(9),
        actorUsername: 'cultural_checker',
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest',
      }),
    );
  });

  it('lanza AppError 404 si el medio no existe', async () => {
    vi.mocked(mockMediaRepo.findById).mockResolvedValue(null);

    await expect(
      useCase.execute({
        id: BigInt(999),
        actorUserId: BigInt(9),
      }),
    ).rejects.toThrow('Medio cultural no encontrado');
  });

  it('lanza 409 VERSION_CONFLICT cuando expectedVersion no coincide', async () => {
    vi.mocked(mockMediaRepo.findById).mockResolvedValue({ ...mockDraftMedio, version: 4 });

    await expect(
      useCase.execute({
        id: BigInt(5),
        expectedVersion: 1,
        actorUserId: BigInt(9),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
      details: { serverVersion: 4 },
    });
    expect(mockMediaRepo.ratify).not.toHaveBeenCalled();
  });

  it('retorna el medio sin re-auditar si ya estaba ratificado', async () => {
    const alreadyRatified = { ...mockDraftMedio, estado: 'ratificado' as const };
    vi.mocked(mockMediaRepo.findById).mockResolvedValue(alreadyRatified);

    const result = await useCase.execute({
      id: BigInt(5),
      actorUserId: BigInt(9),
    });

    expect(result.estado).toBe('ratificado');
    expect(mockMediaRepo.ratify).not.toHaveBeenCalled();
    expect(mockAuditService.recordInTx).not.toHaveBeenCalled();
  });

  it('bloquea autorratificación por subidoPorId o ultimoEditorId distinto al uploader (409)', async () => {
    const editedByReviewer = {
      ...mockDraftMedio,
      subidoPorId: BigInt(1),
      ultimoEditorId: BigInt(9),
    };
    vi.mocked(mockMediaRepo.findById).mockResolvedValue(editedByReviewer);

    await expect(
      useCase.execute({
        id: BigInt(5),
        actorUserId: BigInt(9),
        actorRoles: ['cultural_reviewer'],
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'SELF_RATIFICATION_FORBIDDEN',
    });

    expect(mockMediaRepo.ratify).not.toHaveBeenCalled();
  });

  it('exige altText no vacío para ratificar imágenes culturales (422 ALT_TEXT_REQUIRED)', async () => {
    const imageWithoutAlt: MedioCultural = {
      ...mockDraftMedio,
      tipo: 'imagen',
      proposito: 'fotografia_territorio',
      mimetype: 'image/jpeg',
      altText: '   ',
    };
    vi.mocked(mockMediaRepo.findById).mockResolvedValue(imageWithoutAlt);

    await expect(
      useCase.execute({
        id: BigInt(5),
        actorUserId: BigInt(9),
        actorRoles: ['cultural_reviewer'],
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'ALT_TEXT_REQUIRED',
    });
    expect(mockMediaRepo.ratify).not.toHaveBeenCalled();
  });

  it('exige posterUuid de imagen ratificada para ratificar videos (422)', async () => {
    const videoWithoutPoster: MedioCultural = {
      ...mockDraftMedio,
      tipo: 'video',
      proposito: 'relato_oral_video',
      mimetype: 'video/mp4',
      posterUuid: null,
    };
    vi.mocked(mockMediaRepo.findById).mockResolvedValueOnce(videoWithoutPoster);

    await expect(
      useCase.execute({
        id: BigInt(5),
        actorUserId: BigInt(9),
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'VIDEO_POSTER_REQUIRED',
    });

    const posterUuid = '22222222-3333-4444-8555-666666666666';
    const videoWithDraftPoster: MedioCultural = {
      ...videoWithoutPoster,
      posterUuid,
    };
    vi.mocked(mockMediaRepo.findById).mockResolvedValueOnce(videoWithDraftPoster);
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValueOnce({
      ...mockDraftMedio,
      uuid: posterUuid,
      tipo: 'imagen',
      estado: 'borrador',
    });

    await expect(
      useCase.execute({
        id: BigInt(5),
        actorUserId: BigInt(9),
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'VIDEO_POSTER_NOT_RATIFIED',
    });
  });

  it('permite que super_admin ratifique incluso un medio cargado por sí mismo', async () => {
    const selfUploaded = { ...mockDraftMedio, subidoPorId: BigInt(1) };
    vi.mocked(mockMediaRepo.findById).mockResolvedValue(selfUploaded);
    vi.mocked(mockMediaRepo.ratify).mockResolvedValue({
      ...selfUploaded,
      estado: 'ratificado',
      ratificadoPorId: BigInt(1),
      ratificadoAt: new Date(),
    });

    const result = await useCase.execute({
      id: BigInt(5),
      actorUserId: BigInt(1),
      actorRoles: ['super_admin'],
    });

    expect(result.estado).toBe('ratificado');
    expect(mockMediaRepo.ratify).toHaveBeenCalledWith(BigInt(5), BigInt(1), undefined);
  });

  it('invalida RatifiedMediaMetaCache al ratificar un medio (T-010 / R-006)', async () => {
    const cache = new RatifiedMediaMetaCache();
    const invalidateSpy = vi.spyOn(cache, 'invalidate');
    const ucWithCache = new RatifyMediaUseCase(mockMediaRepo, mockAuditService, cache);

    vi.mocked(mockMediaRepo.findById).mockResolvedValue(mockDraftMedio);
    vi.mocked(mockMediaRepo.ratify).mockResolvedValue({
      ...mockDraftMedio,
      estado: 'ratificado',
      ratificadoPorId: BigInt(9),
      ratificadoAt: new Date(),
    });

    await ucWithCache.execute({ id: BigInt(5), actorUserId: BigInt(9) });
    expect(invalidateSpy).toHaveBeenCalledWith(mockDraftMedio.uuid);
  });
});
