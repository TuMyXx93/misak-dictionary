import { Readable } from 'node:stream';
import type { MedioStreamRecord } from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type { ImageVariantProfile } from '../../../shared/media/ImageProcessingService.js';
import type {
  IStorageService,
  StreamFileOptions,
  StreamFileResult,
} from '../../../shared/storage/storage.service.js';
import { type RatifiedMediaMetaCache, ratifiedMediaMetaCache } from './RatifiedMediaMetaCache.js';

export interface GetMediaStreamInput {
  uuid: string;
  variant?: ImageVariantProfile | undefined;
  cacheHash?: string | undefined;
  rangeHeader?: string | undefined;
  ifRangeHeader?: string | undefined;
  ifNoneMatchHeader?: string | undefined;
  canReadDrafts?: boolean | (() => Promise<boolean>) | undefined;
  headOnly?: boolean | undefined;
  skipStreamOpen?: boolean | undefined;
  preloadedMedio?: MedioStreamRecord | undefined;
}

export interface GetMediaStreamOutput {
  streamResult: StreamFileResult;
  contentType: string;
  medio: MedioStreamRecord;
  objectKey: string;
  sizeBytes: number;
  etag?: string | undefined;
  notModified?: boolean | undefined;
  lastModified?: Date | undefined;
  isImmutableCache?: boolean | undefined;
}

function matchesIfNoneMatch(headerValue: string, etag: string): boolean {
  const candidates = headerValue.split(',').map((token) => token.trim());
  for (const candidate of candidates) {
    if (candidate === '*') return true;
    const normalized = candidate.startsWith('W/') ? candidate.slice(2).trim() : candidate;
    if (normalized === etag) return true;
  }
  return false;
}

/**
 * Parsea la cabecera HTTP Range (RFC 9110 §14.1.2):
 * soporta `bytes=start-end`, `bytes=start-` y rangos de sufijo `bytes=-N`.
 */
export function parseByteRangeHeader(rangeHeader?: string): StreamFileOptions | null {
  if (!rangeHeader) {
    return null;
  }

  const trimmedHeader = rangeHeader.trim();
  if (!trimmedHeader.toLowerCase().startsWith('bytes=')) {
    return null;
  }

  const rawSpec = trimmedHeader.slice(6).trim();
  if (!rawSpec || rawSpec.includes(',')) {
    // Múltiples rangos no soportados: responder entidad completa (200) o inválido si vacío
    return rawSpec ? null : { invalidRange: true };
  }

  const match = /^(\d*)-(\d*)$/.exec(rawSpec);
  if (!match) {
    return { invalidRange: true };
  }

  const rawStart = match[1] ?? '';
  const rawEnd = match[2] ?? '';

  if (rawStart === '' && rawEnd === '') {
    return { invalidRange: true };
  }

  // Rango sufijo: bytes=-N (últimos N bytes)
  if (rawStart === '') {
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { invalidRange: true };
    }
    return { suffixLength };
  }

  const start = Number.parseInt(rawStart, 10);
  if (!Number.isSafeInteger(start) || start < 0) {
    return { invalidRange: true };
  }

  if (rawEnd === '') {
    return { start, end: undefined };
  }

  const end = Number.parseInt(rawEnd, 10);
  if (!Number.isSafeInteger(end) || end < start) {
    return { invalidRange: true };
  }

  return { start, end };
}

export class GetMediaStreamUseCase {
  constructor(
    private readonly mediaRepository: IMedioCulturalRepository,
    private readonly storageService: IStorageService,
    private readonly metaCache: RatifiedMediaMetaCache = ratifiedMediaMetaCache,
  ) {}

  private async resolveMedioForStream(uuid: string): Promise<MedioStreamRecord | null> {
    const cached = this.metaCache.get(uuid);
    if (cached) {
      return cached;
    }

    const fetched = this.mediaRepository.findByUuidForStream
      ? await this.mediaRepository.findByUuidForStream(uuid)
      : await this.mediaRepository.findByUuid(uuid);

    if (fetched && fetched.estado === 'ratificado' && fetched.deletedAt === null) {
      this.metaCache.set(fetched);
    }

    return fetched;
  }

