import type { MedioStreamRecord } from '../../../domain/entities/MedioCultural.js';

interface CachedMediaMetaEntry {
  record: MedioStreamRecord;
  expiresAt: number;
}

export const RATIFIED_MEDIA_META_CACHE_TTL_MS = 60_000;
export const RATIFIED_MEDIA_META_CACHE_MAX_ENTRIES = 1_000;

/**
 * Micro-caché acotada en memoria (TTL 60 s) para metadatos ligeros de stream de medios ratificados.
 * Evita consultas Prisma repetitivas (y joins innecesarios) durante cargas concurrentes de UI pública.
 * Seguridad cultural: rechaza almacenar registros en borrador o eliminados lógicamente.
 */
export class RatifiedMediaMetaCache {
  private readonly store = new Map<string, CachedMediaMetaEntry>();

  constructor(
    private readonly ttlMs: number = RATIFIED_MEDIA_META_CACHE_TTL_MS,
    private readonly maxEntries: number = RATIFIED_MEDIA_META_CACHE_MAX_ENTRIES,
  ) {}

  get(uuid: string): MedioStreamRecord | null {
    const entry = this.store.get(uuid);
    if (!entry) {
      return null;
    }
    if (
      Date.now() >= entry.expiresAt ||
      entry.record.estado !== 'ratificado' ||
      entry.record.deletedAt !== null
    ) {
      this.store.delete(uuid);
      return null;
    }
    return entry.record;
  }

  set(record: MedioStreamRecord): void {
    // Nunca cachear borradores ni registros en papelera
    if (record.estado !== 'ratificado' || record.deletedAt !== null) {
      this.store.delete(record.uuid);
      return;
    }

    if (this.store.has(record.uuid)) {
      this.store.delete(record.uuid);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(record.uuid, {
      record,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  invalidate(uuid: string): void {
    this.store.delete(uuid);
  }

  invalidateMany(uuids: Iterable<string>): void {
    for (const uuid of uuids) {
      this.store.delete(uuid);
    }
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export const ratifiedMediaMetaCache = new RatifiedMediaMetaCache();

export function invalidateRatifiedMediaMetaCache(uuid: string): void {
  ratifiedMediaMetaCache.invalidate(uuid);
}

export function clearRatifiedMediaMetaCache(): void {
  ratifiedMediaMetaCache.clear();
}
