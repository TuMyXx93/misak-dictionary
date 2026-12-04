import { env } from '../config/env.js';
import { LocalStorageAdapter } from './local-storage.service.js';
import { S3StorageAdapter, type S3StorageConfig } from './s3-storage.service.js';
import type { IStorageService } from './storage.service.js';

export interface StorageFactoryOptions {
  driver?: 'local' | 's3' | undefined;
  mediaStorageDir?: string | undefined;
  s3?: Partial<S3StorageConfig> | undefined;
}

/**
 * Crea el adaptador de almacenamiento según configuración del entorno (`STORAGE_DRIVER`).
 */
export function createStorageService(options: StorageFactoryOptions = {}): IStorageService {
  const driver = options.driver ?? env.STORAGE_DRIVER;
  const mediaStorageDir = options.mediaStorageDir ?? env.MEDIA_STORAGE_DIR;

  if (driver === 'local') {
    return new LocalStorageAdapter(mediaStorageDir);
  }

  if (driver === 's3') {
    const endpoint = options.s3?.endpoint ?? env.S3_ENDPOINT;
    const region = options.s3?.region ?? env.S3_REGION;
    const bucket = options.s3?.bucket ?? env.S3_BUCKET;
    const accessKeyId = options.s3?.accessKeyId ?? env.S3_ACCESS_KEY_ID;
    const secretAccessKey = options.s3?.secretAccessKey ?? env.S3_SECRET_ACCESS_KEY;
    const forcePathStyle = options.s3?.forcePathStyle ?? env.S3_FORCE_PATH_STYLE;

    const missing: string[] = [];
    if (!endpoint) missing.push('S3_ENDPOINT');
    if (!bucket) missing.push('S3_BUCKET');
    if (!accessKeyId) missing.push('S3_ACCESS_KEY_ID');
    if (!secretAccessKey) missing.push('S3_SECRET_ACCESS_KEY');

    if (missing.length > 0) {
      throw new Error(
        `Configuración S3/R2 incompleta para STORAGE_DRIVER=s3. Faltan variables: ${missing.join(', ')}.`,
      );
    }

    return new S3StorageAdapter({
      endpoint: endpoint as string,
      region,
      bucket: bucket as string,
      accessKeyId: accessKeyId as string,
      secretAccessKey: secretAccessKey as string,
      forcePathStyle,
    });
  }

  throw new Error(`Driver de almacenamiento "${String(driver)}" no soportado.`);
}
