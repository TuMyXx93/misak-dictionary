import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RangeNotSatisfiableError } from '../errors/AppError.js';
import { LocalStorageAdapter } from './local-storage.service.js';
import { normalizeObjectKey } from './storage.service.js';

describe('LocalStorageAdapter', () => {
  let storageAdapter: LocalStorageAdapter;
  let testBaseDir: string;

  beforeEach(async () => {
    testBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'misak-storage-test-'));
    storageAdapter = new LocalStorageAdapter(testBaseDir);
  });

  afterEach(async () => {
    await fs.rm(testBaseDir, { recursive: true, force: true });
  });

  it('normaliza objectKey POSIX y bloquea path traversal', () => {
    expect(normalizeObjectKey('/media/imagen/2026/12/uuid/original.jpg')).toBe(
      'media/imagen/2026/12/uuid/original.jpg',
    );
    expect(() => normalizeObjectKey('../secret.txt')).toThrow(/inválido/i);
    expect(() => normalizeObjectKey('media/../../etc/passwd')).toThrow(/inválido/i);
    expect(() => normalizeObjectKey('/')).toThrow(/vacío/i);
  });

  it('almacena un objeto con clave POSIX, calcula SHA-256 y no expone absolutePath', async () => {
    const buffer = Buffer.from('AUDIO_BUFFER_DATA');
    const result = await storageAdapter.putObject({
      objectKey: 'media/audio/2026/12/uuid-1/original.mp3',
      buffer,
      mimeType: 'audio/mpeg',
    });

    expect(result.objectKey).toBe('media/audio/2026/12/uuid-1/original.mp3');
    expect(result.sizeBytes).toBe(buffer.length);
    expect(result.hashSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.mimeType).toBe('audio/mpeg');
    expect('absolutePath' in result).toBe(false);

    const head = await storageAdapter.headObject('media/audio/2026/12/uuid-1/original.mp3');
    expect(head).not.toBeNull();
    expect(head?.sizeBytes).toBe(buffer.length);
    expect(head?.etag).toBeTruthy();
    expect(head?.lastModified).toBeInstanceOf(Date);
  });

  it('devuelve null en headObject cuando el archivo no existe', async () => {
    const head = await storageAdapter.headObject('media/imagen/2026/12/no-existe/thumb_320.webp');
    expect(head).toBeNull();
  });

  it('obtiene un stream completo y lastModified de un objeto existente', async () => {
    const content = Buffer.from('stream-content-hello-world');
    await storageAdapter.putObject({
      objectKey: 'media/video/2026/12/vid-1/original.mp4',
      buffer: content,
      mimeType: 'video/mp4',
    });

    const streamResult = await storageAdapter.getObjectStream(
      'media/video/2026/12/vid-1/original.mp4',
    );
    expect(streamResult.isPartial).toBe(false);
    expect(streamResult.totalBytes).toBe(content.length);
    expect(streamResult.contentLength).toBe(content.length);
    expect(streamResult.lastModified).toBeInstanceOf(Date);

    const chunks: Buffer[] = [];
    for await (const chunk of streamResult.stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString()).toBe('stream-content-hello-world');
  });

  it('obtiene stream parcial (HTTP Range 206) y rangos sufijo RFC 9110', async () => {
    const content = Buffer.from('0123456789ABCDEF');
    const key = 'media/audio/2026/12/aud-range/original.mp3';
    await storageAdapter.putObject({
      objectKey: key,
      buffer: content,
      mimeType: 'audio/mpeg',
    });

    const partial = await storageAdapter.getObjectStream(key, { start: 2, end: 5 });
    expect(partial.isPartial).toBe(true);
    expect(partial.start).toBe(2);
    expect(partial.end).toBe(5);
    expect(partial.totalBytes).toBe(16);
    expect(partial.contentLength).toBe(4);

    const pChunks: Buffer[] = [];
    for await (const chunk of partial.stream) {
      pChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    expect(Buffer.concat(pChunks).toString()).toBe('2345');

    const suffix = await storageAdapter.getObjectStream(key, { suffixLength: 4 });
    expect(suffix.isPartial).toBe(true);
    expect(suffix.start).toBe(12);
    expect(suffix.end).toBe(15);
    const sChunks: Buffer[] = [];
    for await (const chunk of suffix.stream) {
      sChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    expect(Buffer.concat(sChunks).toString()).toBe('CDEF');

    const overflowSuffix = await storageAdapter.getObjectStream(key, { suffixLength: 500 });
    expect(overflowSuffix.start).toBe(0);
    expect(overflowSuffix.end).toBe(15);
    overflowSuffix.stream.destroy();
  });

  it('lanza RangeNotSatisfiableError (416) cuando el rango excede totalBytes o es inválido', async () => {
    const key = 'media/audio/2026/12/aud-416/original.mp3';
    await storageAdapter.putObject({
      objectKey: key,
      buffer: Buffer.from('ABCDE'),
      mimeType: 'audio/mpeg',
    });

    await expect(storageAdapter.getObjectStream(key, { start: 20, end: 30 })).rejects.toMatchObject(
      {
        name: 'RangeNotSatisfiableError',
        statusCode: 416,
        totalSize: 5,
      },
    );
    await expect(
      storageAdapter.getObjectStream(key, { invalidRange: true }),
    ).rejects.toBeInstanceOf(RangeNotSatisfiableError);
  });

  it('soporta headOnly sin leer cuerpo y eliminacion batch idempotente con deleteObjects', async () => {
    const k1 = 'media/imagen/2026/12/img-1/original.jpg';
    const k2 = 'media/imagen/2026/12/img-1/thumb_320.webp';
    await storageAdapter.putObject({
      objectKey: k1,
      buffer: Buffer.from('RAW1'),
      mimeType: 'image/jpeg',
    });
    await storageAdapter.putObject({
      objectKey: k2,
      buffer: Buffer.from('WEBP1'),
      mimeType: 'image/webp',
    });

    const headStream = await storageAdapter.getObjectStream(k1, { headOnly: true });
    expect(headStream.totalBytes).toBe(4);
    const hChunks: Buffer[] = [];
    for await (const c of headStream.stream) {
      hChunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    }
    expect(hChunks).toHaveLength(0);

    const res = await storageAdapter.deleteObjects([
      k1,
      k2,
      'media/imagen/2026/12/img-1/missing.webp',
      '../bad',
    ]);
    expect(res.deleted).toEqual(
      expect.arrayContaining([k1, k2, 'media/imagen/2026/12/img-1/missing.webp']),
    );
    expect(res.failed).toHaveLength(1);
    expect(res.failed[0]?.objectKey).toBe('../bad');
    expect(await storageAdapter.headObject(k1)).toBeNull();
  });

  it('usa legacyReadDirs como fallback de solo lectura para archivos históricos sin salir del alcance permitido', async () => {
    const legacyDir = await fs.mkdtemp(path.join(os.tmpdir(), 'misak-storage-legacy-'));
    try {
      const legacyAdapter = new LocalStorageAdapter(testBaseDir, [legacyDir]);
      const legacyKey = 'audios/legacy-atuall.mp3';
      const legacyPayload = Buffer.from('LEGACY_MP3_BYTES_4AC46FF');
      await new LocalStorageAdapter(legacyDir).putObject({
        objectKey: legacyKey,
        buffer: legacyPayload,
        mimeType: 'audio/mpeg',
      });

      // headObject y getObjectStream (completo + Range 206) leen desde legacyDir
      const head = await legacyAdapter.headObject(legacyKey);
      expect(head?.sizeBytes).toBe(legacyPayload.length);

      const partial = await legacyAdapter.getObjectStream(legacyKey, { start: 0, end: 5 });
      expect(partial.isPartial).toBe(true);
      expect(partial.totalBytes).toBe(legacyPayload.length);
      const pChunks: Buffer[] = [];
      for await (const chunk of partial.stream) {
        pChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      expect(Buffer.concat(pChunks).toString()).toBe('LEGACY');

      // baseDir tiene prioridad sobre legacyDir cuando existe el mismo objectKey
      const overridePayload = Buffer.from('NEW_STORAGE_BYTES');
      await legacyAdapter.putObject({
        objectKey: legacyKey,
        buffer: overridePayload,
        mimeType: 'audio/mpeg',
      });
      const headOverride = await legacyAdapter.headObject(legacyKey);
      expect(headOverride?.sizeBytes).toBe(overridePayload.length);

      // El fallback de solo lectura nunca escapa de legacyDir
      await expect(legacyAdapter.headObject('../outside.mp3')).rejects.toThrow(/inválido/i);
    } finally {
      await fs.rm(legacyDir, { recursive: true, force: true });
    }
  });
});
