import { Readable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, RangeNotSatisfiableError } from '../../shared/errors/AppError.js';
import { mediaRoutes } from './mediaRoutes.js';

const mocks = vi.hoisted(() => ({
  getMediaStreamExecute: vi.fn(),
  findByUuid: vi.fn(),
  getPresignedReadUrl: vi.fn(),
  storageService: {} as Record<string, unknown>,
}));

const mockGetMediaStreamExecute = mocks.getMediaStreamExecute;
const mockFindByUuid = mocks.findByUuid;

vi.mock('../../application/use-cases/media/GetMediaStreamUseCase.js', () => ({
  GetMediaStreamUseCase: class {
    execute = mocks.getMediaStreamExecute;
  },
}));

vi.mock('../../infrastructure/repositories/MedioCulturalRepository.js', () => ({
  PrismaMedioCulturalRepository: class {
    findByUuid = mocks.findByUuid;
  },
}));

vi.mock('../../shared/storage/storage.factory.js', () => ({
  createStorageService: () => mocks.storageService,
}));

describe('Public Media Routes (GET /api/media)', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = Fastify();
    await app.register(mediaRoutes);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /:uuid/stream', () => {
    it('responde 200 con el stream completo y cabeceras adecuadas cuando no hay Range (R-006)', async () => {
      const stream = Readable.from(['AUDIO_DATA']);
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream,
          totalBytes: 10,
          start: 0,
          end: 9,
          contentLength: 10,
          isPartial: false,
        },
        contentType: 'audio/mpeg',
        medio: { estado: 'ratificado', uuid: 'uuid-123', mimetype: 'audio/mpeg' },
      });

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-123/stream',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('audio/mpeg');
      expect(response.headers['accept-ranges']).toBe('bytes');
      expect(response.headers['vary']).toBe('Accept');
      expect(response.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(response.headers['content-length']).toBe('10');
      expect(response.body).toBe('AUDIO_DATA');
    });

    it('responde 200 WebP inmutable cuando ?v=card_640&h=abcd1234 coincide y emite Vary y Last-Modified', async () => {
      const stream = Readable.from(['WEBP_BYTES']);
      const lastMod = new Date('2026-12-01T12:00:00Z');
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream,
          totalBytes: 10,
          start: 0,
          end: 9,
          contentLength: 10,
          isPartial: false,
          lastModified: lastMod,
        },
        contentType: 'image/webp',
        medio: { estado: 'ratificado', uuid: 'uuid-img', mimetype: 'image/jpeg' },
        etag: '"abcd1234abcd1234"',
        lastModified: lastMod,
        isImmutableCache: true,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-img/stream?v=card_640&h=abcd1234',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toBe('image/webp');
      expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      expect(response.headers['vary']).toBe('Accept');
      expect(response.headers['last-modified']).toBe(lastMod.toUTCString());
      expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: 'uuid-img',
          variant: 'card_640',
          cacheHash: 'abcd1234',
        }),
      );
    });

    it('rechaza con 400 cuando el parámetro ?v= de variante no es válido', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/uuid-img/stream?v=invalid_size',
      });

      expect(response.statusCode).toBe(400);
      expect(mockGetMediaStreamExecute).not.toHaveBeenCalled();
    });

    it('responde 206 Partial Content con Content-Range cuando se envía cabecera Range (R-006)', async () => {
      const stream = Readable.from(['AUDIO_CHUNK']);
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream,
          totalBytes: 100,
          start: 0,
          end: 10,
          contentLength: 11,
          isPartial: true,
        },
        contentType: 'audio/mpeg',
        medio: { estado: 'ratificado', uuid: 'uuid-123', mimetype: 'audio/mpeg' },
      });

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-123/stream',
        headers: {
          range: 'bytes=0-10',
        },
      });

      expect(response.statusCode).toBe(206);
      expect(response.headers['content-type']).toBe('audio/mpeg');
      expect(response.headers['content-range']).toBe('bytes 0-10/100');
      expect(response.headers['content-length']).toBe('11');
      expect(response.headers['accept-ranges']).toBe('bytes');
      expect(response.body).toBe('AUDIO_CHUNK');
    });

    it('restringe /:uuid/stream a medios ratificados (canReadDrafts: false) y devuelve 404 homogéneo para borradores incluso con cookie (Spec 017 R-002)', async () => {
      mockGetMediaStreamExecute.mockRejectedValue(
        new AppError('Archivo multimedia no encontrado', 404),
      );

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-draft-media/stream',
        headers: {
          cookie: 'misak_at=valid-media-jwt',
        },
      });

      expect(response.statusCode).toBe(404);
      expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: 'uuid-draft-media',
          canReadDrafts: false,
        }),
      );
    });

    it('responde 416 Range Not Satisfiable con Content-Range bytes */total cuando el rango excede el archivo', async () => {
      mockGetMediaStreamExecute.mockRejectedValue(new RangeNotSatisfiableError(1024));

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-valid/stream',
        headers: {
          range: 'bytes=5000-',
        },
      });

      expect(response.statusCode).toBe(416);
      expect(response.headers['content-range']).toBe('bytes */1024');
      expect(response.json()).toMatchObject({
        statusCode: 416,
        code: 'RANGE_NOT_SATISFIABLE',
      });
    });

    it('soporta HEAD /:uuid/stream sin cuerpo y conservando Content-Length y Accept-Ranges', async () => {
      const mockStream = Readable.from([]);
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream: mockStream,
          totalBytes: 2048,
          start: 0,
          end: 2047,
          contentLength: 2048,
          isPartial: false,
        },
        contentType: 'audio/mpeg',
        medio: {
          uuid: 'uuid-valid',
          originalName: 'audio.mp3',
          estado: 'ratificado',
          mimetype: 'audio/mpeg',
        },
      });

      const response = await app.inject({
        method: 'HEAD',
        url: '/uuid-valid/stream',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['accept-ranges']).toBe('bytes');
      expect(response.headers['content-length']).toBe('2048');
      expect(response.body).toBe('');
      expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: 'uuid-valid',
          canReadDrafts: false,
          headOnly: true,
        }),
      );
    });

    it('responde 304 Not Modified con ETag, nosniff y CSP estricta para SVG', async () => {
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream: Readable.from([]),
          totalBytes: 512,
          start: 0,
          end: 511,
          contentLength: 512,
          isPartial: false,
        },
        contentType: 'image/svg+xml',
        medio: {
          uuid: 'uuid-svg-1',
          originalName: 'escudo.svg',
          estado: 'ratificado',
          mimetype: 'image/svg+xml',
          hashSha256: 'abc123sha',
        },
        etag: '"abc123sha"',
        notModified: true,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-svg-1/stream',
        headers: {
          'if-none-match': '"abc123sha"',
        },
      });

      expect(response.statusCode).toBe(304);
      expect(response.headers.etag).toBe('"abc123sha"');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    });
  });

  describe('GET /:uuid/meta', () => {
    it('responde 200 con metadatos y variantes de un medio ratificado', async () => {
      mockFindByUuid.mockResolvedValue({
        uuid: 'uuid-abc',
        tipo: 'imagen',
        proposito: 'ilustracion_cultural',
        mimetype: 'image/webp',
        duracionSegundos: null,
        anchoPx: 1200,
        altoPx: 800,
        altText: 'Tejido tradicional Misak',
        hablanteAutor: 'Artesano',
        varianteDialectal: null,
        descripcionEspanol: 'Tejido Misak',
        descripcionNamtrik: null,
        licenciaComunitaria: 'Licencia Misak',
        estado: 'ratificado',
        variantes: [
          {
            perfil: 'thumb_320',
            formato: 'webp',
            anchoPx: 320,
            altoPx: 213,
            hashSha256: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
          },
        ],
      });

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-abc/meta',
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers['cross-origin-resource-policy']).toBe('cross-origin');
      const json = response.json();
      expect(json.uuid).toBe('uuid-abc');
      expect(json.tipo).toBe('imagen');
      expect(json.altText).toBe('Tejido tradicional Misak');
      expect(json.posterUuid).toBeNull();
      expect(json.metadata).toBeNull();
      expect(json.streamUrl).toBe('/api/media/uuid-abc/stream');
      expect(json.variantes).toEqual([
        {
          perfil: 'thumb_320',
          formato: 'webp',
          anchoPx: 320,
          altoPx: 213,
          url: '/api/media/uuid-abc/stream?v=thumb_320&h=12345678',
        },
      ]);
    });

    it('responde 404 si el medio está en estado borrador (R-002)', async () => {
      mockFindByUuid.mockResolvedValue({
        uuid: 'uuid-borrador',
        estado: 'borrador',
      });

      const response = await app.inject({
        method: 'GET',
        url: '/uuid-borrador/meta',
      });

      expect(response.statusCode).toBe(404);
    });
  });

  describe('Entrega presignada R2 en modo redirect (T-011 / R-006 / R-007)', () => {
    it('emite 302 con Cache-Control private, max-age=240 (acotado por TTL), ETag y Vary para variante', async () => {
      const { env } = await import('../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      const prevTtl = env.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS;
      mocks.storageService.getPresignedReadUrl = mocks.getPresignedReadUrl;
      mocks.getPresignedReadUrl.mockResolvedValue(
        'https://acct.r2.cloudflarestorage.com/misak/media/imagen/2026/12/uuid-img/card_640.webp?X-Amz-Signature=ok',
      );
      mockGetMediaStreamExecute.mockResolvedValue({
        notModified: false,
        objectKey: 'media/imagen/2026/12/uuid-img/card_640.webp',
        contentType: 'image/webp',
        sizeBytes: 18400,
        etag: '"var640"',
        isImmutableCache: true,
        medio: { estado: 'ratificado', uuid: 'uuid-img', mimetype: 'image/jpeg' },
      });

      try {
        env.MEDIA_DELIVERY_MODE = 'redirect';
        env.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS = 300;

        const res = await app.inject({
          method: 'GET',
          url: '/uuid-img/stream?v=card_640&h=abcd1234',
        });

        expect(res.statusCode).toBe(302);
        expect(res.headers.location).toContain('r2.cloudflarestorage.com');
        expect(res.headers['cache-control']).toBe('private, max-age=240');
        expect(res.headers.etag).toBe('"var640"');
        expect(res.headers.vary).toBe('Accept');
        expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
          expect.objectContaining({ variant: 'card_640', skipStreamOpen: true }),
        );
        expect(mocks.getPresignedReadUrl).toHaveBeenCalledWith(
          'media/imagen/2026/12/uuid-img/card_640.webp',
          {
            expiresInSeconds: 300,
            responseContentType: 'image/webp',
            responseCacheControl: 'public, max-age=31536000, immutable',
            responseContentDisposition: undefined,
          },
        );

        // Acotamiento de max-age cuando TTL = 120 -> Math.max(0, Math.min(240, 120 - 60)) = 60
        env.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS = 120;
        const resShort = await app.inject({
          method: 'GET',
          url: '/uuid-img/stream?v=card_640',
        });
        expect(resShort.statusCode).toBe(302);
        expect(resShort.headers['cache-control']).toBe('private, max-age=60');
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        env.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS = prevTtl;
        delete mocks.storageService.getPresignedReadUrl;
      }
    });

    it('HEAD no emite 302 ni firma URL, 304 no firma, y borrador retorna 404 sin firmar', async () => {
      const { env } = await import('../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      mocks.storageService.getPresignedReadUrl = mocks.getPresignedReadUrl;

      try {
        env.MEDIA_DELIVERY_MODE = 'redirect';

        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/imagen/2026/12/uuid-img/card_640.webp',
          contentType: 'image/webp',
          sizeBytes: 18400,
          etag: '"var640"',
          cacheControl: 'public, max-age=31536000, immutable',
          streamResult: {
            stream: Readable.from([]),
            totalBytes: 18400,
            start: 0,
            end: 18399,
            contentLength: 18400,
            isPartial: false,
          },
          medio: { estado: 'ratificado', uuid: 'uuid-img', mimetype: 'image/jpeg' },
        });
        const headRes = await app.inject({
          method: 'HEAD',
          url: '/uuid-img/stream?v=card_640',
        });
        expect(headRes.statusCode).toBe(200);
        expect(headRes.headers['content-length']).toBe('18400');
        expect(mocks.getPresignedReadUrl).not.toHaveBeenCalled();

        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: true,
          objectKey: 'media/imagen/2026/12/uuid-img/card_640.webp',
          contentType: 'image/webp',
          sizeBytes: 18400,
          etag: '"var640"',
          cacheControl: 'public, max-age=31536000, immutable',
          medio: { estado: 'ratificado', uuid: 'uuid-img', mimetype: 'image/jpeg' },
        });
        const res304 = await app.inject({
          method: 'GET',
          url: '/uuid-img/stream?v=card_640',
          headers: { 'if-none-match': '"var640"' },
        });
        expect(res304.statusCode).toBe(304);
        expect(mocks.getPresignedReadUrl).not.toHaveBeenCalled();

        mockGetMediaStreamExecute.mockRejectedValueOnce(new AppError('Medio no encontrado', 404));
        const res404 = await app.inject({
          method: 'GET',
          url: '/uuid-borrador/stream',
        });
        expect(res404.statusCode).toBe(404);
        expect(mocks.getPresignedReadUrl).not.toHaveBeenCalled();
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        delete mocks.storageService.getPresignedReadUrl;
      }
    });

    it('soporta ?download=1 en redirect y fallback proxy según MEDIA_DOWNLOAD_DELIVERY', async () => {
      const { env } = await import('../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      const prevDl = env.MEDIA_DOWNLOAD_DELIVERY;
      mocks.storageService.getPresignedReadUrl = mocks.getPresignedReadUrl;
      mocks.getPresignedReadUrl.mockResolvedValue(
        'https://acct.r2.cloudflarestorage.com/misak/media/audio/u1/original.mp3?X-Amz-Signature=dl',
      );

      try {
        env.MEDIA_DELIVERY_MODE = 'redirect';
        env.MEDIA_DOWNLOAD_DELIVERY = 'redirect';
        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/audio/u1/original.mp3',
          contentType: 'audio/mpeg',
          sizeBytes: 5000,
          etag: '"aud1"',
          cacheControl: 'public, max-age=3600, s-maxage=86400',
          medio: {
            estado: 'ratificado',
            uuid: 'u1',
            mimetype: 'audio/mpeg',
            originalName: 'u1.mp3',
          },
        });

        const dlRedirect = await app.inject({
          method: 'GET',
          url: '/u1/stream?download=1',
        });
        expect(dlRedirect.statusCode).toBe(302);
        expect(dlRedirect.headers['cache-control']).toBe('private, no-store');
        expect(mocks.getPresignedReadUrl).toHaveBeenCalledWith(
          'media/audio/u1/original.mp3',
          expect.objectContaining({
            responseContentDisposition: 'attachment; filename="u1.mp3"',
          }),
        );

        env.MEDIA_DOWNLOAD_DELIVERY = 'proxy';
        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/audio/u1/original.mp3',
          contentType: 'audio/mpeg',
          sizeBytes: 9,
          etag: '"aud1"',
          cacheControl: 'public, max-age=3600, s-maxage=86400',
          streamResult: {
            stream: Readable.from([Buffer.from('audio-bin')]),
            totalBytes: 9,
            start: 0,
            end: 8,
            contentLength: 9,
            isPartial: false,
          },
          medio: {
            estado: 'ratificado',
            uuid: 'u1',
            mimetype: 'audio/mpeg',
            originalName: 'u1.mp3',
          },
        });

        const dlProxy = await app.inject({
          method: 'GET',
          url: '/u1/stream?download=1',
        });
        expect(dlProxy.statusCode).toBe(200);
        expect(dlProxy.headers['content-disposition']).toBe('attachment; filename="u1.mp3"');
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        env.MEDIA_DOWNLOAD_DELIVERY = prevDl;
        delete mocks.storageService.getPresignedReadUrl;
      }
    });

    it('en modo vista previa editorial (request.isPublicPreview=true) fuerza Cache-Control: private, no-store y omite ETag/304', async () => {
      const { env } = await import('../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      mocks.storageService.getPresignedReadUrl = mocks.getPresignedReadUrl;
      mocks.getPresignedReadUrl.mockResolvedValue(
        'https://acct.r2.cloudflarestorage.com/misak/media/imagen/2026/12/uuid-img/card_640.webp?X-Amz-Signature=ok',
      );

      const previewApp = Fastify();
      previewApp.addHook('preHandler', async (request) => {
        request.isPublicPreview = true;
      });
      await previewApp.register(mediaRoutes);
      await previewApp.ready();

      try {
        // 1. Modo proxy con isPublicPreview
        env.MEDIA_DELIVERY_MODE = 'proxy';
        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          streamResult: {
            stream: Readable.from(['WEBP_PREVIEW']),
            totalBytes: 12,
            start: 0,
            end: 11,
            contentLength: 12,
            isPartial: false,
          },
          contentType: 'image/webp',
          etag: '"var640"',
          isImmutableCache: true,
          medio: { estado: 'ratificado', uuid: 'uuid-img', mimetype: 'image/webp' },
        });

        const proxyPreviewRes = await previewApp.inject({
          method: 'GET',
          url: '/uuid-img/stream?v=card_640&h=abcd1234',
          headers: { 'if-none-match': '"var640"' },
        });
        expect(proxyPreviewRes.statusCode).toBe(200);
        expect(proxyPreviewRes.headers['cache-control']).toBe('private, no-store');
        expect(proxyPreviewRes.headers.etag).toBeUndefined();
        expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
          expect.not.objectContaining({ ifNoneMatchHeader: '"var640"' }),
        );

        // 2. Modo redirect con isPublicPreview
        env.MEDIA_DELIVERY_MODE = 'redirect';
        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/imagen/2026/12/uuid-img/card_640.webp',
          contentType: 'image/webp',
          sizeBytes: 18400,
          etag: '"var640"',
          isImmutableCache: true,
          medio: { estado: 'ratificado', uuid: 'uuid-img', mimetype: 'image/jpeg' },
        });

        const redirectPreviewRes = await previewApp.inject({
          method: 'GET',
          url: '/uuid-img/stream?v=card_640&h=abcd1234',
        });
        expect(redirectPreviewRes.statusCode).toBe(302);
        expect(redirectPreviewRes.headers['cache-control']).toBe('private, no-store');
        expect(redirectPreviewRes.headers.etag).toBeUndefined();
        expect(mocks.getPresignedReadUrl).toHaveBeenCalledWith(
          'media/imagen/2026/12/uuid-img/card_640.webp',
          expect.objectContaining({
            responseCacheControl: 'private, no-store',
          }),
        );
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        delete mocks.storageService.getPresignedReadUrl;
        await previewApp.close();
      }
    });

    it('rechaza con 415 INVALID_MEDIA_CONTENT_TYPE y nosniff si MEDIA_DELIVERY_MODE=redirect encuentra MIME fuera de lista blanca (Spec 023)', async () => {
      const { env } = await import('../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      env.MEDIA_DELIVERY_MODE = 'redirect';
      mocks.storageService.getPresignedReadUrl = mocks.getPresignedReadUrl;

      mockGetMediaStreamExecute.mockResolvedValueOnce({
        notModified: false,
        objectKey: 'media/imagen/2026/12/uuid-svg/legacy.svg',
        contentType: 'image/svg+xml',
        sizeBytes: 1200,
        etag: '"svg1"',
        isImmutableCache: false,
        medio: { estado: 'ratificado', uuid: 'uuid-svg', mimetype: 'image/svg+xml' },
      });

      try {
        const res = await app.inject({
          method: 'GET',
          url: '/uuid-svg/stream',
        });
        expect(res.statusCode).toBe(415);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.json().code).toBe('INVALID_MEDIA_CONTENT_TYPE');
        expect(mocks.getPresignedReadUrl).not.toHaveBeenCalled();
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        delete mocks.storageService.getPresignedReadUrl;
      }
    });
  });
});
