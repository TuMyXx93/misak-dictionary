import { env } from '../config/env.js';
import { LocalStorageAdapter } from './local-storage.service.js';
import type { IStorageService } from './storage.service.js';

export interface StorageFactoryOptions {
  driver?: 'local' | 's3' | undefined;
  mediaStorageDir?: string | undefined;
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

  throw new Error(
    `Driver de almacenamiento "${driver}" no habilitado en esta fase. Configura STORAGE_DRIVER=local.`,
  );
}
