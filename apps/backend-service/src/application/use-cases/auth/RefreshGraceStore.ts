/**
 * Almacén en memoria para deduplicación in-flight y ventana de gracia idempotente (15 s)
 * en rotación de refresh tokens bajo redes inestables (Spec 020 R-001).
 */

import type { RefreshTokenOutput } from './RefreshTokenUseCase.js';

export interface RefreshGraceStoreOptions {
  ttlMs?: number | undefined;
  maxEntries?: number | undefined;
  now?: (() => number) | undefined;
}

interface RefreshGraceEntry {
  oldTokenHash: string;
  familyId: string;
  userId: bigint;
  result: RefreshTokenOutput;
  expiresAt: number;
}

export interface SaveGraceEntryInput {
  oldTokenHash: string;
  familyId: string;
  userId: bigint;
  result: RefreshTokenOutput;
}

const DEFAULT_GRACE_TTL_MS = 15_000;
const DEFAULT_MAX_GRACE_ENTRIES = 512;

export class RefreshGraceStore {
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly inFlight = new Map<string, Promise<RefreshTokenOutput>>();
  private readonly graceEntries = new Map<string, RefreshGraceEntry>();
  private readonly hashesByFamilyId = new Map<string, Set<string>>();
  private readonly hashesByUserId = new Map<string, Set<string>>();

  constructor(options: RefreshGraceStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_GRACE_TTL_MS;
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_GRACE_ENTRIES;
    this.now = options.now ?? (() => Date.now());
  }

  async runInFlight(
    oldTokenHash: string,
    task: () => Promise<RefreshTokenOutput>,
  ): Promise<RefreshTokenOutput> {
    const existing = this.inFlight.get(oldTokenHash);
    if (existing) {
      return existing;
    }

    const promise = (async () => task())().finally(() => {
      if (this.inFlight.get(oldTokenHash) === promise) {
        this.inFlight.delete(oldTokenHash);
      }
    });

    this.inFlight.set(oldTokenHash, promise);
    return promise;
  }

  getGraceEntry(oldTokenHash: string): RefreshTokenOutput | null {
    const entry = this.graceEntries.get(oldTokenHash);
    if (!entry) {
      return null;
    }

    if (entry.expiresAt <= this.now()) {
      this.deleteEntry(oldTokenHash);
      return null;
    }

    return entry.result;
  }

  saveGraceEntry(input: SaveGraceEntryInput): void {
    this.evictExpired();

    if (this.graceEntries.has(input.oldTokenHash)) {
      this.deleteEntry(input.oldTokenHash);
    }

    while (this.graceEntries.size >= this.maxEntries) {
      const oldestHash = this.graceEntries.keys().next().value;
      if (typeof oldestHash !== 'string') {
        break;
      }
      this.deleteEntry(oldestHash);
    }

    const expiresAt = this.now() + this.ttlMs;
    const entry: RefreshGraceEntry = {
      oldTokenHash: input.oldTokenHash,
      familyId: input.familyId,
      userId: input.userId,
      result: input.result,
      expiresAt,
    };

    this.graceEntries.set(input.oldTokenHash, entry);
    this.addIndex(this.hashesByFamilyId, input.familyId, input.oldTokenHash);
    this.addIndex(this.hashesByUserId, input.userId.toString(), input.oldTokenHash);
  }

  purgeByFamilyId(familyId: string): void {
    const hashes = this.hashesByFamilyId.get(familyId);
    if (!hashes) {
      return;
    }
    for (const tokenHash of [...hashes]) {
      this.deleteEntry(tokenHash);
    }
  }

  purgeByUserId(userId: bigint): void {
    const hashes = this.hashesByUserId.get(userId.toString());
    if (!hashes) {
      return;
    }
    for (const tokenHash of [...hashes]) {
      this.deleteEntry(tokenHash);
    }
  }

  clear(): void {
    this.inFlight.clear();
    this.graceEntries.clear();
    this.hashesByFamilyId.clear();
    this.hashesByUserId.clear();
  }

  private addIndex(index: Map<string, Set<string>>, key: string, value: string): void {
    let bucket = index.get(key);
    if (!bucket) {
      bucket = new Set<string>();
      index.set(key, bucket);
    }
    bucket.add(value);
  }

  private deleteEntry(oldTokenHash: string): void {
    const entry = this.graceEntries.get(oldTokenHash);
    if (!entry) {
      return;
    }
    this.graceEntries.delete(oldTokenHash);

    const familyHashes = this.hashesByFamilyId.get(entry.familyId);
    if (familyHashes) {
      familyHashes.delete(oldTokenHash);
      if (familyHashes.size === 0) {
        this.hashesByFamilyId.delete(entry.familyId);
      }
    }

    const userKey = entry.userId.toString();
    const userHashes = this.hashesByUserId.get(userKey);
    if (userHashes) {
      userHashes.delete(oldTokenHash);
      if (userHashes.size === 0) {
        this.hashesByUserId.delete(userKey);
      }
    }
  }

  private evictExpired(): void {
    const currentTime = this.now();
    for (const [tokenHash, entry] of this.graceEntries) {
      if (entry.expiresAt <= currentTime) {
        this.deleteEntry(tokenHash);
      }
    }
  }
}

export const defaultRefreshGraceStore = new RefreshGraceStore();
