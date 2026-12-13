/**
 * Lector OOXML de solo lectura para libros .xlsm/.xlsx (Spec 019 R-001, R-002).
 *
 * Garantías:
 *  - Lee únicamente entradas `.xml` y `.rels` del paquete ZIP mediante `node:zlib`,
 *    ignorando explícitamente `vbaProject.bin` y cualquier binario/macro.
 *  - Resuelve hojas y comentarios vía `xl/_rels/workbook.xml.rels` y
 *    `xl/worksheets/_rels/<hoja>.rels` sin asumir `sheet${idx+1}.xml`.
 *  - Prioriza comentarios encadenados (`threadedComments`) sobre espejos legados
 *    (`[Comentario encadenado]` / mismo `xr:uid`) para evitar desfases como `A165` vs `A174`.
 *  - Consolida rangos `<mergeCells>` verticales sobre la Columna A (ej. `5 TUSRMERA!A140:A141`
 *    `Takal`, `2 YATUL !A32:A35` `Cosechar 1..4` y continuaciones de `SALUDOS`).
 *  - Limpia `U+00A0` (NBSP), normaliza saltos de línea y colapsa espacios dobles/extremos.
 */

import { posix } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type { FilaHojaCruda, HojaCruda } from './lexiconParser.js';

export interface RelacionOoxml {
  id: string;
  type: string;
  target: string;
}

export interface RangoFusion {
  colInicio: string;
  filaInicio: number;
  colFin: string;
  filaFin: number;
}

export function limpiarTextoCelda(valor: string): string {
  return valor
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((linea) => linea.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((linea) => linea.length > 0)
    .join('\n')
    .trim();
}

export function decodificarEntidadesXml(texto: string): string {
  return texto
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Extrae únicamente archivos `.xml` y `.rels` de un contenedor ZIP (.xlsm / .xlsx).
 * Nunca lee ni evalúa `xl/vbaProject.bin` ni ningún binario.
 */
export function leerEntradasZip(buffer: Buffer): Map<string, string> {
  const entradas = new Map<string, string>();

  // Localizar End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Archivo ZIP/XLSM inválido: no se encontró el directorio central');
  }

  const totalEntradas = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  let ptr = cdOffset;
  for (let i = 0; i < totalEntradas; i++) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) {
      break;
    }
    const metodo = buffer.readUInt16LE(ptr + 10);
    const tamComprimido = buffer.readUInt32LE(ptr + 20);
    const lenNombre = buffer.readUInt16LE(ptr + 28);
    const lenExtra = buffer.readUInt16LE(ptr + 30);
    const lenComentario = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);

    const nombre = buffer.subarray(ptr + 46, ptr + 46 + lenNombre).toString('utf8');
    ptr += 46 + lenNombre + lenExtra + lenComentario;

    if (!nombre.endsWith('.xml') && !nombre.endsWith('.rels')) {
      continue;
    }

    const localLenNombre = buffer.readUInt16LE(localHeaderOffset + 26);
    const localLenExtra = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localLenNombre + localLenExtra;
    const rawSlice = buffer.subarray(dataStart, dataStart + tamComprimido);

    const descomprimido = metodo === 0 ? rawSlice : inflateRawSync(rawSlice);
    entradas.set(nombre, descomprimido.toString('utf8'));
  }

  return entradas;
}

export function resolverRutaRelativaZip(baseDir: string, target: string): string {
  if (target.startsWith('/')) {
    return target.slice(1);
  }
  return posix.normalize(posix.join(baseDir, target));
}

export function parsearRelacionesXml(relsXml: string | undefined): Map<string, RelacionOoxml> {
  const mapa = new Map<string, RelacionOoxml>();
  if (!relsXml) {
    return mapa;
  }
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const attrs = m[1] ?? '';
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const type = /\bType="([^"]+)"/.exec(attrs)?.[1] ?? '';
    const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && target) {
      mapa.set(id, { id, type, target: decodificarEntidadesXml(target) });
    }
  }
  return mapa;
}

export interface SharedStringDetallado {
  plain: string;
  formatted: string;
}

