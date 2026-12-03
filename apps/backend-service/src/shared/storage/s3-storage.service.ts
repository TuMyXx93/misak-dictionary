import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppError, RangeNotSatisfiableError } from '../errors/AppError.js';
import {
  type DeleteObjectsResult,
  type HeadObjectResult,
  type IStorageService,
  normalizeObjectKey,
  type PresignReadUrlOptions,
  type PutObjectInput,
  type PutObjectResult,
  type StreamFileOptions,
  type StreamFileResult,
} from './storage.service.js';

export const S3_DELETE_BATCH_SIZE = 1000;

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export type PresignReadUrlFn = (
  client: S3Client,
  command: GetObjectCommand,
  options: { expiresIn: number },
) => Promise<string>;

export interface S3StorageAdapterOptions {
  client?: S3Client | undefined;
  presigner?: PresignReadUrlFn | undefined;
}

function isS3NotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.$metadata?.httpStatusCode === 404 ||
    err.name === 'NotFound' ||
    err.name === 'NoSuchKey' ||
    err.Code === 'NotFound' ||
    err.Code === 'NoSuchKey'
  );
}

function toNodeReadable(body: unknown): Readable {
  if (!body) {
    return Readable.from([]);
  }
  if (body instanceof Readable) {
    return body;
  }
  if (
    typeof body === 'object' &&
    'transformToWebStream' in body &&
    typeof (body as { transformToWebStream?: unknown }).transformToWebStream === 'function'
  ) {
    const webStream = (body as { transformToWebStream: () => unknown }).transformToWebStream();
    return Readable.fromWeb(webStream as WebReadableStream);
  }
  if (Symbol.asyncIterator in (body as object)) {
    return Readable.from(body as AsyncIterable<Uint8Array>);
  }
  return Readable.from([]);
}

/**
 * Adaptador de almacenamiento S3 compatible con Cloudflare R2 (`ADR-0013`).
 * Opera exclusivamente sobre `objectKey` en formato POSIX sin exponer URLs internas en respuestas públicas.
 */
export class S3StorageAdapter implements IStorageService {
  private readonly bucket: string;
  private readonly client: S3Client;
  private readonly presigner: PresignReadUrlFn;

