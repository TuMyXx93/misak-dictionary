/**
 * Authorization Middleware
 * Spec 006 — Admin API
 * Middleware para verificar roles de usuario y permisos
 */

import type { FastifyReply, FastifyRequest } from 'fastify';
import { PermissionRepository } from '../../infrastructure/repositories/PermissionRepository.js';
import { UserRepository } from '../../infrastructure/repositories/UserRepository.js';
import {
  clearRbacCache,
  defaultRbacMicroCache,
  invalidateRbacCache,
} from '../../shared/auth/rbacMicroCache.js';

export { clearRbacCache, invalidateRbacCache };

/**
 * Verificar si el usuario tiene alguno de los roles requeridos
 */
export function requireRoles(...allowedRoles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user;

    if (!user) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'No estás autenticado',
      });
    }

    // Verificar si el usuario tiene alguno de los roles permitidos
    const userRoles = user.roles || [];
    const hasRole = allowedRoles.some((role) => userRoles.includes(role));

    if (!hasRole) {
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: `Se requiere uno de estos roles: ${allowedRoles.join(', ')}`,
      });
    }

    // Usuario autorizado, continuar
  };
}

/**
 * Middleware para verificar si es super_admin
 */
export const requireSuperAdmin = requireRoles('super_admin');

/**
 * Middleware para verificar si es admin o super_admin
 */
export const requireAdmin = requireRoles('admin', 'super_admin');

export type PermissionResolver = (userId: bigint) => Promise<string[]>;

const permissionRepository = new PermissionRepository();
const defaultPermissionResolver: PermissionResolver = async (userId) => {
  const cached = defaultRbacMicroCache.getPermissions(userId);
  if (cached !== null) {
    return cached;
  }
  const permisos = await permissionRepository.findPermissionNamesForUser(userId);
  defaultRbacMicroCache.setPermissions(userId, permisos);
  return permisos;
};

/**
 * Verificar que el usuario tenga un permiso ("recurso:acción").
 * Los permisos se leen de la base en cada petición, no del JWT,
 * así que una revocación surte efecto de inmediato.
 */
export function requirePermission(
  permission: string,
  resolvePermissions: PermissionResolver = defaultPermissionResolver,
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user;

    if (!user) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'No estás autenticado',
      });
    }

    const permisos = await resolvePermissions(user.userId);
    request.userPermissions = permisos;

    if (!permisos.includes(permission)) {
      request.log?.warn?.(
        { userId: user.userId.toString(), requiredPermission: permission },
        'Acceso denegado por falta de permiso',
      );
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: 'No cuentas con autorización para realizar esta acción.',
      });
    }
  };
}

/**
 * Verificar que el usuario tenga al menos uno de los permisos indicados.
 * Los permisos se leen de la base en cada petición, no del JWT,
 * así que una revocación surte efecto de inmediato.
 */
export function requireAnyPermission(
  permissions: readonly string[],
  resolvePermissions: PermissionResolver = defaultPermissionResolver,
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user;

    if (!user) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'No estás autenticado',
      });
    }

    const permisos = await resolvePermissions(user.userId);
    request.userPermissions = permisos;
    const hasAny = permissions.some((permission) => permisos.includes(permission));

    if (!hasAny) {
      request.log?.warn?.(
        { userId: user.userId.toString(), requiredPermissions: permissions },
        'Acceso denegado por falta de permisos requeridos',
      );
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: 'No cuentas con autorización para realizar esta acción.',
      });
    }
  };
}

export type MustChangePasswordChecker = (userId: bigint) => Promise<boolean>;
export type AccountActiveChecker = (userId: bigint) => Promise<boolean>;

const defaultUserRepository = new UserRepository();
const defaultMustChangeChecker: MustChangePasswordChecker = (userId) =>
  defaultUserRepository.checkMustChangePassword(userId);
const defaultAccountActiveChecker: AccountActiveChecker = async (userId) => {
  if (typeof defaultUserRepository.findById !== 'function') {
    return true;
  }
  const account = await defaultUserRepository.findById(userId);
  if (account === undefined) {
    return true;
  }
  return Boolean(account && account.isActive !== false);
};

/**
 * Bloquea el acceso a rutas administrativas si la cuenta fue suspendida/eliminada
 * o si el usuario tiene must_change_password = true (R-028, Spec 013 R-010).
 */
export function requirePasswordChanged(
  checkMustChange: MustChangePasswordChecker = defaultMustChangeChecker,
  checkAccountActive?: AccountActiveChecker,
) {
  const activeChecker =
    checkAccountActive ??
    (checkMustChange === defaultMustChangeChecker ? defaultAccountActiveChecker : undefined);

  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user;
    if (!user) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'No estás autenticado',
      });
    }

    if (checkMustChange === defaultMustChangeChecker && !checkAccountActive) {
      const cachedStatus = defaultRbacMicroCache.getAccountStatus(user.userId);
      if (cachedStatus !== null) {
        if (!cachedStatus.isActive) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            code: 'AUTH_ACCOUNT_SUSPENDED',
            message: 'La cuenta de usuario se encuentra inactiva o suspendida',
          });
        }
        if (cachedStatus.mustChangePassword) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            code: 'PASSWORD_CHANGE_REQUIRED',
            message: 'Debe cambiar su contraseña antes de continuar',
          });
        }
        return;
      }

      if (typeof defaultUserRepository.findById === 'function') {
        const account = await defaultUserRepository.findById(user.userId);
        if (account !== undefined) {
          const status = {
            isActive: Boolean(account && account.isActive !== false),
            mustChangePassword: Boolean(account?.mustChangePassword),
          };
          defaultRbacMicroCache.setAccountStatus(user.userId, status);
          if (!status.isActive) {
            return reply.status(403).send({
              statusCode: 403,
              error: 'Forbidden',
              code: 'AUTH_ACCOUNT_SUSPENDED',
              message: 'La cuenta de usuario se encuentra inactiva o suspendida',
            });
          }
          if (status.mustChangePassword) {
            return reply.status(403).send({
              statusCode: 403,
              error: 'Forbidden',
              code: 'PASSWORD_CHANGE_REQUIRED',
              message: 'Debe cambiar su contraseña antes de continuar',
            });
          }
          return;
        }
      }
    }

    if (activeChecker) {
      const isActive = await activeChecker(user.userId);
      if (!isActive) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          code: 'AUTH_ACCOUNT_SUSPENDED',
          message: 'La cuenta de usuario se encuentra inactiva o suspendida',
        });
      }
    }

    const mustChange = await checkMustChange(user.userId);
    if (mustChange) {
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Debe cambiar su contraseña antes de continuar',
      });
    }
  };
}
