import { Readable } from 'node:stream';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRbacCache } from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError, RangeNotSatisfiableError } from '../../../shared/errors/AppError.js';
import { adminMediaRoutes } from './adminMediaRoutes.js';

// Mocks de Use Cases
const mockListMediaExecute = vi.fn();
const mockUploadMediaExecute = vi.fn();
const mockRatifyMediaExecute = vi.fn();
const mockDeleteMediaExecute = vi.fn();
const mockGetMediaStreamExecute = vi.fn();
const mockObtenerArbol = vi.fn();
const mockSearchSentidosExecute = vi.fn();
const mockFindById = vi.fn();
const mockFindByUuid = vi.fn();
const mockUpdateMetadata = vi.fn();

vi.mock('../../../application/use-cases/media/ListMediaUseCase.js', () => ({
  ListMediaUseCase: class {
    execute = mockListMediaExecute;
  },
}));

vi.mock('../../../application/use-cases/media/UploadMediaUseCase.js', () => ({
  UploadMediaUseCase: class {
    execute = mockUploadMediaExecute;
  },
}));

vi.mock('../../../application/use-cases/media/RatifyMediaUseCase.js', () => ({
  RatifyMediaUseCase: class {
    execute = mockRatifyMediaExecute;
  },
}));

vi.mock('../../../application/use-cases/media/DeleteMediaUseCase.js', () => ({
  DeleteMediaUseCase: class {
    execute = mockDeleteMediaExecute;
  },
}));

vi.mock('../../../application/use-cases/media/GetMediaStreamUseCase.js', () => ({
  GetMediaStreamUseCase: class {
    execute = mockGetMediaStreamExecute;
  },
}));

vi.mock('../../../application/use-cases/admin/ManageTaxonomiaUseCase.js', () => ({
  ManageTaxonomiaUseCase: class {
    obtenerArbol = mockObtenerArbol;
  },
}));

vi.mock('../../../application/use-cases/admin/ListSentidosAdminUseCase.js', () => ({
  ListSentidosAdminUseCase: class {
    execute = mockSearchSentidosExecute;
  },
}));

vi.mock('../../../infrastructure/repositories/MedioCulturalRepository.js', () => ({
  PrismaMedioCulturalRepository: class {
    findById = mockFindById;
    findByUuid = mockFindByUuid;
    updateMetadata = mockUpdateMetadata;
  },
}));

const mockGetPresignedReadUrl = vi.fn();
const mockStorageService: Record<string, unknown> = {};

vi.mock('../../../shared/storage/storage.factory.js', () => ({
  createStorageService: () => mockStorageService,
}));

vi.mock('../../../shared/audit/AuditService.js', () => ({
  AuditService: class {
    record = vi.fn();
    recordInTx = vi.fn();
  },
}));

// Mock de autenticación y permisos
let mockUserPermissions: string[] = [];

vi.mock('../../../infrastructure/repositories/PermissionRepository.js', () => ({
  PermissionRepository: class {
    findPermissionNamesForUser = vi.fn(async () => mockUserPermissions);
  },
}));

vi.mock('../../../infrastructure/repositories/UserRepository.js', () => ({
  UserRepository: class {
    checkMustChangePassword = vi.fn(async () => false);
    findById = vi.fn(async () => ({ mustChangePassword: false }));
  },
}));

const { mockAuthHandler } = vi.hoisted(() => ({
  mockAuthHandler: async (req: { user?: unknown }) => {
    req.user = {
      userId: BigInt(1),
      username: 'admin_test',
      email: 'admin@test.com',
      roles: ['media_admin'],
    };
  },
}));

vi.mock('../../../presentation/middleware/authMiddleware.js', () => ({
  authMiddleware: mockAuthHandler,
  authMiddlewareAllowMediaCookie: mockAuthHandler,
}));

