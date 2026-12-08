/**
 * Semantic Fields Constants
 *
 * Configuración visual canónica (icono, posición base y drift) de los campos semánticos
 * activos del Diccionario Misak (Spec 019 — 6 campos integrados, extensible a N).
 * Cada `id` coincide 1:1 con el slug del campo en `taxonomia.yaml` y la clave en `home-slots.yaml`.
 * Orden de declaración = orden normativo de navegación (tabulación, screen reader).
 */

import type { SemanticFieldSummary } from '@/types/semanticField';
import { computeMisakSpiralLayout } from '@/utils/misakSpiralLayout';

export const SEMANTIC_FIELDS: SemanticFieldSummary[] = [
  {
    id: 'ya',
    name: 'Ya',
    nameSpanish: 'La casa',
    shortDescription: 'El hogar y el fogón central de la vida Misak.',
    iconKey: 'house',
    position: { x: 50, y: 50 },
    drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
  },
  {
    id: 'ya-tul',
    name: 'Ya tul',
    nameSpanish: 'La huerta',
    shortDescription: 'El cultivo cercano a la casa, plantas medicinales y tradición agrícola.',
    iconKey: 'garden',
    position: { x: 50, y: 74 },
    drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
  },
  {
    id: 'tra-tul',
    name: 'Tra tul',
    nameSpanish: 'La huerta lejana',
    shortDescription: 'La huerta lejana y la labranza en laderas de montaña.',
    iconKey: 'mountain-farm',
    position: { x: 24, y: 50 },
    drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
  },
  {
    id: 'kau-ushamera',
    name: 'Kau ushamera',
    nameSpanish: 'Los animales originarios',
    shortDescription: 'La fauna ancestral y los animales originarios del territorio Misak.',
    iconKey: 'wildlife',
    position: { x: 32, y: 24 },
    drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
  },
  {
    id: 'tusrmera',
    name: 'Tusrmera',
    nameSpanish: 'Las plantas',
    shortDescription: 'Árboles, frailejones de páramo, helechos y flora silvestre del territorio.',
    iconKey: 'flora',
    position: { x: 68, y: 20 },
    drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
  },
  {
    id: 'namui-nu-piro',
    name: 'Namui nu pirɵ',
    nameSpanish: 'Nuestro territorio',
    shortDescription:
      'Cordilleras, lagunas sagradas, cuencas de agua y suelos del territorio Misak.',
    iconKey: 'territory',
    position: { x: 82, y: 48 },
    drift: { amplitudeX: 0, amplitudeY: 0, duration: 0, delay: 0 },
  },
];

export type ConstellationProfile = 'standard' | 'portrait-compact' | 'landscape-compact';

export const resolveStagePosition = (
  index: number,
  total: number,
  fallbackPosition: { x: number; y: number },
  profile: ConstellationProfile,
): { x: number; y: number } => {
  const referenceDimensions =
    profile === 'landscape-compact'
      ? { width: 640, height: 240 }
      : profile === 'portrait-compact'
        ? { width: 366, height: 540 }
        : { width: 1024, height: 600 };

  const layout = computeMisakSpiralLayout({
    count: total,
    ...referenceDimensions,
    profile,
  });

  const node = layout.nodes[index];
  if (!node) {
    return fallbackPosition;
  }

  return { x: node.xPct, y: node.yPct };
};

/**
 * Obtiene la configuración visual asociada a un slot (por clave) o a un campo (por slug).
 * Relación 1:1 directa sin alias legados (Spec 019 R-013).
 */
export function getSemanticFieldConfig(slugOrClave: string): SemanticFieldSummary | undefined {
  return SEMANTIC_FIELDS.find((c) => c.id === slugOrClave);
}