const REGEX_RUN_OOXML = /<r(?:\s[^>]*)?>([\s\S]*?)<\/r>/g;
const REGEX_RPR_OOXML = /<rPr\b[^>]*>([\s\S]*?)<\/rPr>/;
const REGEX_TEXT_OOXML = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
const REGEX_ALFANUM = /[\p{L}\p{N}]/u;

function tieneFormatoInlineActivo(rPrXml: string, tag: 'b' | 'i'): boolean {
  const regexTag = new RegExp(`<(?:[a-zA-Z_]+:)?${tag}(?=\\s|\\/|>)([^>]*)\\/?>`);
  const match = regexTag.exec(rPrXml);
  if (!match) {
    return false;
  }
  const attrs = match[1] ?? '';
  return !/\bval\s*=\s*["']?(?:0|false)["']?/i.test(attrs);
}

const REGEX_ABREV_CON_PUNTO = /\b(?:sp|spp|cf|var|subsp|aff|s|v|adj|adv|interj)\.$/i;

function tieneParentesisEnvolventes(texto: string): boolean {
  if (!texto.startsWith('(') || !texto.endsWith(')')) {
    return false;
  }
  let depth = 0;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    if (depth === 0 && i < texto.length - 1) {
      return false;
    }
    if (depth < 0) {
      return false;
    }
  }
  return depth === 0;
}

function envolverRunConFormato(text: string, bold: boolean, italic: boolean): string {
  if ((!bold && !italic) || !REGEX_ALFANUM.test(text)) {
    return text;
  }
  let lead = /^([\s,;:]+)/.exec(text)?.[1] ?? '';
  const withoutLead = text.slice(lead.length);
  let trail = /([\s,;:]+)$/.exec(withoutLead)?.[1] ?? '';
  let core = trail ? withoutLead.slice(0, -trail.length) : withoutLead;

  const terminalMatch = /([.!?]+)$/.exec(core);
  if (terminalMatch?.[1] && !REGEX_ABREV_CON_PUNTO.test(core)) {
    trail = `${terminalMatch[1]}${trail}`;
    core = core.slice(0, -terminalMatch[1].length);
  }

  if (tieneParentesisEnvolventes(core)) {
    lead = `${lead}(`;
    trail = `)${trail}`;
    core = core.slice(1, -1);
  } else if (core.startsWith('(') && !core.slice(1).includes(')')) {
    lead = `${lead}(`;
    core = core.slice(1);
  } else if (core.endsWith(')') && !core.slice(0, -1).includes('(')) {
    trail = `)${trail}`;
    core = core.slice(0, -1);
  }

  if (!core || !REGEX_ALFANUM.test(core)) {
    return text;
  }
  if (bold && italic) {
    return `${lead}**_${core}_**${trail}`;
  }
  if (bold) {
    return `${lead}**${core}**${trail}`;
  }
  return `${lead}_${core}_${trail}`;
}

