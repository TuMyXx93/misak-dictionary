/**
 * Planificación pura e idempotente para la importación léxica (Spec 005 y Spec 019 R-006, R-007).
 * Compara el archivo `lexico.yaml` contra el estado actual de la base de datos
 * sin realizar escrituras, detectando:
 *  - sentidos en `estado = 'ratificado'` protegidos contra sobrescritura silenciosa;
 *  - sentidos editados por usuarios (`ultimoEditorId !== null`);
 *  - formas excedentes con `medios_culturales.forma_id` vinculado al reducir formas;
 *  - preservación de `nombreCientifico` poblado cuando el YAML no define uno nuevo.
 */

import type {
  DescripcionNodoArchivo,
  FormaNamtrikArchivo,
  LexicoArchivo,
  SentidoLexicoArchivo,
} from './lexiconSchema.js';

export type NivelTaxonomico = 'campo' | 'subcampo' | 'microcampo';

export interface NodoTaxonomicoRef {
  id: bigint;
  nivel: NivelTaxonomico;
  codigo: string;
  namtrikDescripcion: string | null;
  espanolDescripcion: string | null;
}

export interface FormaExistenteRef {
  id: bigint;
  orden: number;
  mediosCount: number;
}

export interface SentidoExistenteSnapshot {
  id: bigint;
  codigo: string;
  nodoCodigo: string;
  posicion: number;
  tipo: string;
  namtrikContexto: string | null;
  espanolGlosa: string;
  espanolExplicacion: string | null;
  nombreCientifico: string | null;
  respuestaNamtrik: string | null;
  respuestaNamtrikContexto: string | null;
  respuestaEspanolGlosa: string | null;
  respuestaEspanolExplicacion: string | null;
  observacionEditorial: string | null;
  estado?: string | undefined;
  ultimoEditorId?: bigint | null | undefined;
  formas: FormaNamtrikArchivo[];
  formasExistentes?: FormaExistenteRef[] | undefined;
}

export interface FormaExcedenteConMedios {
  codigo: string;
  formaId: bigint;
  orden: number;
  mediosCount: number;
}

export interface SentidoEditadoPorUsuario {
  codigo: string;
  ultimoEditorId: bigint;
  estado: string;
}

export interface AccionDescripcionNodo {
  tipo: 'actualizar' | 'sin_cambios';
  nodoId: bigint;
  nivel: NivelTaxonomico;
  descripcion: DescripcionNodoArchivo;
}

export interface AccionSentido {
  tipo: 'crear' | 'actualizar' | 'sin_cambios' | 'protegido_ratificado';
  sentidoExistenteId?: bigint | undefined;
  nodoId: bigint;
  nivelNodo: NivelTaxonomico;
  sentido: SentidoLexicoArchivo;
}

export interface OpcionesPlanLexico {
  /** Permite actualizar sentidos en `estado = 'ratificado'` (default: `false`, Spec 019 R-007). */
  forzarRatificados?: boolean | undefined;
}

export interface PlanLexicoResultado {
  errores: string[];
  accionesDescripciones: AccionDescripcionNodo[];
  accionesSentidos: AccionSentido[];
  sentidosRatificadosProtegidos: string[];
  sentidosEditadosPorUsuario: SentidoEditadoPorUsuario[];
  formasExcedentesConMedios: FormaExcedenteConMedios[];
  resumenSentidos: {
    crear: number;
    actualizar: number;
    sinCambios: number;
    protegidosRatificados: number;
  };
  resumenDescripciones: {
    actualizar: number;
    sinCambios: number;
  };
}

function serializarFormas(formas: FormaNamtrikArchivo[]): string {
  return JSON.stringify(
    [...formas]
      .sort((a, b) => a.orden - b.orden)
      .map((f) => ({
        orden: f.orden,
        lema: f.lema,
        acepcionHomonima: f.acepcionHomonima ?? null,
        categoriaGramatical: f.categoriaGramatical ?? null,
        variante: f.variante ?? null,
        esNeologismo: f.esNeologismo,
        rasgosGramaticales: f.rasgosGramaticales,
        etiquetaOriginal: f.etiquetaOriginal ?? null,
      })),
  );
}

function sentidoCambio(nuevo: SentidoLexicoArchivo, actual: SentidoExistenteSnapshot): boolean {
  // Spec 019 R-007: no marcar cambio ni sobrescribir `nombreCientifico` poblado con `null`
  const cambioCientifico =
    nuevo.nombreCientifico !== undefined && nuevo.nombreCientifico !== actual.nombreCientifico;

  if (
    nuevo.tipo !== actual.tipo ||
    nuevo.nodoCodigo !== actual.nodoCodigo ||
    nuevo.posicion !== actual.posicion ||
    (nuevo.namtrikContexto ?? null) !== actual.namtrikContexto ||
    nuevo.espanolGlosa !== actual.espanolGlosa ||
    (nuevo.espanolExplicacion ?? null) !== actual.espanolExplicacion ||
    cambioCientifico ||
    (nuevo.observacionEditorial ?? null) !== actual.observacionEditorial ||
    (nuevo.dialogo?.respuestaNamtrik ?? null) !== actual.respuestaNamtrik ||
    (nuevo.dialogo?.respuestaNamtrikContexto ?? null) !== actual.respuestaNamtrikContexto ||
    (nuevo.dialogo?.respuestaEspanolGlosa ?? null) !== actual.respuestaEspanolGlosa ||
    (nuevo.dialogo?.respuestaEspanolExplicacion ?? null) !== actual.respuestaEspanolExplicacion
  ) {
    return true;
  }

  return serializarFormas(nuevo.formas) !== serializarFormas(actual.formas);
}

