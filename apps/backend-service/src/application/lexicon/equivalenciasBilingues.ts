/**
 * Equivalencias Bilingües — Servicio de Extracción y Sincronización
 * Spec 012 / ADR-0008: Matriz de Equivalencias Bilingüe (Namtrik ↔ Castellano)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { normalizeNamtrikEsQuery, stripInlineFormatting } from '../../shared/utils/namtrik.js';

export type TipoRelacionEquivalencia =
  | 'glosa_directa'
  | 'sub_acepcion'
  | 'nucleo_nominal'
  | 'raiz_morfologica'
  | 'sinonimo_es'
  | 'hiperonimo'
  | 'afinidad_cultural';

export interface ExtractedEquivalencia {
  sentidoId?: bigint | undefined;
  codigo?: string | undefined;
  terminoEs: string;
  terminoNamtrik?: string | null | undefined;
  tipoRelacion: TipoRelacionEquivalencia;
  peso: number;
  origen: 'corpus_v1' | 'derivacion_morfologica' | 'curaduria_linguistica';
  ratificado: boolean;
}

export interface CuratedYamlEntry {
  codigo: string;
  sentidoLema?: string;
  terminoEs: string;
  terminoNamtrik?: string;
  tipoRelacion: TipoRelacionEquivalencia;
  peso?: number;
  origen?: 'corpus_v1' | 'derivacion_morfologica' | 'curaduria_linguistica';
  ratificado?: boolean;
}

export interface CuratedYamlManifest {
  version: string;
  equivalencias: CuratedYamlEntry[];
}

const STOPWORDS_ES = new Set([
  'de',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'y',
  'o',
  'en',
  'por',
  'para',
  'con',
  'sin',
  'del',
  'al',
  'que',
  'se',
]);

/**
 * Extrae la cabeza de glosa en español (término primario antes de aclaraciones o puntuación).
 */
export function extractGlosaCabeza(glosa: string | null | undefined): string {
  if (!glosa) return '';
  const cleanGlosa = stripInlineFormatting(glosa);
  const preParen = cleanGlosa.split('(')[0] ?? '';
  const firstToken = preParen.split(/[,;:]/)[0] ?? '';
  return firstToken.trim();
}

/**
 * Extrae de forma pura y determinista las equivalencias asociadas a un sentido léxico.
 */
export function extractEquivalenciasFromSentido(sentido: {
  id?: bigint;
  codigo?: string;
  espanolGlosa: string;
  formas?: Array<{ lema: string; orden?: number }>;
}): ExtractedEquivalencia[] {
  const results: ExtractedEquivalencia[] = [];
  const seen = new Set<string>();

  const primaryLema =
    sentido.formas && sentido.formas.length > 0
      ? ([...sentido.formas].sort((a, b) => (a.orden ?? 1) - (b.orden ?? 1))[0]?.lema ?? null)
      : null;

  const addEquiv = (
    terminoEs: string,
    tipoRelacion: TipoRelacionEquivalencia,
    peso: number,
    origen: 'corpus_v1' | 'derivacion_morfologica' | 'curaduria_linguistica' = 'corpus_v1',
    terminoNamtrik: string | null = primaryLema,
  ) => {
    const cleanTerm = terminoEs.replace(/[().,;:]/g, '').trim();
    if (!cleanTerm || cleanTerm.length < 2) return;
    if (STOPWORDS_ES.has(cleanTerm.toLowerCase())) return;

    const key = `${normalizeNamtrikEsQuery(cleanTerm)}|${tipoRelacion}`;
    if (seen.has(key)) return;
    seen.add(key);

    results.push({
      sentidoId: sentido.id,
      codigo: sentido.codigo,
      terminoEs: cleanTerm,
      terminoNamtrik,
      tipoRelacion,
      peso,
      origen,
      ratificado: true,
    });
  };

  const fullGlosa = stripInlineFormatting(sentido.espanolGlosa?.trim() ?? '').trim();
  if (!fullGlosa) return results;

  // 1. Cabeza de glosa directa
  const cabeza = extractGlosaCabeza(fullGlosa);
  if (cabeza) {
    addEquiv(cabeza, 'glosa_directa', 1.0, 'corpus_v1');
  }

  // 2. Sub-acepciones separadas por coma o punto y coma (antes del primer paréntesis)
  const preParen = fullGlosa.split('(')[0] ?? '';
  const tokens = preParen.split(/[,;]/);
  for (const rawToken of tokens) {
    const token = rawToken.trim();
    if (token && token.toLowerCase() !== cabeza.toLowerCase()) {
      addEquiv(token, 'sub_acepcion', 0.95, 'corpus_v1');
    }
  }

  // 3. Extracción de núcleos nominales de locuciones descriptivas
  // "Representación de la/del <X>" -> "<X>"
  const matchRep = fullGlosa.match(
    /^representaci[oó]n\s+de\s+(?:la\s+|el\s+|los\s+|las\s+|del\s+)?([^.,;()]+)/i,
  );
  if (matchRep?.[1]) {
    addEquiv(matchRep[1].trim(), 'nucleo_nominal', 0.95, 'corpus_v1');
  }

  // "Nuestro/a <X>" -> "<X>"
  const matchNuestro = fullGlosa.match(/^nuestr[oa]s?\s+([^.,;()]+)/i);
  if (matchNuestro?.[1]) {
    addEquiv(matchNuestro[1].trim(), 'nucleo_nominal', 0.95, 'corpus_v1');
  }

  // "Especie/Tipo de <X>" -> "<X>"
  const matchEspecie = fullGlosa.match(/^(?:especie|tipo)\s+de\s+([^.,;()]+)/i);
  if (matchEspecie?.[1]) {
    addEquiv(matchEspecie[1].trim(), 'nucleo_nominal', 0.92, 'corpus_v1');
  }

  // 4. Raíces morfológicas Namtrik: familia "pura*" ↔ "maíz"
  if (sentido.formas) {
    for (const f of sentido.formas) {
      const normLema = normalizeNamtrikEsQuery(f.lema);
      if (normLema.startsWith('pura')) {
        addEquiv('maíz', 'raiz_morfologica', 0.9, 'derivacion_morfologica', 'Pura');
        break;
      }
    }
  }

  return results;
}

