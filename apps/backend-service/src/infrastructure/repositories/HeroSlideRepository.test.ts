import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../shared/errors/AppError.js';
import { HeroSlideRepository, type PrismaClientOrTx } from './HeroSlideRepository.js';

function makeRawSlide(overrides: Partial<Record<string, unknown>> = {}) {
  const now = new Date('2026-12-01T12:00:00.000Z');
  return {
    id: 10n,
    uuid: 'slide-uuid-10',
    medioId: 100n,
    orden: 1,
    activo: true,
    tituloCortoNamtrik: 'Nupirau',
    tituloCortoEspanol: 'Territorio',
    altTextOverride: 'Paisaje del territorio Misak',
    scrimIntensity: 'medio',
    focalX: 50,
    focalY: 50,
    mobileFocalX: 45,
    mobileFocalY: 55,
    vigenteDesde: null,
    vigenteHasta: null,
    estado: 'borrador',
    version: 1,
    creadoPorId: 1n,
    ultimoEditorId: 1n,
    ultimoEditorAt: now,
    ratificadoPorId: null,
    ratificadoAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    medio: {
      id: 100n,
      uuid: 'medio-uuid-100',
      tipo: 'imagen',
      estado: 'ratificado',
      variantes: [],
      taxonomiaMedios: [
        {
          rol: 'portada',
          campoSemantico: { id: 1n, namtrikTermino: 'Ya', espanolTermino: 'La casa' },
          subcampoSemantico: null,
          microcampo: null,
        },
      ],
    },
    ...overrides,
  };
}

function createMockDb() {
  return {
    $transaction: vi.fn(),
    heroSlide: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
  };
}

