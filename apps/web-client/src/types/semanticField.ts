/**
 * Semantic Field & Cultural Multimedia Types
 *
 * Spec 001 / Spec 003 / Spec 004: Jerarquía taxonómica (Campo → Subcampo → Microcampo → Término).
 * Spec 005: Modelo léxico «Sentido + Formas», ubicaciones multinivel y pares dialógicos.
 * Spec 007 + Multimedia Expansion: Audio, Imagen, Video y recursos extensibles futuros.
 */

export type SemanticFieldIconKey =
  | 'house'
  | 'garden'
  | 'mountain-farm'
  | 'wildlife'
  | 'flora'
  | 'territory'
  | 'cosmos'
  | 'cosmos-grid'
  | 'neologism';

export type FieldStatus = 'available' | 'coming-soon';

/**
 * Estado editorial del sentido léxico (Spec 006 R-026).
 * 'borrador': en revisión editorial comunitaria, requiere insignia visual.
 * 'ratificado': aprobado oficialmente por el Equipo Namtrik.
 */
export type EstadoSentido = 'borrador' | 'ratificado';

/**
 * Tipo de recurso cultural soportado hoy ('audio' | 'imagen' | 'video') y abierto
 * a tipos futuros registrados en CulturalResourceRegistry (p. ej. 'documento_pdf', 'modelo_3d').
 */
export type CulturalMediaType = 'audio' | 'imagen' | 'video' | (string & {});

export interface PublicVisualMediaVariant {
  perfil: 'thumb_320' | 'card_640' | 'medium_1024' | 'hero_1600';
  width: number;
  url: string;
  mimetype: 'image/webp';
}

export interface PublicVisualMedia {
  id: string;
  uuid: string;
  altText: string;
  anchoPx: number | null;
  altoPx: number | null;
  focalX: number;
  focalY: number;
  fallbackUrl: string;
  variants: PublicVisualMediaVariant[];
  creditos: {
    autor: string | null;
    variante: string | null;
    licencia: string;
    descripcionNamtrik: string | null;
    descripcionEspanol: string | null;
  };
}

export type HeroTransitionStyle = 'crossfade' | 'subtle-zoom' | 'none';
export type HeroScrimIntensity = 'suave' | 'medio' | 'alto';

export interface HomeHeroConfig {
  autoRotateEnabled: boolean;
  intervalSeconds: number;
  transitionDurationMs: number;
  transitionStyle: HeroTransitionStyle;
  pauseOnHoverOrFocus: boolean;
  showIndicators: boolean;
  showCreditsChip: boolean;
}

export interface PublicHeroSlide extends PublicVisualMedia {
  slideId: string;
  orden: number;
  mobileFocalX: number;
  mobileFocalY: number;
  scrimIntensity: HeroScrimIntensity;
  tituloCortoNamtrik: string | null;
  tituloCortoEspanol: string | null;
}

export interface PublicMediaVariantSummary {
  perfil: 'thumb_320' | 'card_640' | 'medium_1024' | 'hero_1600';
  anchoPx: number;
  hashPrefix: string;
  url: string;
}

export interface CulturalMediaSummary {
  id?: string;
  uuid: string;
  sentidoId?: string | null;
  formaId?: string | null;
  tipo: CulturalMediaType;
  proposito: string;
  mimetype?: string;
  streamUrl?: string;
  posterUuid?: string | null;
  posterUrl?: string | null;
  duracionSegundos?: number | null;
  anchoPx?: number | null;
  altoPx?: number | null;
  tamanoBytes?: number | null;
  hablanteAutor?: string | null;
  varianteDialectal?: string | null;
  descripcionEspanol?: string | null;
  descripcionNamtrik?: string | null;
  licenciaComunitaria?: string;
  metadata?: Record<string, unknown> | null;
  variantes?: PublicMediaVariantSummary[];
}

export interface SemanticFieldSummary {
  id: string;
  name: string;
  nameSpanish: string;
  shortDescription: string;
  iconKey: SemanticFieldIconKey;
  position: { x: number; y: number };
  drift: {
    amplitudeX: number;
    amplitudeY: number;
    duration: number;
    delay: number;
  };
}

export interface SemanticField extends SemanticFieldSummary {
  status: FieldStatus;
  longDescription?: string;
  descriptionMisak?: string;
  heroImage?: string;
  imagen?: string | null;
  portada?: PublicVisualMedia | null;
  galeria?: PublicVisualMedia[];
  namtrikAudio?: string | null;
  espanolAudio?: string | null;
  medios?: CulturalMediaSummary[];
  terms?: Term[];
  subfields: Subfield[];
}

export interface Subfield {
  id: string;
  name: string;
  nameMisak?: string;
  nameSpanish?: string;
  description: string;
  descriptionMisak?: string;
  imagen?: string | null;
  portada?: PublicVisualMedia | null;
  galeria?: PublicVisualMedia[];
  namtrikAudio?: string | null;
  espanolAudio?: string | null;
  medios?: CulturalMediaSummary[];
  terms?: Term[];
  microfields: Microfield[];
}

export interface Microfield {
  id: string;
  /** Nombre visible: namtrik si existe; si no (subniveles), el español */
  name: string;
  nameMisak?: string;
  nameSpanish?: string;
  description: string;
  descriptionMisak?: string;
  imagen?: string | null;
  portada?: PublicVisualMedia | null;
  galeria?: PublicVisualMedia[];
  namtrikAudio?: string | null;
  espanolAudio?: string | null;
  medios?: CulturalMediaSummary[];
  terms: Term[];
  /** Subniveles (microcampos hijos), a cualquier profundidad (spec 004) */
  subniveles?: Microfield[];
}

export interface FormaNamtrik {
  id?: string;
  orden: number;
  lema: string;
  acepcionHomonima?: number | null;
  categoriaGramatical?: string | null;
  variante?: string | null;
  esNeologismo: boolean;
  rasgosGramaticales: string[];
  etiquetaOriginal?: string | null;
  audioUrl?: string;
  medios?: CulturalMediaSummary[];
}

export interface ParDialogico {
  respuestaNamtrik: string | null;
  respuestaNamtrikContexto: string | null;
  respuestaEspanolGlosa: string | null;
  respuestaEspanolExplicacion: string | null;
}

export interface Term {
  id: string;
  codigo?: string;
  tipo?: 'estandar' | 'dialogico';
  estado?: EstadoSentido;
  misak: string;
  spanish: string;
  partOfSpeech?: string;
  descriptionMisak?: string;
  descriptionSpanish?: string;
  scientificName?: string;
  exampleMisak?: string;
  exampleSpanish?: string;
  audioUrl?: string;
  formas?: FormaNamtrik[];
  dialogo?: ParDialogico | null;
  medios?: CulturalMediaSummary[];
}

/**
 * Resuelve el par título primario / subtítulo bilingüe evitando duplicados
 * cuando el término en Namtrik y su glosa en español coinciden (p. ej. "Nakchak" / "Nakchak").
 */
export function resolveBilingualTitle(
  primary?: string | null,
  secondary?: string | null,
): { title: string; subtitle?: string } {
  const cleanPrimary = (primary ?? '').trim();
  const cleanSecondary = (secondary ?? '').trim();

  if (!cleanSecondary) {
    return { title: cleanPrimary };
  }

  if (cleanPrimary.toLocaleLowerCase('es') === cleanSecondary.toLocaleLowerCase('es')) {
    return { title: cleanPrimary };
  }

  return {
    title: cleanPrimary,
    subtitle: cleanSecondary,
  };
}