describe('Admin Media Routes (adminMediaRoutes)', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    vi.clearAllMocks();
    clearRbacCache();
    mockUserPermissions = [];
    app = Fastify();
    await app.register(multipart, {
      limits: {
        fileSize: 100 * 1024 * 1024,
        files: 1,
        fields: 25,
      },
      attachFieldsToBody: false,
    });
    await app.register(adminMediaRoutes);
    await app.ready();
  });

  afterEach(async () => {
    clearRbacCache();
    await app.close();
  });

  describe('GET /', () => {
    it('permite listar medios si el usuario cuenta con permiso media:read (R-007, R-014)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockListMediaExecute.mockResolvedValue({
        items: [
          {
            id: BigInt(1),
            uuid: 'uuid-1',
            tipo: 'audio',
            estado: 'borrador',
          },
        ],
        total: 1,
      });

      const response = await app.inject({
        method: 'GET',
        url: '/',
      });

      expect(response.statusCode).toBe(200);
      const json = response.json();
      expect(json.success).toBe(true);
      expect(json.data).toHaveLength(1);
    });

    it('reenvía el filtro origen=taxonomia a ListMediaUseCase (R-023)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockListMediaExecute.mockResolvedValue({ items: [], total: 0 });

      const response = await app.inject({
        method: 'GET',
        url: '/?tipo=imagen&origen=taxonomia',
      });

      expect(response.statusCode).toBe(200);
      expect(mockListMediaExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'imagen',
          origen: 'taxonomia',
        }),
      );
    });

    it('deniega acceso con 403 Forbidden si el usuario carece de permiso media:read', async () => {
      mockUserPermissions = [PERMISSIONS.AUDITORIA_LEER]; // Solo auditoría

      const response = await app.inject({
        method: 'GET',
        url: '/',
      });

      expect(response.statusCode).toBe(403);
    });
  });

  describe('PATCH /:id/metadatos', () => {
    it('actualiza metadatos si cuenta con permiso media:write (R-007)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];
      mockFindById.mockResolvedValue({
        id: BigInt(5),
        uuid: 'uuid-5',
        estado: 'borrador',
        sentidoId: null,
        formaId: null,
        proposito: 'pronunciacion_lema',
      });
      mockUpdateMetadata.mockResolvedValue({
        id: BigInt(5),
        uuid: 'uuid-5',
        hablanteAutor: 'Taita Nuevo',
      });

      const response = await app.inject({
        method: 'PATCH',
        url: '/5/metadatos',
        payload: {
          hablanteAutor: 'Taita Nuevo',
        },
      });

      expect(response.statusCode).toBe(200);
      const json = response.json();
      expect(json.success).toBe(true);
      expect(json.data.hablanteAutor).toBe('Taita Nuevo');
    });

    it('deniega actualización con 403 si carece de media:write', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER]; // Solo lectura

      const response = await app.inject({
        method: 'PATCH',
        url: '/5/metadatos',
        payload: {
          hablanteAutor: 'Taita Nuevo',
        },
      });

      expect(response.statusCode).toBe(403);
    });
  });

  describe('POST /:id/ratificar', () => {
    it('ratifica medio si cuenta con taxonomy:ratify (R-003)', async () => {
      mockUserPermissions = [PERMISSIONS.TAXONOMIA_RATIFICAR];
      mockRatifyMediaExecute.mockResolvedValue({
        id: BigInt(5),
        estado: 'ratificado',
      });

      const response = await app.inject({
        method: 'POST',
        url: '/5/ratificar',
      });

      expect(response.statusCode).toBe(200);
      const json = response.json();
      expect(json.success).toBe(true);
      expect(json.data.estado).toBe('ratificado');
    });

    it('deniega ratificación con 403 a usuarios con solo media:write (separación de funciones)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];

      const response = await app.inject({
        method: 'POST',
        url: '/5/ratificar',
      });

      expect(response.statusCode).toBe(403);
    });
  });

  describe('DELETE /:id', () => {
    it('elimina medio lógicamente si cuenta con media:delete (R-007)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_BORRAR];
      mockDeleteMediaExecute.mockResolvedValue(undefined);

      const response = await app.inject({
        method: 'DELETE',
        url: '/8',
      });

      expect(response.statusCode).toBe(200);
      const json = response.json();
      expect(json.success).toBe(true);
      expect(mockDeleteMediaExecute).toHaveBeenCalledWith(
        expect.objectContaining({ id: BigInt(8) }),
      );
    });

    it('deniega eliminación con 403 si carece de media:delete', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];

      const response = await app.inject({
        method: 'DELETE',
        url: '/8',
      });

      expect(response.statusCode).toBe(403);
    });
  });

  describe('Fase 2: Video, filtros taxonómicos y multipart extendido', () => {
    it('permite filtrar listado por tipo=video y FKs taxonómicos', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockListMediaExecute.mockResolvedValue({ items: [], total: 0 });

      const response = await app.inject({
        method: 'GET',
        url: '/?tipo=video&campoSemanticoId=2&subcampoSemanticoId=5&microcampoId=9',
      });

      expect(response.statusCode).toBe(200);
      expect(mockListMediaExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'video',
          campoSemanticoId: BigInt(2),
          subcampoSemanticoId: BigInt(5),
          microcampoId: BigInt(9),
        }),
      );
    });

    it('acepta en PATCH /:id/metadatos nuevos propósitos de video, FKs taxonómicos, dimensiones, posterUuid y metadata', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];
      mockFindById.mockResolvedValue({
        id: BigInt(5),
        uuid: 'uuid-5',
        estado: 'borrador',
        sentidoId: null,
        formaId: null,
        proposito: 'registro_practica_cultural',
      });
      mockUpdateMetadata.mockResolvedValue({
        id: BigInt(5),
        uuid: 'uuid-5',
        proposito: 'relato_oral_video',
        campoSemanticoId: BigInt(3),
        posterUuid: '11111111-2222-4333-8444-555555555555',
        metadata: { capitulos: 2 },
      });

      const response = await app.inject({
        method: 'PATCH',
        url: '/5/metadatos',
        payload: {
          proposito: 'relato_oral_video',
          campoSemanticoId: 3,
          anchoPx: 1920,
          altoPx: 1080,
          duracionSegundos: 64.5,
          posterUuid: '11111111-2222-4333-8444-555555555555',
          metadata: { capitulos: 2 },
        },
      });

      expect(response.statusCode).toBe(200);
      expect(mockUpdateMetadata).toHaveBeenCalledWith(
        BigInt(5),
        expect.objectContaining({
          proposito: 'relato_oral_video',
          campoSemanticoId: BigInt(3),
          anchoPx: 1920,
          altoPx: 1080,
          duracionSegundos: 64.5,
          posterUuid: '11111111-2222-4333-8444-555555555555',
          metadata: { capitulos: 2 },
        }),
        undefined,
      );
    });

    it('reenvía version, altText y consentimiento en PATCH /:id/metadatos y version en POST /:id/ratificar', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR, PERMISSIONS.TAXONOMIA_RATIFICAR];
      mockFindById.mockResolvedValue({
        id: BigInt(6),
        uuid: 'uuid-6',
        tipo: 'imagen',
        estado: 'borrador',
        version: 2,
      });
      mockUpdateMetadata.mockResolvedValue({
        id: BigInt(6),
        uuid: 'uuid-6',
        tipo: 'imagen',
        estado: 'borrador',
        version: 3,
        altText: 'Tejido ancestral',
        consentimientoComunitario: true,
        consentimientoVerificado: true,
      });

      const patchRes = await app.inject({
        method: 'PATCH',
        url: '/6/metadatos',
        payload: {
          version: 2,
          altText: 'Tejido ancestral',
          consentimientoComunitario: true,
          consentimientoVerificado: true,
        },
      });
      expect(patchRes.statusCode).toBe(200);
      expect(mockUpdateMetadata).toHaveBeenCalledWith(
        BigInt(6),
        expect.objectContaining({
          altText: 'Tejido ancestral',
          consentimientoComunitario: true,
          consentimientoVerificado: true,
        }),
        2,
      );

      mockRatifyMediaExecute.mockResolvedValue({ id: BigInt(6), estado: 'ratificado', version: 4 });
      const ratifyRes = await app.inject({
        method: 'POST',
        url: '/6/ratificar',
        payload: { version: 3 },
      });
      expect(ratifyRes.statusCode).toBe(200);
      expect(mockRatifyMediaExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          id: BigInt(6),
          expectedVersion: 3,
        }),
      );
    });

    it('procesa POST /upload multipart con campos taxonómicos, posterUuid y metadata JSON válido', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];
      mockUploadMediaExecute.mockResolvedValue({
        id: BigInt(12),
        uuid: 'video-uuid-12',
        tipo: 'video',
        proposito: 'registro_practica_cultural',
        estado: 'borrador',
      });

      const boundary = '----MisakMultipartBoundary';
      const body = [
        `--${boundary}`,
        'Content-Disposition: form-data; name="tipo"',
        '',
        'video',
        `--${boundary}`,
        'Content-Disposition: form-data; name="proposito"',
        '',
        'registro_practica_cultural',
        `--${boundary}`,
        'Content-Disposition: form-data; name="campoSemanticoId"',
        '',
        '4',
        `--${boundary}`,
        'Content-Disposition: form-data; name="anchoPx"',
        '',
        '1920',
        `--${boundary}`,
        'Content-Disposition: form-data; name="altoPx"',
        '',
        '1080',
        `--${boundary}`,
        'Content-Disposition: form-data; name="posterUuid"',
        '',
        '11111111-2222-4333-8444-555555555555',
        `--${boundary}`,
        'Content-Disposition: form-data; name="metadata"',
        '',
        '{"comunidad":"Guambia"}',
        `--${boundary}`,
        'Content-Disposition: form-data; name="file"; filename="minga.mp4"',
        'Content-Type: video/mp4',
        '',
        'FAKE_VIDEO_PAYLOAD',
        `--${boundary}--`,
        '',
      ].join('\r\n');

      const response = await app.inject({
        method: 'POST',
        url: '/upload',
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload: body,
      });

      expect(response.statusCode).toBe(201);
      expect(mockUploadMediaExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          tipo: 'video',
          proposito: 'registro_practica_cultural',
          campoSemanticoId: BigInt(4),
          anchoPx: 1920,
          altoPx: 1080,
          posterUuid: '11111111-2222-4333-8444-555555555555',
          metadata: { comunidad: 'Guambia' },
        }),
      );
    });

    it('rechaza con HTTP 400 en POST /upload si metadata no es un JSON objeto válido', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];

      const boundary = '----MisakMultipartBoundaryInvalid';
      const body = [
        `--${boundary}`,
        'Content-Disposition: form-data; name="tipo"',
        '',
        'video',
        `--${boundary}`,
        'Content-Disposition: form-data; name="proposito"',
        '',
        'relato_oral_video',
        `--${boundary}`,
        'Content-Disposition: form-data; name="metadata"',
        '',
        '[1,2,3]',
        `--${boundary}`,
        'Content-Disposition: form-data; name="file"; filename="relato.mp4"',
        'Content-Type: video/mp4',
        '',
        'FAKE_VIDEO_PAYLOAD',
        `--${boundary}--`,
        '',
      ].join('\r\n');

      const response = await app.inject({
        method: 'POST',
        url: '/upload',
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload: body,
      });

      expect(response.statusCode).toBe(400);
      expect(mockUploadMediaExecute).not.toHaveBeenCalled();
    });
  });

  describe('Spec 014: Endpoints ligeros de vinculación, stream admin, R-010 y 409', () => {
    it('expone GET /catalogo-taxonomia y GET /buscar-sentidos bajo permiso media:read', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockObtenerArbol.mockResolvedValue([
        { id: '4', codigo: 'C4', espanolTermino: 'Naturaleza', nivel: 'campo', hijos: [] },
      ]);
      mockSearchSentidosExecute.mockResolvedValue({
        items: [{ id: '1351', codigo: 'C4.S6.E021', espanolGlosa: 'Caracol' }],
        nextCursor: null,
      });

      const resTree = await app.inject({ method: 'GET', url: '/catalogo-taxonomia' });
      expect(resTree.statusCode).toBe(200);
      expect(resTree.json().data[0].codigo).toBe('C4');

      const resSentidos = await app.inject({ method: 'GET', url: '/buscar-sentidos?q=caracol' });
      expect(resSentidos.statusCode).toBe(200);
      expect(mockSearchSentidosExecute).toHaveBeenCalledWith({ q: 'caracol', limit: 20 });
      expect(resSentidos.json().data[0].codigo).toBe('C4.S6.E021');
    });

    it('expone GET /:id/stream con soporte ?download=1 para medios en borrador', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockFindById.mockResolvedValue({
        id: BigInt(5),
        uuid: 'uuid-draft-5',
        originalName: 'grabacion.webm',
        estado: 'borrador',
      });
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream: Readable.from(['STREAM_BYTES']),
          totalBytes: 12,
          start: 0,
          end: 11,
          contentLength: 12,
          isPartial: false,
        },
        contentType: 'audio/webm',
        medio: {
          id: BigInt(5),
          uuid: 'uuid-draft-5',
          originalName: 'grabacion.webm',
          estado: 'borrador',
          mimetype: 'audio/webm',
        },
      });

      const res = await app.inject({ method: 'GET', url: '/5/stream?download=1' });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-disposition']).toBe('attachment; filename="grabacion.webm"');
      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          uuid: 'uuid-draft-5',
          rangeHeader: undefined,
          canReadDrafts: true,
          preloadedMedio: expect.objectContaining({
            uuid: 'uuid-draft-5',
          }),
        }),
      );
    });

    it('propaga 409 SELF_RATIFICATION_FORBIDDEN al intentar autorratificar un medio', async () => {
      mockUserPermissions = [PERMISSIONS.TAXONOMIA_RATIFICAR];
      mockRatifyMediaExecute.mockRejectedValue(
        new AppError(
          'No puedes ratificar un medio cargado por ti mismo',
          409,
          true,
          'SELF_RATIFICATION_FORBIDDEN',
        ),
      );

      const res = await app.inject({ method: 'POST', url: '/5/ratificar' });
      expect(res.statusCode).toBe(409);
      expect(res.json().message).toContain('No puedes ratificar');
    });

    it('aplica R-010 en PATCH /:id retornando un medio ratificado a borrador', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_ESCRIBIR];
      mockFindById.mockResolvedValue({
        id: BigInt(8),
        uuid: 'uuid-8',
        estado: 'ratificado',
        sentidoId: BigInt(1351),
        formaId: null,
        proposito: 'pronunciacion_lema',
      });
      mockUpdateMetadata.mockResolvedValue({
        id: BigInt(8),
        uuid: 'uuid-8',
        estado: 'borrador',
        descripcionEspanol: 'Editada',
      });

      const res = await app.inject({
        method: 'PATCH',
        url: '/8',
        payload: { descripcionEspanol: 'Editada' },
      });

      expect(res.statusCode).toBe(200);
      expect(mockUpdateMetadata).toHaveBeenCalledWith(
        BigInt(8),
        expect.objectContaining({
          descripcionEspanol: 'Editada',
          estado: 'borrador',
          ratificadoPorId: null,
          ratificadoAt: null,
        }),
        undefined,
      );
    });

    it('responde 416 con Content-Range y soporta HEAD en GET /:id/stream', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockFindById.mockResolvedValue({
        id: BigInt(5),
        uuid: 'uuid-draft-5',
        originalName: 'grabacion.mp3',
        estado: 'borrador',
      });
      mockGetMediaStreamExecute.mockRejectedValueOnce(new RangeNotSatisfiableError(4096));

      const res416 = await app.inject({
        method: 'GET',
        url: '/5/stream',
        headers: { range: 'bytes=9000-' },
      });
      expect(res416.statusCode).toBe(416);
      expect(res416.headers['content-range']).toBe('bytes */4096');

      mockGetMediaStreamExecute.mockResolvedValueOnce({
        streamResult: {
          stream: Readable.from([]),
          totalBytes: 4096,
          start: 0,
          end: 4095,
          contentLength: 4096,
          isPartial: false,
        },
        contentType: 'audio/mpeg',
        medio: {
          id: BigInt(5),
          uuid: 'uuid-draft-5',
          originalName: 'grabacion.mp3',
          estado: 'borrador',
          mimetype: 'audio/mpeg',
        },
      });

      const resHead = await app.inject({ method: 'HEAD', url: '/5/stream' });
      expect(resHead.statusCode).toBe(200);
      expect(resHead.headers['content-length']).toBe('4096');
      expect(resHead.body).toBe('');
    });

    it('fuerza Cache-Control: private, no-store en /uuid/:uuid/stream y /:id/stream?v=thumb_320 incluso para medios ratificados (Spec 017 R-002)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      const medioRatificado = {
        id: BigInt(12),
        uuid: '11111111-2222-4333-8444-555555555555',
        originalName: 'portada.webp',
        estado: 'ratificado',
        mimetype: 'image/webp',
      };
      mockFindByUuid.mockResolvedValue(medioRatificado);
      mockGetMediaStreamExecute.mockResolvedValue({
        streamResult: {
          stream: Readable.from(['WEBP_DATA']),
          totalBytes: 9,
          start: 0,
          end: 8,
          contentLength: 9,
          isPartial: false,
        },
        contentType: 'image/webp',
        medio: medioRatificado,
      });

      const res = await app.inject({
        method: 'GET',
        url: '/uuid/11111111-2222-4333-8444-555555555555/stream?v=thumb_320',
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(res.headers['content-type']).toBe('image/webp');
      expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: 'thumb_320',
          canReadDrafts: true,
        }),
      );
    });
  });

  describe('Entrega presignada R2 admin en modo redirect (T-011 / R-006 / R-007)', () => {
    it('GET /:id/stream y GET /uuid/:uuid/stream emiten 302 con TTL admin=60s y Cache-Control private, no-store', async () => {
      const { env } = await import('../../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      const prevAdminTtl = env.MEDIA_PRESIGN_ADMIN_TTL_SECONDS;
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockStorageService.getPresignedReadUrl = mockGetPresignedReadUrl;
      mockGetPresignedReadUrl.mockResolvedValue(
        'https://acct.r2.cloudflarestorage.com/misak/media/imagen/draft/thumb_320.webp?X-Amz-Signature=adm',
      );
      mockFindById.mockResolvedValue({
        id: 12n,
        uuid: '11111111-2222-4333-8444-555555555555',
      });
      mockGetMediaStreamExecute.mockResolvedValue({
        notModified: false,
        objectKey: 'media/imagen/draft/thumb_320.webp',
        contentType: 'image/webp',
        sizeBytes: 4200,
        etag: '"adm-thumb"',
        cacheControl: 'public, max-age=31536000, immutable',
        medio: {
          estado: 'borrador',
          uuid: '11111111-2222-4333-8444-555555555555',
          mimetype: 'image/png',
        },
      });

      try {
        env.MEDIA_DELIVERY_MODE = 'redirect';
        env.MEDIA_PRESIGN_ADMIN_TTL_SECONDS = 60;

        const resById = await app.inject({
          method: 'GET',
          url: '/12/stream?v=thumb_320',
        });
        expect(resById.statusCode).toBe(302);
        expect(resById.headers.location).toContain('r2.cloudflarestorage.com');
        expect(resById.headers['cache-control']).toBe('private, no-store');
        expect(resById.headers.vary).toBe('Accept');
        expect(mockGetMediaStreamExecute).toHaveBeenCalledWith(
          expect.objectContaining({
            canReadDrafts: true,
            variant: 'thumb_320',
            skipStreamOpen: true,
          }),
        );
        expect(mockGetPresignedReadUrl).toHaveBeenCalledWith(
          'media/imagen/draft/thumb_320.webp',
          expect.objectContaining({
            expiresInSeconds: 60,
            responseContentType: 'image/webp',
            responseCacheControl: 'private, no-store',
          }),
        );

        const resByUuid = await app.inject({
          method: 'GET',
          url: '/uuid/11111111-2222-4333-8444-555555555555/stream?v=thumb_320',
        });
        expect(resByUuid.statusCode).toBe(302);
        expect(resByUuid.headers['cache-control']).toBe('private, no-store');
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        env.MEDIA_PRESIGN_ADMIN_TTL_SECONDS = prevAdminTtl;
        delete mockStorageService.getPresignedReadUrl;
      }
    });

    it('soporta ?download=1 en redirect y proxy según MEDIA_DOWNLOAD_DELIVERY, y HEAD sin 302', async () => {
      const { env } = await import('../../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      const prevDl = env.MEDIA_DOWNLOAD_DELIVERY;
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      mockStorageService.getPresignedReadUrl = mockGetPresignedReadUrl;
      mockGetPresignedReadUrl.mockResolvedValue(
        'https://acct.r2.cloudflarestorage.com/misak/media/audio/draft/original.mp3?X-Amz-Signature=dl',
      );
      mockFindById.mockResolvedValue({
        id: 19n,
        uuid: '22222222-3333-4444-8555-666666666666',
      });

      try {
        env.MEDIA_DELIVERY_MODE = 'redirect';
        env.MEDIA_DOWNLOAD_DELIVERY = 'redirect';

        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/audio/draft/original.mp3',
          contentType: 'audio/mpeg',
          sizeBytes: 3000,
          etag: '"adm-dl"',
          cacheControl: 'public, max-age=3600',
          medio: {
            estado: 'borrador',
            uuid: '22222222-3333-4444-8555-666666666666',
            mimetype: 'audio/mpeg',
            originalName: '22222222-3333-4444-8555-666666666666.mp3',
          },
        });

        const dlRedirect = await app.inject({
          method: 'GET',
          url: '/19/stream?download=1',
        });
        expect(dlRedirect.statusCode).toBe(302);
        expect(dlRedirect.headers['cache-control']).toBe('private, no-store');
        expect(mockGetPresignedReadUrl).toHaveBeenCalledWith(
          'media/audio/draft/original.mp3',
          expect.objectContaining({
            responseContentDisposition:
              'attachment; filename="22222222-3333-4444-8555-666666666666.mp3"',
            responseCacheControl: 'private, no-store',
          }),
        );

        mockGetPresignedReadUrl.mockClear();
        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/audio/draft/original.mp3',
          contentType: 'audio/mpeg',
          sizeBytes: 4,
          etag: '"adm-dl"',
          cacheControl: 'public, max-age=3600',
          streamResult: {
            stream: Readable.from([]),
            totalBytes: 4,
            start: 0,
            end: 3,
            contentLength: 4,
            isPartial: false,
          },
          medio: {
            estado: 'borrador',
            uuid: '22222222-3333-4444-8555-666666666666',
            mimetype: 'audio/mpeg',
          },
        });
        const headRes = await app.inject({
          method: 'HEAD',
          url: '/19/stream',
        });
        expect(headRes.statusCode).toBe(200);
        expect(mockGetPresignedReadUrl).not.toHaveBeenCalled();

        env.MEDIA_DOWNLOAD_DELIVERY = 'proxy';
        mockGetMediaStreamExecute.mockResolvedValueOnce({
          notModified: false,
          objectKey: 'media/audio/draft/original.mp3',
          contentType: 'audio/mpeg',
          sizeBytes: 4,
          etag: '"adm-dl"',
          cacheControl: 'public, max-age=3600',
          streamResult: {
            stream: Readable.from([Buffer.from('data')]),
            totalBytes: 4,
            start: 0,
            end: 3,
            contentLength: 4,
            isPartial: false,
          },
          medio: {
            estado: 'borrador',
            uuid: '22222222-3333-4444-8555-666666666666',
            mimetype: 'audio/mpeg',
            originalName: '22222222-3333-4444-8555-666666666666.mp3',
          },
        });
        const dlProxy = await app.inject({
          method: 'GET',
          url: '/19/stream?download=1',
        });
        expect(dlProxy.statusCode).toBe(200);
        expect(dlProxy.headers['cache-control']).toBe('private, no-store');
        expect(dlProxy.headers['content-disposition']).toBe(
          'attachment; filename="22222222-3333-4444-8555-666666666666.mp3"',
        );
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        env.MEDIA_DOWNLOAD_DELIVERY = prevDl;
        delete mockStorageService.getPresignedReadUrl;
      }
    });

    it('rechaza con 415 INVALID_MEDIA_CONTENT_TYPE y nosniff en /api/admin/medios/:id/stream cuando redirect encuentra MIME fuera de lista blanca (Spec 023)', async () => {
      mockUserPermissions = [PERMISSIONS.MEDIOS_LEER];
      const { env } = await import('../../../shared/config/env.js');
      const prevMode = env.MEDIA_DELIVERY_MODE;
      env.MEDIA_DELIVERY_MODE = 'redirect';
      mockStorageService.getPresignedReadUrl = mockGetPresignedReadUrl;

      mockFindById.mockResolvedValueOnce({
        id: BigInt(19),
        uuid: '22222222-3333-4444-8555-666666666666',
        estado: 'borrador',
        mimetype: 'image/svg+xml',
      });
      mockGetMediaStreamExecute.mockResolvedValueOnce({
        notModified: false,
        objectKey: 'media/imagen/draft/legacy.svg',
        contentType: 'image/svg+xml',
        sizeBytes: 400,
        etag: '"adm-svg"',
        medio: {
          estado: 'borrador',
          uuid: '22222222-3333-4444-8555-666666666666',
          mimetype: 'image/svg+xml',
        },
      });

      try {
        const res = await app.inject({ method: 'GET', url: '/19/stream' });
        expect(res.statusCode).toBe(415);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.json().code).toBe('INVALID_MEDIA_CONTENT_TYPE');
        expect(mockGetPresignedReadUrl).not.toHaveBeenCalled();
      } finally {
        env.MEDIA_DELIVERY_MODE = prevMode;
        delete mockStorageService.getPresignedReadUrl;
      }
    });
  });
});