function extraerTextoInlineDeBloque(bloqueXml: string): SharedStringDetallado {
  const runs: { text: string; bold: boolean; italic: boolean }[] = [];
  for (const matchRun of bloqueXml.matchAll(REGEX_RUN_OOXML)) {
    const runXml = matchRun[1] ?? '';
    const rPrXml = REGEX_RPR_OOXML.exec(runXml)?.[1] ?? '';
    const bold = rPrXml ? tieneFormatoInlineActivo(rPrXml, 'b') : false;
    const italic = rPrXml ? tieneFormatoInlineActivo(rPrXml, 'i') : false;
    const partes: string[] = [];
    for (const matchT of runXml.matchAll(REGEX_TEXT_OOXML)) {
      partes.push(decodificarEntidadesXml(matchT[1] ?? ''));
    }
    const text = partes.join('');
    if (text) {
      runs.push({ text, bold, italic });
    }
  }

  if (runs.length === 0) {
    const partes: string[] = [];
    for (const matchT of bloqueXml.matchAll(REGEX_TEXT_OOXML)) {
      partes.push(decodificarEntidadesXml(matchT[1] ?? ''));
    }
    const plain = partes.join('');
    return { plain, formatted: plain };
  }

  const merged: { text: string; bold: boolean; italic: boolean }[] = [];
  for (const run of runs) {
    const prev = merged[merged.length - 1];
    if (prev && prev.bold === run.bold && prev.italic === run.italic) {
      prev.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }

  const plain = merged.map((r) => r.text).join('');
  const formatted = merged.map((r) => envolverRunConFormato(r.text, r.bold, r.italic)).join('');
  return { plain, formatted };
}

export function parsearSharedStringsDetallado(xml: string): SharedStringDetallado[] {
  const resultado: SharedStringDetallado[] = [];
  const regexSi = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  for (const matchSi of xml.matchAll(regexSi)) {
    resultado.push(extraerTextoInlineDeBloque(matchSi[1] ?? ''));
  }
  return resultado;
}

export function parsearSharedStrings(xml: string): string[] {
  return parsearSharedStringsDetallado(xml).map((entry) => entry.plain);
}

export function detectarEstilosAmarillos(stylesXml: string): Set<string> {
  const fillIdsAmarillos = new Set<string>();
  const bloqueFills = /<fills\b[^>]*>([\s\S]*?)<\/fills>/.exec(stylesXml)?.[1] ?? '';
  let fillIdx = 0;
  for (const matchFill of bloqueFills.matchAll(/<fill\b[^>]*>([\s\S]*?)<\/fill>/g)) {
    const contenidoFill = matchFill[1] ?? '';
    if (/rgb="[0-9A-F]{2}FFFF00"/i.test(contenidoFill)) {
      fillIdsAmarillos.add(String(fillIdx));
    }
    fillIdx += 1;
  }

  const styleIdsAmarillos = new Set<string>();
  const bloqueCellXfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? '';
  let xfIdx = 0;
  for (const matchXf of bloqueCellXfs.matchAll(/<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/g)) {
    const attrs = matchXf[1] ?? '';
    const fillId = /fillId="(\d+)"/.exec(attrs)?.[1];
    if (fillId && fillIdsAmarillos.has(fillId)) {
      styleIdsAmarillos.add(String(xfIdx));
    }
    xfIdx += 1;
  }

  return styleIdsAmarillos;
}

export function extraerComentariosDeHoja(
  threadedXml: string | undefined,
  commentsXml: string | undefined,
): Map<number, string> {
  const mapa = new Map<number, string>();
  const idsEncadenados = new Set<string>();

  if (threadedXml) {
    for (const m of threadedXml.matchAll(
      /<threadedComment\b([^>]*)>[\s\S]*?<text>([\s\S]*?)<\/text>/g,
    )) {
      const attrs = m[1] ?? '';
      const fila = Number(/\bref="[A-Z]+(\d+)"/.exec(attrs)?.[1] ?? '0');
      const id = /\bid="([^"]+)"/.exec(attrs)?.[1];
      if (id) {
        idsEncadenados.add(id.toUpperCase());
      }
      const texto = limpiarTextoCelda(decodificarEntidadesXml(m[2] ?? ''));
      if (fila && texto) {
        const previo = mapa.get(fila);
        mapa.set(fila, previo ? `${previo} | ${texto}` : texto);
      }
    }
  }

  if (commentsXml) {
    for (const m of commentsXml.matchAll(/<comment\b([^>]*)>[\s\S]*?<text>([\s\S]*?)<\/text>/g)) {
      const attrs = m[1] ?? '';
      const fila = Number(/\bref="[A-Z]+(\d+)"/.exec(attrs)?.[1] ?? '0');
      const uid = /\bxr:uid="([^"]+)"/.exec(attrs)?.[1];
      if (uid && idsEncadenados.has(uid.toUpperCase())) {
        // Espejo legado de un comentario encadenado (evita desfase A165 vs A174)
        continue;
      }
      const crudo = decodificarEntidadesXml((m[2] ?? '').replace(/<[^>]+>/g, ''));
      if (/\[(?:Comentario encadenado|Threaded comment)\]/i.test(crudo)) {
        continue;
      }
      const texto = limpiarTextoCelda(crudo);
      if (fila && texto && !mapa.has(fila)) {
        mapa.set(fila, texto);
      }
    }
  }

  return mapa;
}

