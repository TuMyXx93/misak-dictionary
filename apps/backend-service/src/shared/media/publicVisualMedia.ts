export type VisualVariantProfile = 'thumb_320' | 'card_640' | 'medium_1024' | 'hero_1600';

export interface PublicVisualMediaVariant {
  perfil: VisualVariantProfile;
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

export type HeroScrimIntensity = 'suave' | 'medio' | 'alto';

export interface PublicHeroSlide extends PublicVisualMedia {
  slideId: string;
  orden: number;
  mobileFocalX: number;
  mobileFocalY: number;
  scrimIntensity: HeroScrimIntensity;
  tituloCortoNamtrik: string | null;
  tituloCortoEspanol: string | null;
}

export interface VisualMediaSourceRecord {
  id: bigint;
  uuid: string;
  altText?: string | null | undefined;
  anchoPx?: number | null | undefined;
  altoPx?: number | null | undefined;
  hablanteAutor?: string | null | undefined;
  varianteDialectal?: string | null | undefined;
  licenciaComunitaria: string;
  descripcionNamtrik?: string | null | undefined;
  descripcionEspanol?: string | null | undefined;
  variantes?: Array<{
    perfil: string;
    formato: string;
    anchoPx: number;
    hashSha256: string;
  }>;
}

const VALID_PROFILES = new Set<string>(['thumb_320', 'card_640', 'medium_1024', 'hero_1600']);

export function buildPublicVisualMedia(
  medio: VisualMediaSourceRecord,
  focalX = 50,
  focalY = 50,
  altTextOverride?: string | null,
): PublicVisualMedia {
  const variants: PublicVisualMediaVariant[] = (medio.variantes ?? [])
    .filter((v) => v.formato === 'webp' && VALID_PROFILES.has(v.perfil))
    .sort((a, b) => a.anchoPx - b.anchoPx)
    .map((v) => ({
      perfil: v.perfil as VisualVariantProfile,
      width: v.anchoPx,
      url: `/api/media/${medio.uuid}/stream?v=${v.perfil}&h=${v.hashSha256.slice(0, 8)}`,
      mimetype: 'image/webp' as const,
    }));

  const resolvedAlt =
    altTextOverride?.trim() || medio.altText?.trim() || medio.descripcionEspanol?.trim() || '';

  return {
    id: medio.id.toString(),
    uuid: medio.uuid,
    altText: resolvedAlt,
    anchoPx: medio.anchoPx ?? null,
    altoPx: medio.altoPx ?? null,
    focalX,
    focalY,
    fallbackUrl: `/api/media/${medio.uuid}/stream`,
    variants,
    creditos: {
      autor: medio.hablanteAutor ?? null,
      variante: medio.varianteDialectal ?? null,
      licencia: medio.licenciaComunitaria,
      descripcionNamtrik: medio.descripcionNamtrik ?? null,
      descripcionEspanol: medio.descripcionEspanol ?? null,
    },
  };
}
