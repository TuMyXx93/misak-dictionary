/**
 * Utilidades canónicas de resolución de URLs multimedia (Spec 017 R-002, R-004, R-007).
 */

import type { PublicVisualMedia } from '@/types/semanticField';

const rawBaseUrl = typeof import.meta !== 'undefined' ? (import.meta.env?.VITE_API_URL ?? '') : '';
const API_BASE_URL = String(rawBaseUrl).replace(/\/+$/, '');

export interface MediaVariantDescriptor {
  perfil: string;
  anchoPx?: number;
  width?: number;
  url?: string;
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
      if (variant.url) {
        return `${resolveApiAssetUrl(variant.url)} ${w}w`;
      }
      const hashPrefix = variant.hashSha256 ? variant.hashSha256.slice(0, 8) : undefined;
      return `${buildPublicMediaStreamUrl(uuid, {
        variant: variant.perfil,
        hash: hashPrefix,
      })} ${w}w`;
    });
  return entries.length > 0 ? entries.join(', ') : undefined;
}

/**
 * Adapta un objeto `PublicVisualMedia` al formato del visor `CulturalMediaLightbox`.
 */
export function publicVisualMediaToLightboxItem(media: PublicVisualMedia, fallbackTitle: string) {
  return {
    uuid: media.uuid,
    tipo: 'imagen' as const,
    src: resolveApiAssetUrl(media.fallbackUrl),
    alt: media.altText || fallbackTitle,
    anchoPx: media.anchoPx,
    altoPx: media.altoPx,
    descripcionNamtrik: media.creditos.descripcionNamtrik,
    descripcionEspanol: media.creditos.descripcionEspanol,
    autor: media.creditos.autor,
    variante: media.creditos.variante,
    licencia: media.creditos.licencia,
  };
}