export function parsearMergeCells(sheetXml: string): RangoFusion[] {
  const rangos: RangoFusion[] = [];
  for (const m of sheetXml.matchAll(/<mergeCell\b[^>]*\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) {
    const colInicio = m[1];
    const filaInicio = Number(m[2]);
    const colFin = m[3];
    const filaFin = Number(m[4]);
    if (colInicio && colFin && filaInicio > 0 && filaFin >= filaInicio) {
      rangos.push({ colInicio, filaInicio, colFin, filaFin });
    }
  }
  return rangos;
}

/**
 * Consolida fusiones verticales que abarcan la Columna A (`A<r1>:A<r2>` con r2 > r1).
 * Las columnas presentes en filas de continuación (`r1+1..r2`) se anexan a la fila ancla `r1`
 * sin crear entradas huérfanas ni descartar notas culturales o definiciones.
 */
export function consolidarFusionesVerticales(
  filas: FilaHojaCruda[],
  fusiones: RangoFusion[],
): FilaHojaCruda[] {
  const fusionesColA = fusiones.filter(
    (f) => f.colInicio === 'A' && f.colFin === 'A' && f.filaFin > f.filaInicio,
  );
  if (fusionesColA.length === 0) {
    return filas;
  }

  const porNumero = new Map<number, FilaHojaCruda>();
  for (const fila of filas) {
    porNumero.set(fila.numeroFila, {
      ...fila,
      columnas: { ...fila.columnas },
    });
  }

  const filasAbsorbidas = new Set<number>();

  for (const rango of fusionesColA) {
    const ancla = porNumero.get(rango.filaInicio);
    if (!ancla) {
      continue;
    }

    for (let num = rango.filaInicio + 1; num <= rango.filaFin; num++) {
      const continuacion = porNumero.get(num);
      if (!continuacion) {
        continue;
      }
      filasAbsorbidas.add(num);

      const tieneFormatoMerge = Boolean(
        ancla.columnasFormateadas || continuacion.columnasFormateadas,
      );
      const formateadasMerge = tieneFormatoMerge
        ? { ...ancla.columnas, ...ancla.columnasFormateadas }
        : undefined;

      for (const [col, val] of Object.entries(continuacion.columnas)) {
        if (!val) continue;
        const existente = ancla.columnas[col];
        ancla.columnas[col] = existente ? `${existente}\n${val}` : val;
        if (formateadasMerge) {
          const valFmt = continuacion.columnasFormateadas?.[col] ?? val;
          const existenteFmt = formateadasMerge[col];
          formateadasMerge[col] = existenteFmt ? `${existenteFmt}\n${valFmt}` : valFmt;
        }
      }

      if (formateadasMerge) {
        ancla.columnasFormateadas = formateadasMerge;
      }

      if (continuacion.resaltadoAmarillo) {
        ancla.resaltadoAmarillo = true;
      }
      if (continuacion.comentarioExcel) {
        ancla.comentarioExcel = ancla.comentarioExcel
          ? `${ancla.comentarioExcel} | ${continuacion.comentarioExcel}`
          : continuacion.comentarioExcel;
      }
    }
  }

  return filas
    .filter((f) => !filasAbsorbidas.has(f.numeroFila))
    .map((f) => porNumero.get(f.numeroFila) ?? f);
}

/**
 * Parsea todas las hojas del libro OOXML desde las entradas ZIP ya descomprimidas.
 */
export function parsearHojasDesdeZip(entradas: Map<string, string>): HojaCruda[] {
  const sharedStrings = parsearSharedStringsDetallado(entradas.get('xl/sharedStrings.xml') ?? '');
  const estilosAmarillos = detectarEstilosAmarillos(entradas.get('xl/styles.xml') ?? '');
  const workbookRels = parsearRelacionesXml(entradas.get('xl/_rels/workbook.xml.rels'));
  const workbookXml = entradas.get('xl/workbook.xml') ?? '';

  const definicionesHojas: Array<{ nombre: string; rutaSheet: string }> = [];
  let indiceFallback = 0;

  for (const m of workbookXml.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    indiceFallback += 1;
    const attrs = m[1] ?? '';
    const nombreRaw = /\bname="([^"]+)"/.exec(attrs)?.[1];
    if (!nombreRaw) continue;
    const nombre = decodificarEntidadesXml(nombreRaw);
    const relId = /\br:id="([^"]+)"/.exec(attrs)?.[1];
    const rel = relId ? workbookRels.get(relId) : undefined;
    const rutaSheet = rel
      ? resolverRutaRelativaZip('xl', rel.target)
      : `xl/worksheets/sheet${indiceFallback}.xml`;
    definicionesHojas.push({ nombre, rutaSheet });
  }

  const hojas: HojaCruda[] = [];

  for (const { nombre, rutaSheet } of definicionesHojas) {
    const sheetXml = entradas.get(rutaSheet) ?? '';
    const sheetDir = posix.dirname(rutaSheet);
    const sheetBase = posix.basename(rutaSheet);
    const sheetRelsPath = posix.join(sheetDir, '_rels', `${sheetBase}.rels`);
    const sheetRels = parsearRelacionesXml(entradas.get(sheetRelsPath));

    let threadedXml: string | undefined;
    let commentsXml: string | undefined;
    for (const rel of sheetRels.values()) {
      if (rel.type.endsWith('/threadedComment')) {
        threadedXml = entradas.get(resolverRutaRelativaZip(sheetDir, rel.target));
      } else if (rel.type.endsWith('/comments')) {
        commentsXml = entradas.get(resolverRutaRelativaZip(sheetDir, rel.target));
      }
    }
    const comentarios = extraerComentariosDeHoja(threadedXml, commentsXml);
    const fusiones = parsearMergeCells(sheetXml);

    const filasCrudas: FilaHojaCruda[] = [];

    for (const matchRow of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const rowAttrs = matchRow[1] ?? '';
      const rowBody = matchRow[2] ?? '';
      const numeroFila = Number(/\br="(\d+)"/.exec(rowAttrs)?.[1] ?? '0');
      const columnas: Record<string, string> = {};
      const columnasFormateadas: Record<string, string> = {};
      let tieneFormatoInline = false;
      let resaltadoAmarillo = false;

      for (const matchCell of rowBody.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const cellAttrs = matchCell[1] ?? '';
        const cellBody = matchCell[2] ?? '';
        const ref = /\br="([A-Z]+)\d+"/.exec(cellAttrs)?.[1];
        if (!ref) continue;

        const styleId = /\bs="(\d+)"/.exec(cellAttrs)?.[1];
        if (styleId && estilosAmarillos.has(styleId)) {
          resaltadoAmarillo = true;
        }

        const cellType = /\bt="([^"]+)"/.exec(cellAttrs)?.[1];
        const rawV = /<v>([\s\S]*?)<\/v>/.exec(cellBody)?.[1] ?? '';
        let valor = '';
        let valorFormateado = '';
        if (cellType === 's' && rawV !== '') {
          const entry = sharedStrings[Number(rawV)];
          valor = entry?.plain ?? '';
          valorFormateado = entry?.formatted ?? valor;
        } else if (cellType === 'inlineStr') {
          const entry = extraerTextoInlineDeBloque(cellBody);
          valor = entry.plain;
          valorFormateado = entry.formatted;
        } else {
          valor = decodificarEntidadesXml(rawV);
          valorFormateado = valor;
        }

        const limpio = limpiarTextoCelda(valor);
        if (limpio) {
          columnas[ref] = limpio;
          const limpioFormateado = limpiarTextoCelda(valorFormateado);
          if (limpioFormateado && limpioFormateado !== limpio) {
            columnasFormateadas[ref] = limpioFormateado;
            tieneFormatoInline = true;
          }
        }
      }

      if (Object.keys(columnas).length > 0) {
        const filaObj: FilaHojaCruda = {
          numeroFila,
          columnas,
          ...(tieneFormatoInline ? { columnasFormateadas } : {}),
        };
        if (resaltadoAmarillo) {
          filaObj.resaltadoAmarillo = true;
        }
        if (comentarios.has(numeroFila)) {
          filaObj.comentarioExcel = comentarios.get(numeroFila);
        }
        filasCrudas.push(filaObj);
      }
    }

    const filas = consolidarFusionesVerticales(filasCrudas, fusiones);
    hojas.push({ nombre, filas });
  }

  return hojas;
}
