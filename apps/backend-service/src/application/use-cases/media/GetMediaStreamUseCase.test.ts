import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MedioCultural } from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { IStorageService } from '../../../shared/storage/storage.service.js';
import { GetMediaStreamUseCase } from './GetMediaStreamUseCase.js';
import { clearRatifiedMediaMetaCache, ratifiedMediaMetaCache } from './RatifiedMediaMetaCache.js';

describe('GetMediaStreamUseCase', () => {
  let useCase: GetMediaStreamUseCase;
  let mockMediaRepo: IMedioCulturalRepository;
  let mockFindByUuidForStream: ReturnType<typeof vi.fn>;
  let mockStorage: IStorageService;

  const mockRatifiedMedio: MedioCultural = {
    id: BigInt(1),
    uuid: '11111111-2222-3333-4444-555555555555',
    sentidoId: BigInt(10),
    formaId: null,
    campoSemanticoId: null,
    subcampoSemanticoId: null,
    microcampoId: null,
    tipo: 'audio',
    proposito: 'pronunciacion_lema',
    filename: 'media/audio/2026/12/uuid/original.mp3',
    originalName: 'audio.mp3',
    mimetype: 'audio/mpeg',
    sizeBytes: BigInt(204800),
    hashSha256: 'hash1234567890abcdef',
    duracionSegundos: 5.0,
    anchoPx: null,
    altoPx: null,
    posterUuid: null,
    metadata: null,
    estado: 'ratificado',
    hablanteAutor: 'Taita',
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
    ratificadoPorId: BigInt(2),
    ratificadoAt: new Date(),
    createdAt: new Date('2026-12-01T10:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
    deletedAt: null,
  };

  const mockImageWithVariants: MedioCultural = {
    ...mockRatifiedMedio,
    id: BigInt(3),
    uuid: '33333333-4444-5555-6666-777777777777',
    tipo: 'imagen',
    proposito: 'fotografia_territorio',
    filename: 'media/imagen/2026/12/img-1/original.jpg',
    originalName: 'territorio.jpg',
    mimetype: 'image/jpeg',
    hashSha256: 'orig1111222233334444555566667777888899990000aaaabbbbccccddddeeee',
    altText: 'Paisaje de Silvia',
    variantes: [
      {
        id: BigInt(101),
        medioId: BigInt(3),
        perfil: 'card_640',
        formato: 'webp',
        objectKey: 'media/imagen/2026/12/img-1/card_640.webp',
        mimeType: 'image/webp',
        anchoPx: 640,
        altoPx: 480,
        sizeBytes: 18400,
        hashSha256: 'var640abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234',
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
    ],
  };

  const mockDraftMedio: MedioCultural = {
    ...mockRatifiedMedio,
    id: BigInt(2),
    uuid: 'draft-uuid-0000',
    estado: 'borrador',
    ratificadoPorId: null,
    ratificadoAt: null,
  };

  beforeEach(() => {
    clearRatifiedMediaMetaCache();
    mockFindByUuidForStream = vi.fn();
    mockMediaRepo = {
      findById: vi.fn(),
      findByUuid: vi.fn(),
      findByUuidForStream: mockFindByUuidForStream,
      findByHash: vi.fn(),
      findBySentidoId: vi.fn(),
      findByFormaId: vi.fn(),
      create: vi.fn(),
      updateMetadata: vi.fn(),
      ratify: vi.fn(),
      softDelete: vi.fn(),
      list: vi.fn(),
    };

    mockStorage = {
      putObject: vi.fn(),
      getObjectStream: vi.fn(),
      deleteObjects: vi.fn(),
      headObject: vi.fn(),
    };

    useCase = new GetMediaStreamUseCase(mockMediaRepo, mockStorage);
    mockFindByUuidForStream.mockImplementation(async (uuid: string) =>
      mockMediaRepo.findByUuid(uuid),
    );
  });

  it('obtiene un stream completo para un medio ratificado sin cabecera Range (código 200)', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 204800,
      start: 0,
      end: 204799,
      contentLength: 204800,
      isPartial: false,
      lastModified: new Date('2026-12-01T10:00:00Z'),
    });

    const result = await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
    });

    expect(result.medio).toEqual(mockRatifiedMedio);
    expect(result.contentType).toBe('audio/mpeg');
    expect(result.streamResult.isPartial).toBe(false);
    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/audio/2026/12/uuid/original.mp3',
      undefined,
    );
  });

  it('resuelve variante WebP ?v=card_640 y activa isImmutableCache cuando ?h= coincide con el hash', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockImageWithVariants);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 18400,
      start: 0,
      end: 18399,
      contentLength: 18400,
      isPartial: false,
      lastModified: new Date('2026-12-01T10:05:00Z'),
    });

    const result = await useCase.execute({
      uuid: mockImageWithVariants.uuid,
      variant: 'card_640',
      cacheHash: 'var640ab',
    });

    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/imagen/2026/12/img-1/card_640.webp',
      undefined,
    );
    expect(result.contentType).toBe('image/webp');
    expect(result.etag).toBe('"var640abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234"');
    expect(result.isImmutableCache).toBe(true);
  });

  it('hace fallback seguro al original si la imagen legacy no tiene la variante solicitada', async () => {
    const legacyImage: MedioCultural = {
      ...mockImageWithVariants,
      variantes: [],
    };
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(legacyImage);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 50000,
      start: 0,
      end: 49999,
      contentLength: 50000,
      isPartial: false,
    });

    const result = await useCase.execute({
      uuid: legacyImage.uuid,
      variant: 'hero_1600',
      cacheHash: 'wronghash',
    });

    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/imagen/2026/12/img-1/original.jpg',
      undefined,
    );
    expect(result.contentType).toBe('image/jpeg');
    expect(result.isImmutableCache).toBe(false);
  });

  it('procesa cabecera Range y solicita stream parcial (HTTP 206, R-006)', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 204800,
      start: 0,
      end: 1024,
      contentLength: 1025,
      isPartial: true,
    });

    const result = await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      rangeHeader: 'bytes=0-1024',
    });

    expect(result.streamResult.isPartial).toBe(true);
    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/audio/2026/12/uuid/original.mp3',
      {
        start: 0,
        end: 1024,
      },
    );
  });

  it('deniega acceso público con HTTP 404 homogéneo si el medio está en estado borrador (Spec 017 R-002)', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockDraftMedio);

    await expect(
      useCase.execute({
        uuid: mockDraftMedio.uuid,
        canReadDrafts: false,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: 'Archivo multimedia no encontrado',
    });

    expect(mockStorage.getObjectStream).not.toHaveBeenCalled();
  });

  it('permite acceso a medio en borrador si canReadDrafts es true (panel admin)', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockDraftMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 100,
      start: 0,
      end: 99,
      contentLength: 100,
      isPartial: false,
    });

    const result = await useCase.execute({
      uuid: mockDraftMedio.uuid,
      canReadDrafts: true,
      cacheHash: 'hash1234',
    });

    expect(result.medio).toEqual(mockDraftMedio);
    expect(result.isImmutableCache).toBe(false);
    expect(mockStorage.getObjectStream).toHaveBeenCalled();
  });

  it('lanza AppError 404 si el UUID no existe', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(null);

    await expect(
      useCase.execute({
        uuid: 'inexistente',
      }),
    ).rejects.toThrow('Archivo multimedia no encontrado');
  });

  it('interpreta rango sufijo bytes=-N (RFC 9110) hacia suffixLength', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 2048,
      start: 1536,
      end: 2047,
      contentLength: 512,
      isPartial: true,
    });

    const result = await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      rangeHeader: 'bytes=-512',
    });

    expect(result.streamResult.isPartial).toBe(true);
    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/audio/2026/12/uuid/original.mp3',
      {
        suffixLength: 512,
      },
    );
  });

  it('marca rangos inválidos (bytes=200-100 o bytes=abc) con invalidRange: true para HTTP 416', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 2048,
      start: 0,
      end: 2047,
      contentLength: 2048,
      isPartial: false,
    });

    await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      rangeHeader: 'bytes=200-100',
    });

    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/audio/2026/12/uuid/original.mp3',
      {
        invalidRange: true,
      },
    );
  });

  it('propaga headOnly al StorageService cuando se solicita HEAD', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 2048,
      start: 0,
      end: 2047,
      contentLength: 2048,
      isPartial: false,
    });

    await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      headOnly: true,
    });

    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/audio/2026/12/uuid/original.mp3',
      {
        headOnly: true,
      },
    );
  });

  it('no invoca el resolver perezoso de canReadDrafts cuando el medio ya está ratificado', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 2048,
      start: 0,
      end: 2047,
      contentLength: 2048,
      isPartial: false,
    });
    const lazyPermissionChecker = vi.fn(async () => true);

    const result = await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      canReadDrafts: lazyPermissionChecker,
    });

    expect(result.etag).toBe('"hash1234567890abcdef"');
    expect(result.notModified).toBe(false);
    expect(lazyPermissionChecker).not.toHaveBeenCalled();
  });

  it('responde notModified sin leer del disco cuando If-None-Match coincide con el ETag', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);

    const result = await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      ifNoneMatchHeader: '"hash1234567890abcdef"',
    });

    expect(result.notModified).toBe(true);
    expect(result.etag).toBe('"hash1234567890abcdef"');
    expect(mockStorage.getObjectStream).not.toHaveBeenCalled();
  });

  it('ignora la cabecera Range cuando If-Range no coincide con el ETag del medio (RFC 9110)', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockRatifiedMedio);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 204800,
      start: 0,
      end: 204799,
      contentLength: 204800,
      isPartial: false,
    });

    await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      rangeHeader: 'bytes=0-1024',
      ifRangeHeader: '"stale-etag"',
    });

    expect(mockStorage.getObjectStream).toHaveBeenCalledWith(
      'media/audio/2026/12/uuid/original.mp3',
      undefined,
    );
  });

  it('skipStreamOpen resuelve metadatos exactos de la variante sin abrir getObjectStream (T-011/R-006)', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockImageWithVariants);

    const cardVariant = mockImageWithVariants.variantes?.find((v) => v.perfil === 'card_640');
    expect(cardVariant).toBeDefined();

    const result = await useCase.execute({
      uuid: mockImageWithVariants.uuid,
      variant: 'card_640',
      skipStreamOpen: true,
    });

    expect(mockStorage.getObjectStream).not.toHaveBeenCalled();
    expect(result.notModified).toBe(false);
    expect(result.objectKey).toBe(cardVariant?.objectKey);
    expect(result.contentType).toBe('image/webp');
    expect(result.sizeBytes).toBe(cardVariant?.sizeBytes);
    expect(result.etag).toBe(`"${cardVariant?.hashSha256}"`);
  });

  it('skipStreamOpen honra If-None-Match con el ETag de la variante y rechaza borradores con 404', async () => {
    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockImageWithVariants);
    const cardVariant = mockImageWithVariants.variantes?.find((v) => v.perfil === 'card_640');

    const notModifiedResult = await useCase.execute({
      uuid: mockImageWithVariants.uuid,
      variant: 'card_640',
      ifNoneMatchHeader: `"${cardVariant?.hashSha256}"`,
      skipStreamOpen: true,
    });

    expect(notModifiedResult.notModified).toBe(true);
    expect(notModifiedResult.objectKey).toBe(cardVariant?.objectKey);
    expect(mockStorage.getObjectStream).not.toHaveBeenCalled();

    vi.mocked(mockMediaRepo.findByUuid).mockResolvedValue(mockDraftMedio);
    await expect(
      useCase.execute({
        uuid: mockDraftMedio.uuid,
        skipStreamOpen: true,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(mockStorage.getObjectStream).not.toHaveBeenCalled();
  });

  it('usa findByUuidForStream, cachea solo ratificados en RatifiedMediaMetaCache y nunca cachea borradores (T-010 / R-006)', async () => {
    mockFindByUuidForStream.mockResolvedValue(mockImageWithVariants);
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 18400,
      start: 0,
      end: 18399,
      contentLength: 18400,
      isPartial: false,
    });

    await useCase.execute({ uuid: mockImageWithVariants.uuid, variant: 'card_640' });
    await useCase.execute({ uuid: mockImageWithVariants.uuid, variant: 'card_640' });

    expect(mockFindByUuidForStream).toHaveBeenCalledTimes(1);
    expect(mockMediaRepo.findByUuid).not.toHaveBeenCalled();
    expect(ratifiedMediaMetaCache.get(mockImageWithVariants.uuid)).not.toBeNull();

    // Un borrador nunca entra en RatifiedMediaMetaCache aunque se consulte múltiples veces
    mockFindByUuidForStream.mockResolvedValue(mockDraftMedio);
    await useCase.execute({ uuid: mockDraftMedio.uuid, canReadDrafts: true });
    await useCase.execute({ uuid: mockDraftMedio.uuid, canReadDrafts: true });

    expect(ratifiedMediaMetaCache.get(mockDraftMedio.uuid)).toBeNull();
    expect(mockMediaRepo.findByUuidForStream).toHaveBeenCalledTimes(3);
  });

  it('con preloadedMedio omite consulta y escritura de RatifiedMediaMetaCache', async () => {
    vi.mocked(mockStorage.getObjectStream).mockResolvedValue({
      stream: new Readable(),
      totalBytes: 204800,
      start: 0,
      end: 204799,
      contentLength: 204800,
      isPartial: false,
    });

    await useCase.execute({
      uuid: mockRatifiedMedio.uuid,
      preloadedMedio: mockRatifiedMedio,
    });

    expect(mockMediaRepo.findByUuidForStream).not.toHaveBeenCalled();
    expect(mockMediaRepo.findByUuid).not.toHaveBeenCalled();
    expect(ratifiedMediaMetaCache.get(mockRatifiedMedio.uuid)).toBeNull();
  });
});
