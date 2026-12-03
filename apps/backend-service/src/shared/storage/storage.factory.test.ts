import { describe, expect, it } from 'vitest';
import { LocalStorageAdapter } from './local-storage.service.js';
import { createStorageService } from './storage.factory.js';

describe('createStorageService', () => {
  it('instancia LocalStorageAdapter cuando driver es local', () => {
    const adapter = createStorageService({
      driver: 'local',
      mediaStorageDir: '/tmp/misak-media-test',
    });
    expect(adapter).toBeInstanceOf(LocalStorageAdapter);
  });

  it('lanza error explícito si se solicita driver s3 aún no habilitado', () => {
    expect(() => createStorageService({ driver: 's3' })).toThrow(
      /Driver de almacenamiento "s3" no habilitado/i,
    );
  });
});
