/**
 * Search Ranking Misak Integration Tests (T-015)
 * Spec 009 — Enmienda 0.2.0: Validación de búsqueda bilingüe vectorizada multi-nivel
 * contra la base de datos PostgreSQL real (localhost:5434/misak_dictionary).
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { PalabraRepository } from '../infrastructure/repositories/PalabraRepository.js';

const dbUrl =
  process.env.TEST_DATABASE_URL ||
  (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('test:test')
    ? process.env.DATABASE_URL
    : 'postgresql://misak:change-me-strong-password@localhost:5434/misak_dictionary?schema=public');

const adapter = new PrismaPg({ connectionString: dbUrl });
const prisma = new PrismaClient({ adapter });

describe('Search Ranking Misak (PostgreSQL Real Integration)', () => {
  let repository: PalabraRepository;

  beforeAll(async () => {
    repository = new PalabraRepository(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('búsqueda exacta en Namtrik "waara" posiciona en el top a Vaca y Saltamontes con nivel 1', async () => {
    const result = await repository.searchModelo1({ query: 'waara', limit: 10 });

    expect(result.data.length).toBeGreaterThanOrEqual(2);

    const codigosTop = [result.data[0]?.codigo, result.data[1]?.codigo];
    expect(codigosTop).toContain('C2.S5.E002'); // Vaca
    expect(codigosTop).toContain('C4.S5.E035'); // Saltamontes, langosta

    expect(result.data[0]?.coincidencia).toBe('exacta');
    expect(result.data[1]?.coincidencia).toBe('exacta');
  });

  it('búsqueda exacta en Castellano "vaca" posiciona de primero a C2.S5.E002 (Vaca)', async () => {
    const result = await repository.searchModelo1({ query: 'vaca', limit: 10 });

    expect(result.data.length).toBeGreaterThanOrEqual(1);
    const primerResultado = result.data[0];

    expect(primerResultado?.codigo).toBe('C2.S5.E002');
    expect(primerResultado?.namtrikTermino).toContain('Waara');
    expect(primerResultado?.espanolTermino).toContain('Vaca');
    expect(primerResultado?.coincidencia).toBe('exacta');
  });

  it('normalización armónica de grafemas: kɵsak, køsak, k∅sak y kosak devuelven idéntico primer resultado', async () => {
    const [resTheta, resSlash, resEmpty, resLatin] = await Promise.all([
      repository.searchModelo1({ query: 'kɵsak', limit: 5 }),
      repository.searchModelo1({ query: 'køsak', limit: 5 }),
      repository.searchModelo1({ query: 'k∅sak', limit: 5 }),
      repository.searchModelo1({ query: 'kosak', limit: 5 }),
    ]);

    expect(resTheta.data.length).toBeGreaterThan(0);
    expect(resSlash.data.length).toBeGreaterThan(0);
    expect(resEmpty.data.length).toBeGreaterThan(0);
    expect(resLatin.data.length).toBeGreaterThan(0);

    const topIdTheta = resTheta.data[0]?.id;
    const topIdSlash = resSlash.data[0]?.id;
    const topIdEmpty = resEmpty.data[0]?.id;
    const topIdLatin = resLatin.data[0]?.id;

    expect(topIdSlash).toEqual(topIdTheta);
    expect(topIdEmpty).toEqual(topIdTheta);
    expect(topIdLatin).toEqual(topIdTheta);
  });

  it('función SQL misak_sort_key implementa fielmente el orden cultural del alfabeto Misak', async () => {
    const sortKeys = await prisma.$queryRaw<Array<{ lema: string; key: string }>>`
      SELECT lema, public.misak_sort_key(lema) AS key
      FROM (VALUES ('Mɵrɵpik'), ('Waara'), ('Trik'), ('Kɵsak')) AS t(lema)
      ORDER BY key ASC;
    `;

    // Orden alfabético Misak oficial (macro VBA): M (01), W (02), TR (03), SR (04), I (05), K (06)...
    expect(sortKeys[0]?.lema).toBe('Mɵrɵpik');
    expect(sortKeys[1]?.lema).toBe('Waara');
    expect(sortKeys[2]?.lema).toBe('Trik');
    expect(sortKeys[3]?.lema).toBe('Kɵsak');
  });

  it('soporta búsqueda de monografema "ú" y "u" devolviendo "Ú" (Flor) en primer lugar con coincidencia exacta', async () => {
    const [resTilde, resPlain] = await Promise.all([
      repository.searchModelo1({ query: 'ú', limit: 10 }),
      repository.searchModelo1({ query: 'u', limit: 10 }),
    ]);

    expect(resTilde.data.length).toBeGreaterThanOrEqual(1);
    expect(resPlain.data.length).toBeGreaterThanOrEqual(1);

    expect(resTilde.data[0]?.namtrikTermino).toBe('Ú');
    expect(resTilde.data[0]?.espanolTermino).toContain('Flor');
    expect(resTilde.data[0]?.coincidencia).toBe('exacta');
    expect(resTilde.data[0]?.campoCoincidencia).toBe('lema');

    expect(resPlain.data[0]?.id).toEqual(resTilde.data[0]?.id);
    expect(resPlain.data[0]?.namtrikTermino).toBe('Ú');
    expect(resPlain.data[0]?.coincidencia).toBe('exacta');
    expect(resPlain.data[0]?.campoCoincidencia).toBe('lema');
  });

  it('búsqueda de "estrella" posiciona primero a Kɵnchapik con campoCoincidencia "equivalencia" y terminoEquivalente antes que explicación', async () => {
    const result = await repository.searchModelo1({ query: 'estrella', limit: 10 });

    expect(result.data.length).toBeGreaterThanOrEqual(2);
    expect(result.data[0]?.namtrikTermino).toContain('Kɵnchapik');
    expect(result.data[0]?.espanolTermino).toContain('Representación de la estrella');
    expect(result.data[0]?.campoCoincidencia).toBe('equivalencia');
    expect(result.data[0]?.terminoEquivalente).toBe('estrella');
    expect(result.data[0]?.rrfScore).toBeGreaterThan(0);

    const explicacionMatch = result.data.find((r) => r.campoCoincidencia === 'explicacion');
    expect(explicacionMatch).toBeDefined();
    expect(explicacionMatch?.extractoCoincidencia?.toLowerCase()).toContain('estrella');
  });

  it('búsqueda de "mundo" prioriza equivalencias (Kɵrɵishik, Munásrɵ?) con campoCoincidencia "equivalencia" y etiqueta extractos en explicación', async () => {
    const result = await repository.searchModelo1({ query: 'mundo', limit: 10 });

    expect(result.data.length).toBeGreaterThanOrEqual(3);

    const topTwoLemas = [result.data[0]?.namtrikTermino, result.data[1]?.namtrikTermino];
    expect(topTwoLemas).toContain('Kɵrɵishik');
    expect(topTwoLemas).toContain('Munásrɵ?');
    expect(result.data[0]?.campoCoincidencia).toBe('equivalencia');
    expect(result.data[0]?.terminoEquivalente).toBe('mundo');
    expect(result.data[1]?.campoCoincidencia).toBe('equivalencia');
    expect(result.data[1]?.terminoEquivalente).toBe('mundo');

    const explicacionMatches = result.data.filter((r) => r.campoCoincidencia === 'explicacion');
    expect(explicacionMatches.length).toBeGreaterThanOrEqual(1);
    for (const item of explicacionMatches) {
      expect(item.extractoCoincidencia).toBeTruthy();
      expect(item.extractoCoincidencia?.toLowerCase()).toContain('mundo');
    }
  });

  it('coherencia bidireccional pura ↔ maíz: pura devuelve Pura de primero y maíz asocia la familia pura* con equivalencia', async () => {
    const resPura = await repository.searchModelo1({ query: 'pura', limit: 10 });
    expect(resPura.data.length).toBeGreaterThanOrEqual(1);
    expect(resPura.data[0]?.namtrikTermino).toBe('Pura');
    expect(resPura.data[0]?.espanolTermino).toBe('Maíz');
    expect(resPura.data[0]?.campoCoincidencia).toBe('lema');

    const resMaiz = await repository.searchModelo1({ query: 'maíz', limit: 10 });
    expect(resMaiz.data.length).toBeGreaterThanOrEqual(1);
    expect(resMaiz.data[0]?.namtrikTermino).toBe('Pura');
    expect(resMaiz.data[0]?.espanolTermino).toBe('Maíz');
    expect(resMaiz.data[0]?.campoCoincidencia).toBe('glosa');

    // La familia morfológica pura* se proyecta con campoCoincidencia: 'equivalencia' y terminoEquivalente: 'maíz'
    const equivMaiz = resMaiz.data.filter((r) => r.campoCoincidencia === 'equivalencia');
    expect(equivMaiz.length).toBeGreaterThan(0);
    expect(equivMaiz.some((r) => r.terminoEquivalente === 'maíz')).toBe(true);
  });

  it('la tabla equivalencias_bilingues en PostgreSQL está poblada con más de 1500 registros', async () => {
    const totalEquivalencias = await prisma.equivalenciaBilingue.count();
    expect(totalEquivalencias).toBeGreaterThanOrEqual(1500);
  });

  it('escapa metacaracteres POSIX ERE en consultas como "pura(" y "Munásrɵ?" sin lanzar error SQL', async () => {
    await expect(repository.searchModelo1({ query: 'pura(', limit: 5 })).resolves.toBeDefined();
    const resMunasro = await repository.searchModelo1({ query: 'Munásrɵ?', limit: 5 });
    expect(resMunasro.data.length).toBeGreaterThanOrEqual(1);
    expect(resMunasro.data[0]?.namtrikTermino).toBe('Munásrɵ?');
  });

  it('búsqueda multinivel de nodo taxonómico "wammera" devuelve el microcampo C1.S1.M1 con 7 términos y ruta directa (R-008)', async () => {
    const res = await repository.searchModelo1({ query: 'wammera', limit: 5 });
    expect(res.data.length).toBeGreaterThanOrEqual(1);

    const wammeraNode = res.data.find((r) => r.tipoResultado === 'microcampo');
    expect(wammeraNode).toBeDefined();
    expect(wammeraNode?.codigo).toBe('C1.S1.M1');
    expect(wammeraNode?.namtrikTermino).toBe('Wammera');
    expect(wammeraNode?.espanolTermino).toBe('Lengua y memoria ancestral');
    expect(wammeraNode?.totalTerminos).toBe(7);
    expect(wammeraNode?.nivelJerarquico).toBe(3);
    expect(wammeraNode?.ubicacion?.ruta).toBe('/campos/ya/nakchak/wammera');
  });

  it('búsqueda de "nakkuk" distingue armónicamente el microcampo C1.S1.M4 (Fogón) y el término léxico C1.S1.M4.E014 (R-008)', async () => {
    const res = await repository.searchModelo1({ query: 'nakkuk', limit: 10 });
    expect(res.data.length).toBeGreaterThanOrEqual(2);

    const microNode = res.data.find(
      (r) => r.tipoResultado === 'microcampo' && r.codigo === 'C1.S1.M4',
    );
    expect(microNode).toBeDefined();
    expect(microNode?.totalTerminos).toBe(24);
    expect(microNode?.ubicacion?.ruta).toBe('/campos/ya/nakchak/nakkuk');

    const termNode = res.data.find(
      (r) => r.tipoResultado === 'termino' && r.codigo === 'C1.S1.M4.E014',
    );
    expect(termNode).toBeDefined();
    expect(termNode?.namtrikTermino).toBe('Nakkuk');
    expect(termNode?.espanolTermino).toBe('Fogón');
  });

  it('búsqueda de nombre científico "Gastropoda" indexa y prioriza a Milu kalik con campoCoincidencia "cientifico" (R-008)', async () => {
    const res = await repository.searchModelo1({ query: 'Gastropoda', limit: 5 });
    expect(res.data.length).toBeGreaterThanOrEqual(1);

    const term = res.data[0];
    expect(term?.nombreCientifico).toBe('Gastropoda');
    expect(term?.campoCoincidencia).toBe('cientifico');
    expect(term?.namtrikTermino).toBe('Milu kalik');
    expect(term?.espanolTermino).toBe('Caracol (Gastropoda)');
  });

  it('búsqueda multi-nivel con marcado inline (**negrita**, _cursiva_, **_ambos_**) encuentra glosa, explicación y contexto sin exponer delimitadores en extracto (Spec 022)', async () => {
    const sentido = await prisma.sentidoLexico.create({
      data: {
        codigo: 'SPEC022.TEST.E999',
        tipo: 'estandar',
        espanolGlosa: '_Zafiro_ **Specglosa**',
        espanolExplicacion: 'Uso del **hogarunico** en _nakchakspec_',
        namtrikContexto: 'Nɵ **_pɵshikspec_**',
        estado: 'ratificado',
        ratificadoAt: new Date(),
        formas: {
          create: [{ orden: 1, lema: 'YaSpec022Prueba' }],
        },
      },
    });

    try {
      const porZafiro = await repository.searchModelo1({ query: 'zafiro', limit: 20 });
      expect(porZafiro.data.some((r) => r.codigo === sentido.codigo)).toBe(true);

      const porSpecGlosa = await repository.searchModelo1({ query: 'specglosa', limit: 20 });
      expect(porSpecGlosa.data.some((r) => r.codigo === sentido.codigo)).toBe(true);

      const porHogar = await repository.searchModelo1({ query: 'hogarunico', limit: 20 });
      const hitHogar = porHogar.data.find((r) => r.codigo === sentido.codigo);
      expect(hitHogar).toBeDefined();
      expect(hitHogar?.extractoCoincidencia ?? '').not.toContain('**');
      expect(hitHogar?.extractoCoincidencia ?? '').not.toContain('_');

      const porNakchak = await repository.searchModelo1({ query: 'nakchakspec', limit: 20 });
      expect(porNakchak.data.some((r) => r.codigo === sentido.codigo)).toBe(true);

      const porPoshik = await repository.searchModelo1({ query: 'pɵshikspec', limit: 20 });
      const hitPoshik = porPoshik.data.find((r) => r.codigo === sentido.codigo);
      expect(hitPoshik).toBeDefined();
      expect(hitPoshik?.extractoCoincidencia ?? '').not.toContain('**');
      expect(hitPoshik?.extractoCoincidencia ?? '').not.toContain('_');
    } finally {
      await prisma.sentidoLexico.deleteMany({ where: { codigo: 'SPEC022.TEST.E999' } });
    }
  });
});
