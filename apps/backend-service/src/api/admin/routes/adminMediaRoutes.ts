/**
 * Admin Media Routes
 * Spec 007 - Medios Escalonados (R-007, R-008, R-014)
 * Gestión integral de archivos multimedia en el panel administrativo:
 * subida segura, edición de metadatos, ratificación y eliminación lógica.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ListSentidosAdminUseCase } from '../../../application/use-cases/admin/ListSentidosAdminUseCase.js';
import { ManageTaxonomiaUseCase } from '../../../application/use-cases/admin/ManageTaxonomiaUseCase.js';
import { DeleteMediaUseCase } from '../../../application/use-cases/media/DeleteMediaUseCase.js';
import { GetMediaStreamUseCase } from '../../../application/use-cases/media/GetMediaStreamUseCase.js';
import { ListMediaUseCase } from '../../../application/use-cases/media/ListMediaUseCase.js';
import { RatifyMediaUseCase } from '../../../application/use-cases/media/RatifyMediaUseCase.js';
import { UpdateMediaMetadataUseCase } from '../../../application/use-cases/media/UpdateMediaMetadataUseCase.js';
import { UploadMediaUseCase } from '../../../application/use-cases/media/UploadMediaUseCase.js';
import {
  MAX_SIZE_AUDIO_BYTES,
  MAX_SIZE_IMAGEN_BYTES,
  type PropositoMedio,
  type TipoMedio,
} from '../../../domain/entities/MedioCultural.js';
import { PrismaMedioCulturalRepository } from '../../../infrastructure/repositories/MedioCulturalRepository.js';
import {
  buildContentDispositionAttachment,
  isAllowedMediaStreamMimetype,
  normalizeMediaStreamMimetype,
  sendMediaRedirectResponse,
  sendMediaStreamError,
  sendMediaStreamResponse,
} from '../../../presentation/helpers/sendMediaStream.js';
import {
  authMiddleware,
  authMiddlewareAllowMediaCookie,
} from '../../../presentation/middleware/authMiddleware.js';
import {
  requirePasswordChanged,
  requirePermission,
} from '../../../presentation/middleware/authorizationMiddleware.js';
import { AuditService } from '../../../shared/audit/AuditService.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { env } from '../../../shared/config/env.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { ImageProcessingService } from '../../../shared/media/ImageProcessingService.js';
import { createStorageService } from '../../../shared/storage/storage.factory.js';
import { serializeBigInt } from '../../../shared/utils/serializeBigInt.js';

const MediaUuidParamSchema = z.object({
  uuid: z.string().uuid('UUID de medio inválido'),
});

const MediaIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^\d+$/)
    .transform((val) => BigInt(val)),
});

const NullableBigIntFieldSchema = z
  .union([z.number().int().positive(), z.string().regex(/^\d+$/)])
  .nullable()
  .optional()
  .transform((v) => (v !== undefined && v !== null ? BigInt(v) : v));

const ListMediaQuerySchema = z.object({
  tipo: z.enum(['audio', 'imagen', 'video']).optional(),
  estado: z.enum(['borrador', 'ratificado']).optional(),
  origen: z.enum(['taxonomia', 'directo']).optional(),
  sentidoId: z.coerce
    .number()
    .optional()
    .transform((v) => (v ? BigInt(v) : undefined)),
  formaId: z.coerce
    .number()
    .optional()
    .transform((v) => (v ? BigInt(v) : undefined)),
  campoSemanticoId: z.coerce
    .number()
    .optional()
    .transform((v) => (v ? BigInt(v) : undefined)),
  subcampoSemanticoId: z.coerce
    .number()
    .optional()
    .transform((v) => (v ? BigInt(v) : undefined)),
  microcampoId: z.coerce
    .number()
    .optional()
    .transform((v) => (v ? BigInt(v) : undefined)),
  query: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
});

const UpdateMetadataBodySchema = z.object({
  hablanteAutor: z.string().max(255).nullable().optional(),
  varianteDialectal: z.string().max(100).nullable().optional(),
  descripcionEspanol: z.string().max(1000).nullable().optional(),
  descripcionNamtrik: z.string().max(1000).nullable().optional(),
  licenciaComunitaria: z.string().max(255).optional(),
  sentidoId: NullableBigIntFieldSchema,
  formaId: NullableBigIntFieldSchema,
  campoSemanticoId: NullableBigIntFieldSchema,
  subcampoSemanticoId: NullableBigIntFieldSchema,
  microcampoId: NullableBigIntFieldSchema,
  duracionSegundos: z.number().nonnegative().nullable().optional(),
  anchoPx: z.number().int().positive().nullable().optional(),
  altoPx: z.number().int().positive().nullable().optional(),
  posterUuid: z.string().uuid().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  altText: z.string().max(500).nullable().optional(),
  consentimientoComunitario: z.boolean().optional(),
  consentimientoVerificado: z.boolean().optional(),
  version: z.number().int().positive().optional(),
  proposito: z
    .enum([
      'pronunciacion_lema',
      'contexto_oracion',
      'pregunta_dialogo',
      'respuesta_dialogo',
      'ilustracion_cultural',
      'fotografia_territorio',
      'registro_practica_cultural',
      'relato_oral_video',
      'demostracion_uso',
      'recorrido_territorial',
      'documento_etnolinguistico',
    ])
    .optional(),
});

const StreamQuerySchema = z.object({
  download: z.enum(['0', '1', 'true', 'false']).optional(),
  v: z.enum(['thumb_320', 'card_640', 'medium_1024', 'hero_1600']).optional(),
  h: z
    .string()
    .regex(/^[a-f0-9]{8,64}$/i, 'Parámetro h inválido')
    .optional(),
});

const RatifyMediaBodySchema = z.object({
  version: z.number().int().positive().optional(),
});

const BuscarSentidosQuerySchema = z.object({
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

interface RequestUser {
  userId?: bigint | string | number;
  id?: bigint | string | number;
  username?: string;
  email?: string;
  roles?: string[];
}

function getAuthenticatedUser(request: FastifyRequest): RequestUser | undefined {
  return (request as unknown as { user?: RequestUser }).user;
}

function resolveActorUserId(user: RequestUser | undefined): bigint | undefined {
  const rawId = user?.userId ?? user?.id;
  if (rawId === undefined || rawId === null || rawId === '') {
    return undefined;
  }
  return BigInt(rawId);
}

export async function adminMediaRoutes(app: FastifyInstance): Promise<void> {
  const mediaRepo = new PrismaMedioCulturalRepository();
  const storageService = createStorageService();
  const imageProcessingService = new ImageProcessingService();
  const auditService = new AuditService();

  const uploadMediaUseCase = new UploadMediaUseCase(
    mediaRepo,
    storageService,
    imageProcessingService,
    auditService,
  );
  const listMediaUseCase = new ListMediaUseCase(mediaRepo);
  const updateMediaMetadataUseCase = new UpdateMediaMetadataUseCase(mediaRepo, auditService);
  const ratifyMediaUseCase = new RatifyMediaUseCase(mediaRepo, auditService);
  const deleteMediaUseCase = new DeleteMediaUseCase(mediaRepo, auditService);
  const getMediaStreamUseCase = new GetMediaStreamUseCase(mediaRepo, storageService);
  const manageTaxonomiaUseCase = new ManageTaxonomiaUseCase();
  const listSentidosAdminUseCase = new ListSentidosAdminUseCase();

  const streamResolvedMedio = async (
    request: FastifyRequest,
    reply: FastifyReply,
    medio: NonNullable<Awaited<ReturnType<typeof mediaRepo.findById>>>,
  ) => {
    const parsedQuery = StreamQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return sendMediaStreamError(
        request,
        reply,
        new AppError(parsedQuery.error.issues[0]?.message ?? 'Parámetros de stream inválidos', 400),
      );
    }

    const isDownload = parsedQuery.data.download === '1' || parsedQuery.data.download === 'true';

    const isHead = request.method === 'HEAD';
    const canUsePresignedRedirect =
      env.MEDIA_DELIVERY_MODE === 'redirect' &&
      typeof storageService.getPresignedReadUrl === 'function' &&
      !isHead &&
      (!isDownload || env.MEDIA_DOWNLOAD_DELIVERY === 'redirect');

    const ifRangeHeader =
      typeof request.headers['if-range'] === 'string' ? request.headers['if-range'] : undefined;
    const ifNoneMatchHeader =
      typeof request.headers['if-none-match'] === 'string'
        ? request.headers['if-none-match']
        : undefined;

    try {
      const result = await getMediaStreamUseCase.execute({
        uuid: medio.uuid,
        variant: parsedQuery.data.v,
        cacheHash: parsedQuery.data.h,
        rangeHeader: request.headers.range,
        canReadDrafts: true,
        preloadedMedio: medio,
        ...(ifRangeHeader ? { ifRangeHeader } : {}),
        ...(ifNoneMatchHeader ? { ifNoneMatchHeader } : {}),
        ...(isHead ? { headOnly: true } : {}),
        ...(canUsePresignedRedirect ? { skipStreamOpen: true } : {}),
      });

      if (result.notModified) {
        return sendMediaStreamResponse(reply, result.streamResult, result.medio, isDownload, {
          contentType: result.contentType,
          etag: result.etag,
          notModified: true,
          lastModified: result.lastModified,
          forcePrivateNoStore: true,
        });
      }

      if (canUsePresignedRedirect && storageService.getPresignedReadUrl) {
        if (!isAllowedMediaStreamMimetype(result.contentType)) {
          throw new AppError(
            'Tipo MIME multimedia no permitido para transmisión directa',
            415,
            undefined,
            'INVALID_MEDIA_CONTENT_TYPE',
          );
        }
        const ttlSeconds = env.MEDIA_PRESIGN_ADMIN_TTL_SECONDS;
        const signedUrl = await storageService.getPresignedReadUrl(result.objectKey, {
          expiresInSeconds: ttlSeconds,
          responseContentType: normalizeMediaStreamMimetype(result.contentType),
          responseCacheControl: 'private, no-store',
          ...(isDownload
            ? { responseContentDisposition: buildContentDispositionAttachment(result.medio) }
            : {}),
        });

        return sendMediaRedirectResponse(reply, signedUrl, {
          cacheControl: 'private, no-store',
          etag: result.etag,
          lastModified: result.lastModified,
        });
      }

      return sendMediaStreamResponse(reply, result.streamResult, result.medio, isDownload, {
        contentType: result.contentType,
        etag: result.etag,
        notModified: result.notModified,
        lastModified: result.lastModified,
        forcePrivateNoStore: true,
      });
    } catch (err: unknown) {
      return sendMediaStreamError(request, reply, err);
    }
  };

  // Sub-plugin encapsulado de streaming administrativo: acepta Bearer o cookie HttpOnly misak_at
  await app.register(async (streamApp) => {
    streamApp.addHook('onRequest', authMiddlewareAllowMediaCookie);
    streamApp.addHook('onRequest', requirePasswordChanged());

    /**
     * GET /api/admin/medios/uuid/:uuid/stream
     * Stream binario administrativo por UUID (ej. posterUuid), siempre private, no-store
     */
    streamApp.get(
      '/uuid/:uuid/stream',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_LEER)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const parsedParams = MediaUuidParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
          throw new AppError('UUID de medio inválido', 400);
        }

        const medio = await mediaRepo.findByUuid(parsedParams.data.uuid);
        if (!medio) {
          throw new AppError('Medio cultural no encontrado', 404);
        }

        return streamResolvedMedio(request, reply, medio);
      },
    );

    /**
     * GET /api/admin/medios/:id/stream
     * Stream binario administrativo por ID (borrador y ratificado, ?download=1, Range 206)
     */
    streamApp.get(
      '/:id/stream',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_LEER)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const parsedParams = MediaIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
          throw new AppError('ID de medio inválido', 400);
        }

        const medio = await mediaRepo.findById(parsedParams.data.id);
        if (!medio) {
          throw new AppError('Medio cultural no encontrado', 404);
        }

        return streamResolvedMedio(request, reply, medio);
      },
    );
  });

  // Sub-plugin de gestión administrativa: exige Authorization Bearer estricto
  await app.register(async (mgmtApp) => {
    mgmtApp.addHook('onRequest', authMiddleware);
    mgmtApp.addHook('onRequest', requirePasswordChanged());

    /**
     * POST /api/admin/medios/upload
     * Subida de archivo multimedia con multipart/form-data (requiere media:write, R-007, R-008)
     */
    mgmtApp.post(
      '/upload',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const data = await request.file();

        if (!data) {
          throw new AppError('No se adjuntó ningún archivo multimedia en la petición', 400);
        }

        if (data.file.truncated) {
          const maxUploadMb = Math.max(10, env.MAX_VIDEO_UPLOAD_MB);
          throw new AppError(
            `El archivo excede el límite máximo permitido de ${maxUploadMb} MB`,
            400,
          );
        }

        const buffer = await data.toBuffer();

        if (data.file.truncated) {
          const maxUploadMb = Math.max(10, env.MAX_VIDEO_UPLOAD_MB);
          throw new AppError(
            `El archivo excede el límite máximo permitido de ${maxUploadMb} MB`,
            400,
          );
        }

        // Mitigación temprana de memoria: audios e imágenes no deben superar 10 MB
        if (data.mimetype.startsWith('audio/') && buffer.length > MAX_SIZE_AUDIO_BYTES) {
          throw new AppError(
            `El archivo excede el tamaño máximo permitido de 10 MB para audio (${(buffer.length / (1024 * 1024)).toFixed(2)} MB)`,
            400,
          );
        }
        if (data.mimetype.startsWith('image/') && buffer.length > MAX_SIZE_IMAGEN_BYTES) {
          throw new AppError(
            `El archivo excede el tamaño máximo permitido de 10 MB para imagen (${(buffer.length / (1024 * 1024)).toFixed(2)} MB)`,
            400,
          );
        }

        const fields = data.fields as Record<string, unknown>;

        // Extraer campos del formulario multipart
        const extractField = (key: string): string | undefined => {
          const val = fields[key];
          if (!val) return undefined;
          const raw = typeof val === 'object' && 'value' in val ? String(val.value) : String(val);
          const trimmed = raw.trim();
          return trimmed.length > 0 ? trimmed : undefined;
        };

        const parseOptionalBigInt = (
          raw: string | undefined,
          fieldName: string,
        ): bigint | undefined => {
          if (raw === undefined) return undefined;
          if (!/^\d+$/.test(raw)) {
            throw new AppError(
              `El campo ${fieldName} debe ser un identificador numérico válido`,
              400,
            );
          }
          return BigInt(raw);
        };

        const parseOptionalPositiveInt = (
          raw: string | undefined,
          fieldName: string,
        ): number | undefined => {
          if (raw === undefined) return undefined;
          const parsed = Number.parseInt(raw, 10);
          if (!Number.isInteger(parsed) || parsed <= 0) {
            throw new AppError(`El campo ${fieldName} debe ser un entero positivo`, 400);
          }
          return parsed;
        };

        const tipo = extractField('tipo') as TipoMedio;
        const proposito = extractField('proposito') as PropositoMedio;
        const sentidoId = parseOptionalBigInt(extractField('sentidoId'), 'sentidoId');
        const formaId = parseOptionalBigInt(extractField('formaId'), 'formaId');
        const campoSemanticoId = parseOptionalBigInt(
          extractField('campoSemanticoId'),
          'campoSemanticoId',
        );
        const subcampoSemanticoId = parseOptionalBigInt(
          extractField('subcampoSemanticoId'),
          'subcampoSemanticoId',
        );
        const microcampoId = parseOptionalBigInt(extractField('microcampoId'), 'microcampoId');
        const hablanteAutor = extractField('hablanteAutor');
        const varianteDialectal = extractField('varianteDialectal');
        const descripcionEspanol = extractField('descripcionEspanol');
        const descripcionNamtrik = extractField('descripcionNamtrik');
        const licenciaComunitaria = extractField('licenciaComunitaria');
        const duracionSegundosRaw = extractField('duracionSegundos');
        const anchoPx = parseOptionalPositiveInt(extractField('anchoPx'), 'anchoPx');
        const altoPx = parseOptionalPositiveInt(extractField('altoPx'), 'altoPx');
        const posterUuidRaw = extractField('posterUuid');
        const metadataRaw = extractField('metadata');

        let duracionSegundos: number | undefined;
        if (duracionSegundosRaw !== undefined) {
          const parsedDuration = Number.parseFloat(duracionSegundosRaw);
          if (!Number.isFinite(parsedDuration) || parsedDuration < 0) {
            throw new AppError('El campo duracionSegundos debe ser un número válido', 400);
          }
          duracionSegundos = parsedDuration;
        }

        let posterUuid: string | undefined;
        if (posterUuidRaw !== undefined) {
          const parsedPoster = z.string().uuid().safeParse(posterUuidRaw);
          if (!parsedPoster.success) {
            throw new AppError('El campo posterUuid debe ser un UUID válido', 400);
          }
          posterUuid = parsedPoster.data;
        }

        let metadata: Record<string, unknown> | undefined;
        if (metadataRaw !== undefined) {
          let parsedMetadata: unknown;
          try {
            parsedMetadata = JSON.parse(metadataRaw);
          } catch {
            throw new AppError('El campo metadata debe ser un JSON objeto válido', 400);
          }
          if (
            !parsedMetadata ||
            typeof parsedMetadata !== 'object' ||
            Array.isArray(parsedMetadata)
          ) {
            throw new AppError('El campo metadata debe ser un JSON objeto válido', 400);
          }
          metadata = parsedMetadata as Record<string, unknown>;
        }

        const parseOptionalBoolean = (raw: string | undefined): boolean | undefined => {
          if (raw === undefined) return undefined;
          if (raw === 'true' || raw === '1') return true;
          if (raw === 'false' || raw === '0') return false;
          return undefined;
        };

        const altText = extractField('altText');
        const consentimientoComunitario = parseOptionalBoolean(
          extractField('consentimientoComunitario'),
        );
        const consentimientoVerificado = parseOptionalBoolean(
          extractField('consentimientoVerificado'),
        );
        const user = getAuthenticatedUser(request);

        const created = await uploadMediaUseCase.execute({
          fileBuffer: buffer,
          originalFilename: data.filename,
          declaredMimetype: data.mimetype,
          tipo,
          proposito,
          sentidoId,
          formaId,
          campoSemanticoId,
          subcampoSemanticoId,
          microcampoId,
          hablanteAutor,
          varianteDialectal,
          descripcionEspanol,
          descripcionNamtrik,
          licenciaComunitaria,
          altText,
          consentimientoComunitario,
          consentimientoVerificado,
          duracionSegundos,
          anchoPx,
          altoPx,
          posterUuid,
          metadata,
          userId: resolveActorUserId(user),
          actorUsername: user?.username,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        });

        return reply.code(201).send({
          success: true,
          data: serializeBigInt(created),
        });
      },
    );

    /**
     * GET /api/admin/medios
     * Listado paginado de medios (requiere media:read, R-007, R-014)
     */
    mgmtApp.get(
      '/',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_LEER)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const parsedQuery = ListMediaQuerySchema.safeParse(request.query);
        if (!parsedQuery.success) {
          throw new AppError(parsedQuery.error.issues[0]?.message ?? 'Parámetros inválidos', 400);
        }

        const result = await listMediaUseCase.execute(parsedQuery.data);

        return reply.code(200).send({
          success: true,
          data: serializeBigInt(result.items),
          total: result.total,
          limit: parsedQuery.data.limit,
          offset: parsedQuery.data.offset,
        });
      },
    );

    /**
     * GET /api/admin/medios/catalogo-taxonomia
     * Árbol taxonómico simplificado para vinculación de medios (requiere media:read)
     */
    mgmtApp.get(
      '/catalogo-taxonomia',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_LEER)] },
      async (_request: FastifyRequest, reply: FastifyReply) => {
        const arbol = await manageTaxonomiaUseCase.obtenerArbol();
        return reply.code(200).send({
          success: true,
          data: serializeBigInt(arbol),
        });
      },
    );

    /**
     * GET /api/admin/medios/buscar-sentidos
     * Búsqueda rápida de sentidos y formas para vinculación de medios (requiere media:read)
     */
    mgmtApp.get(
      '/buscar-sentidos',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_LEER)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const parsedQuery = BuscarSentidosQuerySchema.safeParse(request.query);
        if (!parsedQuery.success) {
          throw new AppError(parsedQuery.error.issues[0]?.message ?? 'Parámetros inválidos', 400);
        }

        const result = await listSentidosAdminUseCase.execute({
          q: parsedQuery.data.q,
          limit: parsedQuery.data.limit,
        });

        return reply.code(200).send({
          success: true,
          data: serializeBigInt(result.items),
          nextCursor: result.nextCursor,
        });
      },
    );

    /**
     * GET /api/admin/medios/:id
     * Detalle de un medio por ID (requiere media:read)
     */
    mgmtApp.get(
      '/:id',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_LEER)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const parsedParams = MediaIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
          throw new AppError('ID de medio inválido', 400);
        }

        const medio = await mediaRepo.findById(parsedParams.data.id);
        if (!medio) {
          throw new AppError('Medio cultural no encontrado', 404);
        }

        return reply.code(200).send({
          success: true,
          data: serializeBigInt(medio),
        });
      },
    );

    /**
     * PATCH /api/admin/medios/:id/metadatos (y alias PATCH /api/admin/medios/:id)
     * Actualización de metadatos culturales (requiere media:write, R-007)
     */
    const handleUpdateMetadata = async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedParams = MediaIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('ID de medio inválido', 400);
      }

      const parsedBody = UpdateMetadataBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Metadatos inválidos', 400);
      }

      const user = getAuthenticatedUser(request);
      const actorUserId = resolveActorUserId(user);
      if (actorUserId === undefined) {
        throw new AppError('Usuario no autenticado', 401);
      }

      const { version, ...metadataPayload } = parsedBody.data;
      const updated = await updateMediaMetadataUseCase.execute({
        id: parsedParams.data.id,
        payload: metadataPayload,
        expectedVersion: version,
        actorUserId,
        actorUsername: user?.username,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      });

      return reply.code(200).send({
        success: true,
        data: serializeBigInt(updated),
      });
    };

    mgmtApp.patch(
      '/:id/metadatos',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
      handleUpdateMetadata,
    );

    mgmtApp.patch(
      '/:id',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
      handleUpdateMetadata,
    );

    /**
     * POST /api/admin/medios/:id/ratificar (y alias POST /api/admin/medios/:id/ratify)
     * Ratificación editorial de un medio (requiere taxonomy:ratify, R-003)
     */
    const handleRatifyMedia = async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedParams = MediaIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('ID de medio inválido', 400);
      }

      const user = getAuthenticatedUser(request);
      const actorUserId = resolveActorUserId(user);
      if (actorUserId === undefined) {
        throw new AppError('Usuario no autenticado', 401);
      }
      const parsedBody = RatifyMediaBodySchema.safeParse(request.body ?? {});
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Cuerpo inválido', 400);
      }

      const ratified = await ratifyMediaUseCase.execute({
        id: parsedParams.data.id,
        expectedVersion: parsedBody.data.version,
        actorUserId,
        actorUsername: user?.username,
        actorRoles: user?.roles,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
      });

      return reply.code(200).send({
        success: true,
        data: serializeBigInt(ratified),
      });
    };

    mgmtApp.post(
      '/:id/ratificar',
      { preHandler: [requirePermission(PERMISSIONS.TAXONOMIA_RATIFICAR)] },
      handleRatifyMedia,
    );

    mgmtApp.post(
      '/:id/ratify',
      { preHandler: [requirePermission(PERMISSIONS.TAXONOMIA_RATIFICAR)] },
      handleRatifyMedia,
    );

    /**
     * DELETE /api/admin/medios/:id
     * Eliminación lógica de un medio (requiere media:delete, R-007)
     */
    mgmtApp.delete(
      '/:id',
      { preHandler: [requirePermission(PERMISSIONS.MEDIOS_BORRAR)] },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const parsedParams = MediaIdParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
          throw new AppError('ID de medio inválido', 400);
        }

        const user = getAuthenticatedUser(request);
        const actorUserId = resolveActorUserId(user);
        if (actorUserId === undefined) {
          throw new AppError('Usuario no autenticado', 401);
        }
        await deleteMediaUseCase.execute({
          id: parsedParams.data.id,
          actorUserId,
          actorUsername: user?.username,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        });

        return reply.code(200).send({
          success: true,
          message: 'Medio cultural eliminado correctamente',
        });
      },
    );
  });
}
