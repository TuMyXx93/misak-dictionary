import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type { IImageProcessingService } from '../../../shared/media/ImageProcessingService.js';
import type { IStorageService } from '../../../shared/storage/storage.service.js';
import { UploadMediaUseCase } from './UploadMediaUseCase.js';

describe('UploadMediaUseCase', () => {
  let useCase: UploadMediaUseCase;
  let mockMediaRepo: IMedioCulturalRepository;
  let mockStorage: IStorageService;
  let mockImageProcessor: IImageProcessingService;
  let mockAuditService: AuditService;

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
      findSentidoIdByFormaId: vi.fn(),
      withTransaction: vi.fn(async (cb) => cb(mockMediaRepo, { tx: true })),
    };

    mockStorage = {
      putObject: vi.fn(),
      getObjectStream: vi.fn(),
      deleteObjects: vi.fn().mockResolvedValue({ deleted: [], failed: [] }),
      headObject: vi.fn(),
    };

    mockImageProcessor = {
      processUploadedImage: vi.fn(),
    };

    mockAuditService = {
      record: vi.fn().mockResolvedValue(undefined),
      recordInTx: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;

    useCase = new UploadMediaUseCase(
      mockMediaRepo,
      mockStorage,
      mockImageProcessor,
      mockAuditService,
    );
  });

  const validMp3Buffer = Buffer.concat([
    Buffer.from('ID3', 'ascii'),
    Buffer.from([0x03, 0x00, 0x00, 0x00, 0x00, 0x0a]),
    Buffer.alloc(100),
  ]);

  const validMp4Buffer = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18]),
    Buffer.from('ftypmp42', 'ascii'),
    Buffer.from([0x00, 0x00, 0x00, 0x00]),
    Buffer.from('isommp42', 'ascii'),
    Buffer.alloc(128),
  ]);

  const validJpegBuffer = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.alloc(128, 0x11),
  ]);

  it('procesa y persiste exitosamente un audio en estado inicial borrador con auditoría en tx (R-001, R-002)', async () => {
    vi.mocked(mockStorage.putObject).mockResolvedValue({
      objectKey: 'media/audio/2026/12/test-uuid/original.mp3',
      sizeBytes: validMp3Buffer.length,
      hashSha256: 'abc123hash',
      mimeType: 'audio/mpeg',
    });

    const createdMedio = {
      id: BigInt(1),
      uuid: 'test-uuid',
      sentidoId: BigInt(10),
      formaId: BigInt(20),
      campoSemanticoId: null,
      subcampoSemanticoId: null,
      microcampoId: null,
      tipo: 'audio' as const,
      proposito: 'pronunciacion_lema' as const,
      filename: 'media/audio/2026/12/test-uuid/original.mp3',
      originalName: 'audio_morok.mp3',
      mimetype: 'audio/mpeg',
      sizeBytes: BigInt(validMp3Buffer.length),
      hashSha256: 'abc123hash',
      duracionSegundos: 3.2,
      anchoPx: null,
      altoPx: null,
      posterUuid: null,
      metadata: null,
      estado: 'borrador' as const,
      hablanteAutor: 'Taita Misak',
      varianteDialectal: 'Guambía',
      descripcionEspanol: 'Pronunciación estándar',
      descripcionNamtrik: 'Wam',
      licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
      altText: null,
      consentimientoComunitario: false,
      consentimientoVerificado: false,
      version: 1,
      subidoPorId: BigInt(4),
      ultimoEditorId: null,
      ultimoEditorAt: null,
      ratificadoPorId: null,
      ratificadoAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    if (mockMediaRepo.findSentidoIdByFormaId) {
      vi.mocked(mockMediaRepo.findSentidoIdByFormaId).mockResolvedValueOnce(BigInt(10));
    }
    vi.mocked(mockMediaRepo.create).mockResolvedValue(createdMedio);

    const result = await useCase.execute({
      fileBuffer: validMp3Buffer,
      originalFilename: 'audio_morok.mp3',
      declaredMimetype: 'audio/mpeg',
      tipo: 'audio',
      proposito: 'pronunciacion_lema',
      sentidoId: BigInt(10),
      formaId: BigInt(20),
      hablanteAutor: 'Taita Misak',
      duracionSegundos: 3.2,
      userId: BigInt(4),
      actorUsername: 'editor',
      ipAddress: '127.0.0.1',
      userAgent: 'Vitest',
    });

    expect(result.estado).toBe('borrador');
    expect(mockStorage.putObject).toHaveBeenCalledWith(
      expect.objectContaining({
        objectKey: expect.stringMatching(/^media\/audio\/\d{4}\/\d{2}\/.+\/original\.mp3$/),
        buffer: validMp3Buffer,
        mimeType: 'audio/mpeg',
      }),
    );
    expect(mockMediaRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: 'borrador',
        tipo: 'audio',
        proposito: 'pronunciacion_lema',
        sentidoId: BigInt(10),
      }),
    );
    expect(mockAuditService.recordInTx).toHaveBeenCalledWith(
      { tx: true },
      expect.objectContaining({
        action: 'MEDIA_UPLOAD',
        entity: 'medios_culturales',
        entityId: '1',
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest',
      }),
    );
  });

  it('procesa imagen con ImageProcessingService, sube original + 4 WebP y guarda altText/variantes', async () => {
    const cleanOrig = Buffer.from('CLEAN_JPEG');
    const variantBuf = Buffer.from('WEBP_VAR');
    vi.mocked(mockImageProcessor.processUploadedImage).mockResolvedValue({
      original: {
        buffer: cleanOrig,
        mimeType: 'image/jpeg',
        anchoPx: 1800,
        altoPx: 1200,
        sizeBytes: cleanOrig.length,
        hashSha256: 'cleanhash'.padEnd(64, '0'),
      },
      variants: [
        {
          perfil: 'thumb_320',
          formato: 'webp',
          mimeType: 'image/webp',
          buffer: variantBuf,
          anchoPx: 320,
          altoPx: 213,
          sizeBytes: variantBuf.length,
          hashSha256: 'h320'.padEnd(64, '0'),
        },
        {
          perfil: 'card_640',
          formato: 'webp',
          mimeType: 'image/webp',
          buffer: variantBuf,
          anchoPx: 640,
          altoPx: 427,
          sizeBytes: variantBuf.length,
          hashSha256: 'h640'.padEnd(64, '0'),
        },
        {
          perfil: 'medium_1024',
          formato: 'webp',
          mimeType: 'image/webp',
          buffer: variantBuf,
          anchoPx: 1024,
          altoPx: 683,
          sizeBytes: variantBuf.length,
          hashSha256: 'h1024'.padEnd(64, '0'),
        },
        {
          perfil: 'hero_1600',
          formato: 'webp',
          mimeType: 'image/webp',
          buffer: variantBuf,
          anchoPx: 1600,
          altoPx: 1067,
          sizeBytes: variantBuf.length,
          hashSha256: 'h1600'.padEnd(64, '0'),
        },
      ],
    });

    vi.mocked(mockStorage.putObject).mockImplementation(async (input) => ({
      objectKey: input.objectKey,
      sizeBytes: input.buffer.byteLength,
      hashSha256: 'storedhash'.padEnd(64, '0'),
      mimeType: input.mimeType,
    }));

    vi.mocked(mockMediaRepo.create).mockImplementation(async (payload) => ({
      id: BigInt(15),
      uuid: payload.uuid,
      sentidoId: null,
      formaId: null,
      campoSemanticoId: payload.campoSemanticoId ?? null,
      subcampoSemanticoId: null,
      microcampoId: null,
      tipo: payload.tipo,
      proposito: payload.proposito,
      filename: payload.filename,
      originalName: payload.originalName,
      mimetype: payload.mimetype,
      sizeBytes: payload.sizeBytes,
      hashSha256: payload.hashSha256,
      duracionSegundos: null,
      anchoPx: payload.anchoPx ?? null,
      altoPx: payload.altoPx ?? null,
      posterUuid: null,
      metadata: null,
      estado: 'borrador',
      hablanteAutor: null,
      varianteDialectal: null,
      descripcionEspanol: null,
      descripcionNamtrik: null,
      licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
      altText: payload.altText ?? null,
      consentimientoComunitario: Boolean(payload.consentimientoComunitario),
      consentimientoVerificado: Boolean(payload.consentimientoVerificado),
      version: 1,
      subidoPorId: payload.subidoPorId ?? null,
      ultimoEditorId: null,
      ultimoEditorAt: null,
      ratificadoPorId: null,
      ratificadoAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    }));

    const result = await useCase.execute({
      fileBuffer: validJpegBuffer,
      originalFilename: 'paisaje.jpg',
      declaredMimetype: 'image/jpeg',
      tipo: 'imagen',
      proposito: 'fotografia_territorio',
      altText: '   Montañas de Silvia   ',
      consentimientoComunitario: true,
      consentimientoVerificado: true,
      anchoPx: 999, // debe prevalecer dimensión real de sharp
      altoPx: 999,
      userId: BigInt(7),
    });

    expect(mockImageProcessor.processUploadedImage).toHaveBeenCalledWith(
      validJpegBuffer,
      'image/jpeg',
    );
    expect(mockStorage.putObject).toHaveBeenCalledTimes(5);
    expect(mockMediaRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        anchoPx: 1800,
        altoPx: 1200,
        altText: 'Montañas de Silvia',
        consentimientoComunitario: true,
        consentimientoVerificado: true,
        variantes: expect.arrayContaining([
          expect.objectContaining({ perfil: 'thumb_320', formato: 'webp' }),
          expect.objectContaining({ perfil: 'hero_1600', formato: 'webp' }),
        ]),
      }),
    );
    expect(result.anchoPx).toBe(1800);
    expect(result.altText).toBe('Montañas de Silvia');
  });

  it('procesa y persiste un video MP4 con asociación taxonómica, posterUuid y metadata', async () => {
    vi.mocked(mockStorage.putObject).mockResolvedValue({
      objectKey: 'media/video/2026/12/video-uuid/original.mp4',
      sizeBytes: validMp4Buffer.length,
      hashSha256: 'videohash123',
      mimeType: 'video/mp4',
    });

    const createdVideo = {
      id: BigInt(2),
      uuid: 'video-uuid',
      sentidoId: null,
      formaId: null,
      campoSemanticoId: BigInt(3),
      subcampoSemanticoId: null,
      microcampoId: null,
      tipo: 'video' as const,
      proposito: 'registro_practica_cultural' as const,
      filename: 'media/video/2026/12/video-uuid/original.mp4',
      originalName: 'minga.mp4',
      mimetype: 'video/mp4',
      sizeBytes: BigInt(validMp4Buffer.length),
      hashSha256: 'videohash123',
      duracionSegundos: 45.8,
      anchoPx: 1920,
      altoPx: 1080,
      posterUuid: '11111111-2222-4333-8444-555555555555',
      metadata: { lugar: 'Silvia, Cauca' },
      estado: 'borrador' as const,
      hablanteAutor: 'Cabildo Guambía',
      varianteDialectal: null,
      descripcionEspanol: 'Registro de práctica comunitaria',
      descripcionNamtrik: null,
      licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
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

    vi.mocked(mockMediaRepo.create).mockResolvedValue(createdVideo);

    const result = await useCase.execute({
      fileBuffer: validMp4Buffer,
      originalFilename: 'minga.mp4',
      declaredMimetype: 'video/mp4',
      tipo: 'video',
      proposito: 'registro_practica_cultural',
      campoSemanticoId: BigInt(3),
      duracionSegundos: 45.8,
      anchoPx: 1920,
      altoPx: 1080,
      posterUuid: '11111111-2222-4333-8444-555555555555',
      metadata: { lugar: 'Silvia, Cauca' },
      userId: BigInt(1),
    });

    expect(result.tipo).toBe('video');
    expect(mockStorage.putObject).toHaveBeenCalledWith(
      expect.objectContaining({
        mimeType: 'video/mp4',
        objectKey: expect.stringMatching(/^media\/video\/\d{4}\/\d{2}\/.+\/original\.mp4$/),
      }),
    );
    expect(mockMediaRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        campoSemanticoId: BigInt(3),
        anchoPx: 1920,
        altoPx: 1080,
        duracionSegundos: 45.8,
        posterUuid: '11111111-2222-4333-8444-555555555555',
        metadata: { lugar: 'Silvia, Cauca' },
      }),
    );
  });

  it('permite subir medios al catálogo general sin asociación obligatoria a sentido ni forma', async () => {
    vi.mocked(mockStorage.putObject).mockResolvedValue({
      objectKey: 'media/audio/2026/12/general-uuid/original.mp3',
      sizeBytes: validMp3Buffer.length,
      hashSha256: 'generalhash',
      mimeType: 'audio/mpeg',
    });
    vi.mocked(mockMediaRepo.create).mockResolvedValue({
      id: BigInt(3),
      uuid: 'general-uuid',
      sentidoId: null,
      formaId: null,
      campoSemanticoId: null,
      subcampoSemanticoId: null,
      microcampoId: null,
      tipo: 'audio',
      proposito: 'pronunciacion_lema',
      filename: 'media/audio/2026/12/general-uuid/original.mp3',
      originalName: 'audio.mp3',
      mimetype: 'audio/mpeg',
      sizeBytes: BigInt(validMp3Buffer.length),
      hashSha256: 'generalhash',
      duracionSegundos: null,
      anchoPx: null,
      altoPx: null,
      posterUuid: null,
      metadata: null,
      estado: 'borrador',
      hablanteAutor: null,
      varianteDialectal: null,
      descripcionEspanol: null,
      descripcionNamtrik: null,
      licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
      altText: null,
      consentimientoComunitario: false,
      consentimientoVerificado: false,
      version: 1,
      subidoPorId: null,
      ultimoEditorId: null,
      ultimoEditorAt: null,
      ratificadoPorId: null,
      ratificadoAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });

    const result = await useCase.execute({
      fileBuffer: validMp3Buffer,
      originalFilename: 'audio.mp3',
      declaredMimetype: 'audio/mpeg',
      tipo: 'audio',
      proposito: 'pronunciacion_lema',
    });

    expect(result.sentidoId).toBeNull();
    expect(result.formaId).toBeNull();
    expect(mockMediaRepo.create).toHaveBeenCalled();
  });

  it('rechaza un archivo de audio que excede 10 MB con AppError HTTP 400', async () => {
    const hugeAudioBuffer = Buffer.alloc(11 * 1024 * 1024);

    await expect(
      useCase.execute({
        fileBuffer: hugeAudioBuffer,
        originalFilename: 'heavy.mp3',
        declaredMimetype: 'audio/mpeg',
        tipo: 'audio',
        proposito: 'pronunciacion_lema',
        sentidoId: BigInt(10),
      }),
    ).rejects.toThrow(AppError);

    expect(mockStorage.putObject).not.toHaveBeenCalled();
    expect(mockMediaRepo.create).not.toHaveBeenCalled();
  });

  it('rechaza un archivo de video que excede 100 MB con AppError HTTP 400', async () => {
    const fakeLargeBuffer = { length: 101 * 1024 * 1024 } as Buffer;

    await expect(
      useCase.execute({
        fileBuffer: fakeLargeBuffer,
        originalFilename: 'too-big.mp4',
        declaredMimetype: 'video/mp4',
        tipo: 'video',
        proposito: 'relato_oral_video',
      }),
    ).rejects.toThrow('excede el tamaño máximo permitido de 100 MB');

    expect(mockStorage.putObject).not.toHaveBeenCalled();
  });

  it('rechaza un archivo con extensión engañosa pero Magic Bytes inválidos con HTTP 400 (R-005)', async () => {
    const fakeMp3Buffer = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02]);

    await expect(
      useCase.execute({
        fileBuffer: fakeMp3Buffer,
        originalFilename: 'virus.mp3',
        declaredMimetype: 'audio/mpeg',
        tipo: 'audio',
        proposito: 'pronunciacion_lema',
        sentidoId: BigInt(10),
      }),
    ).rejects.toThrow('Cabecera binaria no reconocida o tipo de archivo no permitido');

    expect(mockStorage.putObject).not.toHaveBeenCalled();
  });

  it('rechaza tipo o propósito inválido', async () => {
    await expect(
      useCase.execute({
        fileBuffer: validMp3Buffer,
        originalFilename: 'audio.mp3',
        declaredMimetype: 'audio/mpeg',
        // biome-ignore lint/suspicious/noExplicitAny: prueba de validación en runtime
        tipo: 'holograma' as any,
        proposito: 'pronunciacion_lema',
        sentidoId: BigInt(1),
      }),
    ).rejects.toThrow('Tipo de medio inválido');
  });

  it('auto-resuelve sentidoId padre cuando se sube un medio vinculado únicamente a formaId', async () => {
    vi.mocked(mockMediaRepo.findByHash).mockResolvedValue(null);
    if (mockMediaRepo.findSentidoIdByFormaId) {
      vi.mocked(mockMediaRepo.findSentidoIdByFormaId).mockResolvedValue(BigInt(1351));
    }
    vi.mocked(mockStorage.putObject).mockResolvedValue({
      objectKey: 'media/audio/2026/12/resolved/original.mp3',
      sizeBytes: validMp3Buffer.length,
      hashSha256: 'hash-resolved',
      mimeType: 'audio/mpeg',
    });
    vi.mocked(mockMediaRepo.create).mockImplementation(async (input) => ({
      id: BigInt(99),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      ratificadoAt: null,
      ratificadoPorId: null,
      sentidoId: input.sentidoId ?? null,
      formaId: input.formaId ?? null,
      campoSemanticoId: input.campoSemanticoId ?? null,
      subcampoSemanticoId: input.subcampoSemanticoId ?? null,
      microcampoId: input.microcampoId ?? null,
      tipo: input.tipo,
      proposito: input.proposito,
      filename: input.filename,
      originalName: input.originalName,
      mimetype: input.mimetype,
      sizeBytes: input.sizeBytes,
      hashSha256: input.hashSha256,
      duracionSegundos: null,
      anchoPx: null,
      altoPx: null,
      posterUuid: null,
      metadata: null,
      estado: 'borrador',
      hablanteAutor: null,
      varianteDialectal: null,
      descripcionEspanol: null,
      descripcionNamtrik: null,
      licenciaComunitaria: 'Propiedad Intelectual Colectiva del Pueblo Misak',
      altText: null,
      consentimientoComunitario: false,
      consentimientoVerificado: false,
      version: 1,
      subidoPorId: input.subidoPorId ?? null,
      ultimoEditorId: null,
      ultimoEditorAt: null,
      uuid: input.uuid,
    }));

    const created = await useCase.execute({
      fileBuffer: validMp3Buffer,
      originalFilename: 'forma.mp3',
      declaredMimetype: 'audio/mpeg',
      tipo: 'audio',
      proposito: 'pronunciacion_lema',
      formaId: BigInt(201),
    });

    expect(mockMediaRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sentidoId: BigInt(1351),
        formaId: BigInt(201),
      }),
    );
    expect(created.sentidoId).toBe(BigInt(1351));
  });

  it('revierte y elimina todos los objetos (original + variantes) si falla mediaRepository.create', async () => {
    vi.mocked(mockImageProcessor.processUploadedImage).mockResolvedValue({
      original: {
        buffer: Buffer.from('ORIG'),
        mimeType: 'image/jpeg',
        anchoPx: 800,
        altoPx: 600,
        sizeBytes: 4,
        hashSha256: '0'.repeat(64),
      },
      variants: [
        {
          perfil: 'thumb_320',
          formato: 'webp',
          mimeType: 'image/webp',
          buffer: Buffer.from('VAR'),
          anchoPx: 320,
          altoPx: 240,
          sizeBytes: 3,
          hashSha256: '1'.repeat(64),
        },
      ],
    });
    vi.mocked(mockStorage.putObject).mockImplementation(async (input) => ({
      objectKey: input.objectKey,
      sizeBytes: input.buffer.byteLength,
      hashSha256: '2'.repeat(64),
      mimeType: input.mimeType,
    }));
    vi.mocked(mockMediaRepo.create).mockRejectedValueOnce(new Error('DB connection lost'));

    await expect(
      useCase.execute({
        fileBuffer: validJpegBuffer,
        originalFilename: 'orphan.jpg',
        declaredMimetype: 'image/jpeg',
        tipo: 'imagen',
        proposito: 'fotografia_territorio',
      }),
    ).rejects.toThrow('DB connection lost');

    expect(mockStorage.deleteObjects).toHaveBeenCalledWith([
      expect.stringContaining('/original.jpg'),
      expect.stringContaining('/thumb_320.webp'),
    ]);
  });

  it('rechaza un archivo de video que supera MAX_VIDEO_UPLOAD_MB configurable (ej. 25 MB en staging)', async () => {
    const stagingUseCase = new UploadMediaUseCase(
      mockMediaRepo,
      mockStorage,
      mockImageProcessor,
      mockAuditService,
      25,
    );
    const oversizedVideoBuffer = Buffer.alloc(25 * 1024 * 1024 + 1024);

    await expect(
      stagingUseCase.execute({
        fileBuffer: oversizedVideoBuffer,
        originalFilename: 'video_largo.mp4',
        declaredMimetype: 'video/mp4',
        tipo: 'video',
        proposito: 'relato_oral_video',
      }),
    ).rejects.toThrow('excede el tamaño máximo permitido de 25 MB');

    expect(mockStorage.putObject).not.toHaveBeenCalled();
  });

  it('rechaza originalFilename con path traversal o caracteres de control y falla cerrado sin extensión .bin (Spec 023)', async () => {
    await expect(
      useCase.execute({
        fileBuffer: validJpegBuffer,
        originalFilename: '../../etc/passwd.jpg',
        declaredMimetype: 'image/jpeg',
        tipo: 'imagen',
        proposito: 'ilustracion_cultural',
      }),
    ).rejects.toThrow('Nombre de archivo inválido o inseguro');

    await expect(
      useCase.execute({
        fileBuffer: validJpegBuffer,
        originalFilename: 'archivo\u0000mal.jpg',
        declaredMimetype: 'image/jpeg',
        tipo: 'imagen',
        proposito: 'ilustracion_cultural',
      }),
    ).rejects.toThrow('Nombre de archivo inválido o inseguro');

    const customImageUseCase = new UploadMediaUseCase(
      mockMediaRepo,
      mockStorage,
      {
        processUploadedImage: vi.fn().mockResolvedValue({
          original: {
            buffer: Buffer.from('WEIRD'),
            mimeType: 'application/x-unknown',
            anchoPx: 100,
            altoPx: 100,
            sizeBytes: 5,
            hashSha256: '3'.repeat(64),
          },
          variants: [],
        }),
      },
      mockAuditService,
    );

    await expect(
      customImageUseCase.execute({
        fileBuffer: validJpegBuffer,
        originalFilename: 'seguro.jpg',
        declaredMimetype: 'image/jpeg',
        tipo: 'imagen',
        proposito: 'ilustracion_cultural',
      }),
    ).rejects.toThrow('Tipo MIME no permitido para almacenamiento');
    expect(mockStorage.putObject).not.toHaveBeenCalled();
  });
});
