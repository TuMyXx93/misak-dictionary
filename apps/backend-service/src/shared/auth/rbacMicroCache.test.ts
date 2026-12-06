import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearRbacCache,
  invalidateRbacCache,
  RBAC_CACHE_TTL_MS,
  RbacMicroCache,
} from './rbacMicroCache.js';

describe('RbacMicroCache', () => {
  let currentTime = 5_000;
  let cache: RbacMicroCache;

  beforeEach(() => {
    currentTime = 5_000;
    cache = new RbacMicroCache({
      ttlMs: RBAC_CACHE_TTL_MS,
      maxEntries: 2,
      now: () => currentTime,
    });
  });

  afterEach(() => {
    clearRbacCache();
  });

  it('almacena permisos y estado dentro de 15 s y expira pasado el TTL', () => {
    cache.setPermissions(1n, ['dictionary:read', 'dictionary:write']);
    cache.setAccountStatus(1n, { isActive: true, mustChangePassword: false });

    expect(cache.getPermissions(1n)).toEqual(['dictionary:read', 'dictionary:write']);
    expect(cache.getAccountStatus(1n)).toEqual({ isActive: true, mustChangePassword: false });

    currentTime += 14_999;
    expect(cache.getPermissions(1n)).toEqual(['dictionary:read', 'dictionary:write']);

    currentTime += 1;
    expect(cache.getPermissions(1n)).toBeNull();
    expect(cache.getAccountStatus(1n)).toBeNull();
  });

  it('invalida entradas por userId, respeta maxEntries y resetea el singleton', () => {
    cache.setPermissions(1n, ['a']);
    cache.setPermissions(2n, ['b']);
    cache.setPermissions(3n, ['c']);

    expect(cache.getPermissions(1n)).toBeNull();
    expect(cache.getPermissions(2n)).toEqual(['b']);

    cache.invalidate(2n);
    expect(cache.getPermissions(2n)).toBeNull();

    invalidateRbacCache(99n);
    clearRbacCache();
  });
});