/**
 * Resuelve la ruta canónica del manifiesto YAML curado sin importar el cwd del entorno de ejecución.
 */
export function getDefaultYamlPath(): string {
  const fromMeta = fileURLToPath(
    new URL('../../../../data/lexicon/v1/equivalencias-bilingues.yaml', import.meta.url),
  );
  if (fs.existsSync(fromMeta)) return fromMeta;

  const candidateCwd1 = path.resolve(process.cwd(), 'data/lexicon/v1/equivalencias-bilingues.yaml');
  if (fs.existsSync(candidateCwd1)) return candidateCwd1;

  const candidateCwd2 = path.resolve(
    process.cwd(),
    '../data/lexicon/v1/equivalencias-bilingues.yaml',
  );
  if (fs.existsSync(candidateCwd2)) return candidateCwd2;

  const candidateCwd3 = path.resolve(
    process.cwd(),
    '../../data/lexicon/v1/equivalencias-bilingues.yaml',
  );
  if (fs.existsSync(candidateCwd3)) return candidateCwd3;

  return fromMeta;
}

/**
 * Carga el manifiesto curado de equivalencias bilingües YAML.
 */
export function loadCuratedYamlManifest(yamlPath: string): CuratedYamlManifest {
  const content = fs.readFileSync(yamlPath, 'utf-8');
  return YAML.parse(content) as CuratedYamlManifest;
}

export interface CuradaRechazada {
  codigo: string;
  sentidoLema: string;
  lemasDestino: string[];
  motivo: string;
}

export interface ResultadoSyncEquivalencias {
  totalSentidos: number;
  totalEquivalencias: number;
  lotesProcesados: number;
  curadasRechazadas: CuradaRechazada[];
}

export const DEFAULT_EQUIVALENCIAS_BATCH_SIZE = 100;
export const DEFAULT_EQUIVALENCIAS_TX_TIMEOUT_MS = 120_000;
export const DEFAULT_EQUIVALENCIAS_TX_MAX_WAIT_MS = 15_000;

/**
 * Valida que `sentidoLema` declarado en el YAML curado coincida con al menos una forma
 * del sentido destino (evita colisiones semánticas silenciosas como `C6.S5.E028` `Ú` vs `Piurmera`).
 */
export function coincideSentidoLema(
  sentidoLema: string | undefined,
  formas: ReadonlyArray<{ lema: string }>,
): boolean {
  if (!sentidoLema || sentidoLema.trim() === '') {
    return true;
  }
  const esperado = normalizeNamtrikEsQuery(sentidoLema).replace(/[^a-z0-9]+/g, '');
  if (!esperado) {
    return true;
  }
  return formas.some((f) => {
    const actual = normalizeNamtrikEsQuery(f.lema).replace(/[^a-z0-9]+/g, '');
    return actual === esperado;
  });
}