export function construirPlanLexico(
  archivo: LexicoArchivo,
  nodosActivos: ReadonlyMap<string, NodoTaxonomicoRef>,
  sentidosExistentes: ReadonlyMap<string, SentidoExistenteSnapshot>,
  opciones: OpcionesPlanLexico = {},
): PlanLexicoResultado {
  const forzarRatificados = opciones.forzarRatificados ?? false;
  const errores: string[] = [];
  const accionesDescripciones: AccionDescripcionNodo[] = [];
  const accionesSentidos: AccionSentido[] = [];
  const sentidosRatificadosProtegidos: string[] = [];
  const sentidosEditadosPorUsuario: SentidoEditadoPorUsuario[] = [];
  const formasExcedentesConMedios: FormaExcedenteConMedios[] = [];
  const codigosSentidosVistos = new Set<string>();

  for (const desc of archivo.descripcionesNodos) {
    const nodo = nodosActivos.get(desc.nodoCodigo);
    if (!nodo) {
      errores.push(`nodo taxonómico inexistente para descripción: ${desc.nodoCodigo}`);
      continue;
    }

    const nuevoNamtrik = desc.namtrikDescripcion ?? nodo.namtrikDescripcion;
    const nuevoEspanol = desc.espanolDescripcion ?? nodo.espanolDescripcion;
    const cambio =
      nuevoNamtrik !== nodo.namtrikDescripcion || nuevoEspanol !== nodo.espanolDescripcion;

    accionesDescripciones.push({
      tipo: cambio ? 'actualizar' : 'sin_cambios',
      nodoId: nodo.id,
      nivel: nodo.nivel,
      descripcion: desc,
    });
  }

  for (const sentido of archivo.sentidos) {
    if (codigosSentidosVistos.has(sentido.codigo)) {
      errores.push(`código de sentido duplicado en archivo: ${sentido.codigo}`);
      continue;
    }
    codigosSentidosVistos.add(sentido.codigo);

    const nodo = nodosActivos.get(sentido.nodoCodigo);
    if (!nodo) {
      errores.push(
        `nodo taxonómico inexistente (${sentido.nodoCodigo}) referenciado por sentido ${sentido.codigo}`,
      );
      continue;
    }

    const existente = sentidosExistentes.get(sentido.codigo);
    if (!existente) {
      accionesSentidos.push({
        tipo: 'crear',
        nodoId: nodo.id,
        nivelNodo: nodo.nivel,
        sentido,
      });
      continue;
    }

    const hayCambio = sentidoCambio(sentido, existente);
    if (!hayCambio) {
      accionesSentidos.push({
        tipo: 'sin_cambios',
        sentidoExistenteId: existente.id,
        nodoId: nodo.id,
        nivelNodo: nodo.nivel,
        sentido,
      });
      continue;
    }

    const estadoActual = existente.estado ?? 'borrador';
    if (existente.ultimoEditorId !== null && existente.ultimoEditorId !== undefined) {
      sentidosEditadosPorUsuario.push({
        codigo: sentido.codigo,
        ultimoEditorId: existente.ultimoEditorId,
        estado: estadoActual,
      });
    }

    if (estadoActual === 'ratificado' && !forzarRatificados) {
      sentidosRatificadosProtegidos.push(sentido.codigo);
      accionesSentidos.push({
        tipo: 'protegido_ratificado',
        sentidoExistenteId: existente.id,
        nodoId: nodo.id,
        nivelNodo: nodo.nivel,
        sentido,
      });
      continue;
    }

    // Spec 019 R-006: detectar formas excedentes que tengan medios_culturales.forma_id vinculados
    if (existente.formasExistentes && existente.formasExistentes.length > 0) {
      const ordenesNuevos = new Set(sentido.formas.map((f) => f.orden));
      for (const fExist of existente.formasExistentes) {
        if (!ordenesNuevos.has(fExist.orden) && fExist.mediosCount > 0) {
          formasExcedentesConMedios.push({
            codigo: sentido.codigo,
            formaId: fExist.id,
            orden: fExist.orden,
            mediosCount: fExist.mediosCount,
          });
        }
      }
    }

    accionesSentidos.push({
      tipo: 'actualizar',
      sentidoExistenteId: existente.id,
      nodoId: nodo.id,
      nivelNodo: nodo.nivel,
      sentido,
    });
  }

  return {
    errores,
    accionesDescripciones,
    accionesSentidos,
    sentidosRatificadosProtegidos,
    sentidosEditadosPorUsuario,
    formasExcedentesConMedios,
    resumenSentidos: {
      crear: accionesSentidos.filter((a) => a.tipo === 'crear').length,
      actualizar: accionesSentidos.filter((a) => a.tipo === 'actualizar').length,
      sinCambios: accionesSentidos.filter((a) => a.tipo === 'sin_cambios').length,
      protegidosRatificados: sentidosRatificadosProtegidos.length,
    },
    resumenDescripciones: {
      actualizar: accionesDescripciones.filter((a) => a.tipo === 'actualizar').length,
      sinCambios: accionesDescripciones.filter((a) => a.tipo === 'sin_cambios').length,
    },
  };
}