  async execute(input: GetMediaStreamInput): Promise<GetMediaStreamOutput> {
    const medio = input.preloadedMedio ?? (await this.resolveMedioForStream(input.uuid));

    if (!medio) {
      throw new AppError('Archivo multimedia no encontrado', 404);
    }

    // Gobernanza Cultural: Solo evaluamos permisos cuando el medio no está ratificado y devolvemos 404 homogéneo en público (Spec 017 R-002)
    if (medio.estado !== 'ratificado') {
      const canRead =
        typeof input.canReadDrafts === 'function'
          ? await input.canReadDrafts()
          : Boolean(input.canReadDrafts);

      if (!canRead) {
        throw new AppError('Archivo multimedia no encontrado', 404);
      }
    }

    const matchedVariant =
      input.variant && medio.tipo === 'imagen'
        ? medio.variantes?.find((v) => v.perfil === input.variant && v.formato === 'webp')
        : undefined;

    const targetObjectKey = matchedVariant ? matchedVariant.objectKey : medio.filename;
    const targetMimeType = matchedVariant ? matchedVariant.mimeType : medio.mimetype;
    const targetHash = matchedVariant ? matchedVariant.hashSha256 : medio.hashSha256;
    const targetTotalBytes = matchedVariant
      ? matchedVariant.sizeBytes
      : Number(medio.sizeBytes ?? 0);

    const etag = targetHash ? `"${targetHash}"` : undefined;
    const isImmutableCache = Boolean(
      medio.estado === 'ratificado' &&
        input.cacheHash &&
        targetHash &&
        targetHash.toLowerCase().startsWith(input.cacheHash.toLowerCase()),
    );
    const defaultLastModified = medio.updatedAt ?? medio.createdAt;

    if (etag && input.ifNoneMatchHeader && matchesIfNoneMatch(input.ifNoneMatchHeader, etag)) {
      return {
        streamResult: {
          stream: Readable.from([]),
          totalBytes: targetTotalBytes,
          start: 0,
          end: targetTotalBytes > 0 ? targetTotalBytes - 1 : 0,
          contentLength: targetTotalBytes,
          isPartial: false,
          lastModified: defaultLastModified,
        },
        contentType: targetMimeType,
        medio,
        objectKey: targetObjectKey,
        sizeBytes: targetTotalBytes,
        etag,
        notModified: true,
        lastModified: defaultLastModified,
        isImmutableCache,
      };
    }

    if (input.skipStreamOpen) {
      return {
        streamResult: {
          stream: Readable.from([]),
          totalBytes: targetTotalBytes,
          start: 0,
          end: targetTotalBytes > 0 ? targetTotalBytes - 1 : 0,
          contentLength: targetTotalBytes,
          isPartial: false,
          lastModified: defaultLastModified,
        },
        contentType: targetMimeType,
        medio,
        objectKey: targetObjectKey,
        sizeBytes: targetTotalBytes,
        ...(etag ? { etag } : {}),
        notModified: false,
        lastModified: defaultLastModified,
        isImmutableCache,
      };
    }

    let effectiveRangeHeader = input.rangeHeader;
    if (effectiveRangeHeader && input.ifRangeHeader) {
      if (!etag || input.ifRangeHeader.trim() !== etag) {
        effectiveRangeHeader = undefined;
      }
    }

    const parsedRange = parseByteRangeHeader(effectiveRangeHeader);
    const streamOptions: StreamFileOptions | undefined =
      parsedRange || input.headOnly
        ? {
            ...(parsedRange ?? {}),
            ...(input.headOnly ? { headOnly: true } : {}),
          }
        : undefined;

    const streamResult = await this.storageService.getObjectStream(targetObjectKey, streamOptions);
    const lastModified = streamResult.lastModified ?? defaultLastModified;

    return {
      streamResult,
      contentType: targetMimeType,
      medio,
      objectKey: targetObjectKey,
      sizeBytes: streamResult.totalBytes,
      ...(etag ? { etag } : {}),
      notModified: false,
      lastModified,
      isImmutableCache,
    };
  }
}
