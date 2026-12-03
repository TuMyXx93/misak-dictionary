import { Readable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, RangeNotSatisfiableError } from '../../shared/errors/AppError.js';
import { mediaRoutes } from './mediaRoutes.js';

const mocks = vi.hoisted(() => ({
  getMediaStreamExecute: vi.fn(),
  findByUuid: vi.fn(),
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
  createStorageService: () => ({}),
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
});
