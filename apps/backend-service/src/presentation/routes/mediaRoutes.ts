import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { GetMediaStreamUseCase } from '../../application/use-cases/media/GetMediaStreamUseCase.js';
import { PrismaMedioCulturalRepository } from '../../infrastructure/repositories/MedioCulturalRepository.js';
import { env } from '../../shared/config/env.js';
import { AppError } from '../../shared/errors/AppError.js';
import { createStorageService } from '../../shared/storage/storage.factory.js';
import {
  buildContentDispositionAttachment,
  computePublicRedirectMaxAge,
  isAllowedMediaStreamMimetype,
  normalizeMediaStreamMimetype,
  sendMediaRedirectResponse,
  sendMediaStreamError,
  sendMediaStreamResponse,
} from '../helpers/sendMediaStream.js';

const PublicStreamQuerySchema = z.object({
  download: z.enum(['0', '1', 'true', 'false']).optional(),
  v: z.enum(['thumb_320', 'card_640', 'medium_1024', 'hero_1600']).optional(),
  h: z
    .string()
    .regex(/^[a-f0-9]{8,64}$/i, 'Parámetro h inválido')
    .optional(),
});

export async function mediaRoutes(fastify: FastifyInstance): Promise<void> {
  const mediaRepo = new PrismaMedioCulturalRepository();
  const storageService = createStorageService();
  const getMediaStreamUseCase = new GetMediaStreamUseCase(mediaRepo, storageService);

  /**
   * GET /api/media/:uuid/stream
   * Streaming público estrictamente restringido a medios ratificados (variantes WebP ?v=, HTTP Range 206, descarga ?download=1)
   */
  fastify.get(
    '/:uuid/stream',
    async (request: FastifyRequest<{ Params: { uuid: string } }>, reply: FastifyReply) => {
      const { uuid } = request.params;
      const parsedQuery = PublicStreamQuerySchema.safeParse(request.query);
      if (!parsedQuery.success) {
        return sendMediaStreamError(
          request,
          reply,
          new AppError(
            parsedQuery.error.issues[0]?.message ?? 'Parámetros de consulta inválidos',
            400,
          ),
        );
      }

      const rangeHeader = request.headers.range;
      const ifRangeHeader =
        typeof request.headers['if-range'] === 'string' ? request.headers['if-range'] : undefined;
      const ifNoneMatchHeader =
        typeof request.headers['if-none-match'] === 'string'
          ? request.headers['if-none-match']
          : undefined;
      const isDownload = parsedQuery.data.download === '1' || parsedQuery.data.download === 'true';

      const isPublicPreview = Boolean(request.isPublicPreview);
      const isHead = request.method === 'HEAD';
      const canUsePresignedRedirect =
        env.MEDIA_DELIVERY_MODE === 'redirect' &&
        typeof storageService.getPresignedReadUrl === 'function' &&
        !isHead &&
        (!isDownload || env.MEDIA_DOWNLOAD_DELIVERY === 'redirect');

      try {
        const result = await getMediaStreamUseCase.execute({
          uuid,
          variant: parsedQuery.data.v,
          cacheHash: parsedQuery.data.h,
          rangeHeader,
          canReadDrafts: false,
          ...(ifRangeHeader && !isPublicPreview ? { ifRangeHeader } : {}),
          ...(ifNoneMatchHeader && !isPublicPreview ? { ifNoneMatchHeader } : {}),
          ...(isHead ? { headOnly: true } : {}),
          ...(canUsePresignedRedirect ? { skipStreamOpen: true } : {}),
        });

        if (result.notModified && !isPublicPreview) {
          return sendMediaStreamResponse(reply, result.streamResult, result.medio, isDownload, {
            contentType: result.contentType,
            etag: result.etag,
            notModified: true,
            lastModified: result.lastModified,
            isImmutableCache: Boolean(result.isImmutableCache) && !isDownload,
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
          const ttlSeconds = env.MEDIA_PRESIGN_PUBLIC_TTL_SECONDS;
          const redirectMaxAge = computePublicRedirectMaxAge(ttlSeconds);
          const presignedCacheControl =
            isDownload || isPublicPreview
              ? 'private, no-store'
              : result.isImmutableCache
                ? 'public, max-age=31536000, immutable'
                : 'public, max-age=3600, s-maxage=86400';

          const signedUrl = await storageService.getPresignedReadUrl(result.objectKey, {
            expiresInSeconds: ttlSeconds,
            responseContentType: normalizeMediaStreamMimetype(result.contentType),
            responseCacheControl: presignedCacheControl,
            ...(isDownload
              ? { responseContentDisposition: buildContentDispositionAttachment(result.medio) }
              : {}),
          });

          return sendMediaRedirectResponse(reply, signedUrl, {
            cacheControl:
              isDownload || isPublicPreview
                ? 'private, no-store'
                : `private, max-age=${redirectMaxAge}`,
            etag: isPublicPreview ? undefined : result.etag,
            lastModified: result.lastModified,
          });
        }

        return sendMediaStreamResponse(reply, result.streamResult, result.medio, isDownload, {
          contentType: result.contentType,
          etag: isPublicPreview ? undefined : result.etag,
          notModified: isPublicPreview ? false : result.notModified,
          lastModified: result.lastModified,
          forcePrivateNoStore: isPublicPreview,
          isImmutableCache: !isPublicPreview && Boolean(result.isImmutableCache) && !isDownload,
        });
      } catch (err: unknown) {
        return sendMediaStreamError(request, reply, err);
      }
    },
  );

  /**
   * GET /api/media/:uuid/meta
   * Consulta pública de metadatos culturales de un recurso (R-002, R-009, R-011)
   */
  fastify.get(
    '/:uuid/meta',
    async (request: FastifyRequest<{ Params: { uuid: string } }>, reply: FastifyReply) => {
      const { uuid } = request.params;
      const medio = await mediaRepo.findByUuid(uuid);

      if (!medio || medio.estado !== 'ratificado') {
        return reply.code(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: 'Recurso multimedia no encontrado o no ratificado públicamente',
        });
      }

      reply.header('Cross-Origin-Resource-Policy', 'cross-origin');

      return reply.code(200).send({
        uuid: medio.uuid,
        tipo: medio.tipo,
        proposito: medio.proposito,
        mimetype: medio.mimetype,
        duracionSegundos: medio.duracionSegundos,
        anchoPx: medio.anchoPx,
        altoPx: medio.altoPx,
        altText: medio.altText ?? null,
        hablanteAutor: medio.hablanteAutor,
        varianteDialectal: medio.varianteDialectal,
        descripcionEspanol: medio.descripcionEspanol,
        descripcionNamtrik: medio.descripcionNamtrik,
        licenciaComunitaria: medio.licenciaComunitaria,
        posterUuid: medio.posterUuid ?? null,
        metadata: medio.metadata ?? null,
        streamUrl: `/api/media/${medio.uuid}/stream`,
        variantes: (medio.variantes ?? []).map((v) => ({
          perfil: v.perfil,
          formato: v.formato,
          anchoPx: v.anchoPx,
          altoPx: v.altoPx,
          url: `/api/media/${medio.uuid}/stream?v=${v.perfil}&h=${v.hashSha256.slice(0, 8)}`,
        })),
      });
    },
  );
}
