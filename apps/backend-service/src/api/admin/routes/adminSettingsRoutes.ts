/**
 * Admin Settings Routes
 * Spec 006 (R-026) + Spec 017 (R-008, R-009, R-016) -
 * Rutas de configuración administrativa global del sistema.
 * Protegido mediante permiso `settings:manage`.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { authMiddleware } from '../../../presentation/middleware/authMiddleware.js';
import {
  requirePasswordChanged,
  requirePermission,
} from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import {
  SystemSettingsService,
  UpdateHomeHeroConfigSchema,
} from '../../../shared/settings/SystemSettingsService.js';

const UpdatePublicOnlyRatifiedBodySchema = z
  .object({
    enabled: z.boolean().optional(),
    value: z.boolean().optional(),
  })
  .refine((data) => data.enabled !== undefined || data.value !== undefined, {
    message: 'El campo enabled o value es requerido y debe ser booleano',
  });

const UpdatePublicAccessEnabledBodySchema = z
  .object({
    enabled: z.boolean().optional(),
    value: z.boolean().optional(),
    publicAccessEnabled: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.enabled !== undefined ||
      data.value !== undefined ||
      data.publicAccessEnabled !== undefined,
    {
      message: 'El campo publicAccessEnabled, enabled o value es requerido y debe ser booleano',
    },
  );

const PatchSettingsBodySchema = z
  .object({
    publicOnlyRatified: z.boolean().optional(),
    publicAccessEnabled: z.boolean().optional(),
  })
  .refine(
    (data) => data.publicOnlyRatified !== undefined || data.publicAccessEnabled !== undefined,
    {
      message: 'Debe enviar al menos un ajuste válido (publicOnlyRatified o publicAccessEnabled)',
    },
  );

export async function adminSettingsRoutes(app: FastifyInstance): Promise<void> {
  const settingsService = new SystemSettingsService();

  // Guardas globales del plugin: Autenticación requerida, contraseña cambiada y permiso settings:manage
  app.addHook('onRequest', authMiddleware);
  app.addHook('onRequest', requirePasswordChanged());
  app.addHook('onRequest', requirePermission(PERMISSIONS.AJUSTES_GESTIONAR));

  /**
   * GET /api/admin/settings
   * Consulta unificada de ajustes globales (PUBLIC_ONLY_RATIFIED y PUBLIC_ACCESS_ENABLED)
   */
  app.get('/', async (_request: FastifyRequest, reply: FastifyReply) => {
    const [publicOnlyRatified, publicAccessEnabled] = await Promise.all([
      settingsService.getPublicOnlyRatified(),
      settingsService.getPublicAccessEnabled(),
    ]);
    return reply.code(200).send({
      publicOnlyRatified,
      publicAccessEnabled,
    });
  });

  /**
   * PATCH /api/admin/settings
   * Actualización unificada de PUBLIC_ONLY_RATIFIED y/o PUBLIC_ACCESS_ENABLED con auditoría
   */
  app.patch('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const parsedBody = PatchSettingsBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos inválidos', 400);
    }

    const actor = request.user;
    if (!actor) {
      throw new AppError('No estás autenticado', 401);
    }

    const actorMeta = {
      userId: BigInt(actor.userId),
      username: actor.username,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    };

    const publicOnlyRatified =
      parsedBody.data.publicOnlyRatified !== undefined
        ? await settingsService.setPublicOnlyRatified(parsedBody.data.publicOnlyRatified, actorMeta)
        : await settingsService.getPublicOnlyRatified();

    const publicAccessEnabled =
      parsedBody.data.publicAccessEnabled !== undefined
        ? await settingsService.setPublicAccessEnabled(
            parsedBody.data.publicAccessEnabled,
            actorMeta,
          )
        : await settingsService.getPublicAccessEnabled();

    return reply.code(200).send({
      publicOnlyRatified,
      publicAccessEnabled,
    });
  });

  /**
   * GET /api/admin/settings/public-only-ratified
   * Consulta el estado de la bandera PUBLIC_ONLY_RATIFIED
   */
  app.get('/public-only-ratified', async (_request: FastifyRequest, reply: FastifyReply) => {
    const enabled = await settingsService.getPublicOnlyRatified();
    return reply.code(200).send({
      enabled,
      value: enabled,
      publicOnlyRatified: enabled,
    });
  });

  /**
   * PUT & PATCH /api/admin/settings/public-only-ratified
   * Actualiza el estado de la bandera PUBLIC_ONLY_RATIFIED
   */
  const handleUpdate = async (request: FastifyRequest, reply: FastifyReply) => {
    const parsedBody = UpdatePublicOnlyRatifiedBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos inválidos', 400);
    }

    const actor = request.user;
    if (!actor) {
      throw new AppError('No estás autenticado', 401);
    }

    const isEnabled = parsedBody.data.enabled ?? parsedBody.data.value ?? false;

    const updated = await settingsService.setPublicOnlyRatified(isEnabled, {
      userId: BigInt(actor.userId),
      username: actor.username,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });

    return reply.code(200).send({
      enabled: updated,
      value: updated,
      publicOnlyRatified: updated,
    });
  };

  app.put('/public-only-ratified', handleUpdate);
  app.patch('/public-only-ratified', handleUpdate);

  /**
   * GET /api/admin/settings/public-access-enabled
   * Consulta el estado de la bandera PUBLIC_ACCESS_ENABLED
   */
  app.get('/public-access-enabled', async (_request: FastifyRequest, reply: FastifyReply) => {
    const enabled = await settingsService.getPublicAccessEnabled();
    return reply.code(200).send({
      enabled,
      value: enabled,
      publicAccessEnabled: enabled,
    });
  });

  /**
   * PUT & PATCH /api/admin/settings/public-access-enabled
   * Actualiza el estado de la bandera PUBLIC_ACCESS_ENABLED con auditoría
   */
  const handleUpdatePublicAccess = async (request: FastifyRequest, reply: FastifyReply) => {
    const parsedBody = UpdatePublicAccessEnabledBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos inválidos', 400);
    }

    const actor = request.user;
    if (!actor) {
      throw new AppError('No estás autenticado', 401);
    }

    const isEnabled =
      parsedBody.data.publicAccessEnabled ??
      parsedBody.data.enabled ??
      parsedBody.data.value ??
      true;

    const updated = await settingsService.setPublicAccessEnabled(isEnabled, {
      userId: BigInt(actor.userId),
      username: actor.username,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });

    return reply.code(200).send({
      enabled: updated,
      value: updated,
      publicAccessEnabled: updated,
    });
  };

  app.put('/public-access-enabled', handleUpdatePublicAccess);
  app.patch('/public-access-enabled', handleUpdatePublicAccess);

  /**
   * GET /api/admin/settings/home-hero
   * Consulta la configuración de comportamiento y transiciones del Hero principal
   */
  app.get('/home-hero', async (_request: FastifyRequest, reply: FastifyReply) => {
    const record = await settingsService.getHomeHeroConfig();
    return reply.code(200).send({
      config: record.config,
      version: record.version,
      updatedAt: record.updatedAt.toISOString(),
    });
  });

  /**
   * PUT & PATCH /api/admin/settings/home-hero
   * Actualiza HOME_HERO_CONFIG con validación Zod, control de versión optimista (409) y auditoría
   */
  const handleUpdateHomeHero = async (request: FastifyRequest, reply: FastifyReply) => {
    const parsedBody = UpdateHomeHeroConfigSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos inválidos', 400);
    }

    const actor = request.user;
    if (!actor) {
      throw new AppError('No estás autenticado', 401);
    }

    const { version, ...patch } = parsedBody.data;
    const updated = await settingsService.updateHomeHeroConfig(patch, version, {
      userId: BigInt(actor.userId),
      username: actor.username,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });

    return reply.code(200).send({
      config: updated.config,
      version: updated.version,
      updatedAt: updated.updatedAt.toISOString(),
    });
  };

  app.put('/home-hero', handleUpdateHomeHero);
  app.patch('/home-hero', handleUpdateHomeHero);
}
