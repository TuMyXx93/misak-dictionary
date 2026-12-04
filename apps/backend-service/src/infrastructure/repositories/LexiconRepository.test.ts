import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  DEFAULT_LEXICON_IMPORT_TX_MAX_WAIT_MS,
  DEFAULT_LEXICON_IMPORT_TX_TIMEOUT_MS,
  LexiconRepository,
} from './LexiconRepository.js';

function crearTxMock() {
  return {
    palabraModelo1: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    palabraModelo2: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    campoSemantico: { update: vi.fn() },
    subcampoSemantico: { update: vi.fn() },
    microcampo: { update: vi.fn() },
    sentidoLexico: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
      createManyAndReturn: vi.fn().mockResolvedValue([]),
    },
    formaNamtrik: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({ id: 999n }),
      createMany: vi.fn(),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    medioCultural: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    sentidoUbicacion: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 700n,
          sentidoId: 100n,
          posicion: 99,
          campoSemanticoId: 3n,
          subcampoSemanticoId: null,
          microcampoId: null,
        },
      ]),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn(),
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
}

describe('LexiconRepository — reconciliación bulk in-place y protección editorial (Spec 019 R-006, R-007)', () => {
  it('actualiza FormaNamtrik in-place preservando id, reasigna medios de formas excedentes a orden=1 y no pisa nombreCientifico con null', async () => {
    const tx = crearTxMock();
    tx.sentidoLexico.findMany.mockResolvedValue([{ id: 100n, estado: 'borrador' }]);
    tx.formaNamtrik.findMany.mockResolvedValue([
      {
        id: 501n,
        sentidoId: 100n,
        orden: 1,
        lema: 'Wela antigua',
        acepcionHomonima: null,
        categoriaGramatical: 's.',
        variante: null,
        esNeologismo: false,
        rasgosGramaticales: [],
        etiquetaOriginal: null,
      },
      {
        id: 502n,
        sentidoId: 100n,
        orden: 2,
        lema: 'Wela excedente',
        acepcionHomonima: null,
        categoriaGramatical: 's.',
        variante: null,
        esNeologismo: false,
        rasgosGramaticales: [],
        etiquetaOriginal: null,
      },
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

    // Usa opciones WAN holgadas por defecto (600s timeout, 20s maxWait)
    expect(dbMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: DEFAULT_LEXICON_IMPORT_TX_TIMEOUT_MS,
      maxWait: DEFAULT_LEXICON_IMPORT_TX_MAX_WAIT_MS,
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
    tx.sentidoLexico.findMany.mockResolvedValue([{ id: 200n, estado: 'ratificado' }]);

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

  it('precarga en 3 consultas bulk para múltiples sentidos, omite UPDATEs no-op en forma/ubicación y respeta LEXICON_IMPORT_TX_TIMEOUT_MS', async () => {
    const prevTimeout = process.env['LEXICON_IMPORT_TX_TIMEOUT_MS'];
    process.env['LEXICON_IMPORT_TX_TIMEOUT_MS'] = '900000';

    try {
      const tx = crearTxMock();
      tx.sentidoLexico.findMany.mockResolvedValue([
        { id: 101n, estado: 'borrador' },
        { id: 102n, estado: 'borrador' },
      ]);
      tx.formaNamtrik.findMany.mockResolvedValue([
        {
          id: 601n,
          sentidoId: 101n,
          orden: 1,
          lema: 'Sin cambios',
          acepcionHomonima: null,
          categoriaGramatical: 's.',
          variante: null,
          esNeologismo: false,
          rasgosGramaticales: ['tr.'],
          etiquetaOriginal: null,
        },
        {
          id: 602n,
          sentidoId: 102n,
          orden: 1,
          lema: 'Antes',
          acepcionHomonima: null,
          categoriaGramatical: 's.',
          variante: null,
          esNeologismo: false,
          rasgosGramaticales: [],
          etiquetaOriginal: null,
        },
      ]);
      tx.sentidoUbicacion.findMany.mockResolvedValue([
        {
          id: 801n,
          sentidoId: 101n,
          posicion: 1,
          campoSemanticoId: 3n,
          subcampoSemanticoId: null,
          microcampoId: null,
        },
        {
          id: 802n,
          sentidoId: 102n,
          posicion: 2,
          campoSemanticoId: 3n,
          subcampoSemanticoId: null,
          microcampoId: null,
        },
      ]);

      const dbMock = {
        $transaction: vi.fn(async (cb: (client: unknown) => Promise<unknown>) => cb(tx)),
      } as unknown as PrismaClient;

      const repo = new LexiconRepository(dbMock);
      const res = await repo.aplicarEnTransaccion({
        batchId: 'batch-3',
        aprobadoPor: 'Equipo',
        fuenteSha256: 'abc',
        duplicadosColapsados: 0,
        descripciones: [],
        sentidos: [
          {
            tipo: 'actualizar',
            sentidoExistenteId: 101n,
            nodoId: 3n,
            nivelNodo: 'campo',
            sentido: {
              codigo: 'C3.E002',
              nodoCodigo: 'C3',
              posicion: 1,
              tipo: 'estandar',
              formas: [
                {
                  orden: 1,
                  lema: 'Sin cambios',
                  categoriaGramatical: 's.',
                  esNeologismo: false,
                  rasgosGramaticales: ['tr.'],
                },
              ],
              espanolGlosa: 'Glosa actualizada',
            },
          },
          {
            tipo: 'actualizar',
            sentidoExistenteId: 102n,
            nodoId: 3n,
            nivelNodo: 'campo',
            sentido: {
              codigo: 'C3.E003',
              nodoCodigo: 'C3',
              posicion: 2,
              tipo: 'estandar',
              formas: [
                {
                  orden: 1,
                  lema: 'Después',
                  categoriaGramatical: 's.',
                  esNeologismo: false,
                  rasgosGramaticales: [],
                },
              ],
              espanolGlosa: 'Otra glosa',
            },
          },
        ],
      });

      expect(dbMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        timeout: 900_000,
        maxWait: DEFAULT_LEXICON_IMPORT_TX_MAX_WAIT_MS,
      });
      // Exactamente 1 SELECT bulk por tabla para los 2 sentidos (0 N+1)
      expect(tx.sentidoLexico.findMany).toHaveBeenCalledTimes(1);
      expect(tx.formaNamtrik.findMany).toHaveBeenCalledTimes(1);
      expect(tx.sentidoUbicacion.findMany).toHaveBeenCalledTimes(1);

      // Forma sin cambios (601n) NO se actualiza; forma modificada (602n) SÍ se actualiza
      expect(tx.formaNamtrik.update).toHaveBeenCalledTimes(1);
      expect(tx.formaNamtrik.update).toHaveBeenCalledWith({
        where: { id: 602n },
        data: expect.objectContaining({ lema: 'Después' }),
      });
      // Ninguna ubicación cambió
      expect(tx.sentidoUbicacion.update).not.toHaveBeenCalled();
      expect(tx.sentidoLexico.update).toHaveBeenCalledTimes(2);
      expect(res.sentidosActualizados).toBe(2);
    } finally {
      if (prevTimeout === undefined) {
        delete process.env['LEXICON_IMPORT_TX_TIMEOUT_MS'];
      } else {
        process.env['LEXICON_IMPORT_TX_TIMEOUT_MS'] = prevTimeout;
      }
    }
  });
});
