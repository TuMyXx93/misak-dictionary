import { describe, expect, it } from 'vitest';
import { LocalStorageAdapter } from './local-storage.service.js';
import { S3StorageAdapter } from './s3-storage.service.js';
import { createStorageService } from './storage.factory.js';

describe('createStorageService', () => {
  it('instancia LocalStorageAdapter cuando driver es local', () => {
    const adapter = createStorageService({
      driver: 'local',
      mediaStorageDir: '/tmp/misak-media-test',
    });
    expect(adapter).toBeInstanceOf(LocalStorageAdapter);
  });

  it('instancia S3StorageAdapter cuando driver es s3 con configuración completa', () => {
    const adapter = createStorageService({
      driver: 's3',
      s3: {
        endpoint: 'https://account-id.r2.cloudflarestorage.com',
        region: 'auto',
        bucket: 'misak-staging-media',
        accessKeyId: 'test-access-key',
        secretAccessKey: 'test-secret-key',
        forcePathStyle: true,
      },
    });
    expect(adapter).toBeInstanceOf(S3StorageAdapter);
  });

  it('lanza error explícito si se solicita driver s3 sin las variables requeridas', () => {
    expect(() =>
      createStorageService({
        driver: 's3',
        s3: {
          endpoint: '',
          bucket: '',
          accessKeyId: '',
          secretAccessKey: '',
        },
      }),
    ).toThrow(/Configuración S3\/R2 incompleta.*S3_ENDPOINT.*S3_BUCKET/i);
  });
});
