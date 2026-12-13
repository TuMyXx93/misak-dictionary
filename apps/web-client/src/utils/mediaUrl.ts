/**
 * Utilidades canónicas de resolución de URLs multimedia (Spec 017 R-002, R-004, R-007).
 */

import type { PublicVisualMedia } from '@/types/semanticField';
import { stripInlineFormatting } from '@/utils/namtrikInlineTokenizer';

const rawBaseUrl = typeof import.meta !== 'undefined' ? (import.meta.env?.VITE_API_URL ?? '') : '';
const API_BASE_URL = String(rawBaseUrl).replace(/\/+$/, '');

export interface MediaVariantDescriptor {
  perfil: string;
  anchoPx?: number;
  width?: number;
  url?: string;
  hashPrefix?: string | null;
  hashSha256?: string | null;
}

/**
 * Resuelve una ruta relativa de API/asset aplicando VITE_API_URL si está definida.
 * Conserva intactas URLs absolutas, data: y blob:.
 */
export function resolveApiAssetUrl(path: string): string {
  if (!path) return '';
  if (/^(?:https?:\/\/|blob:|data:|\/\/)/i.test(path)) {
    return path;
  }
  if (!API_BASE_URL) {
    return path;
  }
  return path.startsWith('/') ? `${API_BASE_URL}${path}` : `${API_BASE_URL}/${path}`;
}

/**
 * Construye la URL pública canónica de streaming (/api/media/:uuid/stream).
 */
export function buildPublicMediaStreamUrl(
  uuid: string,
  opts?: {
    variant?: string | undefined;
    hash?: string | undefined;
    download?: boolean | undefined;
  },
): string {
  const params = new URLSearchParams();
  if (opts?.variant) params.set('v', opts.variant);
  if (opts?.hash) params.set('h', opts.hash);
  if (opts?.download) params.set('download', '1');
  const query = params.toString();
  return resolveApiAssetUrl(`/api/media/${uuid}/stream${query ? `?${query}` : ''}`);
}

/**
 * Construye la URL administrativa autenticada por ID (/api/admin/medios/:id/stream).
 */
export function buildAdminMediaStreamUrl(
  id: string | number,
  opts?: { variant?: string | undefined; download?: boolean | undefined },
): string {
  const params = new URLSearchParams();
  if (opts?.variant) params.set('v', opts.variant);
  if (opts?.download) params.set('download', '1');
  const query = params.toString();
  return resolveApiAssetUrl(`/api/admin/medios/${String(id)}/stream${query ? `?${query}` : ''}`);
}

/**
 * Construye la URL administrativa autenticada por UUID (/api/admin/medios/uuid/:uuid/stream),
 * usada por previews de pósters o referencias admin por UUID.
 */
export function buildAdminMediaStreamUrlByUuid(
  uuid: string,
  opts?: { variant?: string | undefined; download?: boolean | undefined },
): string {
  const params = new URLSearchParams();
  if (opts?.variant) params.set('v', opts.variant);
  if (opts?.download) params.set('download', '1');
  const query = params.toString();
  return resolveApiAssetUrl(`/api/admin/medios/uuid/${uuid}/stream${query ? `?${query}` : ''}`);
}

function resolveVariantUrl(uuid: string, variant: MediaVariantDescriptor): string {
  const directUrl = variant.url?.trim();
  if (directUrl) {
    return resolveApiAssetUrl(directUrl);
  }
  const cleanHash =
    variant.hashPrefix?.trim() || variant.hashSha256?.trim().slice(0, 8) || undefined;
  return buildPublicMediaStreamUrl(uuid, {
    variant: variant.perfil,
    hash: cleanHash,
  });
}

/**
 * Resuelve la URL óptima entre variantes WebP versionadas según prioridad de perfiles,
 * cayendo de forma segura a la URL base cuando un medio histórico carece de variantes.
 */
export function resolveBestVariantUrl(
  uuid: string,
  variants: ReadonlyArray<MediaVariantDescriptor> | undefined,
  preferredProfiles: ReadonlyArray<string>,
  fallbackUrl?: string,
): string {
  if (variants && variants.length > 0) {
    for (const profile of preferredProfiles) {
      const exactMatch = variants.find((variant) => variant.perfil === profile);
      if (exactMatch) {
        return resolveVariantUrl(uuid, exactMatch);
      }
    }

    const sortedByWidthDesc = [...variants].sort(
      (a, b) => (b.anchoPx ?? b.width ?? 0) - (a.anchoPx ?? a.width ?? 0),
    );
    const bestAvailable = sortedByWidthDesc[0];
    if (bestAvailable) {
      return resolveVariantUrl(uuid, bestAvailable);
    }
  }

  return fallbackUrl ? resolveApiAssetUrl(fallbackUrl) : buildPublicMediaStreamUrl(uuid);
}

/**
 * Genera el atributo srcSet WebP a partir de variantes ordenadas por ancho ascendente.
 */
export function buildWebpSrcSet(
  uuid: string,
  variants?: ReadonlyArray<MediaVariantDescriptor>,
): string | undefined {
  if (!variants || variants.length === 0) return undefined;
  const resolveWidth = (variant: MediaVariantDescriptor): number =>
    variant.anchoPx ?? variant.width ?? 0;

  const entries = [...variants]
    .filter((variant) => {
      const w = resolveWidth(variant);
      return Number.isFinite(w) && w > 0;
    })
    .sort((a, b) => resolveWidth(a) - resolveWidth(b))
    .map((variant) => {
      const w = resolveWidth(variant);
      return `${resolveVariantUrl(uuid, variant)} ${w}w`;
    });
  return entries.length > 0 ? entries.join(', ') : undefined;
}

/**
 * Adapta un objeto `PublicVisualMedia` al formato del visor `CulturalMediaLightbox`.
 */
export function publicVisualMediaToLightboxItem(media: PublicVisualMedia, fallbackTitle: string) {
  const webpSrcSet = buildWebpSrcSet(media.uuid, media.variants);
  return {
    uuid: media.uuid,
    tipo: 'imagen' as const,
    src: resolveBestVariantUrl(
      media.uuid,
      media.variants,
      ['medium_1024', 'hero_1600', 'card_640'],
      media.fallbackUrl,
    ),
    ...(webpSrcSet ? { webpSrcSet, sizes: '(max-width: 768px) 92vw, 896px' } : {}),
    alt: stripInlineFormatting(media.altText || fallbackTitle),
    anchoPx: media.anchoPx,
    altoPx: media.altoPx,
    descripcionNamtrik: media.creditos.descripcionNamtrik,
    descripcionEspanol: media.creditos.descripcionEspanol,
    autor: media.creditos.autor,
    variante: media.creditos.variante,
    licencia: media.creditos.licencia,
  };
}
