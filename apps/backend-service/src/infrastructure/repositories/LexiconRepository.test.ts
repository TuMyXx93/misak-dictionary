import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { LexiconRepository } from './LexiconRepository.js';

function crearTxMock() {
  return {
    palabraModelo1: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    palabraModelo2: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    campoSemantico: { update: vi.fn() },
    subcampoSemantico: { update: vi.fn() },
    microcampo: { update: vi.fn() },
    sentidoLexico: {
      findUnique: vi.fn().mockResolvedValue({ estado: 'borrador' }),
      update: vi.fn().mockResolvedValue({}),
      createManyAndReturn: vi.fn().mockResolvedValue([]),
    },
    formaNamtrik: {
      findMany: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({ id: 999n }),
      createMany: vi.fn(),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    medioCultural: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    sentidoUbicacion: {
      findMany: vi.fn().mockResolvedValue([{ id: 700n }]),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn(),
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
}

describe('LexiconRepository — reconciliación in-place y protección editorial (Spec 019 R-006, R-007)', () => {
  it('actualiza FormaNamtrik in-place preservando id, reasigna medios de formas excedentes a orden=1 y no pisa nombreCientifico con null', async () => {
    const tx = crearTxMock();
    tx.formaNamtrik.findMany.mockResolvedValue([
      { id: 501n, orden: 1, lema: 'Wela antigua' },
      { id: 502n, orden: 2, lema: 'Wela excedente' },
    ]);

    const dbMock = {
      $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaClient;

    const repo = new LexiconRepository(dbMock);
    const res = await repo.aplicarEnTransaccion({
      batchId: 'batch-1',
      aprobadoPor: 'Equipo',
      fuenteSha256: 'abc',
      duplicadosColapsados: 0,
      descripciones: [],
      sentidos: [
        {
          tipo: 'actualizar',
          sentidoExistenteId: 100n,
          nodoId: 3n,
          nivelNodo: 'campo',
          sentido: {
            codigo: 'C3.E001',
            nodoCodigo: 'C3',
            posicion: 1,
            tipo: 'estandar',
            formas: [
              {
                orden: 1,
                lema: 'Wela',
                categoriaGramatical: 's.',
                esNeologismo: false,
                rasgosGramaticales: [],
              },
            ],
            espanolGlosa: 'Túmulos agrícolas',
          },
        },
      ],
    });

    // Actualizó in-place forma orden=1 (id=501n) sin borrar todas las formas del sentido
    expect(tx.formaNamtrik.update).toHaveBeenCalledWith({
      where: { id: 501n },
      data: expect.objectContaining({ lema: 'Wela' }),
    });
    // Reasignó medios_culturales.forma_id de la forma excedente (502n) a la forma principal (501n) antes de borrar 502n
    expect(tx.medioCultural.updateMany).toHaveBeenCalledWith({
      where: { formaId: { in: [502n] } },
      data: { formaId: 501n },
    });
    expect(tx.formaNamtrik.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [502n] } },
    });
    // No incluyó nombreCientifico: null en el update del sentido
    const updateArg = tx.sentidoLexico.update.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect('nombreCientifico' in updateArg.data).toBe(false);
    expect(res.sentidosActualizados).toBe(1);
    expect(res.mediosFormaReasignados).toBe(1);
  });

  it('omite la escritura de un sentido ratificado en BD cuando forzarRatificados es false (defensa en profundidad)', async () => {
    const tx = crearTxMock();
    tx.sentidoLexico.findUnique.mockResolvedValue({ estado: 'ratificado' });

    const dbMock = {
      $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaClient;

    const repo = new LexiconRepository(dbMock);
    const res = await repo.aplicarEnTransaccion({
      batchId: 'batch-2',
      aprobadoPor: 'Equipo',
      fuenteSha256: 'abc',
      duplicadosColapsados: 0,
      forzarRatificados: false,
      descripciones: [],
      sentidos: [
        {
          tipo: 'actualizar',
          sentidoExistenteId: 200n,
          nodoId: 4n,
          nivelNodo: 'subcampo',
          sentido: {
            codigo: 'C4.S6.E001',
            nodoCodigo: 'C4.S6',
            posicion: 1,
            tipo: 'estandar',
            formas: [
              {
                orden: 1,
                lema: 'Lema',
                esNeologismo: false,
                rasgosGramaticales: [],
              },
            ],
            espanolGlosa: 'Glosa',
          },
        },
      ],
    });

    expect(tx.sentidoLexico.update).not.toHaveBeenCalled();
    expect(tx.formaNamtrik.update).not.toHaveBeenCalled();
    expect(res.sentidosActualizados).toBe(0);
    expect(res.sentidosRatificadosOmitidos).toBe(1);
  });
});