  constructor(config: S3StorageConfig, options?: S3StorageAdapterOptions) {
    this.bucket = config.bucket;
    this.client =
      options?.client ??
      new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: config.forcePathStyle,
        // Deshabilita checksums automáticos CRC32 incompatibles con Cloudflare R2 en PutObject y URLs prefirmadas
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
    this.presigner =
      options?.presigner ?? ((client, command, opts) => getSignedUrl(client, command, opts));
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const objectKey = normalizeObjectKey(input.objectKey);
    const hashSha256 = createHash('sha256').update(input.buffer).digest('hex');

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        Body: input.buffer,
        ContentType: input.mimeType,
        ...(input.cacheControl ? { CacheControl: input.cacheControl } : {}),
      }),
    );

    return {
      objectKey,
      sizeBytes: input.buffer.byteLength,
      hashSha256,
      mimeType: input.mimeType,
    };
  }

  async headObject(rawKey: string): Promise<HeadObjectResult | null> {
    const objectKey = normalizeObjectKey(rawKey);
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );

      return {
        objectKey,
        sizeBytes: Number(response.ContentLength ?? 0),
        etag: response.ETag ?? '',
        lastModified: response.LastModified ?? new Date(),
        ...(response.ContentType ? { mimeType: response.ContentType } : {}),
      };
    } catch (error) {
      if (isS3NotFoundError(error)) {
        return null;
      }
      throw error;
    }
  }

  async getObjectStream(rawKey: string, options?: StreamFileOptions): Promise<StreamFileResult> {
    const objectKey = normalizeObjectKey(rawKey);
    const head = await this.headObject(objectKey);
    if (!head) {
      throw new AppError('Archivo físico no encontrado en el almacenamiento', 404);
    }

    const totalBytes = head.sizeBytes;
    if (options?.invalidRange) {
      throw new RangeNotSatisfiableError(totalBytes);
    }

    let start = 0;
    let end = totalBytes > 0 ? totalBytes - 1 : 0;
    let isPartial = false;

    if (options?.suffixLength !== undefined) {
      if (totalBytes === 0) {
        throw new RangeNotSatisfiableError(0, 'Rango solicitado inválido para archivo vacío.');
      }
      start = Math.max(0, totalBytes - options.suffixLength);
      end = totalBytes - 1;
      isPartial = true;
    } else if (options?.start !== undefined || options?.end !== undefined) {
      if (totalBytes === 0) {
        throw new RangeNotSatisfiableError(0, 'Rango solicitado inválido para archivo vacío.');
      }
      start = options.start ?? 0;
      end = Math.min(options.end ?? totalBytes - 1, totalBytes - 1);
      if (start < 0 || start >= totalBytes || end < start) {
        throw new RangeNotSatisfiableError(
          totalBytes,
          `Rango fuera de límites: bytes ${start}-${end} de ${totalBytes}.`,
        );
      }
      isPartial = true;
    }

    const contentLength = isPartial ? end - start + 1 : totalBytes;

    if (options?.headOnly) {
      return {
        stream: Readable.from([]),
        totalBytes,
        start,
        end,
        contentLength,
        isPartial,
        lastModified: head.lastModified,
      };
    }

    const getRes = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ...(isPartial ? { Range: `bytes=${start}-${end}` } : {}),
      }),
    );

    return {
      stream: toNodeReadable(getRes.Body),
      totalBytes,
      start,
      end,
      contentLength,
      isPartial,
      lastModified: getRes.LastModified ?? head.lastModified,
    };
  }

  async deleteObjects(objectKeys: string[]): Promise<DeleteObjectsResult> {
    const uniqueRawKeys = Array.from(new Set(objectKeys.filter((k) => k.trim().length > 0)));
    const validKeys: string[] = [];
    const deleted: string[] = [];
    const failed: Array<{ objectKey: string; reason: string }> = [];

    for (const rawKey of uniqueRawKeys) {
      try {
        validKeys.push(normalizeObjectKey(rawKey));
      } catch (err) {
        failed.push({
          objectKey: rawKey,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    for (let i = 0; i < validKeys.length; i += S3_DELETE_BATCH_SIZE) {
      const batch = validKeys.slice(i, i + S3_DELETE_BATCH_SIZE);
      try {
        const res = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: {
              Objects: batch.map((Key) => ({ Key })),
              Quiet: false,
            },
          }),
        );

        const erroredKeys = new Set<string>();
        for (const errItem of res.Errors ?? []) {
          const key = errItem.Key ?? '';
          if (key) {
            erroredKeys.add(key);
          }
          failed.push({
            objectKey: key,
            reason: errItem.Message ?? errItem.Code ?? 'Error al eliminar objeto en S3',
          });
        }

        if (Array.isArray(res.Deleted)) {
          for (const deletedItem of res.Deleted) {
            if (deletedItem.Key && !erroredKeys.has(deletedItem.Key)) {
              deleted.push(deletedItem.Key);
            }
          }
        } else {
          for (const key of batch) {
            if (!erroredKeys.has(key)) {
              deleted.push(key);
            }
          }
        }
      } catch (batchErr) {
        const reason = batchErr instanceof Error ? batchErr.message : String(batchErr);
        for (const key of batch) {
          failed.push({ objectKey: key, reason });
        }
      }
    }

    return { deleted, failed };
  }

  async getPresignedReadUrl(rawKey: string, options: PresignReadUrlOptions): Promise<string> {
    const objectKey = normalizeObjectKey(rawKey);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ...(options.responseContentType ? { ResponseContentType: options.responseContentType } : {}),
      ...(options.responseCacheControl
        ? { ResponseCacheControl: options.responseCacheControl }
        : {}),
      ...(options.responseContentDisposition
        ? { ResponseContentDisposition: options.responseContentDisposition }
        : {}),
    });

    return this.presigner(this.client, command, {
      expiresIn: options.expiresInSeconds,
    });
  }
}
