/**
 * @module TaxonomyRepository.integration.test
 * @description Verifica contra PostgreSQL real (Testcontainers) que un lote de
 * taxonomía es atómico: si un nodo falla, ni las filas ni la auditoría quedan escritas.
 * Requiere Docker. Se ejecuta con `pnpm test:integration`.
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AplicacionPlan } from './TaxonomyRepository.js';

const raizBackend = resolve(import.meta.dirname, '../../..');

let contenedor: StartedPostgreSqlContainer | undefined;
let repositorio: import('./TaxonomyRepository.js').TaxonomyRepository;
let prismaCliente: typeof import('../../shared/config/prisma.js').prisma;

function planBase(batchId: string, nodos: AplicacionPlan['nodos']): AplicacionPlan {
  return {
    batchId,
    aprobadoPor: 'prueba de integración',
    fuenteSha256: 'test',
    retirar: false,
    nodos,
    botones: [],
  };
}

function toSlugPrueba(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const campoC1 = {
  accion: 'crear' as const,
  nodo: {
    nivel: 'campo' as const,
    codigo: 'C1',
    padreCodigo: null,
    namtrik: 'Ya',
    espanol: 'La casa',
    descripcion: null,
    slug: 'ya',
    posicion: 1,
  },
};

describe('TaxonomyRepository (integración)', () => {
  beforeAll(async () => {
    contenedor = await new PostgreSqlContainer('pgvector/pgvector:pg18').start();
    process.env['DATABASE_URL'] = contenedor.getConnectionUri();

    execSync('npx prisma migrate deploy', {
      cwd: raizBackend,
      env: { ...process.env },
      stdio: 'pipe',
    });

    const repoModulo = await import('./TaxonomyRepository.js');
    const prismaModulo = await import('../../shared/config/prisma.js');
    repositorio = new repoModulo.TaxonomyRepository();
    prismaCliente = prismaModulo.prisma;
  }, 240_000);

  afterAll(async () => {
    await prismaCliente?.$disconnect();
    await contenedor?.stop();
  });

  it('un lote con un nodo inválido no deja filas ni auditoría (rollback completo)', async () => {
    const batchId = '11111111-1111-4111-8111-111111111111';
    const plan = planBase(batchId, [
      campoC1,
      {
        accion: 'crear',
        nodo: {
          nivel: 'subcampo',
          codigo: 'C1.S1',
          padreCodigo: 'C404',
          namtrik: 'Nakchak',
          espanol: 'Cocina',
          descripcion: null,
          slug: 'nakchak',
          posicion: 1,
        },
      },
    ]);

    await expect(repositorio.aplicar(plan)).rejects.toThrow('padre no encontrado: C404');

    const campos = await prismaCliente.campoSemantico.count({
      where: { codigo: 'C1' },
    });
    const auditorias = await prismaCliente.auditLog.count({
      where: { entityId: batchId },
    });
    expect(campos).toBe(0);
    expect(auditorias).toBe(0);
  });

  it('un lote válido crea los nodos y registra una única auditoría', async () => {
    const batchId = '22222222-2222-4222-8222-222222222222';
    const plan = planBase(batchId, [
      campoC1,
      {
        accion: 'crear',
        nodo: {
          nivel: 'subcampo',
          codigo: 'C1.S1',
          padreCodigo: 'C1',
          namtrik: 'Nakchak',
          espanol: 'Cocina',
          descripcion: null,
          slug: 'nakchak',
          posicion: 1,
        },
      },
    ]);

    const resultado = await repositorio.aplicar(plan);

    expect(resultado.creadas).toBe(2);
    const subcampo = await prismaCliente.subcampoSemantico.findFirst({
      where: { codigo: 'C1.S1', deletedAt: null },
      include: { campoSemantico: { select: { codigo: true } } },
    });
    expect(subcampo?.campoSemantico.codigo).toBe('C1');
    const auditorias = await prismaCliente.auditLog.count({
      where: { entityId: batchId },
    });
    expect(auditorias).toBe(1);
  });
  it('aplica un árbol de subniveles de profundidad arbitraria con el padre en el mismo subcampo', async () => {
    const batchId = '33333333-3333-4333-8333-333333333333';
    const nodo = (
      codigo: string,
      nivel: 'campo' | 'subcampo' | 'microcampo',
      padreCodigo: string | null,
      profundidad: number,
      espanol: string,
    ) => ({
      accion: 'crear' as const,
      nodo: {
        nivel,
        codigo,
        padreCodigo,
        subcampoCodigo: nivel === 'microcampo' ? 'C2.S1' : null,
        profundidad,
        namtrik: null,
        espanol,
        descripcion: null,
        slug: toSlugPrueba(espanol),
        posicion: 1,
      },
    });
    const plan = planBase(batchId, [
      {
        accion: 'crear',
        nodo: {
          ...campoC1.nodo,
          codigo: 'C2',
          namtrik: 'Ya tul',
          slug: 'ya-tul',
          espanol: 'La huerta',
        },
      },
      nodo('C2.S1', 'subcampo', 'C2', 0, 'Terminología agrícola'),
      nodo('C2.S1.M1', 'microcampo', 'C2.S1', 0, 'Plantas'),
      nodo('C2.S1.M1.1', 'microcampo', 'C2.S1.M1', 1, 'Hoja'),
      nodo('C2.S1.M1.1.1', 'microcampo', 'C2.S1.M1.1', 2, 'Borde'),
    ]);

    const resultado = await repositorio.aplicar(plan);

    expect(resultado.creadas).toBe(5);
    const hoja = await prismaCliente.microcampo.findFirst({
      where: { codigo: 'C2.S1.M1.1.1' },
      include: {
        padre: { select: { codigo: true } },
        subcampoSemantico: { select: { codigo: true } },
      },
    });
    expect(hoja?.profundidad).toBe(2);
    expect(hoja?.padre?.codigo).toBe('C2.S1.M1.1');
    expect(hoja?.subcampoSemantico.codigo).toBe('C2.S1');
  });

  it('la base rechaza un hijo cuyo subcampo no coincide con el de su padre', async () => {
    const padre = await prismaCliente.microcampo.findFirstOrThrow({
      where: { codigo: 'C2.S1.M1' },
    });
    const subcampoAjeno = await prismaCliente.subcampoSemantico.findFirstOrThrow({
      where: { codigo: 'C1.S1' },
    });

    await expect(
      prismaCliente.microcampo.create({
        data: {
          codigo: 'C1.S1.M9.1',
          slug: 'intruso',
          espanolTermino: 'Intruso',
          subcampoSemanticoId: subcampoAjeno.id,
          padreId: padre.id,
          profundidad: 1,
        },
      }),
    ).rejects.toThrow();
  });

  it('la base rechaza una profundidad que no sea la del padre + 1', async () => {
    const padre = await prismaCliente.microcampo.findFirstOrThrow({
      where: { codigo: 'C2.S1.M1' },
    });

    await expect(
      prismaCliente.microcampo.create({
        data: {
          codigo: 'C2.S1.M1.9',
          slug: 'profundidad-mala',
          espanolTermino: 'Profundidad mala',
          subcampoSemanticoId: padre.subcampoSemanticoId,
          padreId: padre.id,
          profundidad: 5,
        },
      }),
    ).rejects.toThrow(/inconsistente con el padre/);
  });

  it('migración 0019 aplica limpia en BD vacía: retira slots vacíos, renombra claves canónicas, elimina campos_estado_check e inserta 5 abreviaturas (Spec 019 R-003, R-010)', async () => {
    const slots = await prismaCliente.homeSlot.findMany({ orderBy: { posicion: 'asc' } });
    expect(slots.map((s) => [s.clave, s.posicion])).toEqual([
      ['ya', 1],
      ['ya-tul', 2],
      ['tra-tul', 3],
      ['kau-ushamera', 4],
      ['namui-nu-piro', 6],
    ]);

    const abrevs = await prismaCliente.abreviaturaGramatical.findMany({
      where: { codigo: { in: ['loc. adv.', 'entom.', 'polit.', 'gén.', 's.c.'] } },
      orderBy: { orden: 'asc' },
    });
    expect(abrevs.map((a) => a.codigo)).toEqual(['loc. adv.', 'entom.', 'polit.', 'gén.', 's.c.']);

    const constraintLegado = await prismaCliente.$queryRaw<Array<{ conname: string }>>`
      SELECT conname FROM pg_constraint WHERE conname = 'campos_estado_check'
    `;
    expect(constraintLegado).toHaveLength(0);
  });

  it('migración 0019 es idempotente y resiste datos legados con posiciones reordenadas desde /admin/portada sin colisión UNIQUE (Spec 019 R-010)', async () => {
    const c1 = await prismaCliente.campoSemantico.findFirstOrThrow({ where: { codigo: 'C1' } });
    const c2 = await prismaCliente.campoSemantico.findFirstOrThrow({ where: { codigo: 'C2' } });
    const c3 = await prismaCliente.campoSemantico.create({
      data: {
        codigo: 'C3',
        slug: 'tra-tul',
        namtrikTermino: 'Tra tul',
        espanolTermino: 'La huerta lejana',
        posicion: 3,
      },
    });
    const c4 = await prismaCliente.campoSemantico.create({
      data: {
        codigo: 'C4',
        slug: 'kau-ushamera',
        namtrikTermino: 'Kau ushamera',
        espanolTermino: 'Los animales',
        posicion: 4,
      },
    });

    // Simular estado legado pre-0019 con posiciones reordenadas desde /admin/portada
    await prismaCliente.homeSlot.deleteMany();
    await prismaCliente.homeSlot.createMany({
      data: [
        { clave: 'tusrmera', etiqueta: 'Tusrmera', posicion: 1, campoSemanticoId: c4.id },
        { clave: 'kaumpu-ushamera', etiqueta: 'Kaumpu', posicion: 2, campoSemanticoId: c3.id },
        { clave: 'sro-wammera', etiqueta: 'Srɵ', posicion: 3, campoSemanticoId: null },
        { clave: 'ya', etiqueta: 'Ya', posicion: 4, campoSemanticoId: c1.id },
        { clave: 'namui-nu-isuik', etiqueta: 'Isuik', posicion: 5, campoSemanticoId: null },
        { clave: 'ya-tul', etiqueta: 'Ya Tul', posicion: 6, campoSemanticoId: c2.id },
        { clave: 'namui-nu-piro', etiqueta: 'Namui', posicion: 7, campoSemanticoId: null },
      ],
    });

    const sql0019 = readFileSync(
      resolve(
        raizBackend,
        'prisma/migrations/0019_home_slots_canonicos_y_abreviaturas/migration.sql',
      ),
      'utf8',
    );
    const sentencias = sql0019
      .split(/;\s*(?:\n|$)/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.split('\n').every((l) => l.trim().startsWith('--')));

    // Ejecutar 2 veces seguidas para probar tanto migración desde legado como idempotencia
    for (let intento = 0; intento < 2; intento++) {
      await prismaCliente.$transaction(async (tx) => {
        for (const stmt of sentencias) {
          await tx.$executeRawUnsafe(stmt);
        }
      });
    }

    const slotsFinales = await prismaCliente.homeSlot.findMany({
      orderBy: { posicion: 'asc' },
      include: { campo: { select: { codigo: true } } },
    });
    expect(slotsFinales.map((s) => [s.clave, s.posicion, s.campo?.codigo ?? null])).toEqual([
      ['ya', 1, 'C1'],
      ['ya-tul', 2, 'C2'],
      ['tra-tul', 3, 'C3'],
      ['kau-ushamera', 4, 'C4'],
      ['namui-nu-piro', 6, null],
    ]);
  });

  it('TaxonomyRepository preserva espanolDescripcion si glosa es null y retira slots obsoletos; LexiconRepository protege forma_id; LexiconConsolidation remapea forma_id y deduplica equivalencias (Spec 019 R-006..R-010)', async () => {
    // 1) TaxonomyRepository: preservar espanolDescripcion y retirar slot obsoleto
    await prismaCliente.campoSemantico.updateMany({
      where: { codigo: 'C1' },
      data: { espanolDescripcion: 'Descripción cultural preservada' },
    });
    await prismaCliente.homeSlot.create({
      data: { clave: 'obsoleto-demo', etiqueta: 'Obsoleto', posicion: 9 },
    });

    const resTax = await repositorio.aplicar({
      batchId: '44444444-4444-4444-8444-444444444444',
      aprobadoPor: 'integración',
      fuenteSha256: 'sha',
      retirar: false,
      nodos: [
        {
          accion: 'actualizar',
          nodo: { ...campoC1.nodo, espanol: 'La casa Misak', descripcion: null },
        },
      ],
      botones: [{ clave: 'ya', etiqueta: 'Ya', posicion: 1, campoCodigo: 'C1' }],
      botonesARetirar: ['obsoleto-demo'],
    });
    expect(resTax.botonesRetirados).toBe(1);
    const c1Actual = await prismaCliente.campoSemantico.findFirstOrThrow({
      where: { codigo: 'C1' },
    });
    expect(c1Actual.espanolDescripcion).toBe('Descripción cultural preservada');
    expect(await prismaCliente.homeSlot.count({ where: { clave: 'obsoleto-demo' } })).toBe(0);

    // 2) LexiconRepository: reconciliación in-place + reasignación de forma_id al reducir formas
    const { LexiconRepository } = await import('./LexiconRepository.js');
    const lexRepo = new LexiconRepository(prismaCliente);

    const sentido = await prismaCliente.sentidoLexico.create({
      data: {
        codigo: 'C1.E001',
        espanolGlosa: 'Término inicial',
        nombreCientifico: 'Espeletia grandiflora',
        formas: {
          create: [
            { orden: 1, lema: 'FormaUno' },
            { orden: 2, lema: 'FormaDos' },
          ],
        },
        ubicaciones: { create: [{ campoSemanticoId: c1Actual.id, posicion: 1 }] },
      },
      include: { formas: { orderBy: { orden: 'asc' } } },
    });
    const forma1 = sentido.formas[0];
    const forma2 = sentido.formas[1];
    if (!forma1 || !forma2) throw new Error('Formas no creadas');

    const medioForma2 = await prismaCliente.medioCultural.create({
      data: {
        sentidoId: sentido.id,
        formaId: forma2.id,
        tipo: 'audio',
        proposito: 'pronunciacion_lema',
        filename: 'test-forma2.mp3',
        originalName: 'test-forma2.mp3',
        mimetype: 'audio/mpeg',
        sizeBytes: 1024n,
        hashSha256: 'a'.repeat(64),
      },
    });

    const resLex = await lexRepo.aplicarEnTransaccion({
      batchId: '55555555-5555-4555-8555-555555555555',
      aprobadoPor: 'integración',
      fuenteSha256: 'sha',
      duplicadosColapsados: 0,
      descripciones: [],
      sentidos: [
        {
          tipo: 'actualizar',
          sentidoExistenteId: sentido.id,
          nodoId: c1Actual.id,
          nivelNodo: 'campo',
          sentido: {
            codigo: 'C1.E001',
            nodoCodigo: 'C1',
            posicion: 1,
            tipo: 'estandar',
            formas: [
              {
                orden: 1,
                lema: 'FormaUnoActualizada',
                esNeologismo: false,
                rasgosGramaticales: [],
              },
            ],
            espanolGlosa: 'Término actualizado',
          },
        },
      ],
    });
    expect(resLex.mediosFormaReasignados).toBe(1);
    const medioTrasUpdate = await prismaCliente.medioCultural.findUniqueOrThrow({
      where: { id: medioForma2.id },
    });
    // Preserva forma1.id y reasigna forma_id del audio desde forma2 → forma1 (sin quedar null)
    expect(medioTrasUpdate.formaId).toBe(forma1.id);
    const sentidoTrasUpdate = await prismaCliente.sentidoLexico.findUniqueOrThrow({
      where: { id: sentido.id },
    });
    expect(sentidoTrasUpdate.nombreCientifico).toBe('Espeletia grandiflora');

    // 3) LexiconConsolidationUseCase: remapeo de forma_id y deduplicación CITEXT en PG real
    const { LexiconConsolidationUseCase } = await import(
      '../../application/lexicon/lexiconConsolidation.js'
    );
    const origenDup = await prismaCliente.sentidoLexico.create({
      data: {
        codigo: 'C3.E009',
        espanolGlosa: 'Quema de la roza',
        estado: 'ratificado',
        ratificadoAt: new Date(),
        formas: { create: [{ orden: 1, lema: 'Trapatrɵp' }] },
        equivalencias: {
          create: [
            { terminoEs: 'Quema', tipoRelacion: 'glosa_directa' },
            { terminoEs: 'Roza', tipoRelacion: 'sinonimo_es' },
          ],
        },
      },
      include: { formas: true },
    });
    const destinoSurv = await prismaCliente.sentidoLexico.create({
      data: {
        codigo: 'C3.E005',
        espanolGlosa: 'Quema controlada',
        estado: 'borrador',
        formas: { create: [{ orden: 1, lema: 'Tra patrɵp' }] },
        equivalencias: {
          create: [{ terminoEs: 'quema', tipoRelacion: 'glosa_directa' }],
        },
      },
      include: { formas: true },
    });
    const medioOrigen = await prismaCliente.medioCultural.create({
      data: {
        sentidoId: origenDup.id,
        formaId: origenDup.formas[0]?.id ?? null,
        tipo: 'audio',
        proposito: 'pronunciacion_lema',
        filename: 'trapatrop.mp3',
        originalName: 'trapatrop.mp3',
        mimetype: 'audio/mpeg',
        sizeBytes: 2048n,
        hashSha256: 'b'.repeat(64),
      },
    });

    const consolidator = new LexiconConsolidationUseCase(prismaCliente);
    const consRes = await consolidator.ejecutar({
      aplicar: true,
      aprobadoPor: 'integración',
      pares: [{ origenCodigo: 'C3.E009', destinoCodigo: 'C3.E005', motivo: 'test' }],
    });
    expect(consRes.pares[0]?.estado).toBe('consolidado');
    const medioConsolidado = await prismaCliente.medioCultural.findUniqueOrThrow({
      where: { id: medioOrigen.id },
    });
    expect(medioConsolidado.sentidoId).toBe(destinoSurv.id);
    expect(medioConsolidado.formaId).toBe(destinoSurv.formas[0]?.id);

    const survFinal = await prismaCliente.sentidoLexico.findUniqueOrThrow({
      where: { id: destinoSurv.id },
      include: { equivalencias: true },
    });
    expect(survFinal.estado).toBe('ratificado');
    expect(survFinal.equivalencias.map((e) => e.terminoEs).sort()).toEqual(['Roza', 'quema']);

    // Segunda ejecución idempotente → ya_consolidado
    const consRes2 = await consolidator.ejecutar({
      aplicar: true,
      aprobadoPor: 'integración',
      pares: [{ origenCodigo: 'C3.E009', destinoCodigo: 'C3.E005', motivo: 'test' }],
    });
    expect(consRes2.pares[0]?.estado).toBe('ya_consolidado');
  });
});