describe('HeroSlideRepository (unit)', () => {
  it('withTransaction ejecuta con cliente transaccional si $transaction existe y usa this cuando ya está en tx', async () => {
    const txDb = {
      heroSlide: createMockDb().heroSlide,
    };
    const db = createMockDb();
    db.$transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb(txDb));

    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);
    const insideTx = await repo.withTransaction(async (txRepo, txClient) => {
      expect(txClient).toBe(txDb);
      const nested = await txRepo.withTransaction(async (nestedRepo) => {
        expect(nestedRepo).toBe(txRepo);
        return 'nested-ok';
      });
      return nested;
    });

    expect(insideTx).toBe('nested-ok');
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('findPublicActiveSlides filtra por estado ratificado, activo, imagen y ventana de vigencia', async () => {
    const db = createMockDb();
    const expected = [makeRawSlide({ estado: 'ratificado' })];
    db.heroSlide.findMany.mockResolvedValueOnce(expected);

    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);
    const now = new Date('2026-12-02T00:00:00.000Z');
    const result = await repo.findPublicActiveSlides(now);

    expect(result).toEqual(expected);
    expect(db.heroSlide.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deletedAt: null,
          activo: true,
          estado: 'ratificado',
          medio: {
            deletedAt: null,
            estado: 'ratificado',
            tipo: 'imagen',
          },
          AND: [
            { OR: [{ vigenteDesde: null }, { vigenteDesde: { lte: now } }] },
            { OR: [{ vigenteHasta: null }, { vigenteHasta: { gt: now } }] },
          ],
        },
        orderBy: [{ orden: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  it('findAllAdmin, findById y findActiveByMedioId adjuntan origenTaxonomia y remueven taxonomiaMedios', async () => {
    const db = createMockDb();
    db.heroSlide.findMany.mockResolvedValueOnce([makeRawSlide()]);
    db.heroSlide.findFirst.mockResolvedValueOnce(makeRawSlide()).mockResolvedValueOnce(null);

    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);
    const all = await repo.findAllAdmin();
    expect(all).toHaveLength(1);
    expect(all[0]?.origenTaxonomia).toEqual([
      {
        nivel: 'campo',
        nodoId: '1',
        nombreNamtrik: 'Ya',
        nombreEspanol: 'La casa',
        rol: 'portada',
      },
    ]);
    expect((all[0]?.medio as Record<string, unknown>).taxonomiaMedios).toBeUndefined();

    const byId = await repo.findById(10n);
    expect(byId?.id).toBe(10n);

    const notFound = await repo.findActiveByMedioId(999n);
    expect(notFound).toBeNull();
  });

  it('getNextOrden retorna 0 cuando no hay slides activos y _max.orden + 1 cuando existen', async () => {
    const db = createMockDb();
    db.heroSlide.aggregate
      .mockResolvedValueOnce({ _max: { orden: null } })
      .mockResolvedValueOnce({ _max: { orden: 4 } });

    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);
    expect(await repo.getNextOrden()).toBe(0);
    expect(await repo.getNextOrden()).toBe(5);
  });

  it('create crea el slide en borrador con version 1 y maneja creadoPorId definido o nulo', async () => {
    const db = createMockDb();
    db.heroSlide.create
      .mockResolvedValueOnce(makeRawSlide())
      .mockResolvedValueOnce(
        makeRawSlide({ creadoPorId: null, ultimoEditorId: null, ultimoEditorAt: null }),
      );

    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);
    const withCreator = await repo.create({
      medioId: 100n,
      orden: 0,
      activo: true,
      scrimIntensity: 'medio',
      focalX: 50,
      focalY: 50,
      mobileFocalX: 50,
      mobileFocalY: 50,
      creadoPorId: 1n,
    });
    expect(withCreator.estado).toBe('borrador');
    expect(db.heroSlide.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'borrador',
          version: 1,
          creadoPorId: 1n,
          ultimoEditorId: 1n,
          ultimoEditorAt: expect.any(Date),
        }),
      }),
    );

    await repo.create({
      medioId: 100n,
      orden: 1,
      activo: false,
      scrimIntensity: 'alto',
      focalX: 10,
      focalY: 20,
      mobileFocalX: 30,
      mobileFocalY: 40,
    });
    expect(db.heroSlide.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          creadoPorId: null,
          ultimoEditorId: null,
          ultimoEditorAt: null,
        }),
      }),
    );
  });

  it('updateWithVersion actualiza con OCC, lanza 404 si no existe y 409 VERSION_CONFLICT con serverData', async () => {
    const db = createMockDb();
    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 1 });
    db.heroSlide.findFirst.mockResolvedValueOnce(
      makeRawSlide({ version: 2, scrimIntensity: 'alto' }),
    );

    const updated = await repo.updateWithVersion(10n, 1, { scrimIntensity: 'alto' });
    expect(updated.version).toBe(2);

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(null);
    await expect(repo.updateWithVersion(999n, 1, { activo: false })).rejects.toMatchObject({
      statusCode: 404,
    });

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(
      makeRawSlide({
        version: 4,
        vigenteDesde: new Date('2026-12-01T00:00:00.000Z'),
        vigenteHasta: new Date('2026-12-31T00:00:00.000Z'),
      }),
    );
    await expect(repo.updateWithVersion(10n, 2, { activo: false })).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
      details: expect.objectContaining({
        serverVersion: 4,
        serverData: expect.objectContaining({
          id: '10',
          version: 4,
          vigenteDesde: '2026-12-01T00:00:00.000Z',
          vigenteHasta: '2026-12-31T00:00:00.000Z',
        }),
      }),
    });
  });

  it('ratifyWithVersion ratifica con OCC y maneja 404 y 409 VERSION_CONFLICT', async () => {
    const db = createMockDb();
    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 1 });
    db.heroSlide.findFirst.mockResolvedValueOnce(
      makeRawSlide({ estado: 'ratificado', version: 2, ratificadoPorId: 5n }),
    );
    const ratified = await repo.ratifyWithVersion(10n, 1, 5n);
    expect(ratified.estado).toBe('ratificado');

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(null);
    await expect(repo.ratifyWithVersion(10n, 1, 5n)).rejects.toMatchObject({ statusCode: 404 });

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(makeRawSlide({ version: 3 }));
    await expect(repo.ratifyWithVersion(10n, 1, 5n)).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
    });
  });

  it('softDeleteWithVersion elimina con o sin expectedVersion y lanza 404 / 409', async () => {
    const db = createMockDb();
    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 1 });
    await repo.softDeleteWithVersion(10n, 1);
    expect(db.heroSlide.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10n, deletedAt: null, version: 1 },
      }),
    );

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 1 });
    await repo.softDeleteWithVersion(10n);
    expect(db.heroSlide.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 10n, deletedAt: null },
      }),
    );

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(null);
    await expect(repo.softDeleteWithVersion(10n, 1)).rejects.toMatchObject({ statusCode: 404 });

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(makeRawSlide({ version: 6 }));
    await expect(repo.softDeleteWithVersion(10n, 1)).rejects.toBeInstanceOf(AppError);
  });

  it('reorderInTx reordena todos los items y detecta 404 o 409 si alguno cambió de versión', async () => {
    const db = createMockDb();
    const repo = new HeroSlideRepository(db as unknown as PrismaClientOrTx);

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 1 });
    db.heroSlide.findMany.mockResolvedValueOnce([
      makeRawSlide({ id: 2n, orden: 0, version: 2 }),
      makeRawSlide({ id: 1n, orden: 1, version: 2 }),
    ]);

    const reordered = await repo.reorderInTx([
      { id: 2n, orden: 0, version: 1 },
      { id: 1n, orden: 1, version: 1 },
    ]);
    expect(reordered).toHaveLength(2);
    expect(db.heroSlide.updateMany).toHaveBeenCalledTimes(2);

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(null);
    await expect(repo.reorderInTx([{ id: 99n, orden: 0, version: 1 }])).rejects.toMatchObject({
      statusCode: 404,
    });

    db.heroSlide.updateMany.mockResolvedValueOnce({ count: 0 });
    db.heroSlide.findFirst.mockResolvedValueOnce(makeRawSlide({ id: 10n, version: 9 }));
    await expect(repo.reorderInTx([{ id: 10n, orden: 0, version: 1 }])).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
    });
  });
});
