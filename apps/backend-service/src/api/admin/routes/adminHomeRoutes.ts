/**
 * Admin Home Routes
 * Spec 017 (R-008, R-009, R-016) — Gestión administrativa del carrusel Hero
 * (`hero_slides`) y de los slots dinámicos del Home (`home_slots`).
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ManageHeroSlidesUseCase } from '../../../application/use-cases/home/ManageHeroSlidesUseCase.js';
import { ManageHomeSlotsUseCase } from '../../../application/use-cases/home/ManageHomeSlotsUseCase.js';
import { authMiddleware } from '../../../presentation/middleware/authMiddleware.js';
import {
  requireAnyPermission,
  requirePasswordChanged,
  requirePermission,
} from '../../../presentation/middleware/authorizationMiddleware.js';
import { PERMISSIONS } from '../../../shared/auth/permissions.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { serializeBigInt } from '../../../shared/utils/serializeBigInt.js';

const NumericIdParamSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Identificador numérico inválido').transform(BigInt),
});

const HeroSlideBaseFieldsSchema = z.object({
  orden: z.number().int().min(0).optional(),
  activo: z.boolean().optional(),
  altTextOverride: z.string().trim().max(300).nullable().optional(),
  tituloCortoNamtrik: z.string().trim().max(120).nullable().optional(),
  tituloCortoEspanol: z.string().trim().max(120).nullable().optional(),
  focalX: z.number().int().min(0).max(100).optional(),
  focalY: z.number().int().min(0).max(100).optional(),
  mobileFocalX: z.number().int().min(0).max(100).optional(),
  mobileFocalY: z.number().int().min(0).max(100).optional(),
  scrimIntensity: z.enum(['suave', 'medio', 'alto']).optional(),
  vigenteDesde: z.string().datetime().nullable().optional(),
  vigenteHasta: z.string().datetime().nullable().optional(),
});

const CreateHeroSlideSchema = HeroSlideBaseFieldsSchema.extend({
  medioId: z.string().regex(/^\d+$/, 'medioId inválido'),
  activo: z.boolean().default(true),
  focalX: z.number().int().min(0).max(100).default(50),
  focalY: z.number().int().min(0).max(100).default(50),
  mobileFocalX: z.number().int().min(0).max(100).default(50),
  mobileFocalY: z.number().int().min(0).max(100).default(50),
  scrimIntensity: z.enum(['suave', 'medio', 'alto']).default('medio'),
}).refine(
  (data) => {
    if (!data.vigenteDesde || !data.vigenteHasta) return true;
    return new Date(data.vigenteHasta).getTime() > new Date(data.vigenteDesde).getTime();
  },
  {
    message: 'vigenteHasta debe ser posterior a vigenteDesde',
    path: ['vigenteHasta'],
  },
);

const UpdateHeroSlideSchema = HeroSlideBaseFieldsSchema.extend({
  version: z.number().int().min(1),
}).refine(
  (data) => {
    if (!data.vigenteDesde || !data.vigenteHasta) return true;
    return new Date(data.vigenteHasta).getTime() > new Date(data.vigenteDesde).getTime();
  },
  {
    message: 'vigenteHasta debe ser posterior a vigenteDesde',
    path: ['vigenteHasta'],
  },
);

const ReorderHeroSlidesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().regex(/^\d+$/),
        orden: z.number().int().min(0),
        version: z.number().int().min(1),
      }),
    )
    .min(1),
});

const VersionBodySchema = z.object({
  version: z.number().int().min(1),
});

const OptionalVersionDeleteSchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
});

const UpdateHomeSlotSchema = z.object({
  etiqueta: z.string().trim().min(1).max(80).optional(),
  posicion: z.number().int().min(0).optional(),
  campoSemanticoId: z.string().regex(/^\d+$/).nullable().optional(),
  version: z.number().int().min(1),
});

interface RequestActorLike {
  userId?: bigint | string | number;
  id?: bigint | string | number;
  username?: string;
  roles?: string[];
}

function resolveActor(request: FastifyRequest) {
  const user = (request as unknown as { user?: RequestActorLike }).user;
  const rawId = user?.userId ?? user?.id;
  if (rawId === undefined || rawId === null || rawId === '') {
    throw new AppError('Usuario no autenticado', 401);
  }
  return {
    userId: BigInt(rawId),
    username: user?.username ?? 'admin',
    roles: user?.roles ?? [],
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'],
  };
}

export async function adminHomeRoutes(app: FastifyInstance): Promise<void> {
  const manageHeroSlides = new ManageHeroSlidesUseCase();
  const manageHomeSlots = new ManageHomeSlotsUseCase();

  app.addHook('onRequest', authMiddleware);
  app.addHook('onRequest', requirePasswordChanged());

  /**
   * GET /api/admin/home/hero-slides
   */
  app.get(
    '/hero-slides',
    {
      preHandler: [
        requireAnyPermission([
          PERMISSIONS.MEDIOS_LEER,
          PERMISSIONS.MEDIOS_ESCRIBIR,
          PERMISSIONS.TAXONOMIA_RATIFICAR,
          PERMISSIONS.AJUSTES_GESTIONAR,
        ]),
      ],
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const slides = await manageHeroSlides.list();
      return reply.code(200).send({
        success: true,
        data: serializeBigInt(slides),
      });
    },
  );

  /**
   * POST /api/admin/home/hero-slides
   */
  app.post(
    '/hero-slides',
    { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedBody = CreateHeroSlideSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos de slide inválidos', 400);
      }

      const actor = resolveActor(request);
      const created = await manageHeroSlides.create(
        {
          medioId: BigInt(parsedBody.data.medioId),
          orden: parsedBody.data.orden,
          activo: parsedBody.data.activo,
          altTextOverride: parsedBody.data.altTextOverride,
          tituloCortoNamtrik: parsedBody.data.tituloCortoNamtrik,
          tituloCortoEspanol: parsedBody.data.tituloCortoEspanol,
          focalX: parsedBody.data.focalX,
          focalY: parsedBody.data.focalY,
          mobileFocalX: parsedBody.data.mobileFocalX,
          mobileFocalY: parsedBody.data.mobileFocalY,
          scrimIntensity: parsedBody.data.scrimIntensity,
          vigenteDesde:
            parsedBody.data.vigenteDesde === undefined
              ? undefined
              : parsedBody.data.vigenteDesde === null
                ? null
                : new Date(parsedBody.data.vigenteDesde),
          vigenteHasta:
            parsedBody.data.vigenteHasta === undefined
              ? undefined
              : parsedBody.data.vigenteHasta === null
                ? null
                : new Date(parsedBody.data.vigenteHasta),
        },
        actor,
      );

      return reply.code(201).send({
        success: true,
        data: serializeBigInt(created),
      });
    },
  );

  /**
   * PUT /api/admin/home/hero-slides/reordenar
   * Debe registrarse antes de /:id para evitar colisión en radix router.
   */
  app.put(
    '/hero-slides/reordenar',
    { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedBody = ReorderHeroSlidesSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Lista de orden inválida', 400);
      }

      const actor = resolveActor(request);
      const reordered = await manageHeroSlides.reorder(
        parsedBody.data.items.map((item) => ({
          id: BigInt(item.id),
          orden: item.orden,
          version: item.version,
        })),
        actor,
      );

      return reply.code(200).send({
        success: true,
        data: serializeBigInt(reordered),
      });
    },
  );

  /**
   * PATCH /api/admin/home/hero-slides/:id
   */
  app.patch(
    '/hero-slides/:id',
    { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedParams = NumericIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('ID de slide inválido', 400);
      }

      const parsedBody = UpdateHeroSlideSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos de slide inválidos', 400);
      }

      const actor = resolveActor(request);
      const updated = await manageHeroSlides.update(
        parsedParams.data.id,
        {
          orden: parsedBody.data.orden,
          activo: parsedBody.data.activo,
          altTextOverride: parsedBody.data.altTextOverride,
          tituloCortoNamtrik: parsedBody.data.tituloCortoNamtrik,
          tituloCortoEspanol: parsedBody.data.tituloCortoEspanol,
          focalX: parsedBody.data.focalX,
          focalY: parsedBody.data.focalY,
          mobileFocalX: parsedBody.data.mobileFocalX,
          mobileFocalY: parsedBody.data.mobileFocalY,
          scrimIntensity: parsedBody.data.scrimIntensity,
          vigenteDesde:
            parsedBody.data.vigenteDesde === undefined
              ? undefined
              : parsedBody.data.vigenteDesde === null
                ? null
                : new Date(parsedBody.data.vigenteDesde),
          vigenteHasta:
            parsedBody.data.vigenteHasta === undefined
              ? undefined
              : parsedBody.data.vigenteHasta === null
                ? null
                : new Date(parsedBody.data.vigenteHasta),
          version: parsedBody.data.version,
        },
        actor,
      );

      return reply.code(200).send({
        success: true,
        data: serializeBigInt(updated),
      });
    },
  );

  /**
   * DELETE /api/admin/home/hero-slides/:id
   */
  app.delete(
    '/hero-slides/:id',
    { preHandler: [requirePermission(PERMISSIONS.MEDIOS_ESCRIBIR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedParams = NumericIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('ID de slide inválido', 400);
      }

      const parsedVersion = OptionalVersionDeleteSchema.safeParse(
        request.body && typeof request.body === 'object' ? request.body : (request.query ?? {}),
      );
      if (!parsedVersion.success) {
        throw new AppError('Versión inválida', 400);
      }

      const actor = resolveActor(request);
      await manageHeroSlides.remove(parsedParams.data.id, parsedVersion.data.version, actor);
      return reply.code(204).send();
    },
  );

  /**
   * POST /api/admin/home/hero-slides/:id/ratificar
   */
  app.post(
    '/hero-slides/:id/ratificar',
    { preHandler: [requirePermission(PERMISSIONS.TAXONOMIA_RATIFICAR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedParams = NumericIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('ID de slide inválido', 400);
      }

      const parsedBody = VersionBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'La versión es requerida', 400);
      }

      const actor = resolveActor(request);
      const ratified = await manageHeroSlides.ratify(
        parsedParams.data.id,
        parsedBody.data.version,
        actor,
      );

      return reply.code(200).send({
        success: true,
        data: serializeBigInt(ratified),
      });
    },
  );

  /**
   * GET /api/admin/home/slots
   */
  app.get(
    '/slots',
    {
      preHandler: [
        requireAnyPermission([
          PERMISSIONS.AJUSTES_GESTIONAR,
          PERMISSIONS.DICCIONARIO_LEER,
          PERMISSIONS.MEDIOS_LEER,
        ]),
      ],
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const result = await manageHomeSlots.list();
      return reply.code(200).send({
        success: true,
        data: serializeBigInt(result),
      });
    },
  );

  /**
   * PATCH /api/admin/home/slots/:id
   */
  app.patch(
    '/slots/:id',
    { preHandler: [requirePermission(PERMISSIONS.AJUSTES_GESTIONAR)] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsedParams = NumericIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('ID de slot inválido', 400);
      }

      const parsedBody = UpdateHomeSlotSchema.safeParse(request.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message ?? 'Datos de slot inválidos', 400);
      }

      const actor = resolveActor(request);
      const updated = await manageHomeSlots.update(
        parsedParams.data.id,
        {
          etiqueta: parsedBody.data.etiqueta,
          posicion: parsedBody.data.posicion,
          campoSemanticoId:
            parsedBody.data.campoSemanticoId === undefined
              ? undefined
              : parsedBody.data.campoSemanticoId === null
                ? null
                : BigInt(parsedBody.data.campoSemanticoId),
          version: parsedBody.data.version,
        },
        actor,
      );

      return reply.code(200).send({
        success: true,
        data: serializeBigInt(updated),
      });
    },
  );
}
