import { timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../shared/config/env.js';
import { parseValidatedClientIp } from '../../shared/http/clientIp.js';

export const EDGE_SECRET_HEADER = 'x-misak-edge-secret';
export const EDGE_CLIENT_IP_HEADER = 'x-misak-client-ip';

export interface EdgeProxyGuardOptions {
  getEnforce?: () => boolean;
  getSecret?: () => string | undefined;
}

/**
 * Extrae el pathname sin query string para evaluar protecciones de borde por ruta.
 */
export function extractPathname(rawUrl: string | undefined): string {
  if (!rawUrl) return '/';
  const queryIdx = rawUrl.indexOf('?');
  const pathOnly = queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl;
  return pathOnly || '/';
}

/**
 * Determina si una ruta requiere validación de `X-Misak-Edge-Secret` cuando `EDGE_PROXY_ENFORCE=true`.
 * Mantiene `GET/HEAD /health` público para monitoreo sin despertar BD ni consumir cuota Neon Free.
 */
export function isEdgeProtectedPath(pathname: string, method = 'GET'): boolean {
  const normalizedMethod = method.toUpperCase();
  if (
    (pathname === '/health' || pathname === '/health/') &&
    (normalizedMethod === 'GET' || normalizedMethod === 'HEAD')
  ) {
    return false;
  }

  if (pathname === '/health/ready' || pathname === '/health/ready/') {
    return true;
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return true;
  }

  if (pathname === '/auth' || pathname.startsWith('/auth/')) {
    return true;
  }

  return false;
}

/**
 * Compara en tiempo constante dos secretos verificando previamente igualdad de longitud en bytes.
 * Garantiza retorno booleano sin lanzar `RangeError`.
 */
export function isValidEdgeSecret(
  provided: string | undefined,
  expected: string | undefined,
): boolean {
  if (!provided || !expected) {
    return false;
  }

  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Hook `onRequest` de Fastify que:
 * 1) Resuelve `effectiveClientIp` (y `request.ip`) únicamente si `X-Misak-Edge-Secret` coincide.
 * 2) Bloquea tráfico directo sin secreto válido en `/api/*`, `/auth/*` y `/health/ready` cuando `EDGE_PROXY_ENFORCE=true`.
 * Debe registrarse ANTES de `@fastify/rate-limit` para evitar spoofing y consumo de cuotas.
 */
export function createEdgeProxyGuard(options: EdgeProxyGuardOptions = {}) {
  const getEnforce = options.getEnforce ?? (() => env.EDGE_PROXY_ENFORCE);
  const getSecret = options.getSecret ?? (() => env.EDGE_PROXY_SECRET);

  return async function edgeProxyGuard(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const pathname = extractPathname(request.url);
    const rawSecret = request.headers[EDGE_SECRET_HEADER];
    const providedSecret = typeof rawSecret === 'string' ? rawSecret : undefined;
    const expectedSecret = getSecret();

    if (isValidEdgeSecret(providedSecret, expectedSecret)) {
      const validatedIp = parseValidatedClientIp(request.headers[EDGE_CLIENT_IP_HEADER]);
      if (validatedIp) {
        request.effectiveClientIp = validatedIp;
        Object.defineProperty(request, 'ip', {
          value: validatedIp,
          configurable: true,
          enumerable: true,
          writable: true,
        });
      }
      return;
    }

    if (getEnforce() && isEdgeProtectedPath(pathname, request.method)) {
      await reply.code(403).send({
        statusCode: 403,
        error: 'Forbidden',
        code: 'EDGE_PROXY_REQUIRED',
        message:
          'Acceso directo no permitido. Las solicitudes deben enrutarse a través del borde autorizado.',
      });
    }
  };
}
