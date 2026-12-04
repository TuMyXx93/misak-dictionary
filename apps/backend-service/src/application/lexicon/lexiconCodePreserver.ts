/**
 * Reconciliación determinista de códigos estables (`--preserve-codes-from`) y
 * preservación de sentidos ausentes/truncados (`--preserve-missing`) (Spec 019 R-004, R-006).
 *
 * Impide que reordenamientos o inserciones de filas en el `.xlsm` desplacen códigos
 * históricos (`SentidoLexico.codigo`) vinculados a `MedioCultural` o ratificaciones.
 */

import { normalizarNamtrik } from '../../shared/utils/namtrik.js';
import type {
  DescripcionNodoArchivo,
  LexicoArchivo,
  SentidoLexicoArchivo,
} from './lexiconSchema.js';

export interface OpcionesReconciliacionCodigos {
  /** Preserva intactos los sentidos presentes en `previo` pero ausentes en `nuevo` (D1). */
  preservarAusentes?: boolean | undefined;
  /** Códigos retirados explícitamente por deduplicación (`R-008`) que NO deben preservarse. */
  codigosRetirados?: ReadonlySet<string> | undefined;
}

export interface ReporteReconciliacionCodigos {
  codigosPreservados: number;
  codigosNuevos: number;
  sentidosAusentesPreservados: number;
  sentidosRetiradosOmitidos: number;
  descripcionesPreservadas: number;
}

function normalizarClaveTexto(texto: string): string {
  return normalizarNamtrik(texto)
    .valor.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ɵ]+/g, ' ')
    .trim();
}

function normalizarLemas(sentido: SentidoLexicoArchivo): string[] {
  return sentido.formas.map((f) => {
    const base = normalizarClaveTexto(f.lema);
    return f.acepcionHomonima !== undefined ? `${base}#${f.acepcionHomonima}` : base;
  });
}

function normalizarLemasSinHomonimo(sentido: SentidoLexicoArchivo): string[] {
  return sentido.formas.map((f) => normalizarClaveTexto(f.lema));
}

function firmaExacta(sentido: SentidoLexicoArchivo): string {
  return normalizarLemas(sentido).join('|');
}

function firmaConjunto(sentido: SentidoLexicoArchivo): string {
  return [...new Set(normalizarLemasSinHomonimo(sentido))].sort().join('|');
}

function normalizarClaveCompacta(texto: string): string {
  return normalizarClaveTexto(texto).replace(/\s+/g, '');
}

function normalizarLemasCompactos(sentido: SentidoLexicoArchivo): string[] {
  return sentido.formas.map((f) => {
    const base = normalizarClaveCompacta(f.lema);
    return f.acepcionHomonima !== undefined ? `${base}${f.acepcionHomonima}` : base;
  });
}

function firmaCompacta(sentido: SentidoLexicoArchivo): string {
  return normalizarLemasCompactos(sentido).join('|');
}

function normalizarGlosaBase(glosa: string): string {
  const sinParen = glosa.split('(')[0] ?? glosa;
  return normalizarClaveTexto(sinParen);
}

function distanciaEdicion(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j] ?? 0;
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min((dp[j] ?? 0) + 1, (dp[j - 1] ?? 0) + 1, prev + costo);
      prev = temp;
    }
  }
  return dp[b.length] ?? 3;
}

function extraerNumeroSecuencia(codigo: string): number {
  const m = /\.[ED](\d+)$/.exec(codigo);
  return m?.[1] ? Number(m[1]) : 0;
}

function extraerPrefijoTipo(codigo: string): 'E' | 'D' {
  return /\.D\d+$/.test(codigo) ? 'D' : 'E';
}

/**
 * Empareja sentidos de `nuevo` contra `previo` por `(nodoCodigo, tipo)` conservando el
 * `codigo` histórico, asigna `max + 1` solo a altas nuevas y preserva opcionalmente los
 * sentidos ausentes en `nuevo` (excepto los declarados en `codigosRetirados`).
 */
