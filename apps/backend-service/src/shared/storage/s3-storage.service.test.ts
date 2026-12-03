import { Readable } from 'node:stream';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { AppError, RangeNotSatisfiableError } from '../errors/AppError.js';
import {
  S3_DELETE_BATCH_SIZE,
  S3StorageAdapter,
  type S3StorageConfig,
} from './s3-storage.service.js';

const TEST_CONFIG: S3StorageConfig = {
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  region: 'auto',
  bucket: 'misak-staging-media',
  accessKeyId: 'test-access-key-id',
  secretAccessKey: 'test-secret-access-key',
  forcePathStyle: true,
};

async function collectStream(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe('S3StorageAdapter', () => {
  it('configura S3Client por defecto compatible con Cloudflare R2 (checksums WHEN_REQUIRED y forcePathStyle)', async () => {
    const adapter = new S3StorageAdapter(TEST_CONFIG);
    const client = (adapter as unknown as { client: S3Client }).client;

    expect(client).toBeInstanceOf(S3Client);
    expect(client.config.forcePathStyle).toBe(true);
    expect(await client.config.requestChecksumCalculation()).toBe('WHEN_REQUIRED');
    expect(await client.config.responseChecksumValidation()).toBe('WHEN_REQUIRED');

    const signedUrl = await adapter.getPresignedReadUrl('media/imagen/2026/12/u1/original.webp', {
      expiresInSeconds: 300,
      responseContentType: 'image/webp',
      responseCacheControl: 'public, max-age=31536000, immutable',
    });

    const parsed = new URL(signedUrl);
    expect(parsed.origin).toBe('https://account-id.r2.cloudflarestorage.com');
    expect(parsed.pathname).toBe('/misak-staging-media/media/imagen/2026/12/u1/original.webp');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(parsed.searchParams.has('X-Amz-Signature')).toBe(true);
    expect(parsed.searchParams.get('response-content-type')).toBe('image/webp');
    expect(parsed.searchParams.get('response-cache-control')).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  it('putObject sube el buffer con Key normalizado, ContentType, CacheControl opcional y SHA-256', async () => {
    const send = vi.fn().mockResolvedValue({});
    const adapter = new S3StorageAdapter(TEST_CONFIG, {
      client: { send } as unknown as S3Client,
    });

    const payload = Buffer.from('contenido-webp-de-prueba');
    const result = await adapter.putObject({
      objectKey: 'media\\imagen\\2026\\12\\uuid-1\\thumb_320.webp',
      buffer: payload,
      mimeType: 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    expect(result.objectKey).toBe('media/imagen/2026/12/uuid-1/thumb_320.webp');
    expect(result.sizeBytes).toBe(payload.byteLength);
    expect(result.hashSha256).toHaveLength(64);
    expect(result.mimeType).toBe('image/webp');

    const command = send.mock.calls[0]?.[0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toEqual({
      Bucket: 'misak-staging-media',
      Key: 'media/imagen/2026/12/uuid-1/thumb_320.webp',
      Body: payload,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable',
    });
  });

  it('headObject retorna metadatos cuando existe, null en 404/NotFound/NoSuchKey y relanza otros errores', async () => {
    const lastModified = new Date('2026-12-01T10:00:00.000Z');
    const send = vi
      .fn()
      .mockResolvedValueOnce({
        ContentLength: 4096,
        ETag: '"abc123"',
        LastModified: lastModified,
        ContentType: 'image/webp',
      })
      .mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } })
      .mockRejectedValueOnce({ name: 'NotFound' })
      .mockRejectedValueOnce({ Code: 'NoSuchKey' })
      .mockRejectedValueOnce(new Error('S3 network timeout'));

    const adapter = new S3StorageAdapter(TEST_CONFIG, {
      client: { send } as unknown as S3Client,
    });

    const found = await adapter.headObject('media/imagen/2026/12/u1/original.webp');
    expect(found).toEqual({
      objectKey: 'media/imagen/2026/12/u1/original.webp',
      sizeBytes: 4096,
      etag: '"abc123"',
      lastModified,
      mimeType: 'image/webp',
    });
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(HeadObjectCommand);

    expect(await adapter.headObject('media/imagen/2026/12/u1/missing-1.webp')).toBeNull();
    expect(await adapter.headObject('media/imagen/2026/12/u1/missing-2.webp')).toBeNull();
    expect(await adapter.headObject('media/imagen/2026/12/u1/missing-3.webp')).toBeNull();
    await expect(adapter.headObject('media/imagen/2026/12/u1/err.webp')).rejects.toThrow(
      'S3 network timeout',
    );
  });

  it('getObjectStream soporta stream completo, Range, suffix -N, headOnly, 404 y 416', async () => {
    const lastModified = new Date('2026-12-01T10:00:00.000Z');
    const send = vi.fn(async (command: unknown) => {
      if (command instanceof HeadObjectCommand) {
        if (command.input.Key === 'media/audio/missing.mp3') {
          throw { $metadata: { httpStatusCode: 404 } };
        }
        if (command.input.Key === 'media/audio/empty.mp3') {
          return { ContentLength: 0, LastModified: lastModified };
        }
        return { ContentLength: 100, LastModified: lastModified };
      }
      if (command instanceof GetObjectCommand) {
        if (command.input.Range === 'bytes=10-29') {
          return {
            Body: {
              transformToWebStream: () =>
                new ReadableStream({
                  start(controller) {
                    controller.enqueue(new TextEncoder().encode('01234567890123456789'));
                    controller.close();
                  },
                }),
            },
            LastModified: lastModified,
          };
        }
        if (command.input.Range === 'bytes=90-99') {
          return {
            Body: (async function* () {
              yield new Uint8Array([65, 66, 67]);
            })(),
            LastModified: lastModified,
          };
        }
        return {
          Body: Readable.from([Buffer.from('full-body')]),
          LastModified: lastModified,
        };
      }
      throw new Error('Unexpected command');
    });

    const adapter = new S3StorageAdapter(TEST_CONFIG, {
      client: { send } as unknown as S3Client,
    });

    // headOnly omite GetObjectCommand
    const headOnlyRes = await adapter.getObjectStream('media/audio/ok.mp3', { headOnly: true });
    expect(headOnlyRes.totalBytes).toBe(100);
    expect(headOnlyRes.contentLength).toBe(100);
    expect(headOnlyRes.isPartial).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);

    // Stream completo
    const fullRes = await adapter.getObjectStream('media/audio/ok.mp3');
    expect(fullRes.isPartial).toBe(false);
    expect((await collectStream(fullRes.stream)).toString('utf8')).toBe('full-body');

    // Range start-end (WebStream)
    const rangeRes = await adapter.getObjectStream('media/audio/ok.mp3', { start: 10, end: 29 });
    expect(rangeRes.isPartial).toBe(true);
    expect(rangeRes.start).toBe(10);
    expect(rangeRes.end).toBe(29);
    expect(rangeRes.contentLength).toBe(20);
    expect((await collectStream(rangeRes.stream)).toString('utf8')).toBe('01234567890123456789');

    // Suffix -10 (AsyncIterable)
    const suffixRes = await adapter.getObjectStream('media/audio/ok.mp3', { suffixLength: 10 });
    expect(suffixRes.isPartial).toBe(true);
    expect(suffixRes.start).toBe(90);
    expect(suffixRes.end).toBe(99);
    expect(suffixRes.contentLength).toBe(10);
    expect((await collectStream(suffixRes.stream)).toString('utf8')).toBe('ABC');

    // 404
    await expect(adapter.getObjectStream('media/audio/missing.mp3')).rejects.toBeInstanceOf(
      AppError,
    );

    // 416
    await expect(
      adapter.getObjectStream('media/audio/ok.mp3', { invalidRange: true }),
    ).rejects.toBeInstanceOf(RangeNotSatisfiableError);
    await expect(
      adapter.getObjectStream('media/audio/ok.mp3', { start: 150, end: 200 }),
    ).rejects.toBeInstanceOf(RangeNotSatisfiableError);
    await expect(
      adapter.getObjectStream('media/audio/empty.mp3', { suffixLength: 5 }),
    ).rejects.toBeInstanceOf(RangeNotSatisfiableError);
  });

  it('deleteObjects divide lotes <= 1000 claves, reporta fallos parciales, claves inválidas y excepciones', async () => {
    const keys = Array.from(
      { length: S3_DELETE_BATCH_SIZE + 5 },
      (_, idx) => `media/k/${idx}.webp`,
    );
    keys.push('media/k/0.webp'); // duplicado ignorado
    keys.push('../invalid-traversal.webp'); // inválido

    let callIndex = 0;
    const send = vi.fn(async (command: unknown) => {
      expect(command).toBeInstanceOf(DeleteObjectsCommand);
      const input = (command as DeleteObjectsCommand).input;
      const batchKeys = input.Delete?.Objects?.map((o) => o.Key ?? '') ?? [];
      callIndex += 1;

      if (callIndex === 1) {
        expect(batchKeys).toHaveLength(S3_DELETE_BATCH_SIZE);
        return {
          Deleted: batchKeys.slice(1).map((Key) => ({ Key })),
          Errors: [{ Key: batchKeys[0], Code: 'AccessDenied', Message: 'Denied' }],
        };
      }

      expect(batchKeys).toHaveLength(5);
      throw new Error('R2 temporary 503');
    });

    const adapter = new S3StorageAdapter(TEST_CONFIG, {
      client: { send } as unknown as S3Client,
    });

    const result = await adapter.deleteObjects(keys);
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.deleted).toHaveLength(S3_DELETE_BATCH_SIZE - 1);
    expect(result.failed).toHaveLength(7); // 1 invalid + 1 batch1 Error + 5 batch2 exception
    expect(result.failed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ objectKey: '../invalid-traversal.webp' }),
        expect.objectContaining({ objectKey: 'media/k/0.webp', reason: 'Denied' }),
        expect.objectContaining({ objectKey: 'media/k/1000.webp', reason: 'R2 temporary 503' }),
      ]),
    );
  });

  it('getPresignedReadUrl delega en presigner con expiresIn y cabeceras de respuesta S3', async () => {
    const presigner = vi.fn().mockResolvedValue('https://signed.example.r2/object');
    const adapter = new S3StorageAdapter(TEST_CONFIG, {
      client: {} as S3Client,
      presigner,
    });

    const url = await adapter.getPresignedReadUrl('media/video/2026/12/u2/original.mp4', {
      expiresInSeconds: 60,
      responseContentType: 'video/mp4',
      responseCacheControl: 'private, no-store',
      responseContentDisposition: 'attachment; filename="video.mp4"',
    });

    expect(url).toBe('https://signed.example.r2/object');
    expect(presigner).toHaveBeenCalledTimes(1);
    const firstCall = presigner.mock.calls[0];
    expect(firstCall).toBeDefined();
    const [, command, opts] = firstCall ?? [];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect((command as GetObjectCommand).input).toEqual({
      Bucket: 'misak-staging-media',
      Key: 'media/video/2026/12/u2/original.mp4',
      ResponseContentType: 'video/mp4',
      ResponseCacheControl: 'private, no-store',
      ResponseContentDisposition: 'attachment; filename="video.mp4"',
    });
    expect(opts).toEqual({ expiresIn: 60 });
  });
});
