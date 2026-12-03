import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import type { prisma as defaultPrisma } from '../../../shared/config/prisma.js';
import { ManageHomeSlotsUseCase } from './ManageHomeSlotsUseCase.js';

describe('ManageHomeSlotsUseCase', () => {
  const actor = {
    userId: 1n,
    username: 'admin',
    ipAddress: '127.0.0.1',
    userAgent: 'Vitest',
  };

  let mockPrisma: {
    $transaction: ReturnType<typeof vi.fn>;
    homeSlot: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    campoSemantico: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
  let mockAudit: { recordInTx: ReturnType<typeof vi.fn> };
  let useCase: ManageHomeSlotsUseCase;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(mockPrisma)),
      homeSlot: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
      campoSemantico: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
    };
    mockAudit = {
      recordInTx: vi.fn().mockResolvedValue(undefined),
    };
    useCase = new ManageHomeSlotsUseCase(
      mockPrisma as unknown as typeof defaultPrisma,
      mockAudit as unknown as AuditService,
    );
  });

  it('lista los slots del Home junto con los campos semánticos disponibles', async () => {
    mockPrisma.homeSlot.findMany.mockResolvedValue([{ id: 1n, clave: 'ya', version: 1 }]);
    mockPrisma.campoSemantico.findMany.mockResolvedValue([{ id: 10n, slug: 'ya' }]);

    const res = await useCase.list();

    expect(res.slots).toHaveLength(1);
    expect(res.campos).toHaveLength(1);
  });

  it('actualiza el slot con OCC y registra auditoría', async () => {
    const existing = {
      id: 1n,
      clave: 'ya',
      etiqueta: 'Ya',
      posicion: 1,
      campoSemanticoId: 10n,
      version: 2,
      updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    };
    const updated = {
      ...existing,
      etiqueta: 'Ya (La Casa)',
      version: 3,
    };

    mockPrisma.campoSemantico.findFirst.mockResolvedValue({ id: 10n });
    mockPrisma.homeSlot.findUnique.mockResolvedValueOnce(existing).mockResolvedValueOnce(updated);
    mockPrisma.homeSlot.updateMany.mockResolvedValue({ count: 1 });

    const res = await useCase.update(
      1n,
      { etiqueta: 'Ya (La Casa)', campoSemanticoId: 10n, version: 2 },
      actor,
    );

    expect(res?.etiqueta).toBe('Ya (La Casa)');
    expect(res?.version).toBe(3);
    expect(mockAudit.recordInTx).toHaveBeenCalledWith(
      mockPrisma,
      expect.objectContaining({
        action: 'HOME_SLOT_UPDATE',
        entity: 'home_slots',
        entityId: '1',
      }),
    );
  });

  it('lanza 409 VERSION_CONFLICT si la versión del slot es obsoleta', async () => {
    const serverRow = {
      id: 1n,
      clave: 'ya',
      etiqueta: 'Ya servidor',
      posicion: 1,
      campoSemanticoId: 10n,
      version: 5,
      updatedAt: new Date('2026-12-01T12:00:00.000Z'),
    };
    mockPrisma.homeSlot.findUnique
      .mockResolvedValueOnce(serverRow)
      .mockResolvedValueOnce(serverRow);
    mockPrisma.homeSlot.updateMany.mockResolvedValue({ count: 0 });

    await expect(useCase.update(1n, { etiqueta: 'Otro', version: 2 }, actor)).rejects.toMatchObject(
      {
        statusCode: 409,
        code: 'VERSION_CONFLICT',
      },
    );
  });

  it('lanza 404 si el campoSemanticoId seleccionado no existe', async () => {
    mockPrisma.campoSemantico.findFirst.mockResolvedValue(null);

    await expect(
      useCase.update(1n, { campoSemanticoId: 999n, version: 1 }, actor),
    ).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
