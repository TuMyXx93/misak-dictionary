/**
 * SystemSettingsService
 * Spec 006 (R-026, RK-7) + Spec 017 (R-008, R-009, R-016) -
 * Servicio de banderas y ajustes globales del sistema con almacenamiento en BD
 * (tabla system_settings), caché en memoria TTL 30 s, concurrencia optimista (version),
 * invalidación al escribir y auditoría transaccional.
 */

import { z } from 'zod';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/AuditService.js';
import { prisma as defaultPrisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';

export const KEY_PUBLIC_ONLY_RATIFIED = 'PUBLIC_ONLY_RATIFIED';
export const KEY_PUBLIC_ACCESS_ENABLED = 'PUBLIC_ACCESS_ENABLED';
export const KEY_HOME_HERO_CONFIG = 'HOME_HERO_CONFIG';
export const CACHE_TTL_MS = 30_000; // 30 segundos

const HomeHeroConfigBaseSchema = z.object({
  autoRotateEnabled: z.boolean(),
  intervalSeconds: z.number().int().min(5).max(30),
  transitionDurationMs: z.number().int().min(250).max(1200),
  transitionStyle: z.enum(['crossfade', 'subtle-zoom', 'none']),
  pauseOnHoverOrFocus: z.boolean(),
  showIndicators: z.boolean(),
  showCreditsChip: z.boolean(),
});

export const HomeHeroConfigSchema = z.object({
  autoRotateEnabled: HomeHeroConfigBaseSchema.shape.autoRotateEnabled.default(true),
  intervalSeconds: HomeHeroConfigBaseSchema.shape.intervalSeconds.default(8),
  transitionDurationMs: HomeHeroConfigBaseSchema.shape.transitionDurationMs.default(700),
  transitionStyle: HomeHeroConfigBaseSchema.shape.transitionStyle.default('crossfade'),
  pauseOnHoverOrFocus: HomeHeroConfigBaseSchema.shape.pauseOnHoverOrFocus.default(true),
  showIndicators: HomeHeroConfigBaseSchema.shape.showIndicators.default(true),
  showCreditsChip: HomeHeroConfigBaseSchema.shape.showCreditsChip.default(false),
});

export type HomeHeroConfig = z.infer<typeof HomeHeroConfigSchema>;

export const DEFAULT_HOME_HERO_CONFIG: HomeHeroConfig = HomeHeroConfigSchema.parse({});

export const UpdateHomeHeroConfigSchema = HomeHeroConfigBaseSchema.partial().extend({
  version: z.number().int().min(1),
});

export interface HomeHeroConfigRecord {
  config: HomeHeroConfig;
  version: number;
  updatedAt: Date;
}

export interface ActorSetting {
  userId: bigint;
  username: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function parseStoredHomeHeroConfig(rawValue: unknown): HomeHeroConfig {
  const obj = rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue) ? rawValue : {};
  const parsed = HomeHeroConfigSchema.safeParse(obj);
  return parsed.success ? parsed.data : { ...DEFAULT_HOME_HERO_CONFIG };
}

export class SystemSettingsService {
  // Caché compartida en proceso para evitar split-brain entre instancias de repositorios y rutas
  private static readonly sharedCache = new Map<string, CacheEntry<unknown>>();

  private get cache(): Map<string, CacheEntry<unknown>> {
    return SystemSettingsService.sharedCache;
  }

  constructor(
    private readonly prisma: PrismaClient = defaultPrisma,
    private readonly auditService: AuditService = new AuditService(),
  ) {}

  async getPublicOnlyRatified(): Promise<boolean> {
    const cached = this.getFromCache<boolean>(KEY_PUBLIC_ONLY_RATIFIED);
    if (cached !== null) {
      return cached;
    }

    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: KEY_PUBLIC_ONLY_RATIFIED },
    });

    const valor = setting ? Boolean(setting.value) : false;
    this.setInCache(KEY_PUBLIC_ONLY_RATIFIED, valor);
    return valor;
  }

  async setPublicOnlyRatified(value: boolean, actor: ActorSetting): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const previo = await tx.systemSetting.findUnique({
        where: { key: KEY_PUBLIC_ONLY_RATIFIED },
      });

      const valorAnterior = previo ? Boolean(previo.value) : false;
      const ahora = new Date();

      await tx.systemSetting.upsert({
        where: { key: KEY_PUBLIC_ONLY_RATIFIED },
        create: {
          key: KEY_PUBLIC_ONLY_RATIFIED,
          value,
          updatedById: actor.userId,
          updatedAt: ahora,
        },
        update: {
          value,
          updatedById: actor.userId,
          updatedAt: ahora,
        },
      });

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'update_setting',
        entity: 'system_setting',
        entityId: KEY_PUBLIC_ONLY_RATIFIED,
        oldData: { value: valorAnterior },
        newData: { value },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      // Actualizar caché de inmediato
      this.setInCache(KEY_PUBLIC_ONLY_RATIFIED, value);

      return value;
    });
  }

  async getPublicAccessEnabled(): Promise<boolean> {
    const cached = this.getFromCache<boolean>(KEY_PUBLIC_ACCESS_ENABLED);
    if (cached !== null) {
      return cached;
    }

    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: KEY_PUBLIC_ACCESS_ENABLED },
    });

    // Por defecto `true` para mantener compatibilidad en despliegues y tests sin registro creado aún
    const valor = setting ? Boolean(setting.value) : true;
    this.setInCache(KEY_PUBLIC_ACCESS_ENABLED, valor);
    return valor;
  }

  async setPublicAccessEnabled(value: boolean, actor: ActorSetting): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const previo = await tx.systemSetting.findUnique({
        where: { key: KEY_PUBLIC_ACCESS_ENABLED },
      });

      const valorAnterior = previo ? Boolean(previo.value) : true;
      const ahora = new Date();

      await tx.systemSetting.upsert({
        where: { key: KEY_PUBLIC_ACCESS_ENABLED },
        create: {
          key: KEY_PUBLIC_ACCESS_ENABLED,
          value,
          updatedById: actor.userId,
          updatedAt: ahora,
        },
        update: {
          value,
          updatedById: actor.userId,
          updatedAt: ahora,
        },
      });

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'update_setting',
        entity: 'system_setting',
        entityId: KEY_PUBLIC_ACCESS_ENABLED,
        oldData: { value: valorAnterior },
        newData: { value },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      this.setInCache(KEY_PUBLIC_ACCESS_ENABLED, value);

      return value;
    });
  }

  async getHomeHeroConfig(): Promise<HomeHeroConfigRecord> {
    const cached = this.getFromCache<HomeHeroConfigRecord>(KEY_HOME_HERO_CONFIG);
    if (cached !== null) {
      return cached;
    }

    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: KEY_HOME_HERO_CONFIG },
    });

    const record: HomeHeroConfigRecord = setting
      ? {
          config: parseStoredHomeHeroConfig(setting.value),
          version: setting.version ?? 1,
          updatedAt: setting.updatedAt,
        }
      : {
          config: { ...DEFAULT_HOME_HERO_CONFIG },
          version: 1,
          updatedAt: new Date(0),
        };

    this.setInCache(KEY_HOME_HERO_CONFIG, record);
    return record;
  }

  async updateHomeHeroConfig(
    patch: { [K in keyof HomeHeroConfig]?: HomeHeroConfig[K] | undefined },
    expectedVersion: number,
    actor: ActorSetting,
  ): Promise<HomeHeroConfigRecord> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.systemSetting.findUnique({
        where: { key: KEY_HOME_HERO_CONFIG },
      });

      const currentConfig = existing
        ? parseStoredHomeHeroConfig(existing.value)
        : { ...DEFAULT_HOME_HERO_CONFIG };
      const definedPatch = Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined),
      );
      const nextConfig = HomeHeroConfigSchema.parse({
        ...currentConfig,
        ...definedPatch,
      });
      const ahora = new Date();

      let updatedVersion = 1;
      let updatedAt = ahora;

      if (existing) {
        const res = await tx.systemSetting.updateMany({
          where: {
            key: KEY_HOME_HERO_CONFIG,
            version: expectedVersion,
          },
          data: {
            value: nextConfig as unknown as Prisma.InputJsonValue,
            version: { increment: 1 },
            updatedById: actor.userId,
            updatedAt: ahora,
          },
        });

        if (res.count === 0) {
          const fresh = await tx.systemSetting.findUnique({
            where: { key: KEY_HOME_HERO_CONFIG },
          });
          const serverVersion = fresh?.version ?? existing.version ?? 1;
          const serverConfig = parseStoredHomeHeroConfig(fresh?.value ?? existing.value);
          throw new AppError(
            'La configuración del Hero fue modificada por otro administrador. Recarga antes de guardar.',
            409,
            true,
            'VERSION_CONFLICT',
            {
              serverVersion,
              serverData: {
                key: KEY_HOME_HERO_CONFIG,
                version: serverVersion,
                updatedAt: (fresh?.updatedAt ?? existing.updatedAt).toISOString(),
                ...serverConfig,
              },
            },
          );
        }

        const fresh = await tx.systemSetting.findUnique({
          where: { key: KEY_HOME_HERO_CONFIG },
        });
        updatedVersion = fresh?.version ?? expectedVersion + 1;
        updatedAt = fresh?.updatedAt ?? ahora;
      } else {
        if (expectedVersion !== 1) {
          throw new AppError(
            'La versión inicial de configuración del Hero es 1.',
            409,
            true,
            'VERSION_CONFLICT',
            {
              serverVersion: 1,
              serverData: {
                key: KEY_HOME_HERO_CONFIG,
                version: 1,
                ...DEFAULT_HOME_HERO_CONFIG,
              },
            },
          );
        }

        const created = await tx.systemSetting.create({
          data: {
            key: KEY_HOME_HERO_CONFIG,
            value: nextConfig as unknown as Prisma.InputJsonValue,
            version: 1,
            updatedById: actor.userId,
            updatedAt: ahora,
          },
        });
        updatedVersion = created.version ?? 1;
        updatedAt = created.updatedAt;
      }

      await this.auditService.recordInTx(tx, {
        actorUserId: actor.userId,
        actorUsername: actor.username,
        action: 'update_setting',
        entity: 'system_setting',
        entityId: KEY_HOME_HERO_CONFIG,
        oldData: {
          version: existing?.version ?? 1,
          ...currentConfig,
        },
        newData: {
          version: updatedVersion,
          ...nextConfig,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      const nextRecord: HomeHeroConfigRecord = {
        config: nextConfig,
        version: updatedVersion,
        updatedAt,
      };
      this.setInCache(KEY_HOME_HERO_CONFIG, nextRecord);
      return nextRecord;
    });
  }

  invalidateCache(key?: string): void {
    if (key) {
      this.cache.delete(key);
    } else {
      this.cache.clear();
    }
  }

  private getFromCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    return entry.value as T;
  }

  private setInCache<T>(key: string, value: T): void {
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }
}
