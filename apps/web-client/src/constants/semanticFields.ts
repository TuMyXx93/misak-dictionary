/**
 * Semantic Fields Constants
 *
 * Configuración visual canónica (icono, posición base y drift) de los campos semánticos
 * activos del Diccionario Misak (Spec 019 — 6 campos integrados, extensible a N).
 * Cada `id` coincide 1:1 con el slug del campo en `taxonomia.yaml` y la clave en `home-slots.yaml`.
 * Orden de declaración = orden normativo de navegación (tabulación, screen reader).
 */

import type { SemanticFieldSummary } from '@/types/semanticField';

export const SEMANTIC_FIELDS: SemanticFieldSummary[] = [
  {
    id: 'ya',
    name: 'Ya',
    nameSpanish: 'La casa',
    shortDescription: 'El hogar y el fogón central de la vida Misak.',
    iconKey: 'house',
    position: { x: 20, y: 40 },
    drift: { amplitudeX: 6, amplitudeY: 8, duration: 10, delay: 0 },
  },
  {
    id: 'ya-tul',
    name: 'Ya tul',
    nameSpanish: 'La huerta',
    shortDescription: 'El cultivo cercano a la casa, plantas medicinales y tradición agrícola.',
    iconKey: 'garden',
    position: { x: 28, y: 74 },
    drift: { amplitudeX: 4, amplitudeY: 6, duration: 10, delay: 1.2 },
  },
  {
    id: 'tra-tul',
    name: 'Tra tul',
    nameSpanish: 'La huerta lejana',
    shortDescription: 'La huerta lejana y la labranza en laderas de montaña.',
    iconKey: 'mountain-farm',
    position: { x: 42, y: 46 },
    drift: { amplitudeX: 7, amplitudeY: 6, duration: 9, delay: 0.8 },
  },
  {
    id: 'kau-ushamera',
    name: 'Kau ushamera',
    nameSpanish: 'Los animales originarios',
    shortDescription: 'La fauna ancestral y los animales originarios del territorio Misak.',
    iconKey: 'wildlife',
    position: { x: 58, y: 72 },
    drift: { amplitudeX: 5, amplitudeY: 7, duration: 11, delay: 1.5 },
  },
  {
    id: 'tusrmera',
    name: 'Tusrmera',
    nameSpanish: 'Las plantas',
    shortDescription: 'Árboles, frailejones de páramo, helechos y flora silvestre del territorio.',
    iconKey: 'flora',
    position: { x: 66, y: 36 },
    drift: { amplitudeX: 6, amplitudeY: 7, duration: 10, delay: 1.8 },
  },
  {
    id: 'namui-nu-piro',
    name: 'Namui nu pirɵ',
    nameSpanish: 'Nuestro territorio',
    shortDescription:
      'Cordilleras, lagunas sagradas, cuencas de agua y suelos del territorio Misak.',
    iconKey: 'territory',
    position: { x: 80, y: 60 },
    drift: { amplitudeX: 7, amplitudeY: 5, duration: 9, delay: 2.0 },
  },
];

export type ConstellationProfile = 'standard' | 'portrait-compact' | 'landscape-compact';

const PORTRAIT_COMPACT_POSITIONS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 24, y: 22 }, // 0: Ya
  { x: 74, y: 26 }, // 1: Ya tul
  { x: 26, y: 50 }, // 2: Tra tul
  { x: 74, y: 54 }, // 3: Kau ushamera
  { x: 26, y: 78 }, // 4: Tusrmera
  { x: 70, y: 76 }, // 5: Namui nu pirɵ (despeja el FAB flotante en esquina inferior derecha)
];

const LANDSCAPE_COMPACT_POSITIONS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 16, y: 34 }, // 0: Ya
  { x: 30, y: 70 }, // 1: Ya tul
  { x: 44, y: 34 }, // 2: Tra tul
  { x: 58, y: 70 }, // 3: Kau ushamera
  { x: 72, y: 34 }, // 4: Tusrmera
  { x: 84, y: 66 }, // 5: Namui nu pirɵ
];

const STANDARD_STAGE_POSITIONS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 20, y: 40 }, // 0: Ya
  { x: 28, y: 74 }, // 1: Ya tul
  { x: 42, y: 46 }, // 2: Tra tul
  { x: 58, y: 72 }, // 3: Kau ushamera
  { x: 66, y: 36 }, // 4: Tusrmera
  { x: 80, y: 60 }, // 5: Namui nu pirɵ
];

/**
 * Respaldo paramétrico para constelaciones con N > 6 campos semánticos.
 * Distribuye los nodos de forma equilibrada dentro de [16..84] x [20..76]
 * preservando separación suficiente para tap targets >= 48x48px y despejando
 * el encabezado superior, los controles inferiores del carrusel y el FAB de búsqueda.
 */
const computeParametricPosition = (
  index: number,
  total: number,
  profile: ConstellationProfile,
): { x: number; y: number } => {
  const safeTotal = Math.max(1, total);

  if (profile === 'portrait-compact') {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const rows = Math.ceil(safeTotal / 2);
    const yStep = rows > 1 ? 54 / (rows - 1) : 0;
    const baseY = 20 + row * yStep;
    const isBottomRight = col === 1 && row === rows - 1;
    return {
      x: isBottomRight ? 70 : col === 0 ? 24 : 74,
      y: Math.min(78, Math.round(baseY + (col === 1 && !isBottomRight ? 3 : 0))),
    };
  }

  const x = safeTotal === 1 ? 50 : Math.round(16 + (index / (safeTotal - 1)) * 68);
  const isLowerBand = index % 2 === 1;
  const upperY = profile === 'landscape-compact' ? 32 : 36;
  const lowerY = profile === 'landscape-compact' ? 68 : 70;
  const y = isLowerBand ? (x >= 78 ? Math.min(lowerY, 64) : lowerY) : upperY;
  return { x, y };
};

export const resolveStagePosition = (
  index: number,
  total: number,
  fallbackPosition: { x: number; y: number },
  profile: ConstellationProfile,
): { x: number; y: number } => {
  const presets =
    profile === 'landscape-compact'
      ? LANDSCAPE_COMPACT_POSITIONS
      : profile === 'portrait-compact'
        ? PORTRAIT_COMPACT_POSITIONS
        : STANDARD_STAGE_POSITIONS;

  if (total <= presets.length && presets[index]) {
    return presets[index];
  }

  if (total > presets.length) {
    return computeParametricPosition(index, total, profile);
  }

  return fallbackPosition;
};

/**
 * Obtiene la configuración visual asociada a un slot (por clave) o a un campo (por slug).
 * Relación 1:1 directa sin alias legados (Spec 019 R-013).
 */
export function getSemanticFieldConfig(slugOrClave: string): SemanticFieldSummary | undefined {
  return SEMANTIC_FIELDS.find((c) => c.id === slugOrClave);
}
