import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { AppError, RangeNotSatisfiableError } from '../errors/AppError.js';
import {
  type DeleteObjectsResult,
  type HeadObjectResult,
  type IStorageService,
  normalizeObjectKey,
  type PutObjectInput,
  type PutObjectResult,
  type StreamFileOptions,
  type StreamFileResult,
} from './storage.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Adaptador de almacenamiento local en disco usando claves POSIX (`objectKey`).
 * Nunca expone rutas absolutas del sistema de archivos en respuestas públicas.
 */
export class LocalStorageAdapter implements IStorageService {
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(baseDir ?? path.resolve(__dirname, '../../../storage/media'));
  }

  private resolveSafePath(rawKey: string): { objectKey: string; fullPath: string } {
    const objectKey = normalizeObjectKey(rawKey);
    const fullPath = path.resolve(this.baseDir, ...objectKey.split('/'));
    const expectedPrefix = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;
    if (!fullPath.startsWith(expectedPrefix)) {
      throw new Error(`Acceso fuera del directorio raíz de almacenamiento: ${objectKey}`);
    }
    return { objectKey, fullPath };
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const { objectKey, fullPath } = this.resolveSafePath(input.objectKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.buffer);

    const hashSha256 = createHash('sha256').update(input.buffer).digest('hex');

    return {
      objectKey,
      sizeBytes: input.buffer.byteLength,
      hashSha256,
      mimeType: input.mimeType,
    };
  }

  async headObject(rawKey: string): Promise<HeadObjectResult | null> {
    const { objectKey, fullPath } = this.resolveSafePath(rawKey);
    try {
      const stats = await fs.stat(fullPath);
      if (!stats.isFile()) {
        return null;
      }
      return {
        objectKey,
        sizeBytes: stats.size,
        etag: `"${stats.size.toString(16)}-${Math.trunc(stats.mtimeMs).toString(16)}"`,
        lastModified: stats.mtime,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async getObjectStream(rawKey: string, options?: StreamFileOptions): Promise<StreamFileResult> {
    const { fullPath } = this.resolveSafePath(rawKey);
    let stats: Awaited<ReturnType<typeof fs.stat>>;
    try {
      stats = await fs.stat(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new AppError('Archivo físico no encontrado en el almacenamiento', 404);
      }
      throw error;
    }

    if (!stats.isFile()) {
      throw new AppError('Archivo físico no encontrado en el almacenamiento', 404);
    }

    const totalBytes = stats.size;
    if (options?.invalidRange) {
      throw new RangeNotSatisfiableError(totalBytes);
    }

    if (options?.suffixLength !== undefined) {
      if (totalBytes === 0) {
        throw new RangeNotSatisfiableError(0, 'Rango solicitado inválido para archivo vacío.');
      }
      const start = Math.max(0, totalBytes - options.suffixLength);
      const end = totalBytes - 1;
      const contentLength = end - start + 1;
      return {
        stream: options.headOnly ? Readable.from([]) : createReadStream(fullPath, { start, end }),
        totalBytes,
        start,
        end,
        contentLength,
        isPartial: true,
        lastModified: stats.mtime,
      };
    }

    const hasRange = options?.start !== undefined || options?.end !== undefined;
    if (!hasRange) {
      return {
        stream: options?.headOnly ? Readable.from([]) : createReadStream(fullPath),
        totalBytes,
        start: 0,
        end: totalBytes > 0 ? totalBytes - 1 : 0,
        contentLength: totalBytes,
        isPartial: false,
        lastModified: stats.mtime,
      };
    }

    if (totalBytes === 0) {
      throw new RangeNotSatisfiableError(0, 'Rango solicitado inválido para archivo vacío.');
    }

    const start = options?.start ?? 0;
    const end = Math.min(options?.end ?? totalBytes - 1, totalBytes - 1);
    if (start < 0 || start >= totalBytes || end < start) {
      throw new RangeNotSatisfiableError(
        totalBytes,
        `Rango fuera de límites: bytes ${start}-${end} de ${totalBytes}.`,
      );
    }

    const stream = options?.headOnly
      ? Readable.from([])
      : createReadStream(fullPath, { start, end });
    return {
      stream,
      totalBytes,
      start,
      end,
      contentLength: end - start + 1,
      isPartial: true,
      lastModified: stats.mtime,
    };
  }

  async deleteObjects(objectKeys: string[]): Promise<DeleteObjectsResult> {
    const uniqueKeys = Array.from(new Set(objectKeys.filter((k) => k.trim().length > 0)));
    const deleted: string[] = [];
    const failed: Array<{ objectKey: string; reason: string }> = [];

    for (const rawKey of uniqueKeys) {
      try {
        const { objectKey, fullPath } = this.resolveSafePath(rawKey);
        try {
          await fs.unlink(fullPath);
          deleted.push(objectKey);
        } catch (unlinkErr) {
          if ((unlinkErr as NodeJS.ErrnoException).code === 'ENOENT') {
            deleted.push(objectKey);
          } else {
            failed.push({
              objectKey,
              reason: unlinkErr instanceof Error ? unlinkErr.message : String(unlinkErr),
            });
          }
        }
      } catch (err) {
        failed.push({
          objectKey: rawKey,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { deleted, failed };
  }
}