/**
 * Sincroniza la matriz de equivalencias bilingües en PostgreSQL de forma idempotente,
 * validando `sentidoLema` y agrupando los upserts en lotes transaccionales acotados
 * tolerantes a la latencia WAN de Neon (Spec 019 R-009).
 */
export async function syncEquivalenciasBilingues(
  prisma: PrismaClient,
  yamlPath = getDefaultYamlPath(),
  batchSize = DEFAULT_EQUIVALENCIAS_BATCH_SIZE,
): Promise<ResultadoSyncEquivalencias> {
  // 1. Obtener todos los sentidos activos con sus formas
  const sentidos = await prisma.sentidoLexico.findMany({
    where: { deletedAt: null },
    include: {
      formas: {
        orderBy: { orden: 'asc' },
      },
    },
  });

  const sentidoByCodigo = new Map(sentidos.map((s) => [s.codigo, s]));
  const curadasRechazadas: CuradaRechazada[] = [];

  // 2. Extraer equivalencias automáticas
  const deduped = new Map<string, ExtractedEquivalencia>();
  const registrar = (eq: ExtractedEquivalencia) => {
    if (!eq.sentidoId) return;
    const clave = `${eq.sentidoId.toString()}::${eq.terminoEs.toLowerCase()}::${eq.tipoRelacion}`;
    deduped.set(clave, eq);
  };

  for (const s of sentidos) {
    for (const extracted of extractEquivalenciasFromSentido(s)) {
      registrar(extracted);
    }
  }

  // 3. Incorporar equivalencias curadas del YAML validando `sentidoLema` contra el sentido destino
  if (fs.existsSync(yamlPath)) {
    const manifest = loadCuratedYamlManifest(yamlPath);
    for (const entry of manifest.equivalencias ?? []) {
      const targetSentido = sentidoByCodigo.get(entry.codigo);
      if (!targetSentido) {
        if (entry.sentidoLema) {
          curadasRechazadas.push({
            codigo: entry.codigo,
            sentidoLema: entry.sentidoLema,
            lemasDestino: [],
            motivo: 'código de sentido no encontrado activo en BD',
          });
        }
        continue;
      }

      if (!coincideSentidoLema(entry.sentidoLema, targetSentido.formas)) {
        curadasRechazadas.push({
          codigo: entry.codigo,
          sentidoLema: entry.sentidoLema ?? '',
          lemasDestino: targetSentido.formas.map((f) => f.lema),
          motivo: 'sentidoLema no coincide con ningún lema del sentido destino',
        });
        continue;
      }

      registrar({
        sentidoId: targetSentido.id,
        codigo: entry.codigo,
        terminoEs: entry.terminoEs,
        terminoNamtrik: entry.terminoNamtrik ?? targetSentido.formas[0]?.lema ?? null,
        tipoRelacion: entry.tipoRelacion,
        peso: entry.peso ?? 1.0,
        origen: entry.origen ?? 'curaduria_linguistica',
        ratificado: entry.ratificado ?? true,
      });
    }
  }

  // 4. Upsert idempotente por lotes acotados en transacción (tolerante a latencia WAN)
  const items = [...deduped.values()];
  const tamLote = Math.max(1, batchSize);
  let lotesProcesados = 0;

  for (let i = 0; i < items.length; i += tamLote) {
    const lote = items.slice(i, i + tamLote);
    await prisma.$transaction(
      async (tx) => {
        for (const eq of lote) {
          const sentidoId = eq.sentidoId as bigint;
          const terminoNamtrik = eq.terminoNamtrik ?? null;
          await tx.equivalenciaBilingue.upsert({
            where: {
              sentidoId_terminoEs_tipoRelacion: {
                sentidoId,
                terminoEs: eq.terminoEs,
                tipoRelacion: eq.tipoRelacion,
              },
            },
            create: {
              sentidoId,
              terminoEs: eq.terminoEs,
              terminoNamtrik,
              tipoRelacion: eq.tipoRelacion,
              peso: eq.peso,
              origen: eq.origen,
              ratificado: eq.ratificado,
            },
            update: {
              terminoNamtrik,
              peso: eq.peso,
              origen: eq.origen,
              ratificado: eq.ratificado,
            },
          });
        }
      },
      {
        timeout: DEFAULT_EQUIVALENCIAS_TX_TIMEOUT_MS,
        maxWait: DEFAULT_EQUIVALENCIAS_TX_MAX_WAIT_MS,
      },
    );
    lotesProcesados += 1;
  }

  const totalCount = await prisma.equivalenciaBilingue.count();
  return {
    totalSentidos: sentidos.length,
    totalEquivalencias: totalCount,
    lotesProcesados,
    curadasRechazadas,
  };
}
