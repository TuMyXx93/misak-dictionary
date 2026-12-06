import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MedioStreamRecord } from '../../../domain/entities/MedioCultural.js';
import {
  clearRatifiedMediaMetaCache,
  invalidateRatifiedMediaMetaCache,
  RATIFIED_MEDIA_META_CACHE_TTL_MS,
  RatifiedMediaMetaCache,
  ratifiedMediaMetaCache,
} from './RatifiedMediaMetaCache.js';

function createStreamRecord(overrides: Partial<MedioStreamRecord> = {}): MedioStreamRecord {
  return {
    id: 1n,
    uuid: '11111111-1111-4111-8111-111111111111',
    tipo: 'imagen',
    estado: 'ratificado',
    filename: 'media/imagen/2026/12/uuid/original.jpg',
    originalName: 'territorio.jpg',
    mimetype: 'image/jpeg',
    sizeBytes: 24500n,
    hashSha256: 'abcd1234abcd1234abcd1234abcd1234',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

describe('RatifiedMediaMetaCache (Spec 020 T-010 / R-006)', () => {
  afterEach(() => {
    vi.useRealTimers();
    clearRatifiedMediaMetaCache();
  });

  it('almacena únicamente registros ratificados sin borrado lógico', () => {
    const cache = new RatifiedMediaMetaCache(60_000, 100);
    const ratified = createStreamRecord();
    const draft = createStreamRecord({ uuid: 'draft-uuid', estado: 'borrador' });
    const deleted = createStreamRecord({
      uuid: 'deleted-uuid',
      deletedAt: new Date('2026-12-02T00:00:00Z'),
    });

    cache.set(ratified);
    cache.set(draft);
    cache.set(deleted);

    expect(cache.get(ratified.uuid)).toEqual(ratified);
    expect(cache.get(draft.uuid)).toBeNull();
    expect(cache.get(deleted.uuid)).toBeNull();
    expect(cache.size()).toBe(1);
  });

  it('expira entradas después del TTL de 60 s', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));

    const cache = new RatifiedMediaMetaCache(RATIFIED_MEDIA_META_CACHE_TTL_MS, 100);
    const record = createStreamRecord();
    cache.set(record);

    expect(cache.get(record.uuid)).toEqual(record);

    vi.advanceTimersByTime(RATIFIED_MEDIA_META_CACHE_TTL_MS - 1);
    expect(cache.get(record.uuid)).toEqual(record);

    vi.advanceTimersByTime(1);
    expect(cache.get(record.uuid)).toBeNull();
    expect(cache.size()).toBe(0);
  });

  it('aplica límite máximo de entradas mediante evicción FIFO e invalidación selectiva/global', () => {
    const cache = new RatifiedMediaMetaCache(60_000, 2);
    const first = createStreamRecord({ uuid: 'u1' });
    const second = createStreamRecord({ uuid: 'u2' });
    const third = createStreamRecord({ uuid: 'u3' });

    cache.set(first);
    cache.set(second);
    cache.set(third);

    expect(cache.get('u1')).toBeNull();
    expect(cache.get('u2')).toEqual(second);
    expect(cache.get('u3')).toEqual(third);

    cache.invalidateMany(['u2']);
    expect(cache.get('u2')).toBeNull();
    expect(cache.get('u3')).toEqual(third);

    cache.clear();
    expect(cache.size()).toBe(0);
  });

  it('permite invalidar y limpiar el singleton compartido mediante helpers', () => {
    const record = createStreamRecord({ uuid: 'singleton-uuid' });
    ratifiedMediaMetaCache.set(record);
    expect(ratifiedMediaMetaCache.get('singleton-uuid')).toEqual(record);

    invalidateRatifiedMediaMetaCache('singleton-uuid');
    expect(ratifiedMediaMetaCache.get('singleton-uuid')).toBeNull();

    ratifiedMediaMetaCache.set(record);
    clearRatifiedMediaMetaCache();
    expect(ratifiedMediaMetaCache.size()).toBe(0);
  });
});
