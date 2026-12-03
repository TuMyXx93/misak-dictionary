/**
 * Helper compartido para responder streams multimedia con soporte HTTP Range 206,
 * variantes responsivas, ETag/Last-Modified, descarga forzada (?download=1) y políticas de caché editorial.
 */

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { MedioCultural } from '../../domain/entities/MedioCultural.js';
import { AppError, RangeNotSatisfiableError } from '../../shared/errors/AppError.js';
import type { StreamFileResult } from '../../shared/storage/storage.service.js';

export interface SendMediaStreamOptions {
  contentType?: string | undefined;
  etag?: string | undefined;
  notModified?: boolean | undefined;
  forcePrivateNoStore?: boolean | undefined;
  isImmutableCache?: boolean | undefined;
  lastModified?: Date | undefined;
}

export interface SendMediaRedirectOptions {
  cacheControl: string;
  etag?: string | undefined;
  lastModified?: Date | undefined;
}

/**
 * Calcula el `max-age` público para respuestas `302` hacia URL prefirmada,
 * acotado a `<= 240 s` y `<= ttlSeconds - 60` para reutilizar caché sin expirar antes.
 */
export function computePublicRedirectMaxAge(ttlSeconds: number): number {
  return Math.max(0, Math.min(240, Math.trunc(ttlSeconds) - 60));
}

/**
 * Genera el valor de cabecera `Content-Disposition` seguro para descargas forzadas (`?download=1`).
 */
export function buildContentDispositionAttachment(
  medio: Pick<MedioCultural, 'uuid' | 'originalName'>,
): string {
  const safeFilename = (medio.originalName || `${medio.uuid}.bin`).replace(/["\r\n]/g, '_');
  return `attachment; filename="${safeFilename}"`;
}

/**
 * Responde una redirección temporal `302 Found` hacia almacenamiento de objetos firmado (Cloudflare R2).
 */
export function sendMediaRedirectResponse(
  reply: FastifyReply,
  location: string,
  options: SendMediaRedirectOptions,
): FastifyReply {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Cross-Origin-Resource-Policy', 'cross-origin');
  reply.header('Vary', 'Accept');
  reply.header('Cache-Control', options.cacheControl);

  if (options.etag) {
    reply.header('ETag', options.etag);
  }
  if (options.lastModified) {
    reply.header('Last-Modified', options.lastModified.toUTCString());
  }

  return reply.code(302).header('Location', location).send();
}

export function sendMediaStreamResponse(
  reply: FastifyReply,
  streamResult: StreamFileResult,
  medio: Pick<MedioCultural, 'uuid' | 'originalName' | 'estado' | 'mimetype'> & {
    hashSha256?: string | null | undefined;
  },
  isDownload = false,
  options?: SendMediaStreamOptions,
): FastifyReply {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Cross-Origin-Resource-Policy', 'cross-origin');
  reply.header('Vary', 'Accept');

  const etag = options?.etag ?? (medio.hashSha256 ? `"${medio.hashSha256}"` : undefined);
  if (etag) {
    reply.header('ETag', etag);
  }

  const lastModified = options?.lastModified ?? streamResult?.lastModified;
  if (lastModified) {
    reply.header('Last-Modified', lastModified.toUTCString());
  }

  const resolvedContentType = options?.contentType ?? medio.mimetype;
  if (resolvedContentType === 'image/svg+xml') {
    reply.header(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    );
  }

  // Caché pública para medios ratificados (immutable cuando coincide ?h=<hash>, o 1h/24h); borradores nunca se cachean
  const shouldPrivateNoStore =
    Boolean(options?.forcePrivateNoStore) || medio.estado !== 'ratificado';
  const cacheControl = shouldPrivateNoStore
    ? 'private, no-store'
    : options?.isImmutableCache
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=3600, s-maxage=86400';
  reply.header('Cache-Control', cacheControl);

  if (options?.notModified) {
    return reply.code(304).send();
  }

  reply.header('Accept-Ranges', 'bytes');
  reply.header('Content-Type', resolvedContentType);

  if (isDownload) {
    reply.header('Content-Disposition', buildContentDispositionAttachment(medio));
  }

  if (streamResult.isPartial) {
    reply.code(206);
    reply.header(
      'Content-Range',
      `bytes ${streamResult.start}-${streamResult.end}/${streamResult.totalBytes}`,
    );
    reply.header('Content-Length', String(streamResult.contentLength));
  } else {
    reply.code(200);
    reply.header('Content-Length', String(streamResult.totalBytes));
  }

  return reply.send(streamResult.stream);
}

/**
 * Emite respuestas HTTP estandarizadas para errores de streaming multimedia (416 con Content-Range, 4xx AppError, 500).
 */
export function sendMediaStreamError(
  request: FastifyRequest,
  reply: FastifyReply,
  err: unknown,
): FastifyReply {
  if (err instanceof RangeNotSatisfiableError) {
    reply.header('Content-Range', `bytes */${err.totalSize}`);
    return reply.code(416).send({
      statusCode: 416,
      error: 'Range Not Satisfiable',
      ...(err.code ? { code: err.code } : {}),
      message: err.message,
    });
  }

  if (err instanceof AppError) {
    return reply.code(err.statusCode).send({
      statusCode: err.statusCode,
      error: err.name,
      ...(err.code ? { code: err.code } : {}),
      message: err.message,
    });
  }

  request.log?.error({ err }, 'Error inesperado al transmitir medio cultural');
  return reply.code(500).send({
    statusCode: 500,
    error: 'Internal Server Error',
    message: 'Error interno al procesar la transmisión del medio cultural',
  });
}
