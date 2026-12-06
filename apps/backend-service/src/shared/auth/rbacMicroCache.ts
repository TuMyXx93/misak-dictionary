/**
 * Micro-caché RBAC + estado de cuenta (TTL 15 s, cota 500 usuarios).
 * Reduce la presión de consultas SQL repetidas sobre Neon por cada petición /api/admin/*
 * y miniatura administrativa, con invalidación explícita al mutar roles o estado (Spec 020 R-004).
 */

export interface CachedAccountStatus {
  isActive: boolean;
  mustChangePassword: boolean;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export const RBAC_CACHE_TTL_MS = 15_000;
const RBAC_CACHE_MAX_ENTRIES = 500;

export class RbacMicroCache {
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly permissionsCache = new Map<string, CacheEntry<string[]>>();
  private readonly accountStatusCache = new Map<string, CacheEntry<CachedAccountStatus>>();

  constructor(options?: {
    ttlMs?: number | undefined;
    maxEntries?: number | undefined;
    now?: (() => number) | undefined;
  }) {
    this.ttlMs = options?.ttlMs ?? RBAC_CACHE_TTL_MS;
    this.maxEntries = options?.maxEntries ?? RBAC_CACHE_MAX_ENTRIES;
    this.now = options?.now ?? (() => Date.now());
  }

  getPermissions(userId: bigint): string[] | null {
    return this.getEntry(this.permissionsCache, userId.toString());
  }

  setPermissions(userId: bigint, permissions: readonly string[]): void {
    this.setEntry(this.permissionsCache, userId.toString(), [...permissions]);
  }

  getAccountStatus(userId: bigint): CachedAccountStatus | null {
    return this.getEntry(this.accountStatusCache, userId.toString());
  }

  setAccountStatus(userId: bigint, status: CachedAccountStatus): void {
    this.setEntry(this.accountStatusCache, userId.toString(), { ...status });
  }

  invalidate(userId: bigint): void {
    const key = userId.toString();
    this.permissionsCache.delete(key);
    this.accountStatusCache.delete(key);
  }

  clear(): void {
    this.permissionsCache.clear();
    this.accountStatusCache.clear();
  }

  private getEntry<T>(store: Map<string, CacheEntry<T>>, key: string): T | null {
    const entry = store.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= this.now()) {
      store.delete(key);
      return null;
    }
    return entry.value;
  }

  private setEntry<T>(store: Map<string, CacheEntry<T>>, key: string, value: T): void {
    if (store.has(key)) {
      store.delete(key);
    }
    while (store.size >= this.maxEntries) {
      const oldestKey = store.keys().next().value;
      if (typeof oldestKey !== 'string') {
        break;
      }
      store.delete(oldestKey);
    }
    store.set(key, {
      value,
      expiresAt: this.now() + this.ttlMs,
    });
  }
}

export const defaultRbacMicroCache = new RbacMicroCache();

export function invalidateRbacCache(userId: bigint): void {
  defaultRbacMicroCache.invalidate(userId);
}

export function clearRbacCache(): void {
  defaultRbacMicroCache.clear();
}
