/**
 * Public Access Guard & Editorial Preview Verification
 * Control de acceso público gobernado mediante SystemSettingsService (PUBLIC_ACCESS_ENABLED)
 * con soporte de vista previa editorial autenticada y cabeceras RFC 9110.
 */

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ITokenService } from '../../domain/interfaces/IAuthServices.js';
import { TokenService } from '../../infrastructure/auth/TokenService.js';
import { UserRepository } from '../../infrastructure/repositories/UserRepository.js';
import { ROLE_CATALOG } from '../../shared/auth/permissions.js';
import { defaultRbacMicroCache } from '../../shared/auth/rbacMicroCache.js';
import { extractCookieValue } from '../../shared/http/rateLimitPolicy.js';
import { SystemSettingsService } from '../../shared/settings/SystemSettingsService.js';

export const PUBLIC_ACCESS_RESTRICTED_CODE = 'PUBLIC_ACCESS_RESTRICTED';
export const PUBLIC_ACCESS_RETRY_AFTER_SECONDS = 3600;
export const PUBLIC_ACCESS_AVAILABLE_MESSAGE = 'El diccionario público está disponible.';
export const PUBLIC_ACCESS_RESTRICTED_MESSAGE =
  'El diccionario se encuentra temporalmente en etapa de revisión y actualización por parte del equipo lingüístico. Estará disponible próximamente para toda la comunidad.';

const VALID_EDITORIAL_ROLES = new Set(ROLE_CATALOG.map((role) => role.name));

export interface EditorialSessionVerifierDeps {
  tokenService?: Pick<ITokenService, 'verifyAccessToken'>;
  findUserAccountById?: (
    userId: bigint,
  ) => Promise<{ isActive: boolean; mustChangePassword: boolean } | null>;
}

export interface PublicAccessGuardDeps extends EditorialSessionVerifierDeps {
  settingsService?: Pick<SystemSettingsService, 'getPublicAccessEnabled'>;
}

const defaultTokenService = new TokenService();
const defaultUserRepository = new UserRepository();

async function defaultFindUserAccountById(
  userId: bigint,
): Promise<{ isActive: boolean; mustChangePassword: boolean } | null> {
  const cachedStatus = defaultRbacMicroCache.getAccountStatus(userId);
  if (cachedStatus !== null) {
    return cachedStatus;
  }

  const account = await defaultUserRepository.findById(userId);
  if (!account) {
    return null;
  }

  const status = {
    isActive: account.isActive !== false,
    mustChangePassword: Boolean(account.mustChangePassword),
  };
  defaultRbacMicroCache.setAccountStatus(userId, status);
  return status;
}

function extractAccessTokenFromRequest(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) {
      return bearer;
    }
  }

  const cookies = (request as FastifyRequest & { cookies?: Record<string, string | undefined> })
    .cookies;
  const cookieToken =
    cookies?.['misak_at']?.trim() || extractCookieValue(request.headers.cookie, 'misak_at');

  return cookieToken ? cookieToken.trim() : null;
}

/**
 * Valida en modo solo-lectura si la petición pertenece a una sesión editorial/administrativa activa.
 * No dispara efectos secundarios ni expone datos de la cuenta.
 */
export async function verifyEditorialPreviewSession(
  request: FastifyRequest,
  deps: EditorialSessionVerifierDeps = {},
): Promise<boolean> {
  const token = extractAccessTokenFromRequest(request);
  if (!token) {
    return false;
  }

  const tokenService = deps.tokenService ?? defaultTokenService;
  const payload = tokenService.verifyAccessToken(token);
  if (!payload) {
    return false;
  }

  const hasEditorialRole =
    Array.isArray(payload.roles) && payload.roles.some((role) => VALID_EDITORIAL_ROLES.has(role));
  if (!hasEditorialRole) {
    return false;
  }

  const findAccount = deps.findUserAccountById ?? defaultFindUserAccountById;
  try {
    const account = await findAccount(payload.userId);
    return Boolean(account && account.isActive !== false && account.mustChangePassword !== true);
  } catch {
    return false;
  }
}

/**
 * Hook `preHandler` para rutas públicas (`/api/dictionary/*` y `/api/media/*`):
 * - Si `PUBLIC_ACCESS_ENABLED === true`, permite paso normal sin sobrecarga.
 * - Si `PUBLIC_ACCESS_ENABLED === false` y no hay sesión editorial válida, responde `503 Service Unavailable`
 *   con `code: 'PUBLIC_ACCESS_RESTRICTED'`, `Cache-Control: no-store` y `Retry-After: 3600`.
 * - Si `PUBLIC_ACCESS_ENABLED === false` con sesión editorial válida, marca `request.isPublicPreview = true`
 *   y desactiva revalidación condicional `304` para evitar contaminación de caché pública.
 */
export function createPublicAccessGuard(deps: PublicAccessGuardDeps = {}) {
  const settingsService = deps.settingsService ?? new SystemSettingsService();

  return async function publicAccessGuard(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const isPublicAccessEnabled = await settingsService.getPublicAccessEnabled();
    if (isPublicAccessEnabled) {
      return;
    }

    const previewAllowed = await verifyEditorialPreviewSession(request, deps);
    if (!previewAllowed) {
      reply.header('Cache-Control', 'no-store');
      reply.header('Retry-After', String(PUBLIC_ACCESS_RETRY_AFTER_SECONDS));
      reply.header('Vary', 'Cookie, Authorization');
      await reply.code(503).send({
        statusCode: 503,
        error: 'Service Unavailable',
        code: PUBLIC_ACCESS_RESTRICTED_CODE,
        retryAfterSeconds: PUBLIC_ACCESS_RETRY_AFTER_SECONDS,
        message: PUBLIC_ACCESS_RESTRICTED_MESSAGE,
      });
      return;
    }

    request.isPublicPreview = true;
    delete request.headers['if-none-match'];
    delete request.headers['if-modified-since'];
  };
}

/**
 * Hook `onSend` para respuestas en modo vista previa editorial (`request.isPublicPreview === true`):
 * fuerza `Cache-Control: private, no-store`, `X-Misak-Preview: 1` y elimina `ETag` cacheable público.
 */
export function createPublicPreviewResponseHook() {
  return async function publicPreviewResponseHook(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    if (!request.isPublicPreview) {
      return;
    }

    reply.header('Cache-Control', 'private, no-store');
    reply.header('Pragma', 'no-cache');
    reply.header('X-Misak-Preview', '1');
    reply.header('Vary', 'Cookie, Authorization');
    reply.removeHeader('etag');
  };
}

declare module 'fastify' {
  interface FastifyRequest {
    isPublicPreview?: boolean;
  }
}
