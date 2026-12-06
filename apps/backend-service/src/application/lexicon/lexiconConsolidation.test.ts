import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { LexiconConsolidationUseCase } from './lexiconConsolidation.js';

describe('LexiconConsolidationUseCase (Spec 019 R-008)', () => {
  const pares = [
    {
      origenCodigo: 'C4.S6.E005',
      destinoCodigo: 'C4.S6.E012',
      motivo: 'Consolidación Tɵnkɵrɵ / Patrɵp kushi',
    },
  ];

  const origenFixture = {
    id: 10n,
    codigo: 'C4.S6.E005',
    estado: 'ratificado',
    ratificadoPorId: 4n,
    ratificadoAt: new Date('2026-11-20T00:00:00Z'),
    formas: [
      { id: 101n, orden: 1, lema: 'Tɵnkɵrɵ' },
      { id: 102n, orden: 2, lema: 'Patrɵp kushi' },
      { id: 103n, orden: 3, lema: 'Variante unica' },
    ],
    medios: [
      { id: 1001n, formaId: 102n }, // debe remapear a forma equivalente 202n ("Patrɵp kushi")
      { id: 1002n, formaId: 103n }, // sin equivalente exacto → fallback a orden=1 (201n)
      { id: 1003n, formaId: null }, // medio del sentido completo → se mantiene null
    ],
    equivalencias: [
      { id: 501n, terminoEs: 'Oruga quemadora', tipoRelacion: 'glosa_directa' }, // colisión CITEXT con destino
      { id: 502n, terminoEs: 'Muchiro', tipoRelacion: 'sinonimo_es' }, // nueva → transferir
    ],
  };

  const destinoFixture = {
    id: 20n,
    codigo: 'C4.S6.E012',
    estado: 'borrador',
    ratificadoPorId: null,
    ratificadoAt: null,
    formas: [
      { id: 201n, orden: 1, lema: 'Tɵnkɵrɵ' },
      { id: 202n, orden: 2, lema: 'Patrɵp kushi' },
    ],
    equivalencias: [{ id: 601n, terminoEs: 'oruga quemadora', tipoRelacion: 'glosa_directa' }],
  };

  it('en dry-run reporta transferencias, remapeo de formaId, deduplicación de equivalencias y ratificación sin escribir', async () => {
    const db = {
      sentidoLexico: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce(origenFixture)
          .mockResolvedValueOnce(destinoFixture),
      },
      $transaction: vi.fn(),
    } as unknown as PrismaClient;

    const useCase = new LexiconConsolidationUseCase(db);
    const informe = await useCase.ejecutar({ aplicar: false, pares });

    expect(db.$transaction).not.toHaveBeenCalled();
    expect(informe.aplicado).toBe(false);
    expect(informe.pares[0]).toMatchObject({
      estado: 'pendiente',
      mediosATransferir: 3,
      equivalenciasATransferir: 1,
      equivalenciasDuplicadasAEliminar: 1,
      ratificacionATransferir: true,
    });
    expect(informe.pares[0]?.mediosConFormaARemapear).toEqual([
      {
        medioId: 1001n,
        formaOrigenId: 102n,
        formaDestinoId: 202n,
        criterio: 'lema_equivalente',
      },
      {
        medioId: 1002n,
        formaOrigenId: 103n,
        formaDestinoId: 201n,
        criterio: 'fallback_orden_1',
      },
    ]);
  });

  it('en apply lee origen/destino dentro de $transaction y transfiere atómicamente medios, equivalencias, ratificación y audit_log', async () => {
    const tx = {
      sentidoLexico: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce(origenFixture)
          .mockResolvedValueOnce(destinoFixture),
        update: vi.fn().mockResolvedValue({}),
      },
      medioCultural: { update: vi.fn().mockResolvedValue({}) },
      equivalenciaBilingue: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };

    const db = {
      sentidoLexico: {
        findFirst: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaClient;

    const useCase = new LexiconConsolidationUseCase(db);
    const informe = await useCase.ejecutar({
      aplicar: true,
      aprobadoPor: 'Equipo Lingüístico',
      pares,
    });

    expect(db.sentidoLexico.findFirst).not.toHaveBeenCalled();
    expect(tx.sentidoLexico.findFirst).toHaveBeenCalledTimes(2);
    expect(informe.aplicado).toBe(true);
    expect(informe.pares[0]?.estado).toBe('consolidado');

    // Verificación estricta de remapeo de formaId en los 3 medios
    expect(tx.medioCultural.update).toHaveBeenNthCalledWith(1, {
      where: { id: 1001n },
      data: { sentidoId: 20n, formaId: 202n, version: { increment: 1 } },
    });
    expect(tx.medioCultural.update).toHaveBeenNthCalledWith(2, {
      where: { id: 1002n },
      data: { sentidoId: 20n, formaId: 201n, version: { increment: 1 } },
    });
    expect(tx.medioCultural.update).toHaveBeenNthCalledWith(3, {
      where: { id: 1003n },
      data: { sentidoId: 20n, formaId: null, version: { increment: 1 } },
    });

    // Deduplicación CITEXT y transferencia de equivalencias
    expect(tx.equivalenciaBilingue.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [501n] } },
    });
    expect(tx.equivalenciaBilingue.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [502n] } },
      data: { sentidoId: 20n },
    });

    // Promoción de ratificación en destino + soft-delete en origen
    expect(tx.sentidoLexico.update).toHaveBeenNthCalledWith(1, {
      where: { id: 20n },
      data: expect.objectContaining({
        estado: 'ratificado',
        ratificadoPorId: 4n,
      }),
    });
    expect(tx.sentidoLexico.update).toHaveBeenNthCalledWith(2, {
      where: { id: 10n },
      data: expect.objectContaining({
        deletedAt: expect.any(Date),
      }),
    });

    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'LEXICON_DEDUPLICATE',
        entityId: 'C4.S6.E005->C4.S6.E012',
        actorUsername: 'Equipo Lingüístico',
      }),
    });
  });

  it('es idempotente (ya_consolidado / no-op) cuando el sentido origen ya está ausente o borrado dentro de $transaction', async () => {
    const tx = {
      sentidoLexico: {
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
      medioCultural: { update: vi.fn() },
      equivalenciaBilingue: { deleteMany: vi.fn(), updateMany: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const db = {
      sentidoLexico: { findFirst: vi.fn() },
      $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaClient;

    const useCase = new LexiconConsolidationUseCase(db);
    const informe = await useCase.ejecutar({
      aplicar: true,
      aprobadoPor: 'Equipo',
      pares,
    });

    expect(db.sentidoLexico.findFirst).not.toHaveBeenCalled();
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.medioCultural.update).not.toHaveBeenCalled();
    expect(tx.equivalenciaBilingue.deleteMany).not.toHaveBeenCalled();
    expect(tx.equivalenciaBilingue.updateMany).not.toHaveBeenCalled();
    expect(tx.sentidoLexico.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(informe.pares[0]?.estado).toBe('ya_consolidado');
    expect(informe.resumen.yaConsolidados).toBe(1);
  });

  it('rechaza dentro de $transaction sin escrituras si el sentido destino no existe activo', async () => {
    const tx = {
      sentidoLexico: {
        findFirst: vi.fn().mockResolvedValueOnce(origenFixture).mockResolvedValueOnce(null),
        update: vi.fn(),
      },
      medioCultural: { update: vi.fn() },
      equivalenciaBilingue: { deleteMany: vi.fn(), updateMany: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    const db = {
      sentidoLexico: { findFirst: vi.fn() },
      $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaClient;

    const useCase = new LexiconConsolidationUseCase(db);
    await expect(useCase.ejecutar({ aplicar: true, aprobadoPor: 'Equipo', pares })).rejects.toThrow(
      'el sentido destino C4.S6.E012 no existe activo',
    );

    expect(db.sentidoLexico.findFirst).not.toHaveBeenCalled();
    expect(tx.medioCultural.update).not.toHaveBeenCalled();
    expect(tx.sentidoLexico.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('exige --approved-by al ejecutar con aplicar: true', async () => {
    const db = {} as unknown as PrismaClient;
    const useCase = new LexiconConsolidationUseCase(db);
    await expect(useCase.ejecutar({ aplicar: true, pares })).rejects.toThrow('--approved-by');
  });
});
