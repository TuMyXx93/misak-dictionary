import { describe, expect, it } from 'vitest';
import {
  construirPlanLexico,
  type NodoTaxonomicoRef,
  type SentidoExistenteSnapshot,
} from './lexiconPlan.js';
import type { LexicoArchivo } from './lexiconSchema.js';

const archivoBase: LexicoArchivo = {
  version: 1,
  fuente: {
    documento: 'diccionario-campo-namtrik-castellano.xlsm',
    revisor: 'Equipo lingüístico Misak',
    duplicadosColapsados: 0,
  },
  descripcionesNodos: [
    {
      nodoCodigo: 'C3',
      namtrikDescripcion: 'Ya pulu mamik',
      espanolDescripcion: 'Espacio de trabajo lejano',
    },
  ],
  sentidos: [
    {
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
          etiquetaOriginal: 's.',
        },
      ],
      namtrikContexto: 'Tsin kusrup pirɵ',
      espanolGlosa: 'Túmulos agrícolas',
      espanolExplicacion: 'eras de cultivo',
    },
  ],
};

describe('lexiconPlan — cálculo e idempotencia del plan léxico (R-007, R-008)', () => {
  it('clasifica sentidos y descripciones nuevas como crear/actualizar en base limpia', () => {
    const nodos = new Map<string, NodoTaxonomicoRef>([
      [
        'C3',
        {
          id: 3n,
          nivel: 'campo',
          codigo: 'C3',
          namtrikDescripcion: null,
          espanolDescripcion: null,
        },
      ],
    ]);

    const plan = construirPlanLexico(archivoBase, nodos, new Map());
    expect(plan.errores).toEqual([]);
    expect(plan.resumenSentidos).toEqual({
      crear: 1,
      actualizar: 0,
      sinCambios: 0,
      protegidosRatificados: 0,
    });
    expect(plan.resumenDescripciones).toEqual({ actualizar: 1, sinCambios: 0 });
  });

  it('produce 0 cambios en segunda ejecución idéntica (idempotencia R-008)', () => {
    const nodos = new Map<string, NodoTaxonomicoRef>([
      [
        'C3',
        {
          id: 3n,
          nivel: 'campo',
          codigo: 'C3',
          namtrikDescripcion: 'Ya pulu mamik',
          espanolDescripcion: 'Espacio de trabajo lejano',
        },
      ],
    ]);

    const existentes = new Map<string, SentidoExistenteSnapshot>([
      [
        'C3.E001',
        {
          id: 100n,
          codigo: 'C3.E001',
          nodoCodigo: 'C3',
          posicion: 1,
          tipo: 'estandar',
          namtrikContexto: 'Tsin kusrup pirɵ',
          espanolGlosa: 'Túmulos agrícolas',
          espanolExplicacion: 'eras de cultivo',
          nombreCientifico: null,
          respuestaNamtrik: null,
          respuestaNamtrikContexto: null,
          respuestaEspanolGlosa: null,
          respuestaEspanolExplicacion: null,
          observacionEditorial: null,
          formas: archivoBase.sentidos[0]?.formas ?? [],
        },
      ],
    ]);

    const plan = construirPlanLexico(archivoBase, nodos, existentes);
    expect(plan.errores).toEqual([]);
    expect(plan.resumenSentidos).toEqual({
      crear: 0,
      actualizar: 0,
      sinCambios: 1,
      protegidosRatificados: 0,
    });
    expect(plan.resumenDescripciones).toEqual({ actualizar: 0, sinCambios: 1 });
  });

  it('reporta error cuando un sentido apunta a un nodo taxonómico inexistente', () => {
    const plan = construirPlanLexico(archivoBase, new Map(), new Map());
    expect(plan.errores).toHaveLength(2);
    expect(plan.errores[0]).toContain('C3');
  });

  it('protege sentidos ratificados sin --force-ratified, conserva nombreCientifico poblado y reporta ediciones humanas y formas excedentes con medios (Spec 019 R-006, R-007)', () => {
    const nodos = new Map<string, NodoTaxonomicoRef>([
      [
        'C3',
        {
          id: 3n,
          nivel: 'campo',
          codigo: 'C3',
          namtrikDescripcion: 'Ya pulu mamik',
          espanolDescripcion: 'Espacio de trabajo lejano',
        },
      ],
    ]);

    const snapshotBase: SentidoExistenteSnapshot = {
      id: 100n,
      codigo: 'C3.E001',
      nodoCodigo: 'C3',
      posicion: 1,
      tipo: 'estandar',
      namtrikContexto: 'Tsin kusrup pirɵ',
      espanolGlosa: 'Túmulos agrícolas',
      espanolExplicacion: 'eras de cultivo',
      nombreCientifico: 'Espeletia sp.',
      respuestaNamtrik: null,
      respuestaNamtrikContexto: null,
      respuestaEspanolGlosa: null,
      respuestaEspanolExplicacion: null,
      observacionEditorial: null,
      estado: 'borrador',
      ultimoEditorId: null,
      formas: archivoBase.sentidos[0]?.formas ?? [],
    };

    // 1) Si el YAML no trae nombreCientifico pero la BD sí lo tiene, no marca cambio
    const planSinCientifico = construirPlanLexico(
      archivoBase,
      nodos,
      new Map([['C3.E001', snapshotBase]]),
    );
    expect(planSinCientifico.resumenSentidos.sinCambios).toBe(1);

    // 2) Sentido ratificado con cambio en glosa + ultimoEditorId → protegido sin forzarRatificados
    const ratificadoModificado: SentidoExistenteSnapshot = {
      ...snapshotBase,
      espanolGlosa: 'Glosa curada por editor',
      estado: 'ratificado',
      ultimoEditorId: 4n,
    };
    const planProtegido = construirPlanLexico(
      archivoBase,
      nodos,
      new Map([['C3.E001', ratificadoModificado]]),
    );
    expect(planProtegido.resumenSentidos.protegidosRatificados).toBe(1);
    expect(planProtegido.sentidosRatificadosProtegidos).toEqual(['C3.E001']);
    expect(planProtegido.sentidosEditadosPorUsuario).toEqual([
      { codigo: 'C3.E001', ultimoEditorId: 4n, estado: 'ratificado' },
    ]);
    expect(planProtegido.accionesSentidos[0]?.tipo).toBe('protegido_ratificado');

    // Con forzarRatificados: true → pasa a actualizar
    const planForzado = construirPlanLexico(
      archivoBase,
      nodos,
      new Map([['C3.E001', ratificadoModificado]]),
      { forzarRatificados: true },
    );
    expect(planForzado.resumenSentidos.actualizar).toBe(1);
    expect(planForzado.resumenSentidos.protegidosRatificados).toBe(0);

    // 3) Reducción de formas (de 2 a 1) con medios vinculados en la forma excedente orden=2
    const conFormaExcedente: SentidoExistenteSnapshot = {
      ...snapshotBase,
      formas: [
        ...(archivoBase.sentidos[0]?.formas ?? []),
        {
          orden: 2,
          lema: 'Wela 2',
          categoriaGramatical: 's.',
          esNeologismo: false,
          rasgosGramaticales: [],
        },
      ],
      formasExistentes: [
        { id: 501n, orden: 1, mediosCount: 0 },
        { id: 502n, orden: 2, mediosCount: 2 },
      ],
    };
    const planReduccion = construirPlanLexico(
      archivoBase,
      nodos,
      new Map([['C3.E001', conFormaExcedente]]),
    );
    expect(planReduccion.resumenSentidos.actualizar).toBe(1);
    expect(planReduccion.formasExcedentesConMedios).toEqual([
      { codigo: 'C3.E001', formaId: 502n, orden: 2, mediosCount: 2 },
    ]);
  });
});
