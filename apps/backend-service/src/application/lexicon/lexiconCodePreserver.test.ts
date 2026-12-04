import { describe, expect, it } from 'vitest';
import { reconciliarCodigosYPreservarAusentes } from './lexiconCodePreserver.js';
import type { LexicoArchivo } from './lexiconSchema.js';

function crearBase(sentidos: LexicoArchivo['sentidos']): LexicoArchivo {
  return {
    version: 1,
    fuente: {
      documento: 'test.xlsm',
      revisor: 'Equipo lingüístico Misak',
      duplicadosColapsados: 0,
    },
    descripcionesNodos: [],
    sentidos,
  };
}

describe('lexiconCodePreserver — códigos estables y preservación de truncados (Spec 019 R-004, R-006)', () => {
  it('preserva códigos históricos pese a reordenamientos, separación de compuestos y corrección tipográfica de 1 letra', () => {
    const previo = crearBase([
      {
        codigo: 'C2.S3.E014',
        nodoCodigo: 'C2.S3',
        posicion: 14,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'kamɵ',
            categoriaGramatical: 's.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Arándano de páramo',
      },
      {
        codigo: 'C2.S3.E015',
        nodoCodigo: 'C2.S3',
        posicion: 15,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Kiel',
            categoriaGramatical: 's.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Calabaza',
      },
      {
        codigo: 'C1.S1.M5.E018',
        nodoCodigo: 'C1.S1.M5',
        posicion: 18,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Pɵshikkɵtsɵ',
            categoriaGramatical: 's.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Olla de barro',
      },
      {
        codigo: 'C4.S1.E041',
        nodoCodigo: 'C4.S1',
        posicion: 41,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Chiilik illi',
            categoriaGramatical: 'sn.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Agachadiza noble',
      },
      {
        codigo: 'C3.E009',
        nodoCodigo: 'C3',
        posicion: 9,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Trapatrɵp',
            categoriaGramatical: 'sv.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Quema de la roza',
      },
    ]);

    // En el nuevo .xlsm: Kiel se mueve a posición 1, kamɵ falta, Pɵshikkɵtsɵ se separa, Chiilik illi se corrige, llega un alta nueva y C3.E009 fue deduplicado
    const nuevo = crearBase([
      {
        codigo: 'C2.S3.E001',
        nodoCodigo: 'C2.S3',
        posicion: 1,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Kiel',
            categoriaGramatical: 's.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Calabaza',
      },
      {
        codigo: 'C2.S3.E002',
        nodoCodigo: 'C2.S3',
        posicion: 2,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Nuevo cultivo',
            categoriaGramatical: 's.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Planta nueva',
      },
      {
        codigo: 'C1.S1.M5.E001',
        nodoCodigo: 'C1.S1.M5',
        posicion: 1,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Pɵshik kɵtsɵ',
            categoriaGramatical: 'sn.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Olla para la chicha',
      },
      {
        codigo: 'C4.S1.E001',
        nodoCodigo: 'C4.S1',
        posicion: 1,
        tipo: 'estandar',
        formas: [
          {
            orden: 1,
            lema: 'Chillik illi',
            categoriaGramatical: 'sn.',
            esNeologismo: false,
            rasgosGramaticales: [],
          },
        ],
        espanolGlosa: 'Becasina andina',
      },
    ]);

    const { lexico, reporte } = reconciliarCodigosYPreservarAusentes(nuevo, previo, {
      preservarAusentes: true,
      codigosRetirados: new Set(['C3.E009']),
    });

    expect(reporte).toEqual({
      codigosPreservados: 3,
      codigosNuevos: 1,
      sentidosAusentesPreservados: 1,
      sentidosRetiradosOmitidos: 1,
      descripcionesPreservadas: 0,
    });

    const kiel = lexico.sentidos.find((s) => s.formas[0]?.lema === 'Kiel');
    expect(kiel?.codigo).toBe('C2.S3.E015');
    expect(kiel?.posicion).toBe(1);

    const alta = lexico.sentidos.find((s) => s.formas[0]?.lema === 'Nuevo cultivo');
    expect(alta?.codigo).toBe('C2.S3.E016'); // max(15) + 1

    const olla = lexico.sentidos.find((s) => s.formas[0]?.lema === 'Pɵshik kɵtsɵ');
    expect(olla?.codigo).toBe('C1.S1.M5.E018');

    const ave = lexico.sentidos.find((s) => s.formas[0]?.lema === 'Chillik illi');
    expect(ave?.codigo).toBe('C4.S1.E041');

    // kamɵ preservado intacto; C3.E009 retirado omitido
    expect(lexico.sentidos.some((s) => s.codigo === 'C2.S3.E014')).toBe(true);
    expect(lexico.sentidos.some((s) => s.codigo === 'C3.E009')).toBe(false);
  });

  it('preserva descripciones de nodos ausentes (ej. C1.S6) cuando preservarAusentes es true', () => {
    const previo = crearBase([]);
    previo.descripcionesNodos.push({
      nodoCodigo: 'C1.S6',
      espanolDescripcion: 'Descripción histórica de Pek pek Misak',
    });
    const nuevo = crearBase([]);

    const { lexico, reporte } = reconciliarCodigosYPreservarAusentes(nuevo, previo, {
      preservarAusentes: true,
    });
    expect(reporte.descripcionesPreservadas).toBe(1);
    expect(lexico.descripcionesNodos).toEqual([
      { nodoCodigo: 'C1.S6', espanolDescripcion: 'Descripción histórica de Pek pek Misak' },
    ]);
  });
});
