import { isIP } from 'node:net';

declare module 'fastify' {
  interface FastifyRequest {
    effectiveClientIp?: string | undefined;
  }
}

/**
 * Valida y normaliza el valor de cabecera `X-Misak-Client-IP` usando `node:net` `isIP()`.
 * Rechaza arreglos, listas separadas por coma, puertos u otros valores malformados.
 */
export function parseValidatedClientIp(headerValue: string | string[] | undefined): string | null {
  if (typeof headerValue !== 'string') {
    return null;
  }

  const trimmed = headerValue.trim();
  if (!trimmed || trimmed.includes(',') || /\s/.test(trimmed)) {
    return null;
  }

  return isIP(trimmed) !== 0 ? trimmed : null;
}

/**
 * Devuelve la IP efectiva de cliente verificada por `edgeProxyGuard` o `request.ip` como respaldo.
 */
export function getEffectiveClientIp(request: {
  effectiveClientIp?: string | undefined;
  ip?: string | undefined;
}): string {
  return request.effectiveClientIp ?? request.ip ?? 'unknown';
}
