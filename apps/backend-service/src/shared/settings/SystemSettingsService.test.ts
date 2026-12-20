import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { AuditService } from '../audit/AuditService.js';
import {
  CACHE_TTL_MS,
  DEFAULT_HOME_HERO_CONFIG,
  KEY_HOME_HERO_CONFIG,
  KEY_PUBLIC_ACCESS_ENABLED,
  KEY_PUBLIC_ONLY_RATIFIED,
  SystemSettingsService,
  UpdateHomeHeroConfigSchema,
} from './SystemSettingsService.js';

describe('SystemSettingsService', () => {
  const createMockPrisma = () => {
    const prisma = {
      $transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(prisma)),
      systemSetting: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        updateMany: vi.fn(),
        create: vi.fn(),
      },
    };
    return prisma;
  };
  let mockPrisma: ReturnType<typeof createMockPrisma>;
  let mockAuditService: { recordInTx: ReturnType<typeof vi.fn> };
  let service: SystemSettingsService;

  const actor = {
    userId: 1n,
    username: 'superadmin',
  };

  beforeEach(() => {
    vi.useRealTimers();
    mockPrisma = createMockPrisma();

    mockAuditService = {
      recordInTx: vi.fn().mockResolvedValue(undefined),
    };

    service = new SystemSettingsService(
      mockPrisma as unknown as PrismaClient,
      mockAuditService as unknown as AuditService,
    );
    service.invalidateCache();
  });

  it('obtiene la bandera desde la base de datos y la almacena en caché', async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      key: KEY_PUBLIC_ONLY_RATIFIED,
      value: true,
    });

    const valor1 = await service.getPublicOnlyRatified();
    expect(valor1).toBe(true);
    expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);

    // Segunda llamada debe salir de la caché sin consultar la BD
    const valor2 = await service.getPublicOnlyRatified();
    expect(valor2).toBe(true);
    expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
  });

  it('devuelve false por defecto si el ajuste no existe en BD', async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);

    const valor = await service.getPublicOnlyRatified();
    expect(valor).toBe(false);
  });

  it('invalida la caché después de que expira el TTL', async () => {
    vi.useFakeTimers();

    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      key: KEY_PUBLIC_ONLY_RATIFIED,
      value: false,
    });

    await service.getPublicOnlyRatified();
    expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);

    // Avanzar el tiempo más allá del TTL
    vi.advanceTimersByTime(CACHE_TTL_MS + 1000);

    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      key: KEY_PUBLIC_ONLY_RATIFIED,
      value: true,
    });

    const valorActualizado = await service.getPublicOnlyRatified();
    expect(valorActualizado).toBe(true);
    expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(2);

    vi.useRealTimers();
  });

  it('actualiza el valor en BD, audita y actualiza la caché de inmediato', async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      key: KEY_PUBLIC_ONLY_RATIFIED,
      value: false,
    });
    mockPrisma.systemSetting.upsert.mockResolvedValue({});

    const nuevoValor = await service.setPublicOnlyRatified(true, actor);

    expect(nuevoValor).toBe(true);
    expect(mockPrisma.systemSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: KEY_PUBLIC_ONLY_RATIFIED },
        update: expect.objectContaining({ value: true, updatedById: 1n }),
      }),
    );

    expect(mockAuditService.recordInTx).toHaveBeenCalledWith(
      mockPrisma,
      expect.objectContaining({
        action: 'update_setting',
        entity: 'system_setting',
        entityId: KEY_PUBLIC_ONLY_RATIFIED,
        oldData: { value: false },
        newData: { value: true },
      }),
    );

    // La siguiente llamada debe retornar true desde caché sin ir a BD
    mockPrisma.systemSetting.findUnique.mockClear();
    const lectura = await service.getPublicOnlyRatified();
    expect(lectura).toBe(true);
    expect(mockPrisma.systemSetting.findUnique).not.toHaveBeenCalled();

    // Otra instancia del servicio en el mismo proceso comparte e invalida la misma caché
    const otraInstancia = new SystemSettingsService(
      mockPrisma as unknown as PrismaClient,
      mockAuditService as unknown as AuditService,
    );
    expect(await otraInstancia.getPublicOnlyRatified()).toBe(true);
    expect(mockPrisma.systemSetting.findUnique).not.toHaveBeenCalled();
  });

  it('devuelve DEFAULT_HOME_HERO_CONFIG cuando HOME_HERO_CONFIG no existe en BD y lo cachea', async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);

    const record = await service.getHomeHeroConfig();
    expect(record.config).toEqual(DEFAULT_HOME_HERO_CONFIG);
    expect(record.version).toBe(1);

    const cached = await service.getHomeHeroConfig();
    expect(cached.config).toEqual(DEFAULT_HOME_HERO_CONFIG);
    expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
  });

  it('actualiza HOME_HERO_CONFIG con OCC, registra IP/UA en auditoría e invalida caché', async () => {
    const updatedAt = new Date('2026-12-01T15:00:00.000Z');
    mockPrisma.systemSetting.findUnique
      .mockResolvedValueOnce({
        key: KEY_HOME_HERO_CONFIG,
        value: DEFAULT_HOME_HERO_CONFIG,
        version: 2,
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      })
      .mockResolvedValueOnce({
        key: KEY_HOME_HERO_CONFIG,
        value: { ...DEFAULT_HOME_HERO_CONFIG, intervalSeconds: 12 },
        version: 3,
        updatedAt,
      });
    mockPrisma.systemSetting.updateMany.mockResolvedValue({ count: 1 });

    const updated = await service.updateHomeHeroConfig(
      { intervalSeconds: 12, showCreditsChip: false },
      2,
      {
        userId: 1n,
        username: 'superadmin',
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest-Agent',
      },
    );

    expect(updated.config.intervalSeconds).toBe(12);
    expect(updated.config.showCreditsChip).toBe(false);
    expect(updated.version).toBe(3);

    expect(mockAuditService.recordInTx).toHaveBeenCalledWith(
      mockPrisma,
      expect.objectContaining({
        action: 'update_setting',
        entity: 'system_setting',
        entityId: KEY_HOME_HERO_CONFIG,
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest-Agent',
      }),
    );

    mockPrisma.systemSetting.findUnique.mockClear();
    const fromCache = await service.getHomeHeroConfig();
    expect(fromCache.version).toBe(3);
    expect(mockPrisma.systemSetting.findUnique).not.toHaveBeenCalled();
  });

  it('lanza 409 VERSION_CONFLICT al actualizar HOME_HERO_CONFIG con versión obsoleta', async () => {
    const serverDate = new Date('2026-12-01T16:00:00.000Z');
    mockPrisma.systemSetting.findUnique
      .mockResolvedValueOnce({
        key: KEY_HOME_HERO_CONFIG,
        value: DEFAULT_HOME_HERO_CONFIG,
        version: 4,
        updatedAt: serverDate,
      })
      .mockResolvedValueOnce({
        key: KEY_HOME_HERO_CONFIG,
        value: { ...DEFAULT_HOME_HERO_CONFIG, intervalSeconds: 15 },
        version: 4,
        updatedAt: serverDate,
      });
    mockPrisma.systemSetting.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.updateHomeHeroConfig({ intervalSeconds: 10 }, 2, actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
    });
  });

  it('UpdateHomeHeroConfigSchema no inyecta defaults y updateHomeHeroConfig parcial preserva ajustes previos personalizados', async () => {
    const parsed = UpdateHomeHeroConfigSchema.parse({ version: 2, intervalSeconds: 15 });
    expect(parsed).toEqual({ version: 2, intervalSeconds: 15 });
    expect(parsed).not.toHaveProperty('autoRotateEnabled');
    expect(parsed).not.toHaveProperty('showCreditsChip');
    expect(parsed).not.toHaveProperty('transitionStyle');

    const customCurrent = {
      ...DEFAULT_HOME_HERO_CONFIG,
      autoRotateEnabled: false,
      transitionStyle: 'subtle-zoom' as const,
      showCreditsChip: true,
      intervalSeconds: 10,
    };

    mockPrisma.systemSetting.findUnique
      .mockResolvedValueOnce({
        key: KEY_HOME_HERO_CONFIG,
        value: customCurrent,
        version: 2,
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      })
      .mockResolvedValueOnce({
        key: KEY_HOME_HERO_CONFIG,
        value: { ...customCurrent, intervalSeconds: 15 },
        version: 3,
        updatedAt: new Date('2026-12-01T11:00:00.000Z'),
      });
    mockPrisma.systemSetting.updateMany.mockResolvedValue({ count: 1 });

    await service.updateHomeHeroConfig(
      { intervalSeconds: 15, autoRotateEnabled: undefined },
      2,
      actor,
    );

    expect(mockPrisma.systemSetting.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          value: {
            ...customCurrent,
            intervalSeconds: 15,
          },
        }),
      }),
    );
  });

  describe('PUBLIC_ACCESS_ENABLED', () => {
    it('devuelve true por defecto cuando el ajuste no existe en BD y lo cachea', async () => {
      mockPrisma.systemSetting.findUnique.mockResolvedValue(null);

      const valor1 = await service.getPublicAccessEnabled();
      expect(valor1).toBe(true);
      expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledWith({
        where: { key: KEY_PUBLIC_ACCESS_ENABLED },
      });

      const valor2 = await service.getPublicAccessEnabled();
      expect(valor2).toBe(true);
      expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);
    });

    it('actualiza PUBLIC_ACCESS_ENABLED, registra auditoría e invalida caché compartida', async () => {
      mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
      mockPrisma.systemSetting.upsert.mockResolvedValue({});

      const updated = await service.setPublicAccessEnabled(false, {
        ...actor,
        ipAddress: '127.0.0.1',
        userAgent: 'Vitest',
      });

      expect(updated).toBe(false);
      expect(mockPrisma.systemSetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: KEY_PUBLIC_ACCESS_ENABLED },
          update: expect.objectContaining({ value: false, updatedById: 1n }),
        }),
      );
      expect(mockAuditService.recordInTx).toHaveBeenCalledWith(
        mockPrisma,
        expect.objectContaining({
          action: 'update_setting',
          entity: 'system_setting',
          entityId: KEY_PUBLIC_ACCESS_ENABLED,
          oldData: { value: true },
          newData: { value: false },
          ipAddress: '127.0.0.1',
          userAgent: 'Vitest',
        }),
      );

      mockPrisma.systemSetting.findUnique.mockClear();
      const otraInstancia = new SystemSettingsService(
        mockPrisma as unknown as PrismaClient,
        mockAuditService as unknown as AuditService,
      );
      expect(await otraInstancia.getPublicAccessEnabled()).toBe(false);
      expect(mockPrisma.systemSetting.findUnique).not.toHaveBeenCalled();
    });

    it('reconsulta la BD tras expirar el TTL de caché de PUBLIC_ACCESS_ENABLED', async () => {
      vi.useFakeTimers();

      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        key: KEY_PUBLIC_ACCESS_ENABLED,
        value: false,
      });

      expect(await service.getPublicAccessEnabled()).toBe(false);
      expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(CACHE_TTL_MS + 1000);

      mockPrisma.systemSetting.findUnique.mockResolvedValue({
        key: KEY_PUBLIC_ACCESS_ENABLED,
        value: true,
      });

      expect(await service.getPublicAccessEnabled()).toBe(true);
      expect(mockPrisma.systemSetting.findUnique).toHaveBeenCalledTimes(2);

      vi.useRealTimers();
    });
  });
});