export function reconciliarCodigosYPreservarAusentes(
  nuevo: LexicoArchivo,
  previo: LexicoArchivo,
  opciones: OpcionesReconciliacionCodigos = {},
): {
  lexico: LexicoArchivo;
  reporte: ReporteReconciliacionCodigos;
} {
  const preservarAusentes = opciones.preservarAusentes ?? false;
  const codigosRetirados = opciones.codigosRetirados ?? new Set<string>();

  // Agrupar sentidos previos por nodo + tipo
  const previosPorGrupo = new Map<string, SentidoLexicoArchivo[]>();
  const maxSecuenciaPorGrupo = new Map<string, number>();

  for (const s of previo.sentidos) {
    const prefijo = extraerPrefijoTipo(s.codigo);
    const claveGrupo = `${s.nodoCodigo}::${prefijo}`;
    const lista = previosPorGrupo.get(claveGrupo) ?? [];
    lista.push(s);
    previosPorGrupo.set(claveGrupo, lista);

    const seq = extraerNumeroSecuencia(s.codigo);
    const maxActual = maxSecuenciaPorGrupo.get(claveGrupo) ?? 0;
    if (seq > maxActual) {
      maxSecuenciaPorGrupo.set(claveGrupo, seq);
    }
  }

  const codigosPreviosEmparejados = new Set<string>();
  const asignaciones = new Map<number, string>();
  let codigosPreservados = 0;
  let codigosNuevos = 0;

  const disponiblesDeGrupo = (claveGrupo: string): SentidoLexicoArchivo[] =>
    (previosPorGrupo.get(claveGrupo) ?? []).filter(
      (p) => !codigosPreviosEmparejados.has(p.codigo) && !codigosRetirados.has(p.codigo),
    );

  // Pasada 1: coincidencia exacta de lemas ordenados (incluyendo homónimo) dentro del mismo nodo
  for (const [idx, s] of nuevo.sentidos.entries()) {
    const prefijo = s.tipo === 'dialogico' ? 'D' : 'E';
    const claveGrupo = `${s.nodoCodigo}::${prefijo}`;
    const firma = firmaExacta(s);
    const candidatos = disponiblesDeGrupo(claveGrupo).filter((p) => firmaExacta(p) === firma);
    if (candidatos.length === 1 && candidatos[0]) {
      asignaciones.set(idx, candidatos[0].codigo);
      codigosPreviosEmparejados.add(candidatos[0].codigo);
      codigosPreservados += 1;
    } else if (candidatos.length > 1) {
      const glosaNorm = normalizarClaveTexto(s.espanolGlosa);
      const porGlosa =
        candidatos.find((p) => normalizarClaveTexto(p.espanolGlosa) === glosaNorm) ?? candidatos[0];
      if (porGlosa) {
        asignaciones.set(idx, porGlosa.codigo);
        codigosPreviosEmparejados.add(porGlosa.codigo);
        codigosPreservados += 1;
      }
    }
  }

  // Pasada 2: mismo conjunto de lemas normalizados (sin homónimo) o coincidencia de lema principal
  for (const [idx, s] of nuevo.sentidos.entries()) {
    if (asignaciones.has(idx)) continue;
    const prefijo = s.tipo === 'dialogico' ? 'D' : 'E';
    const claveGrupo = `${s.nodoCodigo}::${prefijo}`;
    const disponibles = disponiblesDeGrupo(claveGrupo);
    if (disponibles.length === 0) continue;

    const conjunto = firmaConjunto(s);
    let candidato = disponibles.find((p) => firmaConjunto(p) === conjunto);

    if (!candidato) {
      const lemasNuevo = new Set(normalizarLemasSinHomonimo(s));
      const conSolapamiento = disponibles.filter((p) =>
        normalizarLemasSinHomonimo(p).some((l) => lemasNuevo.has(l)),
      );
      if (conSolapamiento.length === 1) {
        candidato = conSolapamiento[0];
      } else if (conSolapamiento.length > 1) {
        const glosaNorm = normalizarClaveTexto(s.espanolGlosa);
        candidato = conSolapamiento.find((p) => normalizarClaveTexto(p.espanolGlosa) === glosaNorm);
      }
    }

    if (candidato) {
      asignaciones.set(idx, candidato.codigo);
      codigosPreviosEmparejados.add(candidato.codigo);
      codigosPreservados += 1;
    }
  }

  // Pasada 2.5: coincidencia compacta sin espacios (resuelve compuestos separados "Pɵshikkɵtsɵ" ↔ "Pɵshik kɵtsɵ" y homónimos "Israp1" ↔ "Israp 1")
  for (const [idx, s] of nuevo.sentidos.entries()) {
    if (asignaciones.has(idx)) continue;
    const prefijo = s.tipo === 'dialogico' ? 'D' : 'E';
    const claveGrupo = `${s.nodoCodigo}::${prefijo}`;
    const disponibles = disponiblesDeGrupo(claveGrupo);
    if (disponibles.length === 0) continue;

    const compacta = firmaCompacta(s);
    const porCompacta = disponibles.filter((p) => firmaCompacta(p) === compacta);
    if (porCompacta.length === 1 && porCompacta[0]) {
      asignaciones.set(idx, porCompacta[0].codigo);
      codigosPreviosEmparejados.add(porCompacta[0].codigo);
      codigosPreservados += 1;
    }
  }

  // Pasada 3: coincidencia única por glosa base, distancia ortográfica <= 1 o prefijo de lema + palabra clave compartida
  for (const [idx, s] of nuevo.sentidos.entries()) {
    if (asignaciones.has(idx)) continue;
    const prefijo = s.tipo === 'dialogico' ? 'D' : 'E';
    const claveGrupo = `${s.nodoCodigo}::${prefijo}`;
    const disponibles = disponiblesDeGrupo(claveGrupo);
    if (disponibles.length === 0) continue;

    const glosaNorm = normalizarGlosaBase(s.espanolGlosa);
    if (glosaNorm) {
      const porGlosa = disponibles.filter((p) => normalizarGlosaBase(p.espanolGlosa) === glosaNorm);
      if (porGlosa.length === 1 && porGlosa[0]) {
        asignaciones.set(idx, porGlosa[0].codigo);
        codigosPreviosEmparejados.add(porGlosa[0].codigo);
        codigosPreservados += 1;
        continue;
      }
    }

    const lemaNuevoCompacto = normalizarLemasCompactos(s)[0] ?? '';
    if (lemaNuevoCompacto.length >= 4) {
      const porDistancia = disponibles.filter((p) => {
        const lemaPrev = normalizarLemasCompactos(p)[0] ?? '';
        return lemaPrev.length >= 4 && distanciaEdicion(lemaNuevoCompacto, lemaPrev) <= 1;
      });
      if (porDistancia.length === 1 && porDistancia[0]) {
        asignaciones.set(idx, porDistancia[0].codigo);
        codigosPreviosEmparejados.add(porDistancia[0].codigo);
        codigosPreservados += 1;
        continue;
      }
    }

    const lemaNuevoTexto = normalizarClaveTexto(s.formas[0]?.lema ?? '');
    const palabrasGlosaNuevo = new Set(
      normalizarClaveTexto(`${s.espanolGlosa} ${s.espanolExplicacion ?? ''}`)
        .split(' ')
        .filter((w) => w.length >= 5),
    );
    const porPrefijo = disponibles.filter((p) => {
      const lemaPrevTexto = normalizarClaveTexto(p.formas[0]?.lema ?? '');
      if (lemaPrevTexto.length < 4 || !lemaNuevoTexto.startsWith(`${lemaPrevTexto} `)) {
        return false;
      }
      const palabrasPrev = normalizarClaveTexto(
        `${p.espanolGlosa} ${p.espanolExplicacion ?? ''}`,
      ).split(' ');
      return palabrasPrev.some((w) => w.length >= 5 && palabrasGlosaNuevo.has(w));
    });
    if (porPrefijo.length === 1 && porPrefijo[0]) {
      asignaciones.set(idx, porPrefijo[0].codigo);
      codigosPreviosEmparejados.add(porPrefijo[0].codigo);
      codigosPreservados += 1;
    }
  }

  // Construir sentidos del nuevo archivo preservando códigos o asignando max + 1
  const sentidosResultantes: SentidoLexicoArchivo[] = [];
  const contadoresPosicion = new Map<string, number>();

  for (const [idx, s] of nuevo.sentidos.entries()) {
    const prefijo = s.tipo === 'dialogico' ? 'D' : 'E';
    const claveGrupo = `${s.nodoCodigo}::${prefijo}`;
    let codigoFinal = asignaciones.get(idx);

    if (!codigoFinal) {
      const siguiente = (maxSecuenciaPorGrupo.get(claveGrupo) ?? 0) + 1;
      maxSecuenciaPorGrupo.set(claveGrupo, siguiente);
      codigoFinal = `${s.nodoCodigo}.${prefijo}${String(siguiente).padStart(3, '0')}`;
      codigosNuevos += 1;
    }

    const pos = (contadoresPosicion.get(s.nodoCodigo) ?? 0) + 1;
    contadoresPosicion.set(s.nodoCodigo, pos);
    sentidosResultantes.push({
      ...s,
      codigo: codigoFinal,
      posicion: pos,
    });
  }

  // Preservar sentidos ausentes/truncados de `previo` (excepto retirados explícitos)
  let sentidosAusentesPreservados = 0;
  let sentidosRetiradosOmitidos = 0;

  if (preservarAusentes) {
    for (const sPrev of previo.sentidos) {
      if (codigosPreviosEmparejados.has(sPrev.codigo)) {
        continue;
      }
      if (codigosRetirados.has(sPrev.codigo)) {
        sentidosRetiradosOmitidos += 1;
        continue;
      }
      const pos = (contadoresPosicion.get(sPrev.nodoCodigo) ?? 0) + 1;
      contadoresPosicion.set(sPrev.nodoCodigo, pos);
      sentidosResultantes.push({
        ...sPrev,
        posicion: pos,
      });
      sentidosAusentesPreservados += 1;
    }
  }

  // Preservar descripciones de nodos que estaban en previo pero ausentes en nuevo (ej. C1.S6)
  const descripcionesPorNodo = new Map<string, DescripcionNodoArchivo>();
  for (const d of nuevo.descripcionesNodos) {
    descripcionesPorNodo.set(d.nodoCodigo, d);
  }
  let descripcionesPreservadas = 0;
  if (preservarAusentes) {
    for (const dPrev of previo.descripcionesNodos) {
      if (!descripcionesPorNodo.has(dPrev.nodoCodigo)) {
        descripcionesPorNodo.set(dPrev.nodoCodigo, dPrev);
        descripcionesPreservadas += 1;
      }
    }
  }

  return {
    lexico: {
      ...nuevo,
      descripcionesNodos: [...descripcionesPorNodo.values()],
      sentidos: sentidosResultantes,
    },
    reporte: {
      codigosPreservados,
      codigosNuevos,
      sentidosAusentesPreservados,
      sentidosRetiradosOmitidos,
      descripcionesPreservadas,
    },
  };
}
